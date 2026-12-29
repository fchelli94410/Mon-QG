// Lot entite-achat-paye-1 (29/12/2026, fiche docs/lancements/LOT-entite-achat-paye-1.json, relue « pro ») : une écriture AC « prouve »
// l'est seulement si son paiement est relié en banque au centime (ligne de banque « reliee », preuve exacte « num pièce », débit égal au
// crédit fournisseur). Sinon elle passe « à prouver » avec une raison faite de faits lus et le papier à fournir. Montants inchangés.
// Règle 2 de Franck (CLAUDE.md, 28/12/2026). Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, achatsPayes, RAISON_AC_NON_RELIEE, RAISON_SOLDE_CREDITEUR } from '../compta/faits/journal-entite.js';
import { journalDe, construireJournal } from '../compta/faits/journal.js';

const BASE = 'facture lue, paiement non relié en banque dans l\'exercice';
const PAP_FAC = (/** @type {string} */ p) => `relevé de banque du paiement de la facture ${p}, ou preuve du paiement par un tiers`;
const PAP_AVOIR = (/** @type {string} */ p) => `relevé du remboursement de l'avoir ${p}, ou pièce de son imputation`;
const clone = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

test('AP-0 : raisons = constantes exportées, texte de la fiche', () => {
  assert.equal(RAISON_AC_NON_RELIEE, BASE);
  assert.equal(RAISON_SOLDE_CREDITEUR, '; solde fournisseur créditeur au 31/12');
});

// ---- fonction seule, sur un journal fait à la main (données inventées) ----
const F = '401000';
/** @param {any[]} lignes */
const ac = (num, piece, lignes, plus = {}) => ({ journal: 'AC', num, date: '2029-05-03', piece, pieceDate: '2029-05-03', source: `fac-${piece}`, origine: 'od', lib: 'Facture de l\'exercice', lignes, ...plus });
const L = (compte, debit, credit, statut = 'prouve', plus = {}) => ({ compte, aux: compte === F ? 'FX' : null, debit, credit, statut, raison: statut === 'prouve' ? null : 'déjà dit', ...plus });
const bq = (source, m, statut, preuve, compte = F) => ({ journal: 'BQ1', num: `BQ1-${source}`, date: '2029-06-11', piece: source, source, origine: 'banque',
  lignes: [{ compte: '512000', aux: null, debit: 0, credit: m, statut: 'prouve', raison: null }, { compte, aux: 'FX', debit: m, credit: 0, statut, raison: statut === 'reliee' ? null : 'r', preuve }] });
const jr = (/** @type {any[]} */ ecritures, aux = {}) => ({ ecritures, balance: Object.fromEntries(ecritures.flatMap((x) => x.lignes.map((/** @type {any} */ y) => [y.compte, { statut: 'prouve', a_prouver: 0 }]))), auxiliaires: aux, controles: {} });

test('AP-1 : paiement relié (preuve exacte, débit égal au centime) → AC « prouve » inchangée', () => {
  const j = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)]), bq('b1', 3417, 'reliee', 'AC-000001 P7')]); // inventé
  const avant = clone(j);
  achatsPayes(j, [], F);
  assert.deepEqual(j.ecritures, avant.ecritures);
});

test('AP-2 : aucun paiement relié → écriture et jambes « à prouver », raison de base, papier nommé, pieceDate gardée', () => {
  const j = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)])]); // inventé
  achatsPayes(j, [], F);
  const x = j.ecritures[0];
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && y.raison === BASE));
  assert.equal(x.statut, 'a-prouver'); assert.equal(x.raison, BASE);
  assert.deepEqual(x.pieceManque, { cas: 'paiement-non-relie', papier: PAP_FAC('P7') });
  assert.equal(x.pieceDate, '2029-05-03');
  assert.equal(j.balance['401000'].statut, 'a-prouver', 'balance recomptée');
  assert.equal(j.controles.a_prouver.length, 2);
});

test('AP-3 : solde lu de l\'auxiliaire créditeur → raison complétée ; débiteur, nul ou absent → raison de base seule', () => {
  const faire = (/** @type {any} */ aux) => { const j = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)])], aux); achatsPayes(j, [], F); return j.ecritures[0].raison; }; // inventé
  assert.equal(faire({ [F]: { FX: { debit: 0, credit: 3417, solde: -3417 } } }), `${BASE} ${RAISON_SOLDE_CREDITEUR}`);
  assert.equal(faire({ [F]: { FX: { debit: 3417, credit: 3417, solde: 0 } } }), BASE);
  assert.equal(faire({ [F]: { FX: { debit: 3417, credit: 0, solde: 3417 } } }), BASE);
  assert.equal(faire({}), BASE);
  assert.equal(faire({ [F]: {} }), BASE);
  // solde lu tel quel, jamais recalculé : débit et crédit contredisent le solde, seul le solde compte
  assert.equal(faire({ [F]: { FX: { debit: 9, credit: 0, solde: -1 } } }), `${BASE} ${RAISON_SOLDE_CREDITEUR}`);
});

test('AP-4 (piège) : ligne reliée de preuve voisine, d\'un autre compte ou de montant différent → non retenue', () => {
  for (const b of [bq('b1', 3417, 'reliee', 'AC-000002 P7'), bq('b1', 3417, 'reliee', 'AC-000001 P7 '), bq('b1', 3417, 'reliee', 'AC-000001 P71'), bq('b1', 3416, 'reliee', 'AC-000001 P7'), // inventé
    bq('b1', 3417, 'a-prouver', 'AC-000001 P7'), bq('b1', 3417, 'reliee', 'AC-000001 P7', '401100')]) { // inventé
    const j = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)]), b]); // inventé
    achatsPayes(j, [], F);
    assert.equal(j.ecritures[0].statut, 'a-prouver', JSON.stringify(b.lignes[1]));
  }
});

test('AP-5 (MOYEN b) : deux jambes au crédit du fournisseur → une ligne reliée pour CHAQUE jambe', () => {
  const deux = () => [ac('AC-000001', 'P7', [L('622600', 5000, 0), L(F, 0, 2111), L(F, 0, 2889)])]; // inventé
  const une = jr([...deux(), bq('b1', 2111, 'reliee', 'AC-000001 P7')]); achatsPayes(une, [], F); // inventé
  assert.equal(une.ecritures[0].statut, 'a-prouver');
  const toutes = jr([...deux(), bq('b1', 2111, 'reliee', 'AC-000001 P7'), bq('b2', 2889, 'reliee', 'AC-000001 P7')]); achatsPayes(toutes, [], F); // inventé
  assert.ok(toutes.ecritures[0].lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
  assert.equal(toutes.ecritures[0].statut, undefined);
  // deux jambes du même montant, une seule ligne reliée : elle ne sert pas deux fois
  const egales = jr([ac('AC-000001', 'P7', [L('622600', 4222, 0), L(F, 0, 2111), L(F, 0, 2111)]), bq('b1', 2111, 'reliee', 'AC-000001 P7')]); // inventé
  achatsPayes(egales, [], F);
  assert.equal(egales.ecritures[0].statut, 'a-prouver');
  const egales2 = jr([ac('AC-000001', 'P7', [L('622600', 4222, 0), L(F, 0, 2111), L(F, 0, 2111)]), bq('b1', 2111, 'reliee', 'AC-000001 P7'), bq('b2', 2111, 'reliee', 'AC-000001 P7')]); // inventé
  achatsPayes(egales2, [], F);
  assert.equal(egales2.ecritures[0].lignes[2].statut, 'prouve');
});

test('AP-6 (MOYEN c) : avoir (fournisseur au débit) → toujours « à prouver », raison EXACTE de la fiche, papier de l\'avoir', () => {
  const j = jr([ac('AC-000001', 'AV3', [L(F, 1234, 0), L('622600', 0, 1234)]), bq('b1', 1234, 'reliee', 'AC-000001 AV3')], { [F]: { FX: { debit: 1234, credit: 0, solde: 1234 } } }); // inventé
  achatsPayes(j, [], F);
  const x = j.ecritures[0];
  assert.equal(x.statut, 'a-prouver');
  assert.equal(x.raison, 'facture lue, paiement non relié en banque dans l\'exercice');
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.raison === 'facture lue, paiement non relié en banque dans l\'exercice'));
  assert.deepEqual(x.pieceManque, { cas: 'paiement-non-relie', papier: PAP_AVOIR('AV3') });
});

test('AP-7 (MOYEN a) : config sans od.fnp (compte fournisseur absent) → toute écriture AC « prouve » passe « à prouver »', () => {
  const j = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)]), bq('b1', 3417, 'reliee', 'AC-000001 P7')]); // inventé
  achatsPayes(j, [], undefined);
  assert.equal(j.ecritures[0].statut, 'a-prouver');
  assert.ok(j.ecritures[0].lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && y.raison === BASE));
  assert.equal(j.ecritures[0].pieceManque.cas, 'paiement-non-relie');
  const k = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0), L(F, 0, 3417)])]); // inventé
  achatsPayes(k, [], null);
  assert.equal(k.ecritures[0].statut, 'a-prouver');
  // journalEntite avec une config sans od.fnp : construit sans erreur
  const sans = { ...CFG, od: { ...CFG.od } }; delete sans.od.fnp;
  assert.doesNotThrow(() => journalEntite(args({ facs: [] , cfg: sans })));
});

test('AP-8 (piège) : AC déjà « à prouver », OD, banque → rien ne change, raison d\'origine jamais écrasée', () => {
  const j = jr([ac('AC-000001', 'fnp-tva-1', [L('445660', 500, 0, 'a-prouver'), L(F, 0, 500, 'a-prouver')]), // inventé
    { ...ac('OD-000001', 'P9', [L('622600', 966, 0), L('408100', 0, 966)]), journal: 'OD', source: 'fnp-P9' }, bq('b1', 3417, 'a-prouver', null)]); // inventé
  const avant = clone(j);
  achatsPayes(j, [], F);
  assert.deepEqual(j.ecritures, avant.ecritures);
  // AC à jambes mêlées : la jambe déjà « à prouver » garde sa raison
  const m = jr([ac('AC-000001', 'P7', [L('622600', 3417, 0, 'a-prouver'), L(F, 0, 3417)])]); // inventé
  achatsPayes(m, [], F);
  assert.equal(m.ecritures[0].lignes[0].raison, 'déjà dit');
  assert.equal(m.ecritures[0].lignes[1].raison, BASE);
});

test('AP-9 : statut lié « 408 <cle> » (source 408-<cle>) mis « à prouver » avec la même raison ; payé → inchangé', () => {
  const x408 = (/** @type {any[]} */ plus) => jr([{ ...ac('AC-000001', 'F1-2028', [L('408100', 800, 0), L('622600', 2074, 0), L(F, 0, 2874)]), source: '408-FX|2028' }, ...plus]); // inventé
  const st = () => [{ quoi: '408 FX|2028', statut: 'prouve', raison: null, cas: '2' }, { quoi: '408 FX|2029', statut: 'prouve', raison: null, cas: '1' }];
  const s1 = st(), j = x408([]);
  achatsPayes(j, s1, F);
  assert.deepEqual([s1[0].statut, s1[0].raison], ['a-prouver', BASE]);
  assert.deepEqual([s1[1].statut, s1[1].raison], ['prouve', null], 'autre clé : inchangé');
  const s2 = st(), k = x408([bq('b1', 2874, 'reliee', 'AC-000001 F1-2028')]); // inventé
  achatsPayes(k, s2, F);
  assert.deepEqual(s2, st());
});

test('AP-10 : montants, dates, comptes, nombre d\'écritures, balance et auxiliaires identiques sur un journal complet', () => {
  const cfg = { comptes: { c: '512000' }, journaux: { c: { code: 'BQ1' } }, contreparties: { r: F }, attente: '471000', ouverture: { code: 'AN' }, virement_interne: '580000' };
  const j = construireJournal({ an: 2029, cfg, lignes: [{ id: 'b1', compte: 'c', date: '2029-06-11', montant: -1709, regle: 'r', aux: 'FX', raison: 'r' }], // inventé
    ouvertures: [{ compte: '512000', debit: 9000, credit: 0 }, { compte: '101300', debit: 0, credit: 9000 }], // inventé
    od: [{ journal: 'AC', date: '2029-05-03', piece: 'P7', pieceDate: '2029-05-03', source: 'fac-P7', statut: 'prouve', lignes: [{ compte: '622600', debit: 3417, credit: 0 }, { compte: F, aux: 'FX', debit: 0, credit: 3417, lettrage: 'P7' }] }] }); // inventé
  const vue = (/** @type {any} */ x) => ({ e: x.ecritures.map((/** @type {any} */ e) => [e.num, e.date, e.journal, e.piece, e.pieceDate, e.lignes.map((/** @type {any} */ y) => [y.compte, y.aux, y.debit, y.credit, y.lettrage || null])]),
    b: Object.fromEntries(Object.entries(x.balance).map(([c, b]) => [c, [/** @type {any} */ (b).debit, /** @type {any} */ (b).credit, /** @type {any} */ (b).solde]])), a: x.auxiliaires,
    t: [x.controles.total_debit, x.controles.total_credit, x.controles.equilibre] });
  const avant = vue(j);
  achatsPayes(j, [], F);
  assert.equal(j.ecritures.find((/** @type {any} */ e) => e.source === 'fac-P7').statut, 'a-prouver');
  assert.deepEqual(vue(j), avant);
  assert.equal(j.ecritures.find((/** @type {any} */ e) => e.source === 'fac-P7').raison, `${BASE} ${RAISON_SOLDE_CREDITEUR}`, 'solde lu FX = 1709 − 3417 < 0');
});

// ---- par journalEntite (config de l'entité, données inventées) ----
const CFG = { ...journalDe('CHELSY'), arretes: false };
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const lc = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, libelle = 'Virement Web Capex Facture') => [id, 'chelsy-ca-courant', date, montant, libelle, 'chelsy-fournisseurs', null, null, 'a-prouver', 'r', null];
const fecL = (compte, date, debit, credit, aux = null, lib = 'x') => ({ compte_fec: compte, date, libelle_imprime: lib, journal_fec: 'AN', champs: { debit, credit, aux_num: aux, aux_lib: null } });
const FEC1 = [fecL('512000', '2028-01-01', 100000, 0), fecL('401', '2028-11-08', 0, 1200, 'FCAPEX'), fecL('408100', '2028-12-31', 0, 800, null, 'FNP CAPEX BILAN'), fecL('101300', '2028-01-01', 0, 98000)]; // inventé
const FAC_N = { numero: '00000731', date: '2029-05-03', taux: '20,00', ht: 2848, ttc: 3417, lignes: [{ libelle: 'Forfait', ht: 2848, cloture: null }] }; // inventé
const FAC_408 = { numero: '00000733', date: '2029-03-14', taux: '20,00', ht: 2395, ttc: 2874, lignes: [{ libelle: 'Bilan', ht: 2395, cloture: '2028-12-31' }] }; // inventé
/** @param {{ facs: any[], banque?: any[], cfg?: any }} o */
function args({ facs, banque = [], cfg = CFG }) {
  const lignes = [lc('a4', '2029-04-05', -1200), ...banque]; // inventé
  return { an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: FEC1, releves: null, suivants: [], fiches: [], dat: null, gl: null, fac: { factures: facs, a_prouver: [] } };
}
const acDe = (/** @type {any} */ r, /** @type {string} */ s) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === s);
const bqDe = (/** @type {any} */ r, /** @type {string} */ s) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === s).lignes[1];

/** Le contrôle bloquant (règle 8 de Franck) : aucune écriture AC « prouve » sans sa ligne de banque « reliee » de preuve exacte et de montant égal. */
function acSansPaiement(/** @type {any} */ j, /** @type {string} */ fournisseur) {
  const fautes = [];
  for (const x of j.ecritures.filter((/** @type {any} */ e) => e.journal === 'AC' && e.lignes.some((/** @type {any} */ y) => y.statut === 'prouve'))) {
    const pris = new Set();
    const jambes = x.lignes.filter((/** @type {any} */ y) => y.compte === fournisseur && y.credit > 0);
    if (!jambes.length) { fautes.push(x.num); continue; }
    for (const y of jambes) {
      const b = j.ecritures.find((/** @type {any} */ e) => e.origine === 'banque' && !pris.has(e) && e.lignes.some((/** @type {any} */ z) => z.statut === 'reliee' && z.preuve === `${x.num} ${x.piece}` && z.compte === fournisseur && z.debit === y.credit));
      if (!b) { fautes.push(x.num); break; }
      pris.add(b);
    }
  }
  return fautes;
}

test('AP-11 (cas réel 2) : facture de l\'exercice payée en une fois au centime → ligne reliée, AC « prouve »', () => {
  const r = journalEntite(args({ facs: [FAC_N], banque: [lc('b1', '2029-06-11', -3417)] })); // inventé
  const x = acDe(r, 'fac-00000731');
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
  assert.equal(bqDe(r, 'b1').statut, 'reliee'); assert.equal(bqDe(r, 'b1').preuve, `${x.num} ${x.piece}`);
  assert.equal(bqDe(r, 'a4').statut, 'reliee', 'à-nouveau payé : la ligne reste reliée à l\'à-nouveau');
});

test('AP-12 (cas réel 1) : AC « Factures soldant le 408 » payée en une fois → AC et statut « 408 » restent « prouve »', () => {
  const r = journalEntite(args({ facs: [FAC_408], banque: [lc('b1', '2029-06-11', -2874)] })); // inventé
  const x = acDe(r, '408-FCAPEX|2028');
  assert.ok(x && x.lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
  assert.equal(r.statuts.find((/** @type {any} */ s) => s.quoi === '408 FCAPEX|2028').statut, 'prouve');
  assert.equal(bqDe(r, 'b1').statut, 'reliee');
});

test('AP-13 (piège) : paiement en deux fois → AC « à prouver », lignes de banque « à prouver » avec leur raison, aucune somme', () => {
  const r = journalEntite(args({ facs: [FAC_N], banque: [lc('b1', '2029-06-11', -1709), lc('b2', '2029-07-02', -1708)] })); // inventé
  const x = acDe(r, 'fac-00000731');
  assert.equal(x.statut, 'a-prouver'); assert.equal(x.raison, BASE, 'solde lu FCAPEX nul : pas de complément');
  assert.deepEqual(x.pieceManque, { cas: 'paiement-non-relie', papier: PAP_FAC('00000731') });
  for (const b of ['b1', 'b2']) { assert.equal(bqDe(r, b).statut, 'a-prouver'); assert.equal(bqDe(r, b).raison, 'r'); }
});

test('AP-14 (piège) : facture payée l\'année suivante, ou par un tiers (aucune ligne de l\'entité) → « à prouver », solde créditeur lu dit', () => {
  const r = journalEntite(args({ facs: [FAC_N] }));
  const x = acDe(r, 'fac-00000731');
  assert.equal(r.journal.auxiliaires['401000'].FCAPEX.solde < 0, true);
  assert.equal(x.raison, `${BASE} ${RAISON_SOLDE_CREDITEUR}`);
  assert.equal(x.pieceManque.papier, PAP_FAC('00000731'));
  assert.equal(x.lignes.find((/** @type {any} */ y) => y.compte === '401000').credit, 3417, 'montant inchangé'); // inventé
});

test('AP-15 (piège) : paiement antérieur à la facture, chèque sans nom, double débit → « à prouver »', () => {
  const avant = journalEntite(args({ facs: [FAC_N], banque: [lc('b1', '2029-04-20', -3417)] })); // inventé
  assert.equal(acDe(avant, 'fac-00000731').statut, 'a-prouver'); assert.equal(bqDe(avant, 'b1').statut, 'a-prouver');
  const cheque = journalEntite(args({ facs: [FAC_N], banque: [lc('b1', '2029-06-11', -3417, 'Cheque 4471')] })); // inventé
  assert.equal(acDe(cheque, 'fac-00000731').statut, 'a-prouver');
  const double = journalEntite(args({ facs: [FAC_408], banque: [lc('b1', '2029-06-11', -2874), lc('b2', '2029-06-12', -2874)] })); // inventé
  assert.equal(acDe(double, '408-FCAPEX|2028').statut, 'a-prouver');
  const s = double.statuts.find((/** @type {any} */ y) => y.quoi === '408 FCAPEX|2028');
  assert.deepEqual([s.statut, s.raison], ['a-prouver', BASE]);
});

test('AP-16 (piège) : config sans option reglements → décision appelée quand même, AC « à prouver », construit sans erreur', () => {
  const sans = { ...CFG }; delete sans.reglements;
  const r = journalEntite(args({ facs: [FAC_N], banque: [lc('b1', '2029-06-11', -3417)], cfg: sans })); // inventé
  assert.equal(acDe(r, 'fac-00000731').statut, 'a-prouver');
  assert.equal(acDe(r, 'fac-00000731').pieceManque.cas, 'paiement-non-relie');
});

test('AP-17 (piège) : OD « Facture non parvenue » au 31/12 (journal OD) → inchangée', () => {
  const r = journalEntite(args({ facs: [{ ...FAC_N, numero: '00000735', date: '2030-02-07', lignes: [{ libelle: 'Bilan', ht: 2848, cloture: '2029-12-31' }] }] })); // inventé
  const x = acDe(r, 'fnp-00000735-2029');
  assert.ok(x && x.journal === 'OD' && x.lignes.every((/** @type {any} */ y) => y.statut === 'prouve'));
});

test('AP-18 BLOQUANT (règle 8) : sur un journal construit, aucune écriture AC « prouve » sans sa ligne de banque « reliee » exacte', () => {
  const cas = [{ facs: [FAC_N], banque: [lc('b1', '2029-06-11', -3417)] }, { facs: [FAC_N] }, { facs: [FAC_N], banque: [lc('b1', '2029-06-11', -1709), lc('b2', '2029-07-02', -1708)] }, // inventé
    { facs: [FAC_N], banque: [lc('b1', '2029-04-20', -3417)] }, { facs: [FAC_408], banque: [lc('b1', '2029-06-11', -2874)] }, { facs: [FAC_408] }, // inventé
    { facs: [FAC_408], banque: [lc('b1', '2029-06-11', -2874), lc('b2', '2029-06-12', -2874)] }, { facs: [FAC_N, FAC_408], banque: [lc('b1', '2029-06-11', -3417)] }, // inventé
    { facs: [FAC_N], banque: [lc('b1', '2029-06-11', -3417)], cfg: (() => { const c = { ...CFG }; delete c.reglements; return c; })() }]; // inventé
  let prouvees = 0;
  for (const c of cas) {
    const j = journalEntite(args(c)).journal;
    assert.deepEqual(acSansPaiement(j, '401000'), [], JSON.stringify(c.banque || []));
    prouvees += j.ecritures.filter((/** @type {any} */ e) => e.journal === 'AC' && e.lignes.every((/** @type {any} */ y) => y.statut === 'prouve')).length;
  }
  assert.equal(prouvees, 3, 'les AC payées restent prouvées (le contrôle ne passe pas en mettant tout « à prouver »)');
});
