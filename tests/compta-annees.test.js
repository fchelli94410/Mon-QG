// Lot C3-1 (rapport d'audit C3) : au 1er janvier, les robots de nuit gardent l'exercice écrit en config ; chaque écart accepté
// ne vaut que pour son année. Dates et écarts inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { anneeAJuger, controlerAnnees, ecartsDeLAnnee, ecartsPourLiasse, exercicesNonJuges } from '../compta/preuves/annees.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const CFG = { jugees: [2030], limite: '04-30' };
const robot = (/** @type {string[]} */ ...a) => spawnSync(process.execPath, ['compta/preuves/annees.mjs', ...a], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const REELLE = JSON.parse(lire('config/annees-jugees.json'));
const DERNIERE = Math.max(...REELLE.jugees);

test('année à juger : celle de la config quelle que soit la date ; année demandée à la main gardée ; année illisible refusée', () => {
  assert.equal(anneeAJuger(CFG, ''), 2030);
  assert.equal(anneeAJuger(CFG, undefined), 2030);
  assert.equal(anneeAJuger(CFG, '2024'), 2024);
  for (const x of ['20', 'abc', '2030.5', '2030; ls', '1999']) assert.throws(() => anneeAJuger(CFG, x), /année illisible/, x);
});

test('config : liste vide, année non entière, doublon, plusieurs années (avant la matrice) ou limite illisible = erreur', () => {
  assert.deepEqual(controlerAnnees(REELLE), []);
  for (const c of [{}, { jugees: [], limite: '04-30' }, { jugees: ['2030'], limite: '04-30' }, { jugees: [2030, 2030], limite: '04-30' }, { jugees: [2030, 2031], limite: '04-30' }, { jugees: [2030], limite: '4/30' }, { jugees: [2030], limite: '02-31' }, { jugees: [2030] }]) {
    assert.ok(controlerAnnees(/** @type {any} */ (c)).length, JSON.stringify(c));
    assert.throws(() => anneeAJuger(/** @type {any} */ (c), ''), /annees-jugees/);
  }
});

test('exercices clos non jugés : aucun le 31/12, le suivant dès le 01/01, en retard seulement après le jour limite', () => {
  assert.deepEqual(exercicesNonJuges(CFG, '2031-12-31'), []);
  assert.deepEqual(exercicesNonJuges(CFG, '2032-01-01'), [{ an: 2031, limite: '2032-04-30', depassee: false }]);
  assert.equal(exercicesNonJuges(CFG, '2032-04-30')[0].depassee, false);
  assert.equal(exercicesNonJuges(CFG, '2032-05-01')[0].depassee, true);
  assert.deepEqual(exercicesNonJuges(CFG, '2033-01-01').map((x) => [x.an, x.depassee]), [[2031, true], [2032, false]]);
  for (const d of ['', '2032-13-01', '2032-02-30', '01/01/2032']) assert.throws(() => exercicesNonJuges(CFG, d), /date illisible/, d);
});

test('écart accepté : seulement pour son année, même source, clé et empreinte ; écart sans année entière = erreur', () => {
  const e = { source: 's', cle: 'c', empreinte: '0123456789abcdef', statut: 'accepte' };
  const L = [{ ...e, an: 2030 }, { ...e, an: 2031, statut: 'a-prouver' }];
  assert.deepEqual(ecartsDeLAnnee(L, 2030), [L[0]]);
  assert.deepEqual(ecartsDeLAnnee(L, 2032), []);
  for (const an of [undefined, null, '2030', 20]) assert.throws(() => ecartsDeLAnnee([{ ...e, an }], 2030), /sans année/);
});

test('liasse : année jugée = ses seuls écarts ; année jamais jugée = tous gardés (prudence, rien ne devient prouvé)', () => {
  const L = [{ source: 'a', cle: 'x', an: 2030 }, { source: 'b', cle: 'x', an: 2029 }];
  assert.deepEqual(ecartsPourLiasse(L, 2030, CFG), [L[0]]);
  assert.deepEqual(ecartsPourLiasse(L, 2031, CFG), L);
  // le serveur ne tombe jamais pour un registre mal écrit : l'écart sans année est gardé, donc jamais « prouvée »
  assert.deepEqual(ecartsPourLiasse([{ source: 'c', cle: 'x' }], 2030, CFG).length, 1);
});

test('registre réel : chaque écart porte une année jugée', () => {
  const L = JSON.parse(lire('compta/ecarts-acceptes.json')).ecarts;
  assert.ok(L.length);
  for (const e of L) assert.ok(REELLE.jugees.includes(e.an), `${e.source} › ${e.cle}`);
  assert.equal(REELLE.jugees.flatMap((/** @type {number} */ a) => ecartsDeLAnnee(L, a)).length, L.length);
});

test('robot au 1er janvier qui suit : même année jugée, exercice suivant dit « non jugé », jamais « OK », sans échec', () => {
  const veille = robot(`--date=${DERNIERE + 1}-12-31`), jour = robot(`--date=${DERNIERE + 2}-01-01`);
  for (const r of [veille, jour]) { assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, `an=${DERNIERE}\n`); }
  assert.equal(veille.stderr, '');
  assert.match(jour.stderr, new RegExp(`^::warning::${DERNIERE + 1} non jugé`));
  assert.doesNotMatch(jour.stderr, /\bOK\b/);
  assert.equal(robot('--an=2024', `--date=${DERNIERE + 2}-01-01`).stdout, 'an=2024\n');
  const faux = robot('--an=20x'); assert.equal(faux.status, 1); assert.equal(faux.stdout, '');
});

test('jour limite : --limite rend 1 après la limite seulement', () => {
  assert.equal(robot('--limite', `--date=${DERNIERE + 2}-01-01`).status, 0);
  const r = robot('--limite', `--date=${DERNIERE + 2}-12-31`);
  assert.equal(r.status, 1);
  assert.match(r.stderr, new RegExp(`::error::${DERNIERE + 1} non jugé`));
});

test('trois robots de nuit : année donnée par annees.mjs, plus jamais par la date ; noms inchangés ; alerte dans « Journal de banque »', () => {
  const noms = { 'compta-journal': 'Journal de banque (compta)', 'compta-intermediaires': 'Comptes intermédiaires (compta)', 'compta-classement': 'Classement (compta)' };
  const surveillance = lire('.github/workflows/surveillance.yml');
  for (const [f, nom] of Object.entries(noms)) {
    const y = lire(`.github/workflows/${f}.yml`);
    assert.ok(y.includes(`\nname: ${nom}\n`), f); assert.ok(surveillance.includes(nom), nom);
    assert.doesNotMatch(y, /date \+%Y/, f);
    assert.match(y, /run: node compta\/preuves\/annees\.mjs --an="\$AN" --date="\$DATE"(?: --entite="\$ENTITE")? >> "\$GITHUB_OUTPUT"/, f);
    const etapes = y.split(/\n {6}- /).filter((/** @type {string} */ e) => /--an="\$AN"/.test(e));
    for (const e of etapes) if (!/annees\.mjs/.test(e)) assert.match(e, /AN: \$\{\{ steps\.annee\.outputs\.an \}\}/, f);
    assert.ok(etapes.length >= 2, f);
    assert.doesNotMatch(y, /run:[^\n]*\$\{\{/, `${f} : aucune entrée collée dans la commande`);
  }
  const j = lire('.github/workflows/compta-journal.yml');
  assert.match(j, /if: always\(\)(?: && inputs\.depuis_la_base != 'oui')?(?: && inputs\.fec_seul == '')?\n(?: {8}[^\n]*\n)*? {8}run: node compta\/preuves\/annees\.mjs --limite --date="\$DATE"/);
  for (const f of ['intermediaires', 'classement']) assert.match(lire(`compta/preuves/${f}.mjs`), /ecartsDeLAnnee\(/, f);
  assert.match(lire('api/_compta_base.js'), /acceptes: ecartsPourLiasse\(ECARTS_ACCEPTES, an, ANNEES_JUGEES\)/);
});
