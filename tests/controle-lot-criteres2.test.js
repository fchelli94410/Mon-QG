// Lot criteres-2 (22/12/2026) : suite des critères des trois rôles jugés par la recette.
// C23 méthode comptable changée, 46 maquette d'un écran ajouté, 58 outil ajouté, et les trous notés à la relecture de criteres-1.
// Un lot commencé avant l'arrivée de docs/lancements/LOT-criteres-2.json n'est pas concerné.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceOfficielle, defautsMethode, defautsOutils, lignesUtiles, groupesCriteres } from '../scripts/controle-lot.mjs';
import { DEUX, depot } from './_depot_lot.mjs';

const MARQUE = 'docs/lancements/LOT-criteres-2.json', JOURNAL = 'config/decisions-compta.json';
const TROIS = `${DEUX}test('c', f);\n`;
/** dépôt où ce lot est déjà en ligne, avec d'autres fichiers. @param {Record<string, string>} [enLigne] */
const nouveau = (enLigne = {}) => { const r = depot({ enLigne: { [MARQUE]: '{}\n', ...enLigne } }); r.lancer(); return r; };
const paquet = (o) => `${JSON.stringify(o)}\n`;

test('source officielle : BOI-LETTRE, BOI-BAREME et BOI-ANNX seulement avec leur numéro', () => {
  for (const s of ['BOI-LETTRE', 'BOI-BAREME', 'BOI-ANNX', 'BOI-LETTRE-', 'BOI-BIC']) assert.equal(sourceOfficielle(s), false, s);
  for (const s of ['BOI-LETTRE-000242', 'BOI-BAREME-000001', 'BOI-ANNX-000119', 'BOI-BIC-BASE-20-10']) assert.equal(sourceOfficielle(s), true, s);
});

const R = { id: 'r', choix: 'amortir par composant', source: 'PCG art. 214-9', premiere_annee: 2025, verdict: 'pro', relecteur: 'agent X' };
const methode = (avant, apres, changements) => defautsMethode({ fiche: { changements_methode: changements }, enLigne: avant ? [avant] : [], lot: apres ? [apres] : [], touchees: ['r'] }).join('\n');

test('C23 : règle en vigueur changée ou retirée = raison et effet à écrire', () => {
  const dit = [{ id: 'r', raison: 'nouvelle version du règlement ANC', effet: 'chiffré dans le tableau des écarts du projet' }];
  for (const apres of [{ ...R, choix: 'amortir en bloc' }, { ...R, source: 'PCG art. 214-10' }, { ...R, premiere_annee: 2026 }, { ...R, verdict: 'à relire' }, null]) {
    assert.match(methode(R, apres), /règle « r ».*changements_methode/, JSON.stringify(apres));
    assert.match(methode(R, apres, [{ ...dit[0], effet: '' }]), /règle « r »/);
    assert.equal(methode(R, apres, dit), '');
  }
});

test('C23 : règle pas encore validée, complétée sans changer la méthode, ou nouvelle = rien à écrire', () => {
  assert.equal(methode({ ...R, verdict: 'à relire' }, { ...R, choix: 'autre choix' }), '');
  assert.equal(methode({ ...R, premiere_annee: undefined }, { ...R, passage: 'texte cité', date_texte: '2025-01-01' }), '');
  assert.equal(methode(R, { ...R, relecteur: 'agent Y', rapport: 'docs/lots/LOT-y.md', choix: 'amortir  par composant' }), '');
  assert.equal(methode(null, R), '');
});

const outils = (dep, { champ = 'dependencies', verrou = null, dit = [] } = {}) => defautsOutils({ fiche: { outils_ajoutes: dit }, fichier: 'pc/package.json', lot: { [champ]: { lib: dep } }, verrou, nouveaux: ['lib'] }).join('\n');
const VERROU = { packages: { 'node_modules/lib': { version: '1.2.3' } } };
const DIT = [{ nom: 'lib', utilite: 'lit les fichiers PDF scannés', licence: 'MIT', entretien: 'dernière version il y a un mois' }];

test('58 : outil ajouté = utilité, licence, entretien écrits et version fixée', () => {
  assert.equal(outils('^1.2.3', { verrou: VERROU, dit: DIT }), '');
  assert.equal(outils('1.2.3', { dit: DIT }), '');
  assert.match(outils('^1.2.3', { verrou: VERROU }), /« lib ».*outils_ajoutes/);
  for (const manque of ['utilite', 'licence', 'entretien']) assert.match(outils('1.2.3', { dit: [{ ...DIT[0], [manque]: '' }] }), new RegExp(manque));
  assert.match(outils('^1.2.3', { dit: DIT }), /version/);
  assert.match(outils('^1.2.3', { dit: DIT, verrou: { packages: {} } }), /version/);
  for (const v of ['*', 'latest', '', 'git+https://exemple.fr/lib.git', 'https://exemple.fr/lib.tgz', 'autre/lib']) assert.match(outils(v, { dit: DIT, verrou: VERROU }), /version/, v);
  assert.match(outils('*', { champ: 'optionalDependencies', dit: DIT }), /version/);
});

test('lignes utiles d’un fichier de contrôles : commentaires et lignes vides ne comptent pas', () => {
  assert.equal(lignesUtiles('// titre\n\nok(1);\n  /* deux\n  lignes */\n  // ok(2);\nok(3);\n'), 2);
});

// ——— branchement, sur de vrais dépôts git jetables
test('recette : écran ajouté sans maquette = refusé ; maquette d’un autre écran = refusé ; citée = accepté ; écran en ligne modifié = rien', () => {
  const r = nouveau({ 'public/vieux.html': '1\n' });
  const c = r.commit({ 'public/neuf.html': '1\n', 'public/vieux.html': '2\n', 'tests/a.test.js': TROIS });
  const e = r.finir(c);
  assert.match(e, /public\/neuf\.html.*maquettes/); assert.doesNotMatch(e, /vieux\.html/);
  assert.match(r.finir(c, { maquettes: 'autre-neuf.html : oui de Franck le 22/12/2026' }), /public\/neuf\.html/);
  assert.equal(r.finir(c, { maquettes: 'neuf.html : oui de Franck le 22/12/2026, dans le fil Scans' }), '');
});

test('recette : méthode comptable changée = refusée sans raison ; journal illisible = refus nommé', () => {
  const r = nouveau({ [JOURNAL]: paquet({ choix: [R] }) });
  const c = r.commit({ [JOURNAL]: paquet({ choix: [] }), 'tests/a.test.js': TROIS });
  const champs = { regles_comptables: 'aucune : règle retirée, plus appliquée', regles_en_attente: [{ id: 'r', raison: 'règle retirée du journal' }] };
  assert.match(r.finir(c, champs), /changements_methode/);
  assert.equal(r.finir(c, { ...champs, changements_methode: [{ id: 'r', raison: 'activité arrêtée en 2025', effet: 'aucun effet sur les années closes' }] }), '');
  const q = nouveau({ [JOURNAL]: paquet({ choix: [R] }) });
  const c2 = q.commit({ [JOURNAL]: '{"choix":[\n', 'tests/a.test.js': TROIS });
  assert.match(q.finir(c2, { regles_comptables: 'aucune : simple essai de lecture' }), /decisions-compta\.json illisible/);
});

test('recette : bibliothèque ajoutée = contrôlée ; déplacée, retirée ou montée = rien ; package.json illisible = refus', () => {
  const r = nouveau({ 'package.json': paquet({ dependencies: { a: '^1.0.0', b: '^1.0.0', d: '^1.0.0' } }) });
  let c = r.commit({ 'package.json': paquet({ dependencies: { a: '^2.0.0' }, devDependencies: { b: '^1.0.0' } }), 'tests/a.test.js': TROIS });
  assert.equal(r.finir(c), '');
  c = r.commit({ 'robots/package.json': paquet({ dependencies: { lib: '1.2.3' } }) });
  assert.match(r.finir(c), /robots\/package\.json.*« lib »/);
  assert.equal(r.finir(c, { outils_ajoutes: DIT }), '');
  c = r.commit({ 'robots/package.json': '{"dependencies":\n' });
  assert.match(r.finir(c, { outils_ajoutes: DIT }), /robots\/package\.json illisible/);
});

test('recette : contrôle enlevé dans un tests/*.mjs sans « test( » = refusé sans raison ; commentaires retirés = rien', () => {
  const r = nouveau({ 'tests/verif.mjs': '// titre\n\nok(1);\nok(2);\n' });
  let c = r.commit({ 'tests/verif.mjs': 'ok(1);\nok(2);\n', 'tests/a.test.js': TROIS });
  assert.equal(r.finir(c), '');
  c = r.commit({ 'tests/verif.mjs': 'ok(1);\n' });
  assert.match(r.finir(c), /tests\/verif\.mjs.*tests_retires/);
  assert.equal(r.finir(c, { tests_retires: 'verif.mjs : contrôle 2 repris dans a.test.js' }), '');
});

test('recette : fichier de contrôles retiré de « npm test » = refusé sans raison', () => {
  const r = nouveau({ 'tests/verif.mjs': 'ok(1);\n', 'package.json': paquet({ scripts: { test: 'node --test tests/*.test.js && node tests/verif.mjs' } }) });
  const c = r.commit({ 'package.json': paquet({ scripts: { test: 'node --test tests/*.test.js' } }), 'tests/a.test.js': TROIS });
  assert.match(r.finir(c), /tests\/verif\.mjs.*npm test.*tests_retires/);
  assert.equal(r.finir(c, { tests_retires: 'verif.mjs : repris en entier dans a.test.js' }), '');
});

test('recette : tests/*.mjs, écran et bibliothèque changés sur main par un autre fil et reçus par fusion = pas comptés', () => {
  const r = nouveau({ 'tests/verif.mjs': 'ok(1);\nok(2);\n' });
  const mien = r.commit({ 'api/a.js': '2\n', 'tests/b.test.js': "test('x', f);\n" });
  const base = r.g('rev-parse', 'origin/main');
  r.g('checkout', '-q', '-b', 'autre', 'origin/main');
  const main = r.commit({ 'tests/verif.mjs': 'ok(1);\n', 'public/x.html': '1\n', 'package.json': paquet({ dependencies: { z: '*' } }) });
  r.g('checkout', '-q', 'main'); r.g('merge', '-q', '--no-edit', 'autre');
  r.g('update-ref', 'refs/remotes/origin/main', main);
  assert.equal(r.finir(mien, { base }), '');
});

test('recette : fusion à plus de 2 parents = refusée même relue ; auteur ou relecteur « à remplir » = refusé', () => {
  const r = nouveau();
  r.commit({ 'api/a.js': '2\n', 'tests/a.test.js': TROIS });
  for (const b of ['b1', 'b2']) { r.g('checkout', '-q', '-b', b, 'origin/main'); r.commit({ [`docs/${b}.md`]: 'x\n' }); }
  r.g('checkout', '-q', 'main'); r.g('merge', '-q', '--no-edit', 'b1', 'b2');
  assert.match(r.finir(r.g('rev-parse', 'HEAD')), /plus de 2 parents/);
  const q = nouveau();
  const c = q.commit({ 'api/a.js': '2\n', 'tests/a.test.js': TROIS });
  assert.match(q.finir(c, { relecteur: 'À REMPLIR' }), /relecteur/);
  assert.match(q.finir(c, { auteur: 'A remplir : nom du fil' }), /auteur/);
});

test('recette : lot commencé après criteres-1 mais avant criteres-2 = aucun contrôle nouveau, les anciens restent', () => {
  const r = depot(); r.lancer();
  const c = r.commit({ 'public/neuf.html': '1\n', 'robots/package.json': paquet({ dependencies: { lib: '*' } }), 'tests/a.test.js': TROIS });
  assert.equal(r.finir(c), '');
  const c2 = r.commit({ 'compta/faits/journal.js': '2\n' });
  assert.match(r.finir(c2), /regles_comptables/);
});

test('affichage : les 5 critères « bientôt » sont contrôlés, leurs limites sont dites', () => {
  const brut = readFileSync(new URL('../docs/lancements/CRITERES.json', import.meta.url), 'utf8'), l = JSON.parse(brut).criteres;
  const de = (id) => l.find((c) => c.id === id);
  for (const id of ['C23', '46', '58']) { assert.equal(de(id).controle, 'recette', id); assert.ok(de(id).limite, id); }
  for (const id of ['60', '71']) assert.equal(de(id).controle, 'tests', id);
  assert.equal(groupesCriteres(brut).some((g) => /pas encore codés/.test(g)), false, 'groupe vide pas affiché');
});
