// Lot FCI-B3-AFF (22/12/2026) : affectation du résultat de N-1 de l'entité FCI = PV des décisions de l'associé unique (modèle
// « decisions » du lecteur du lot C2-AFF2), même règle d'écriture que CHELSY. Réglages seuls (aucun code) : ce test les bloque.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { reglagesPiece } from '../api/_compta_faits_entite.js';

const J = JSON.parse(fs.readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
const F = JSON.parse(fs.readFileSync(new URL('../config/fci.json', import.meta.url), 'utf8'));

test('aff-1 : PV de l\'entité FCI lu au modèle « decisions », dossier juridique, SIREN de la config de l\'entité', () => {
  const g = reglagesPiece('FCI', 2029, 'jur');
  assert.ok(g, 'réglage jur absent');
  assert.equal(g.jur.modele_pv, 'decisions');
  assert.equal(g.jur.siren_entite, String(F.siren));
  assert.match(g.dossier, /\/211 - Juridique$/);
  assert.equal(g.motif.test('2030-01-15 - PV décisions associé unique approbation comptes 2029 - utilisateur.pdf'), true);
  assert.equal(g.motif.test('2030-01-15 - PV AG approbation comptes 2029 - utilisateur.pdf'), false);
});

test('aff-2 : signature du PV vue à l\'image (empreinte, date, source)', () => {
  const s = J.pieces.FCI.jur.signes_pv;
  assert.ok(Array.isArray(s) && s.length >= 1);
  for (const x of s) { assert.match(x.sha256, /^[0-9a-f]{64}$/); assert.match(x.date_vue, /^\d{4}-\d\d-\d\d$/); assert.ok(String(x.source).length > 20); }
});

test('aff-3 : écriture d\'affectation FCI = mêmes comptes que la règle commune (120/129, 110/119, autres réserves 106800)', () => {
  const a = J.entites.FCI.od.affectation, c = J.entites.CHELSY.od.affectation;
  for (const k of ['benefice', 'perte']) assert.equal(a[k], c[k]);
  assert.deepEqual(a.report, c.report);
  assert.deepEqual(a.comptes, [{ libelle: '^autres? reserves?$', compte: '106800' }]);
  assert.ok(/1211-10/.test(a._source));
});

// Lot FCI-B3-AFF2 : pièce d'affectation du cabinet (rubrique od.affectation.rubrique) = comparaison avec l'écriture de l'appli
import { journalEntite } from '../compta/faits/journal-entite.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const AFF = { benefice: '120000', perte: '129000', report: { crediteur: '110000', debiteur: '119000' }, comptes: [{ libelle: '^autres? reserves?$', compte: '106800' }], rubrique: 'aff' };
const PVA = { date_ag: '2030-06-10', clos: 2029, sens: 'benefice', resultat: 150000, affectations: [{ libelle: 'autres reserves', montant: 150000 }], doc: 'doc:x', fait: 'fait:x' }; // inventé
const FEC = [
  { compte_fec: '120000', date: '2029-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 0, credit: 150000 } }, // inventé
  { compte_fec: '512000', date: '2029-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 150000, credit: 0 } } // inventé
];
const pc = (d = 150000, rub = ['aff']) => ({ journal: 'OD', piece: 'RAF', date: '2030-06-10', rubriques: rub, statut: 'a-prouver', raisons: ['pièce non lue (inventée)'],
  lignes: [{ compte: '120000', debit: d, credit: 0 }, { compte: '106800', debit: 0, credit: d }] });
const run = (/** @type {any} */ p, aff = AFF, pva = PVA, autres = /** @type {any[]} */ ([])) => journalEntite({ an: 2030, cfg: { comptes: {}, attente: '471000', ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { affectation: aff, inventaire: { journal: 'OD' } } },
  classement: null, fec: FEC, releves: null, suivants: [], fiches: [], gl: null, jur: { pv_affectation: pva, a_prouver: [] }, inventaire: { version_code: VERSION_INVENTAIRE, pieces: [p, ...autres] } });
const st = (/** @type {any} */ r) => r.statuts.filter((/** @type {any} */ x) => /pièce d'inventaire OD RAF/.test(x.quoi));

test('aff2-0 : deux pièces du cabinet identiques à l\'écriture de l\'appli → la 2e reste à prouver (doublon)', () => {
  const s = st(run(pc(), AFF, PVA, [{ ...pc(), piece: 'RAF2' }]));
  assert.equal(s.length, 1); assert.match(s[0].quoi, /RAF2/); assert.match(s[0].raison, /en double/);
});

test('aff2-1 : pièce du cabinet = écriture de l\'appli prouvée → aucun statut à prouver ; aucune écriture du cabinet reprise', () => {
  const r = run(pc());
  assert.equal(st(r).length, 0);
  assert.equal(r.statuts.find((/** @type {any} */ x) => x.quoi === 'affectation du résultat de N-1').statut, 'prouve');
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ x) => /INV-OD-RAF/.test(x.piece)));
});

test('aff2-2 : montant du cabinet différent → à prouver (écriture du cabinet ≠ appli)', () => {
  const s = st(run(pc(150001)));
  assert.equal(s.length, 1); assert.match(s[0].raison, /≠ écriture de l'appli/); assert.deepEqual(s[0].comptes, ['120000', '106800']);
});

test('aff2-3 : affectation de l\'appli non prouvée → pièce à prouver avec la raison de l\'appli', () => {
  const s = st(run(pc(), AFF, { ...PVA, clos: 2028 }));
  assert.equal(s.length, 1); assert.match(s[0].raison, /non prouvée : PV d'un autre exercice/);
});

test('aff2-4 : sans réglage rubrique, ou pièce de plusieurs rubriques → traitement d\'inventaire inchangé', () => {
  const { rubrique, ...sans } = AFF;
  assert.equal(st(run(pc(), sans)).length, 1);
  assert.equal(st(run(pc(150000, ['aff', 'autre']))).length, 1);
});

test('aff2-5 : réglage FCI : rubrique d\'affectation = rubrique de l\'inventaire de l\'entité', () => {
  const C = JSON.parse(fs.readFileSync(new URL('../config/classement-entites.json', import.meta.url), 'utf8'));
  const ids = JSON.stringify(C).match(/"id":\s*"affectation"/g) || [];
  assert.equal(J.entites.FCI.od.affectation.rubrique, 'affectation'); assert.ok(ids.length >= 1);
});

// Lot FCI-B3-34-1 : plaquette de l'exercice de FCI réglée (juge à comparer) : le robot calcule la liasse de l'appli (action 34)
test('34-1 : réglage liasse FCI = plaquette de l\'exercice dans le dossier des bilans', () => {
  const g = reglagesPiece('FCI', 2029, 'liasse');
  assert.ok(g); assert.match(g.dossier, /\/217 - Bilans et impôts$/);
  assert.equal(g.motif.test('2029 - Bilan - utilisateur.pdf'), true);
  assert.equal(g.motif.test('2028 - Bilan - utilisateur.pdf'), false);
});
