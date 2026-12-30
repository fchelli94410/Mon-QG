// Lot FCI-32-1 (plan /mnt/project-files/refaire-zero/fci/plan-32-1.md v1 relu « pro ») : cases de TVA par trimestre (base HT,
// collectée, déductible, crédit reporté, nette due, crédit à reporter) recalculées depuis le jeu classement, sans paiement (32-2).
// Test écrit avant le code. Montants inventés, en centimes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCa3, trimestres, RAISONS_CA3, VERSION_CA3 } from '../compta/faits/ca3-entite.js';
import { reglesDe } from '../compta/faits/banque-entite.js';

const TVA = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 15, 'sans-regle'], source: 'inventé' };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (id, date, montant, famille, statut = 'reliee', preuve = null) => ({ id, compte: 'c', date, montant, famille, statut, preuve, regle: famille === null ? null : `r${famille}` });
const V = [{ cle: 'fa', ht: 10000, tva: 2000, ttc: 12000 }, { cle: 'fb', ht: 5000, tva: 1000, ttc: 6000 }]; // inventé
const F = [{ cle: 'k1', tva: 50, ht: 250, avoir: false }, { cle: 'k2', tva: 10, ht: 50, avoir: true }]; // inventé
const base = (o = {}) => ({ an: 2025, lignes: [], ventes: V, factures: F, societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, ...o });
const T = (r, t) => r.trimestres[t - 1].cases;

test('FCI32-1-1 : 4 trimestres civils, 7 cases chacun (lot 32-2 : paiement), version', () => {
  assert.deepEqual(trimestres(2025).map((x) => [x.du, x.au]), [['2025-01-01', '2025-03-31'], ['2025-04-01', '2025-06-30'], ['2025-07-01', '2025-09-30'], ['2025-10-01', '2025-12-31']]);
  const r = calculerCa3(base());
  assert.equal(r.version, VERSION_CA3);
  assert.equal(r.trimestres.length, 4);
  for (const q of r.trimestres) assert.deepEqual(Object.keys(q.cases).sort(), ['base_ht', 'collectee', 'credit_a_reporter', 'credit_reporte', 'deductible', 'nette_due', 'paiement'].sort());
});

test('FCI32-1-2 : encaissement total dans T = collectée et base HT ; plafond « à comparer » sans périodicité sourcée', () => {
  const r = calculerCa3(base({ lignes: [L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 3).collectee.valeur, 2000);
  assert.equal(T(r, 3).base_ht.valeur, 10000);
  assert.equal(T(r, 3).collectee.statut, 'a-comparer');
  assert.ok(T(r, 3).collectee.raisons.includes(RAISONS_CA3.periodicite));
  assert.equal(T(r, 1).collectee.valeur, 0);
  assert.equal(r.periodicite.statut, 'a-prouver');
});

test('FCI32-1-3 : périodicité trimestrielle sourcée = « prouvée » possible', () => {
  const soc = { ...SOC, tva: { periodiciteLue: { 2025: { valeur: 'trimestrielle', source: 'inventé' } } } };
  const r = calculerCa3(base({ societe: soc, creditInitial: { valeur: 0, statut: 'prouvee', raisons: [], preuves: [] }, lignes: [L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 3).collectee.statut, 'a-comparer', 'lot 32-1a : option pour les débits non lue');
  assert.ok(T(r, 3).collectee.raisons.includes(RAISONS_CA3.option));
  assert.equal(T(r, 3).base_ht.statut, 'a-comparer');
  assert.equal(T(r, 3).nette_due.statut, 'a-comparer', 'arrondi non sourcé : jamais prouvée');
  // lot FCI-32-6, relecture 2 du 28/12/2026 (GRAVE 2) : déductible au plus « a-comparer » (CA3 introuvable), même périodicité sourcée
  assert.equal(T(calculerCa3(base({ societe: soc, lignes: [L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1')] })), 1).deductible.statut, 'a-comparer', 'déductible : jamais « prouvée » sans CA3'); // inventé
});

test('FCI32-1-4 : encaissement partiel ou sur deux trimestres = à prouver', () => {
  let r = calculerCa3(base({ lignes: [L('a', '2025-07-10', 6000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 3).collectee.statut, 'a-prouver');
  assert.equal(T(r, 3).collectee.valeur, 0, 'lot FCI-32-4 : part lue, facture partielle non comptée');
  assert.ok(T(r, 3).collectee.raisons.some((x) => x.startsWith(RAISONS_CA3.partiel)));
  r = calculerCa3(base({ lignes: [L('a', '2025-06-20', 6000, 12, 'reliee', 'fa'), L('b', '2025-07-02', 6000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 2).collectee.statut, 'a-prouver');
  assert.equal(T(r, 3).collectee.statut, 'a-prouver');
});

test('FCI32-1-5 : famille 12 non reliée, crédit famille 10 ou sans règle dans T = collectée à prouver (pas de zéro par absence)', () => {
  for (const l of [L('x', '2025-05-28', 9000, 12, 'a-prouver'), L('x', '2025-05-28', 9000, 10, 'a-prouver'), L('x', '2025-05-28', 9000, null, 'a-prouver')]) { // inventé
    const r = calculerCa3(base({ lignes: [L('a', '2025-06-20', 12000, 12, 'reliee', 'fa'), l] })); // inventé
    assert.equal(T(r, 2).collectee.statut, 'a-prouver', `famille ${l.famille}`);
    assert.equal(T(r, 2).base_ht.valeur, 10000, 'lot FCI-32-4 : part lue gardée');
    assert.equal(T(r, 3).collectee.statut, 'a-comparer');
  }
});

test('FCI32-1-6 : compte hors suivi actif dans T, ou relevés incomplets = tout T à prouver', () => {
  const hs = [{ id: 'banque-x', debut: null, fin: '2025-04-17', raison: 'inventé', source: 'inventé' }];
  let r = calculerCa3(base({ horsSuivi: hs }));
  for (const t of [1, 2]) for (const c of ['collectee', 'deductible']) assert.equal(T(r, t)[c].statut, 'a-prouver');
  assert.ok(T(r, 1).collectee.raisons.some((x) => x.includes('banque-x')));
  assert.equal(T(r, 3).collectee.statut, 'a-comparer');
  r = calculerCa3(base({ relevesComplet: false }));
  for (const t of [1, 2, 3, 4]) assert.equal(T(r, t).collectee.statut, 'a-prouver');
});

test('FCI32-1-7 : déductible = TVA imprimée des frais bancaires reliés, avoir en négatif ; famille 2 non reliée, 7, sans règle bloquent', () => {
  let r = calculerCa3(base({ lignes: [L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('e', '2025-02-10', 60, 2, 'reliee', 'k2 doc1')] })); // inventé
  assert.equal(T(r, 1).deductible.valeur, 40);
  assert.equal(T(r, 1).deductible.statut, 'a-comparer');
  for (const l of [L('x', '2025-02-05', -300, 2, 'a-prouver'), L('x', '2025-02-05', 300, 2, 'a-prouver'), L('x', '2025-02-05', -300, 7, 'a-prouver'), L('x', '2025-02-05', -300, null, 'a-prouver'), L('x', '2025-02-05', -300, 11, 'a-prouver')]) { // inventé
    r = calculerCa3(base({ lignes: [l] }));
    assert.equal(T(r, 1).deductible.statut, 'a-prouver', `famille ${l.famille} ${l.montant}`);
    assert.equal(T(r, 1).deductible.valeur, 0, 'lot FCI-32-4 : part lue');
  }
  r = calculerCa3(base({ lignes: [L('x', '2025-02-05', -300, 5, 'a-prouver'), L('y', '2025-02-05', -300, 9, 'annulee')] })); // inventé
  assert.equal(T(r, 1).deductible.statut, 'a-comparer', 'famille sans TVA (impôts) ou annulée : sans effet');
});

test('FCI32-1-8 : nette due et crédit ; crédit reporté T1 à prouver, propagé au statut « à comparer » ensuite', () => {
  const r = calculerCa3(base({ lignes: [L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 1).credit_reporte.statut, 'a-prouver');
  assert.equal(T(r, 1).nette_due.statut, 'a-prouver');
  assert.equal(T(r, 2).credit_reporte.statut, 'a-prouver', 'T1 à prouver : propagé');
  const soc = { ...SOC };
  const r2 = calculerCa3(base({ societe: soc, creditInitial: { valeur: 0, statut: 'a-comparer', raisons: ['inventé'] }, lignes: [L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r2, 1).credit_a_reporter.valeur, 50);
  assert.equal(T(r2, 1).nette_due.valeur, 0);
  assert.equal(T(r2, 2).credit_reporte.valeur, 50);
  assert.equal(T(r2, 2).credit_reporte.statut, 'a-comparer');
  assert.equal(T(r2, 3).credit_reporte.valeur, 50);
  assert.equal(T(r2, 3).nette_due.valeur, 1950);
  assert.equal(T(r2, 3).nette_due.statut, 'a-comparer');
  assert.equal(T(r2, 4).credit_reporte.valeur, 0);
});

test('FCI32-1-9 : exigibilité absente ou « debits » = collectée à prouver ; exercice tenu par Mon QG refusé', () => {
  for (const ex of [undefined, 'debits']) {
    const r = calculerCa3(base({ societe: { ...SOC, ventes: { exigibilite: ex } }, lignes: [L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
    assert.equal(T(r, 3).collectee.statut, 'a-prouver');
    assert.equal(T(r, 3).deductible.statut, 'a-comparer');
  }
  const r = calculerCa3(base({ an: 2026 }));
  assert.ok(r.erreur && /premierExercice|tenu/.test(r.erreur));
});

test('FCI32-1-9 bis : société aux débits avec sa source, ou aux encaissements sans source : TVA collectée à prouver, sans montant', () => {
  for (const [ventes, raison] of [[{ exigibilite: 'debits', exigibiliteSource: 'inventé' }, RAISONS_CA3.debits], [{ exigibilite: 'encaissements' }, RAISONS_CA3.exigibilite]]) {
    const r = calculerCa3(base({ societe: { ...SOC, ventes }, lignes: [L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
    assert.deepEqual([T(r, 3).collectee.valeur, T(r, 3).collectee.statut], [2000, 'a-prouver'], 'lot FCI-32-4 : part lue');
    assert.ok(T(r, 3).collectee.raisons.includes(raison));
  }
});

test('FCI32-1-10 : totaux annuels, « déposée » écrite, comparaison liasse absente', () => {
  const r = calculerCa3(base({ deposee: 'introuvable (inventé)', lignes: [L('a', '2025-07-10', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(r.totaux.collectee.valeur, 2000);
  assert.equal(r.totaux.collectee.statut, 'a-comparer');
  assert.ok(/liasse non lue/.test(r.totaux.collectee.comparaison));
  for (const q of r.trimestres) assert.equal(q.deposee, 'introuvable (inventé)');
  const r2 = calculerCa3(base({ horsSuivi: [{ id: 'b', debut: null, fin: '2025-01-20', raison: 'inventé', source: 'inventé' }] }));
  assert.equal(r2.totaux.collectee.statut, 'a-prouver');
  assert.equal(r2.totaux.collectee.valeur, 0, 'lot FCI-32-4 : part lue');
});

test('FCI32-1-11 : config FCI : familles TVA, compte BRED hors suivi daté, sans numéro ni montant', () => {
  const c = reglesDe('FCI');
  assert.deepEqual(c.tva.collectee, [12]);
  assert.deepEqual(c.tva.deductible, [2, 15]); // lot FCI-32-achats-2 : famille 15 reliée aux factures d'achat
  assert.ok(typeof c.tva.source === 'string' && /CGI/.test(c.tva.source));
  const b = c.comptesHorsSuivi.find((x) => x.id === 'fci-bred');
  assert.ok(b && /^\d{4}-\d\d-\d\d$/.test(b.fin) && /clôture non prouvée/.test(b.raison));
  assert.ok(!/\d{5,}|\d+,\d\d/.test([c.tva.source, c.tva.deposees['2025'], b.raison, b.source].join(' ')), 'aucun n° ni montant');
  assert.ok(typeof c.tva.deposees['2025'] === 'string');
});

test('FCI32-1-12 : jeu « tva-fci » écrit une fois depuis le classement (faits injectés), statuts comptés par trimestre', async () => {
  const { rangerTvaEntite, nomJeuTva } = await import('../api/_compta_faits_tva.js');
  const { COLONNES } = await import('../compta/faits/banque-entite.js');
  const ecrits = [];
  const faits = { jeuActif: async (/** @type {string} */ n) => (ecrits.length ? { cle: ecrits[0][0] } : null), ajouter: async (/** @type {any[]} */ js) => { ecrits.push(...js); return { ecrites: js.length }; } };
  const l = { id: 'a', compte: 'fci-ca-courant', date: '2025-07-10', montant: 12000, libelle: 'x', regle: 'fci-ventes', type: null, famille: 12, statut: 'reliee', raison: null, en_face: null, preuve: 'fa' }; // inventé
  const classement = /** @type {[string, any]} */ (['classement-fci:2025:k', { lignes: [COLONNES.map((c) => /** @type {any} */ (l)[c])] }]);
  const r = await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: V, factures: F });
  assert.equal(r.ok, true);
  assert.equal(nomJeuTva('FCI'), 'tva-fci');
  assert.equal(ecrits.length, 2);
  assert.equal(ecrits[0][1].classement, 'classement-fci:2025:k');
  assert.equal(ecrits[0][1].trimestres[2].cases.collectee.valeur, 2000);
  assert.ok(/déposée introuvable/.test(ecrits[0][1].trimestres[0].deposee));
  assert.equal(r.parTrimestre.T1['a-prouver'], 7, 'T1 : compte BRED non couvert');
  const r2 = await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: V, factures: F });
  assert.equal(r2.ecrites, 0, 'même contenu : rien réécrit');
  assert.equal(r.debitsNonAttribues, 0);
  const r3 = await rangerTvaEntite(2026, 'FCI', { faits, classement, ventes: V, factures: F });
  assert.equal(r3.ok, true);
  assert.ok(/tenu par Mon QG/.test(r3.sansObjet));
});

test('FCI32-1-13 (relecture 1) : zéro sans preuve jamais « prouvée » ; ligne bloquante reliée bloque quand même ; premierExercice absent = erreur', () => {
  const soc = { ...SOC, tva: { periodiciteLue: { 2025: { valeur: 'trimestrielle', source: 'inventé' } } } };
  const r = calculerCa3(base({ societe: soc, creditInitial: { valeur: 0, statut: 'prouvee', raisons: [], preuves: [] } }));
  for (const c of ['collectee', 'deductible', 'base_ht']) {
    assert.equal(T(r, 2)[c].valeur, 0);
    assert.equal(T(r, 2)[c].statut, 'a-comparer', c);
    assert.ok(T(r, 2)[c].raisons.includes(RAISONS_CA3.vide));
  }
  assert.equal(r.totaux.collectee.statut, 'a-comparer');
  for (const l of [L('x', '2025-05-05', -300, 6, 'reliee'), L('x', '2025-05-05', -300, 15, 'reliee'), L('x', '2025-05-05', -300, 10, 'reliee')]) { // inventé
    assert.equal(T(calculerCa3(base({ lignes: [l] })), 2).deductible.statut, 'a-prouver', `famille ${l.famille} reliée`);
  }
  assert.equal(T(calculerCa3(base({ lignes: [L('x', '2025-05-05', 300, 11, 'reliee')] })), 2).collectee.statut, 'a-prouver'); // inventé
  assert.ok(calculerCa3(base({ societe: { ...SOC, fec: {} } })).erreur);
});

// Lot FCI-32-2 (plan /mnt/project-files/refaire-zero/fci/plan-32-2.md v2 relu « pro ») : 7e case « paiement », débits 3310CA3 non
// attribués, OD du cabinet non lues. Tests écrits avant le code.
const MOTIF = 'TVA1-(\\d\\d)(\\d{4})-3310CA3';
const TVA2 = { ...TVA, motifPaiement: MOTIF };
const P = (id, date, montant, ref, statut = 'a-prouver') => ({ ...L(id, date, montant, 5, statut), libelle: `${date.slice(8)}.${date.slice(5, 7)} Prlv B2B Dgfip | ${ref}++X` });
const TRIM = { ...SOC, tva: { periodiciteLue: { 2025: { valeur: 'trimestrielle', source: 'inventé' } } } };
const CI = { valeur: 0, statut: 'prouvee', raisons: [], preuves: [] };

test('FCI32-2-1 (lot FCI-32-4) : 7 cases ; sans périodicité lue, périodicité reconstituée ; janvier = exercice précédent ; remboursement soustrait', () => {
  const r = calculerCa3(base({ tvaCfg: TVA2, lignes: [P('p1', '2025-01-13', -51100, 'TVA1-012025-3310CA3'), P('p2', '2025-04-14', -33300, 'TVA1-042025-3310CA3'), P('p3', '2025-04-15', 33300, 'TVA1-042025-3310CA3'), { ...P('p4', '2025-05-02', -100, 'TVA1-042025-3310CA3'), statut: 'annulee' }] })); // inventé
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  assert.equal(r.periodicite.statut, 'a-comparer');
  for (const q of r.trimestres) assert.ok('paiement' in q.cases);
  assert.equal(T(r, 1).paiement.valeur, 0);
  assert.deepEqual(T(r, 1).paiement.preuves, ['p2', 'p3']);
  assert.equal(T(r, 1).paiement.statut, 'a-prouver');
  assert.ok(T(r, 1).paiement.raisons.includes(RAISONS_CA3.plusieurs));
  assert.deepEqual(r.paiements_exercice_precedent.map((d) => [d.id, d.reference, d.montant]), [['p1', 'TVA1-012025-3310CA3', -51100]]); // inventé
  assert.deepEqual(r.debits_3310ca3_non_attribues, []);
  assert.equal(r.compteurs['a-prouver'] + r.compteurs['a-comparer'] + r.compteurs.prouvee, 28);
});

test('FCI32-2-2 (lot FCI-32-4) : périodicité lue : T1 = dépôt du mois 04 ; montant lu en banque, écart à la nette due écrit ; absent = 0 ; plusieurs ; T4 sans exercice suivant', () => {
  const ded = L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), enc = L('a', '2025-02-10', 12000, 12, 'reliee', 'fa'); // inventé
  let r = calculerCa3(base({ societe: TRIM, tvaCfg: TVA2, creditInitial: CI, lignes: [ded, enc, P('p', '2025-04-14', -1950, 'TVA1-042025-3310CA3')] })); // inventé
  assert.equal(T(r, 1).nette_due.valeur, 1950);
  assert.equal(T(r, 1).paiement.valeur, 1950, 'montant payé positif');
  assert.equal(T(r, 1).paiement.statut, 'a-comparer');
  assert.ok(T(r, 1).paiement.raisons.includes(RAISONS_CA3.ca3NonLue));
  assert.deepEqual(T(r, 1).paiement.preuves, ['p']);
  assert.equal(r.trimestres[0].ecart_paiement, 0);
  assert.equal(r.debits_3310ca3_non_attribues.length, 0);
  r = calculerCa3(base({ societe: TRIM, tvaCfg: TVA2, creditInitial: CI, lignes: [ded, enc, P('p', '2025-04-14', -2000, 'TVA1-042025-3310CA3')] })); // inventé
  assert.equal(T(r, 1).paiement.statut, 'a-comparer');
  assert.equal(T(r, 1).paiement.valeur, 2000);
  assert.equal(r.trimestres[0].ecart_paiement, 50);
  r = calculerCa3(base({ societe: TRIM, tvaCfg: TVA2, creditInitial: CI, lignes: [ded, enc] }));
  assert.ok(T(r, 1).paiement.raisons.includes(RAISONS_CA3.aucunPrelevement));
  assert.equal(T(r, 1).paiement.valeur, 0);
  r = calculerCa3(base({ societe: TRIM, tvaCfg: TVA2, creditInitial: CI, lignes: [ded, enc, P('p', '2025-04-14', -1950, 'TVA1-042025-3310CA3'), P('q', '2025-04-16', -1950, 'TVA1-042025-3310CA3')] })); // inventé
  assert.ok(T(r, 1).paiement.raisons.includes(RAISONS_CA3.plusieurs));
  assert.deepEqual(T(r, 1).paiement.preuves, ['p', 'q']);
  assert.ok(T(r, 4).paiement.raisons.includes(RAISONS_CA3.suivantAbsent));
  assert.equal(T(r, 4).paiement.statut, 'a-prouver');
});

test('FCI32-2-3 : OD du cabinet non lues = déductible à prouver (valeur null), raison sur la déductible, le total et la nette due', () => {
  const od = { ...TVA2, odCabinet: 'OD inventée non lue' };
  const r = calculerCa3(base({ societe: TRIM, tvaCfg: od, creditInitial: CI, lignes: [L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1')] })); // inventé
  assert.equal(T(r, 1).deductible.statut, 'a-prouver');
  assert.equal(T(r, 1).deductible.valeur, 50, 'lot FCI-32-4 : part lue');
  assert.ok(T(r, 1).deductible.raisons.includes('OD inventée non lue'));
  assert.ok(T(r, 1).nette_due.raisons.includes('OD inventée non lue'));
  assert.ok(r.totaux.deductible.raisons.includes('T1 : OD inventée non lue'), 'lot FCI-32-od-3 : texte du trimestre préfixé sur le total');
  assert.equal(T(r, 1).collectee.statut, 'a-comparer', 'collectée non concernée');
});

test('FCI32-2-4 : config FCI : motif de paiement sans chiffre réel, OD du cabinet notées', () => {
  const c = reglesDe('FCI');
  assert.ok(new RegExp(c.tva.motifPaiement).test('TVA1-042025-3310CA3'));
  assert.ok(!/\d{5,}/.test(c.tva.motifPaiement));
  assert.ok(/grand livre du cabinet non lu/.test(c.tva.odCabinetTextes.nonLu)); // lot FCI-32-od-3 : texte brut odCabinet remplacé par trois textes (test OD3-21)
});

test('FCI32-2-5 (relecture 1) : avec OD non lues, le débit rattaché reste dans les preuves ; paiement jamais « prouvée » (CA3 non lue)', () => {
  const cfg = { ...TVA2, odCabinet: 'OD inventée', arrondi: { regle: 'inventée', source: 'inventé' } };
  const r = calculerCa3(base({ societe: TRIM, tvaCfg: cfg, creditInitial: CI, lignes: [P('p', '2025-04-14', -100, 'TVA1-042025-3310CA3')] })); // inventé
  assert.equal(T(r, 1).paiement.statut, 'a-comparer', 'lot FCI-32-4 : montant lu en banque, CA3 introuvable');
  assert.deepEqual(T(r, 1).paiement.preuves, ['p']);
  const r2 = calculerCa3(base({ societe: TRIM, tvaCfg: { ...TVA2, arrondi: { regle: 'inventée', source: 'inventé' } }, creditInitial: CI, lignes: [L('a', '2025-02-10', 12000, 12, 'reliee', 'fa'), P('p', '2025-04-14', -2000, 'TVA1-042025-3310CA3')] })); // inventé
  assert.equal(T(r2, 1).paiement.valeur, 2000);
  assert.equal(T(r2, 1).paiement.statut, 'a-comparer');
});
