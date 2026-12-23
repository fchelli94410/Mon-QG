// 22/12/2026 (état des lieux, C1, C2, D1) : le contrôle après mise en ligne ne tournait plus depuis le 07/12, un robot coupé par sa
// limite de temps n'alertait personne, et rien ne surveillait la place prise par la base. Les étapes de surveillance.yml sont jouées
// pour de vrai (bash) avec de faux gh, curl et sleep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alerte, retabli } from '../api/_garde.js';
import { ouvertesTechniques, pannesEcran } from '../api/_coeur/technique.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { SAISIE_REFUSEE } from '../compta/preuves/annees.js';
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
  const r = spawnSync('bash', ['-e', '-c', script], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8', env: { ...process.env, LIRE_PAUSE: '0', PATH: `${d}:${process.env.PATH}`, PASSAGE: 'repos/x/Mon-Depot/actions/runs/1/attempts/1', DEPOT: 'x/Mon-Depot', GITHUB_OUTPUT: join(d, 'sortie'), ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton' } });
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
  assert.match(y, /- name: Prévenir l’utilisateur\n        if: steps\.cause\.outputs\.muet != '1' && steps\.saisie\.outputs\.muet != '1'\n/);
  for (const d of ['actions', 'checks', 'statuses']) assert.match(y, new RegExp(`\\n  ${d}: read`));
});

test('société mal tapée au lancement : muet seulement si c’est la seule erreur ; illisible ou autre erreur = alerte', () => {
  const S = 'Panne, ou société mal tapée au lancement ?', FIN = 'Process completed with exit code 1.';
  // réponses de GitHub entières (un job réussi, un avertissement), passées au vrai filtre de l'étape
  const gh = (/** @type {string[]} */ erreurs, jobs = '77') => {
    const j = { jobs: [...jobs.split(' ').map((id) => ({ id: Number(id), conclusion: 'failure' })), { id: 5, conclusion: 'success' }, { id: 6, conclusion: 'skipped' }] };
    const a = [...erreurs.map((message) => ({ annotation_level: 'failure', message })), { annotation_level: 'warning', message: 'Node 20 is deprecated' }, { annotation_level: 'notice', message: 'x' }];
    return `for F in "$@"; do :; done\ncase "$*" in *jobs*) echo '${JSON.stringify(j)}';; *check-runs/77/annotations*) echo '${JSON.stringify(a)}';; esac | jq -r "$F"`;
  };
  assert.equal(jouer(S, { gh: gh([SAISIE_REFUSEE, FIN]) }).sortie, 'muet=1');
  assert.equal(jouer(S, { gh: gh([FIN, SAISIE_REFUSEE]) }).sortie, 'muet=1', 'dans les deux ordres');
  for (const e of [[FIN], [SAISIE_REFUSEE], ['un compte manque', FIN], [SAISIE_REFUSEE, FIN, FIN], [SAISIE_REFUSEE, 'autre erreur', FIN], [SAISIE_REFUSEE + ' ?', FIN]]) assert.equal(jouer(S, { gh: gh(e) }).sortie, 'muet=0', e.join(' | '));
  assert.equal(jouer(S, { gh: gh([SAISIE_REFUSEE, FIN], '77 78') }).sortie, 'muet=0', 'deux jobs ratés');
  assert.equal(jouer(S, { gh: ':' }).sortie, 'muet=0', 'aucun job lu');
  const r = jouer(S, { gh: 'exit 1' }); assert.deepEqual([r.code, r.sortie, r.gh.length], [0, 'muet=0', 3]);
  assert.equal(jouer(S, { gh: 'case "$*" in *jobs*) echo 77;; *) exit 1;; esac' }).sortie, 'muet=0');
  assert.match(y, /id: saisie\n        if: github\.event\.workflow_run\.conclusion == 'failure' && github\.event\.workflow_run\.event == 'workflow_dispatch'\n/, 'jamais pour la nuit');
});

const LIGNE = "Vérifier l'appli en ligne";
// 22/12 (lot reprise-1) : les appels de Mon QG passent par scripts/lire-qg.sh : la réponse va dans le fichier de « -o », le code sur la sortie
const BON = `P=("$@"); for ((k=0;k<$#;k++)); do [ "\${P[$k]}" = -o ] && F="\${P[$((k+1))]}"; done
case "$*" in *https://jeton*) echo '{"value":"x"}' > "$F"; echo -n 200;; *quoi=controle*) echo '{"ok":true,"controles":[{"nom":"OneDrive","ok":true,"ms":5}]}' > "$F"; echo -n 200;; *-o\\ /tmp/r*) echo 'Mon QG' > /tmp/r; echo -n 200;; *) echo '{"ok":true}' > "$F"; echo -n 200;; esac`;
test('C1 : la recette réussie lance le contrôle ; un nom qui n’existe plus ne peut plus l’éteindre en silence', () => {
  const nom = /** @type {RegExpMatchArray} */ (y.match(/event\.workflow\.name == '([^']+)' && github\.event\.workflow_run\.conclusion == 'success'/))[1];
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
  const r = jouer(LIGNE, { gh: 'echo success', curl: BON.replace('"ok":true,"controles":[{"nom":"OneDrive","ok":true,"ms":5}]', '"ok":false,"rates":["écran jour : mot privé"],"controles":[{"nom":"écran jour","ok":false,"ms":5,"erreur":"mot privé"}]') });
  assert.equal(r.code, 1); assert.match(r.texte, /écran jour : RATÉ/); assert.doesNotMatch(r.texte, /mot privé/, 'journal public'); assert.match(r.curl, /quoi=alerte/);
});

test('C1 : appli muette (curl en erreur) = 3 essais, rouge et alerte ; un seul raté = réessayé, puis bon', () => {
  const muet = (/** @type {string} */ quand) => BON.replace("*-o\\ /tmp/r*) echo 'Mon QG'", `*-o\\ /tmp/r*) ${quand} && { echo -n 000; exit 28; }; echo 'Mon QG'`);
  const r = jouer(LIGNE, { gh: 'echo success', curl: muet('true') });
  assert.equal(r.code, 1, r.texte); assert.match(r.curl, /quoi=alerte/); assert.equal((r.curl.match(/-o \/tmp\/r /g) || []).length, 18, '6 vérifications × 3 essais');
  const u = jouer(LIGNE, { gh: 'echo success', curl: muet('[ "$N" = 2 ]') });
  assert.equal(u.code, 0, u.texte); assert.match(u.curl, /quoi=retabli/); assert.doesNotMatch(u.curl, /quoi=alerte/);
});

test('D1 : la place qui déborde plusieurs jours = une seule ligne, au chiffre du jour, avec sa date de départ ; puis fermée', async () => {
  const c = coeur({ qui: 'garde', base: baseMemoire(), aujourdhui: () => '2026-12-22' }), journal = /** @type {any[]} */ ([]);
  const jour = (/** @type {string} */ quand, /** @type {number} */ n) => alerte({ robot: NOM_ALERTE, detail: `${n} Mo`, continu: true }, { k: c, quand, noterJournal: async (/** @type {any} */ x) => { journal.push(x); } });
  await jour('2026-12-22', 614); await jour('2026-12-23', 620);
  const p = await ouvertesTechniques(c.base);
  assert.deepEqual([p.length, p[0].date, p[0].detail, journal.length], [1, '2026-12-22', '620 Mo', 1]);
  assert.doesNotMatch(p[0].titre + p[0].detail, /répare/i, 'ce n’est pas un robot à réparer');
  assert.deepEqual((await pannesEcran(c.base)).map((x) => x.robot), [NOM_ALERTE], 'visible à l’écran');
  assert.equal((await retabli({ robot: NOM_ALERTE }, { k: c })).fermees, 1); assert.deepEqual(await pannesEcran(c.base), []);
  await jour('2027-01-05', 420);
  assert.deepEqual((await pannesEcran(c.base)).map((x) => x.depuis), ['2027-01-05'], 'rouverte : date du nouveau départ');
});

test('D1 : taille lue dans les métriques (toutes les bases) ; absente ou illisible = null', () => {
  assert.equal(octetsBase('# TYPE pg_database_size_bytes gauge\npg_database_size_bytes{datname="postgres",server="a:1"} 6.0e+08\npg_database_size_bytes{datname="b"} 100\n'), 600000100);
  assert.equal(octetsBase('pg_database_size_mb 614\n'), 614 * 1024 * 1024);
  for (const t of ['', '<html>', 'pg_database_size_bytes{datname="a"} NaN', 'pg_database_size_bytes_total 5']) assert.equal(octetsBase(t), null, t);
});

test('D1 : alerte dès le seuil, fermée en dessous ; illisible = alerte avec la raison, jamais « bon »', async () => {
  const essai = async (/** @type {() => Promise<string>} */ lire) => {
    const vus = /** @type {any[]} */ ([]);
    const r = await tailleBase({ lire, pause: 0, reglages: { limite_mo: 500, alerte_pct: 80 }, alerter: async (o) => { vus.push(['alerte', o.robot, o.detail]); }, retablir: async (o) => { vus.push(['rétabli', o.robot]); } });
    return { r, vus };
  };
  const mo = (/** @type {number} */ n) => async () => `pg_database_size_bytes ${n * 1024 * 1024}`;
  assert.deepEqual(await essai(mo(614)), { r: { ok: true, mo: 614, limite_mo: 500, alerte: true, disque: null, lecture_seule: null }, vus: [['alerte', NOM_ALERTE, '614 Mo pris sur 500 permis']] });
  assert.equal((await essai(mo(400))).r.alerte, true);
  assert.deepEqual((await essai(mo(399))).vus, [['rétabli', NOM_ALERTE]]);
  const e = await essai(async () => { throw new Error('métriques 401'); });
  assert.deepEqual([e.r.ok, e.vus], [false, [['alerte', NOM_ALERTE, 'taille illisible (métriques 401)']]]);
});

test('D1 : lue chaque soir avec les compteurs de la nuit ; une panne y est dite, sans casser les compteurs', () => {
  const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(lire('api/_mesures.js'), /taille: async \(\) => \(await import\('\.\/_taille_base\.js'\)\)\.tailleBase\(\)[\s\S]*return \{ ok: true, place,/); // panne : tests/ecriture-base.test.js
  assert.match(lire('.github/workflows/memoire.yml'), /quoi=mesures[\s\S]*place: \(\.place \| place\)\}'[^\n]*\n[^\n]*\.place\.ok[^\n]*::warning::place prise par la base/);
});
