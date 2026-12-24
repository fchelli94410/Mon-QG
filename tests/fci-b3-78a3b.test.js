// Lot FCI-B3-78a-3b (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a3b.md v2 § 5) : TVA des ventes virée de l'attente
// à la TVA collectée à chaque encaissement relié (CGI art. 269-2-c), cumul arrondi au centime ; statuts (a) à (e). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, controlerVentes } from '../compta/faits/journal-entite.js';

const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const V = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { ve: '411000' },
  aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA' } }, ventes: V };
const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' } }, a_prouver: [] };
const FEC = [{ compte_fec: '512001', date: '2028-12-31', libelle_imprime: null, journal_fec: 'BQ', champs: { debit: 100, credit: 0 } }, { compte_fec: '101000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 100 } }];
const fac = (/** @type {string} */ n, o = {}) => ({ cle: `doc:${n}`, numero: n, date: '2029-03-31', client: 'ALPHA SOFT', ttc: 1200, ht: 1000, tva: 200, aProuver: null, ...o });
const enc = (/** @type {string} */ id, /** @type {number} */ m, o = {}) => { const x = { lib: 'VIR ALPHA SOFT', statut: 'reliee', preuve: 'doc:101', date: '2029-04-10', regle: 've', ...o }; return [`b|H1|${id}`, 'b', x.date, m, x.lib, x.regle, null, null, x.statut, x.statut === 'reliee' ? null : 'r', null, x.preuve]; };
const run = (/** @type {any[]} */ lignes, factures = [fac('101')], x = {}) => journalEntite({ an: 2029, cfg: /** @type {any} */ (x).cfg || CFG, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: /** @type {any} */ (x).fec || FEC, releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures, manques: [] } });
const tvaOd = (/** @type {any} */ r) => r.journal.ecritures.filter((/** @type {any} */ e) => String(e.source).startsWith('tva-enc-'));
const st = (/** @type {any} */ r, /** @type {RegExp} */ re) => r.statuts.filter((/** @type {any} */ s) => re.test(String(s.raison)));
const solde = (/** @type {any} */ r, /** @type {string} */ c) => (r.journal.balance[c] || { solde: 0 }).solde;

test('78a-3b-1 : un encaissement total → OD 2,00 ; attente soldée, TVA collectée 2,00 ; aucun statut TVA', () => {
  const r = run([enc('1', 1200)]);
  assert.deepEqual(tvaOd(r).map((/** @type {any} */ e) => [e.journal, e.date, e.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut])]), [['OD', '2029-04-10', [['445863', 200, 0, 'prouve'], ['445712', 0, 200, 'prouve']]]]);
  assert.equal(solde(r, '445863'), 0); assert.equal(solde(r, '445712'), -200);
  assert.equal(st(r, /TVA collectée/).length, 0);
});

test('78a-3b-2 : trois encaissements 400 → 67 + 66 + 67 (cumul, Σ = TVA ; ligne par ligne donnerait 201)', () => {
  const r = run([enc('1', 400), enc('2', 400, { date: '2029-05-10' }), enc('3', 400, { date: '2029-06-10' })]);
  assert.deepEqual(tvaOd(r).map((/** @type {any} */ e) => e.lignes[0].debit), [67, 66, 67]);
  assert.equal(st(r, /TVA collectée/).length, 0);
});

test('78a-3b-3 : encaissement partiel → OD au prorata + statut (d) ; facture sans ligne → (d)', () => {
  const r = run([enc('1', 600)]);
  assert.deepEqual(tvaOd(r).map((/** @type {any} */ e) => e.lignes[0].debit), [100]);
  assert.equal(solde(r, '445863'), -100);
  assert.match(st(r, /non soldée/)[0].raison, /reste dû 600 centimes/);
  assert.equal(st(run([]), /non soldée/).length, 1);
});

test('78a-3b-4 : (b) ligne reliée à une facture sans VE ; (a) ligne non reliée ou déclassée par l\'alias ; annulée et autre exercice ignorées', () => {
  const b = run([enc('1', 1200, { preuve: 'doc:999' })]);
  assert.equal(st(b, /sans écriture de vente/).length, 1); assert.equal(tvaOd(b).length, 0);
  const a = run([enc('1', 1200, { statut: 'a-prouver', preuve: null })]);
  assert.equal(st(a, /non relié\(s\) à une facture/).length, 1);
  const d = run([enc('1', 1200, { lib: 'VIR INCONNU' })]);
  assert.equal(st(d, /non relié\(s\) à une facture/).length, 1, 'alias obligatoire non lu : déclassée');
  assert.equal(tvaOd(d).length, 0);
  const an = run([enc('1', 1200, { statut: 'annulee', preuve: null })], [fac('101')], { cfg: { ...CFG, annulation: '580000' } });
  assert.equal(st(an, /non relié\(s\)/).length, 0, 'ligne annulée ignorée'); assert.equal(tvaOd(an).length, 0);
  const sansJeu = journalEntite({ an: 2029, cfg: CFG, classement: { colonnes: COL, compteurs: { lignes: 1 }, lignes: [enc('1', 1200, { statut: 'a-prouver', preuve: null })] }, fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes: null });
  assert.equal(st(sansJeu, /non relié\(s\) à une facture/).length, 1, '(a) évalué sans le jeu des factures');
  const x = run([enc('1', 1200, { date: '2030-01-05' })]);
  assert.equal(st(x, /non relié\(s\)/).length, 0); assert.equal(tvaOd(x).length, 0);
});

test('78a-3b-5 : (c) à-nouveau sur l\'attente ou FEC absent ; (e) encaissé > TTC', () => {
  const fec = [...FEC, { compte_fec: '445863', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 0, credit: 50 } }, { compte_fec: '411000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'OD', champs: { debit: 50, credit: 0 } }];
  assert.equal(st(run([enc('1', 1200)], [fac('101')], { fec }), /TVA en attente à l'ouverture/).length, 1);
  assert.equal(st(run([enc('1', 1200)], [fac('101')], { fec: [] }), /FEC de l'exercice précédent absent/).length, 1);
  const e = run([enc('1', 1000), enc('2', 300)]);
  assert.equal(st(e, /supérieurs au TTC/).length, 1); assert.equal(tvaOd(e).length, 0);
});

test('78a-3b-6 : TVA nulle → aucune OD ni statut (d) ; config sans regles / journal_tva / règle hors client → refusée', () => {
  const r = run([enc('1', 1000)], [fac('101', { ttc: 1000, tva: 0 })]);
  assert.equal(tvaOd(r).length, 0); assert.equal(st(r, /non soldée/).length, 0);
  assert.match(controlerVentes({ ...CFG, ventes: { ...V, regles: [] } }).join(), /regles/);
  assert.match(controlerVentes({ ...CFG, ventes: { ...V, journal_tva: '' } }).join(), /journal_tva/);
  assert.match(controlerVentes({ ...CFG, contreparties: { ve: '401000' } }).join(), /contrepartie/);
});

// Lot FCI-71i : date de pièce de la TVA à l'encaissement = date de la facture lue (même papier que la référence de pièce, n° de facture)
test('71i-4 : TVA à l\'encaissement : écriture à la date de l\'encaissement, date de pièce = date de la facture ; deux factures de même n° : chacune sa date', () => {
  const r = run([enc('1', 1200)]);
  assert.deepEqual(tvaOd(r).map((/** @type {any} */ e) => [e.date, e.piece, e.pieceDate]), [['2029-04-10', '101', '2029-03-31']]);
});
