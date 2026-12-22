// 22/12/2026 (état des lieux, C1, C2, D1) : le contrôle après mise en ligne ne tournait plus depuis le 07/12, un robot coupé par sa
// limite de temps n'alertait personne, et rien ne surveillait la place prise par la base. Les étapes de surveillance.yml sont jouées
// pour de vrai (bash) avec de faux gh, curl et sleep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { octetsBase, tailleBase, NOM_ALERTE } from '../api/_taille_base.js';

const y = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
const LIMITE = 'The job has exceeded the maximum execution time of 1h40m0s';

/** Joue une étape ; `gh` et `curl` : corps bash des faux outils. @param {string} nom @param {{ gh: string, curl?: string }} o */
function jouer(nom, { gh, curl = 'exit 9' }) {
  const bloc = y.slice(y.indexOf('- name: ' + nom)), lignes = bloc.slice(bloc.indexOf('run: |\n') + 7).split('\n');
  const fin = lignes.findIndex((l) => l && !l.startsWith('          '));
  const script = lignes.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n').replace(/\$\{\{[^}]*\}\}/g, 'lien-du-passage');
  const d = mkdtempSync(join(tmpdir(), 'surv-'));
  const outil = (/** @type {string} */ n, /** @type {string} */ c) => { writeFileSync(join(d, n), `#!/usr/bin/env bash\necho "$*" >> ${d}/${n}.vus\nN=$(grep -c . ${d}/${n}.vus)\n${c}\n`); chmodSync(join(d, n), 0o755); };
  outil('gh', gh); outil('curl', curl); outil('sleep', ':'); outil('timeout', 'shift; exec "$@"');
  const r = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8', env: { ...process.env, PATH: `${d}:${process.env.PATH}`, PASSAGE: 'repos/x/Mon-Depot/actions/runs/1/attempts/1', DEPOT: 'x/Mon-Depot', GITHUB_OUTPUT: join(d, 'sortie'), ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton' } });
  const lu = (/** @type {string} */ f) => { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } };
  return { code: r.status, texte: r.stdout + r.stderr, sortie: lu('sortie').trim(), gh: lu('gh.vus').trim().split('\n'), curl: lu('curl.vus') };
}

const CAUSE = 'Coupé par sa limite de temps, ou simplement annulé ?';
test('C2 : coupé par sa limite de temps = alerte ; remplacé dans la file ou arrêté à la main = rien', () => {
  const jobs = (/** @type {string} */ raison) => `case "$*" in *jobs*) echo 77;; *check-runs/77/annotations*) echo "${raison}";; esac`;
  assert.equal(jouer(CAUSE, { gh: jobs(LIMITE) }).sortie, 'muet=0');
  assert.equal(jouer(CAUSE, { gh: jobs('The operation was canceled.') }).sortie, 'muet=1', 'arrêté à la main');
  assert.equal(jouer(CAUSE, { gh: ':' }).sortie, 'muet=1', 'remplacé dans la file : aucun job');
});

test('C2 : raison lue au 2e essai ; illisible 3 fois = alerte par prudence, jamais un silence', () => {
  assert.equal(jouer(CAUSE, { gh: '[ "$N" = 1 ] && exit 1; :' }).sortie, 'muet=1');
  const r = jouer(CAUSE, { gh: 'exit 1' });
  assert.deepEqual([r.code, r.sortie, r.gh.length], [0, 'muet=0', 3]);
  assert.equal(jouer(CAUSE, { gh: 'case "$*" in *jobs*) echo 77;; *) exit 1;; esac' }).sortie, 'muet=0', 'annotation illisible');
});

test('C2 : l’étape qui prévient suit cette raison ; droits de lecture donnés', () => {
  assert.match(y, /contains\(fromJSON\('\["failure","timed_out","startup_failure","cancelled"\]'\), github\.event\.workflow_run\.conclusion\)/);
  assert.match(y, /- name: Prévenir l’utilisateur\n        if: steps\.cause\.outputs\.muet != '1'\n/);
  for (const d of ['actions', 'checks', 'statuses']) assert.match(y, new RegExp(`\\n  ${d}: read`));
});

const LIGNE = "Vérifier l'appli en ligne";
const BON = `case "$*" in *jeton*) echo '{"value":"x"}';; *quoi=controle*) echo '{"ok":true,"controles":[]}';; *-w*) echo 'Mon QG' > /tmp/r; echo -n 200;; *) echo '{"ok":true}';; esac`;
test('C1 : la recette réussie lance le contrôle ; un nom qui n’existe plus ne peut plus l’éteindre en silence', () => {
  const nom = /** @type {RegExpMatchArray} */ (y.match(/workflow_run\.name == '([^']+)' && github\.event\.workflow_run\.conclusion == 'success'/))[1];
  const r = readFileSync(new URL('../.github/workflows/recette.yml', import.meta.url), 'utf8');
  assert.equal(/** @type {RegExpMatchArray} */ (r.match(/^name: (.*)$/m))[1].trim(), nom, 'même nom que le robot qui met en ligne');
  assert.match(r, /on:\n  push:\n    branches: \[recette\]/, 'robot lancé tout seul');
  assert.ok(/** @type {RegExpMatchArray} */ (y.match(/workflows: \[(.*)\]/))[1].includes(`'${nom}'`));
  assert.doesNotMatch(y.replace(/#.*$/gm, ''), /deployment_status/);
});

test('C1 : attend que Vercel ait fini, puis contrôle l’appli et ferme l’alerte', () => {
  const r = jouer(LIGNE, { gh: '[ "$N" -ge 3 ] && echo success || echo pending', curl: BON });
  assert.deepEqual([r.code, r.gh.length], [0, 3], r.texte);
  assert.match(r.gh[0], /commits\/main\/statuses.*endswith\(" mon-depot"\)/, 'projet du dépôt, pas son doublon');
  assert.match(r.curl, /quoi=controle/); assert.match(r.curl, /quoi=retabli/); assert.doesNotMatch(r.curl, /quoi=alerte/);
});

test('C1 : Vercel en échec, jamais fini ou illisible = rouge et alerte, sans dire « bon » de l’ancienne version', () => {
  for (const [gh, essais] of /** @type {[string, number][]} */ ([['echo failure', 1], ['echo pending', 24], ['exit 1', 24]])) {
    const r = jouer(LIGNE, { gh, curl: BON });
    assert.deepEqual([r.code, r.gh.length], [1, essais], r.texte);
    assert.match(r.curl, /quoi=alerte/); assert.doesNotMatch(r.curl, /quoi=retabli|quoi=controle/);
  }
});

test('C1 : en ligne mais un contrôle raté = rouge et alerte', () => {
  const r = jouer(LIGNE, { gh: 'echo success', curl: BON.replace('"ok":true,"controles":[]', '"ok":false,"rates":["écran jour"]') });
  assert.equal(r.code, 1); assert.match(r.texte, /écran jour/); assert.match(r.curl, /quoi=alerte/);
});

test('D1 : taille lue dans les métriques (toutes les bases) ; absente ou illisible = null', () => {
  assert.equal(octetsBase('# TYPE pg_database_size_bytes gauge\npg_database_size_bytes{datname="postgres",server="a:1"} 6.0e+08\npg_database_size_bytes{datname="b"} 100\n'), 600000100);
  assert.equal(octetsBase('pg_database_size_mb 614\n'), 614 * 1024 * 1024);
  for (const t of ['', '<html>', 'pg_database_size_bytes{datname="a"} NaN', 'pg_database_size_bytes_total 5']) assert.equal(octetsBase(t), null, t);
});

test('D1 : alerte dès le seuil, fermée en dessous ; illisible = alerte avec la raison, jamais « bon »', async () => {
  const essai = async (/** @type {() => Promise<string>} */ lire) => {
    const vus = /** @type {any[]} */ ([]);
    const r = await tailleBase({ lire, reglages: { limite_mo: 500, alerte_pct: 80 }, alerter: async (o) => { vus.push(['alerte', o.robot, o.detail]); }, retablir: async (o) => { vus.push(['rétabli', o.robot]); } });
    return { r, vus };
  };
  const mo = (/** @type {number} */ n) => async () => `pg_database_size_bytes ${n * 1024 * 1024}`;
  assert.deepEqual(await essai(mo(614)), { r: { ok: true, mo: 614, limite_mo: 500, alerte: true }, vus: [['alerte', NOM_ALERTE, '614 Mo pris sur 500 permis']] });
  assert.equal((await essai(mo(400))).r.alerte, true);
  assert.deepEqual((await essai(mo(399))).vus, [['rétabli', NOM_ALERTE]]);
  const e = await essai(async () => { throw new Error('métriques 401'); });
  assert.deepEqual([e.r.ok, e.vus], [false, [['alerte', NOM_ALERTE, 'taille illisible (métriques 401)']]]);
});

test('D1 : lue chaque soir avec les compteurs de la nuit ; une panne y est dite, sans casser les compteurs', () => {
  const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(lire('api/_mesures.js'), /tailleBase\(\)\.catch\(\(e\) => \(\{ ok: false, erreur:[^\n]*\n  return \{ ok: true, place,/);
  assert.match(lire('.github/workflows/memoire.yml'), /quoi=mesures[\s\S]*, place\}'[^\n]*\n[^\n]*\.place\.ok[^\n]*::warning::place prise par la base/);
});
