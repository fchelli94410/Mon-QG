// C199 (24/12/2026) : les robots de l'organisation suivent l'appli quand elle change d'adresse (variable de dépôt MONQG_URL). Les étapes
// des robots sont jouées pour de vrai (bash -e), avec de faux curl, gh, sleep et jq : aucun appel ne sort.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('../', import.meta.url));
const lire = (/** @type {string} */ f) => readFileSync(path.join(RACINE, f), 'utf8').replace(/\r/g, '');
const yml = (/** @type {string} */ r) => lire(`.github/workflows/${r}.yml`);
const ROBOTS = ['tri-mails', 'tri-claude', 'memoire', 'bilan-nuit', 'surveillance'];
const OFFICIELLE = 'https://mon-qg.vercel.app', ADRESSE = 'Adresse de Mon QG';
const taches = (/** @type {string} */ r) => yml(r).slice(yml(r).indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:\n)/).filter((j) => /^ {4}steps:/m.test(j));

/** @param {string} robot @param {string} nom @param {{ env?: Record<string, string>, curl?: string, copie?: boolean }} [o] */
function jouer(robot, nom, { env = {}, curl = '', copie = false } = {}) {
  const y = yml(robot), i = y.indexOf('- name: ' + nom); assert.ok(i > 0, nom);
  const bloc = y.slice(i), l = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n'), fin = l.findIndex((x) => x && !x.startsWith('          '));
  const d = mkdtempSync(path.join(tmpdir(), 'copie-')); mkdirSync(path.join(d, 'bin'));
  if (copie) cpSync(path.join(RACINE, 'scripts'), path.join(d, 'scripts'), { recursive: true });
  writeFileSync(path.join(d, 'etape.sh'), 'export PATH="$PWD/bin:$PATH"\n' + l.slice(0, fin < 0 ? undefined : fin).map((x) => x.slice(10)).join('\n').replace(/\$\{\{[^}]*\}\}/g, 'valeur'));
  const outil = (/** @type {string} */ n, /** @type {string} */ c) => { writeFileSync(path.join(d, 'bin', n), `#!/usr/bin/env bash\n${c}\n`); chmodSync(path.join(d, 'bin', n), 0o755); };
  outil('sleep', ':'); outil('gh', 'echo "gh $*" >> "$VUS"; echo success'); outil('timeout', 'shift; exec "$@"'); outil('jq', 'cat > /dev/null; echo jeton');
  outil('curl', `echo "$*" >> "$VUS"; ${curl}\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && [ "$2" != /dev/null ] && echo 'Mon QG' > "$2"; shift; done; printf 200`);
  const r = spawnSync('bash', ['-e', 'etape.sh'], { cwd: d, encoding: 'utf8', env: { ...process.env, VUS: 'vus', GITHUB_ENV: 'env', GITHUB_OUTPUT: 'sortie', RUNNER_TEMP: '.', LIRE_PAUSE: '0', DEPOT: 'x/Mon-Depot', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton.exemple/?a=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', QG_SITE: '', QG_URL: '', MONQG_URL: '', ...env } });
  const lu = (/** @type {string} */ f) => (existsSync(path.join(d, f)) ? readFileSync(path.join(d, f), 'utf8') : '');
  return { code: r.status, texte: r.stdout + r.stderr, env: Object.fromEntries(lu('env').split('\n').filter(Boolean).map((x) => x.split(/=(.*)/s).slice(0, 2))), vus: lu('vus') };
}

test('adresse https simple, barre finale ou non : suivie et réveillée ; vide ou mal écrite : officielle, aucun appel', () => {
  for (const v of ['https://exemple.fr', 'https://exemple.fr/']) {
    const r = jouer('bilan-nuit', ADRESSE, { env: { MONQG_URL: v } });
    assert.deepEqual([r.code, r.env], [0, { QG_SITE: 'https://exemple.fr', QG_URL: 'https://exemple.fr/api/home' }], v);
    assert.match(r.vus, /--fail .*--max-time 90 https:\/\/exemple\.fr\/\n$/);
  }
  for (const v of ['', 'http://exemple.fr', 'https://a:b@exemple.fr', 'https://exemple.fr/x', 'https://exemple.fr:8443', ' https://exemple.fr', 'https://exemple.fr ', 'https://exemple.fr\nX=1']) {
    const r = jouer('bilan-nuit', ADRESSE, { env: { MONQG_URL: v } });
    assert.deepEqual([r.code, r.env, r.vus], [0, {}, ''], JSON.stringify(v));
  }
});

test('copie qui ne se réveille pas (muette ou 502) : le tri est rouge, les autres robots essaient quand même', () => {
  const o = { env: { MONQG_URL: 'https://exemple.fr' }, curl: 'exit 22' };
  assert.equal(jouer('tri-mails', ADRESSE, o).code, 1);
  for (const r of ROBOTS.filter((x) => x !== 'tri-mails')) assert.equal(jouer(r, ADRESSE, o).code, 0, r);
});

test('dans chaque tâche : la même étape, après la copie du dépôt et avant le premier appel ; aucun appel ne garde l’adresse en dur', () => {
  let n = 0;
  for (const r of ROBOTS) for (const t of taches(r)) {
    if (!/lire-qg|t6\.mjs|QG_|mon-qg/.test(t)) continue; // tâche qui n'appelle jamais l'appli (surveillance › publiee)
    n++;
    const a = t.indexOf('- name: ' + ADRESSE), appels = [t.indexOf('scripts/lire-qg.sh', t.indexOf('run: |', a + 400)), t.indexOf('node t6.mjs')].filter((x) => x > 0);
    assert.ok(a > t.indexOf('uses: actions/checkout@v4') && appels.every((x) => x > a), `${r} : ${t.trim().slice(0, 25)}`);
    assert.equal(t.slice(0, a).includes('bash scripts/lire-qg.sh'), false, r);
    assert.doesNotMatch(t, /(?<!QG_(?:URL|SITE):-)https:\/\/mon-qg\.vercel\.app/, r);
  }
  assert.equal(n, 8);
  assert.match(lire('robots/t6.mjs'), /BASE = process\.env\.QG_SITE \|\| 'https:\/\/mon-qg\.vercel\.app'/);
});

test('alerte sans copie du dépôt (appel direct) : à la bonne adresse, officielle si rien n’est posé', () => {
  for (const [robot, nom] of [['tri-mails', 'Prévenir si le tri a échoué'], ['bilan-nuit', 'Alerte rouge à l'], ['surveillance', 'Prévenir l’utilisateur']]) {
    assert.match(jouer(robot, nom).vus, /Bearer jeton https:\/\/mon-qg\.vercel\.app\/api\/home /, robot);
    const vus = jouer(robot, nom, { env: { QG_SITE: 'https://exemple.fr', QG_URL: 'https://exemple.fr/api/home' } }).vus;
    assert.match(vus, /Bearer jeton https:\/\/exemple\.fr\/api\/home /, robot); assert.ok(!vus.includes(OFFICIELLE), robot);
  }
});

test('après une recette : la copie est contrôlée sans attendre Vercel, et sa version est dite non vérifiée ; sans variable, Vercel est attendu', () => {
  const nom = 'Vérifier l\'appli en ligne';
  const c = jouer('surveillance', nom, { env: { QG_SITE: 'https://exemple.fr', QG_URL: 'https://exemple.fr/api/home' } });
  assert.match(c.texte, /mise en ligne Vercel : pas attendue, version non vérifiée/);
  assert.ok(!c.vus.includes('gh ') && !c.vus.includes(OFFICIELLE), c.vus); assert.match(c.vus, /https:\/\/exemple\.fr\/jour\.js/);
  const v = jouer('surveillance', nom);
  assert.match(v.texte, /mise en ligne Vercel : success/); assert.match(v.vus, /^gh api/); assert.match(v.vus, /https:\/\/mon-qg\.vercel\.app\/jour\.js/);
});

test('pire cas : réveil, appels, causes et une minute de démarrage tiennent dans la limite de chaque tâche', () => {
  const n = (/** @type {string} */ t, /** @type {RegExp} */ r) => Number(/** @type {any} */ (t.match(r))[1]);
  for (const [r, i] of /** @type {[string, number][]} */ ([['tri-mails', 0], ['bilan-nuit', 0], ['surveillance', 0], ['surveillance', 1], ['tri-claude', 0], ['memoire', 1]])) {
    const t = taches(r)[i], budgets = [...t.matchAll(/^.*bash scripts\/lire-qg\.sh.*--budget (\d+)/gm)].map((m) => Number(m[1]));
    // alerte OU rétabli : jamais les deux dans le même passage
    const doubles = (t.match(/--ecrit --exiger-ok --essais 3 --budget 110/g) || []).length === 2 ? 110 : 0;
    const etapes = [...t.matchAll(/^ {8}timeout-minutes: (\d+)/gm)].reduce((s, m) => s + Number(m[1]) * 60, 0);
    const pire = 60 + n(t, /--max-time (\d+) "\$S\/"/) + budgets.reduce((a, b) => a + b, 0) - doubles + etapes;
    assert.ok(pire <= n(t, /^ {4}timeout-minutes: (\d+)/m) * 60, `${r} ${i} : ${pire} s`);
  }
});
