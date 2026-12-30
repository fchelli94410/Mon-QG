// Lot FCI-32-od-3 (fiche docs/lancements/LOT-FCI-32-od-3.json, avis « pro ») : OD de TVA du grand livre du cabinet lues par trimestre,
// comparées à la part lue de la TVA de l'appli, sans changer le statut d'aucune case. Test écrit avant le code.
// Données inventées (comptes du plan comptable, n° de pièce et montants inventés, en centimes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCa3, CASES, VERSION_CA3, RAISONS_CA3, estLiquidation } from '../compta/faits/ca3-entite.js';
import { ecrituresGlDe } from '../api/_compta_journal_entite.js';
import { creerFaits, stockageMemoire, cleDoc, cleFait } from '../api/_faits.js';
import { reglesDe } from '../compta/faits/banque-entite.js';

// lot FCI-32-5 : texte c (« aucune OD hors liquidation ») retiré, « lot suivant » retiré du texte b (changements_methode tva-od-cabinet-sans-regul)
const TEXTES = { nonLu: 'en attente : grand livre du cabinet non lu', regul: 'OD de TVA du cabinet du {date}, pièce {piece} : correction du cabinet hors liquidation, sans pièce lue par l\'appli qui l\'explique' };
const TVA = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 15, 'sans-regle'], source: 'inventé',
  motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', odCabinetTextes: TEXTES, pieceLiquidation: 'RTVA', comptesCabinet: ['44551', '44562', '44566', '44567', '44571', '44586', '44587'] };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (id, date, montant, famille, statut = 'reliee', preuve = null, libelle = '') => ({ id, compte: 'c', date, montant, famille, statut, preuve, libelle, regle: `r${famille}` });
const P = (id, date, montant, mm) => L(id, date, montant, 5, 'a-prouver', null, `Prlv TVA1-${mm}-3310CA3`);
const LIGNES = [P('p0', '2025-01-23', -900, '012025'), P('p1', '2025-04-25', -1700, '042025'), P('p2', '2025-07-24', -1900, '072025'), // inventé
  L('a', '2025-02-10', 12000, 12, 'reliee', 'fa'), L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('y', '2025-06-03', -2700, 15, 'a-prouver'), L('b', '2025-08-10', 6000, 12, 'reliee', 'fb')]; // inventé
const base = (o = {}) => ({ an: 2025, lignes: LIGNES, ventes: [{ cle: 'fa', ht: 10000, tva: 2000, ttc: 12000 }, { cle: 'fb', ht: 5000, tva: 1000, ttc: 6000 }], // inventé
  factures: [{ cle: 'k1', tva: 50, ht: 250, avoir: false }], societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, // inventé
  suivant: { cle: 's', lignes: [P('s1', '2026-01-22', -300, '012026')], couvertJusqu: '2026-11-30' }, ...o }); // inventé
const E = (compte, journal, date, debit, credit, piece) => ({ compte, journal, date, debit, credit, piece });
// grand livre inventé : 4 liquidations, à-nouveaux, inventaire, régularisations du T4, achats, ventes, 3 paiements
const GL = [
  E('445710', 'OD', '2025-03-31', 2000, 0, '2503-RTVA-000001'), E('445660', 'OD', '2025-03-31', 0, 300, '2503-RTVA-000001'), E('445510', 'OD', '2025-03-31', 0, 1700, '2503-RTVA-000001'), // inventé
  E('445710', 'OD', '2025-06-30', 2400, 0, '2506-RTVA-000002'), E('445660', 'OD', '2025-06-30', 0, 500, '2506-RTVA-000002'), E('445510', 'OD', '2025-06-30', 0, 1900, '2506-RTVA-000002'), // inventé
  E('445710', 'OD', '2025-09-30', 1000, 0, '2509-RTVA-000003'), E('445660', 'OD', '2025-09-30', 0, 1200, '2509-RTVA-000003'), E('445670', 'OD', '2025-09-30', 200, 0, '2509-RTVA-000003'), // inventé
  E('445710', 'OD', '2025-12-31', 100, 0, '2512-RTVA-000004'), E('445670', 'OD', '2025-12-31', 0, 200, '2512-RTVA-000004'), E('445670', 'OD', '2025-12-31', 100, 0, '2512-RTVA-000004'), // inventé
  E('445510', 'AN', '2025-01-01', 0, 900, '2412-RTVA-000009'), // inventé
  E('445860', 'DK', '2025-01-01', 40, 0, 'DK-0101'), E('445860', 'DK', '2025-12-31', 0, 30, 'DK-1231'), // inventé
  E('445660', 'OD', '2025-10-31', 25, 0, 'OD-1031'), E('445660', 'OD', '2025-12-31', 60, 0, 'OD-1231-1'), E('445863', 'OD', '2025-12-31', 0, 15, 'OD-1231-2'), E('445660', 'OD', '2025-12-31', 0, 10, 'OD-1231-3'), // inventé
  E('445660', 'AC', '2025-02-05', 50, 0, 'AC-01'), E('445870', 'VE', '2025-02-10', 0, 2000, 'VE-01'), // inventé
  E('445510', 'CA', '2025-01-23', 900, 0, 'CA-01'), E('445510', 'CA', '2025-04-25', 1700, 0, 'CA-04'), E('445510', 'CA', '2025-07-24', 1900, 0, 'CA-07') // inventé
];
const EGAUX = ['445510', '445660', '445670', '445710', '445860', '445863', '445870'];
const LU = (ecritures = GL, egaux = EGAUX) => ({ etat: 'lu', ecritures, egaux });
const Q = (r, t) => r.comparaison_cabinet.trimestres[t - 1];
// statuts de ca3-entite-4 sur la même entrée (config odCabinet), figés avant le code (lancé sur 806f1479) : cases T1..T4, totaux, contrôle
const STATUTS_V4 = { cases: Array(4).fill(['a-comparer', 'a-comparer', 'a-prouver', 'a-prouver', 'a-prouver', 'a-prouver', 'a-comparer']), totaux: ['a-comparer', 'a-prouver'], ctl: 'a-prouver' };
const statuts = (r) => ({ cases: r.trimestres.map((q) => CASES.map((c) => q.cases[c].statut)), totaux: [r.totaux.collectee.statut, r.totaux.deductible.statut], ctl: r.controle_annuel.statut });

test('OD3-1 : version 5 ; statuts de toutes les cases identiques à ca3-entite-4, grand livre lu, non lu ou en doute (test bloquant)', () => {
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  for (const cabinet of [undefined, { etat: 'non-lu' }, { etat: 'doute', raison: 'inventé' }]) assert.deepEqual(statuts(calculerCa3(base({ cabinet }))), STATUTS_V4);
  // lot FCI-32-5 (changements_methode tva-od-cabinet-sans-regul) : grand livre lu, trimestre sans OD hors liquidation ni autre manque :
  // déductible « a-comparer » (plus la raison sans cause), jamais « prouvée » ; le T2 garde son débit à prouver, le T4 son OD hors liquidation
  const lu = statuts(calculerCa3(base({ cabinet: LU() })));
  const AC = ['a-comparer', 'a-comparer', 'a-comparer', 'a-prouver', 'a-prouver', 'a-prouver', 'a-comparer'];
  assert.deepEqual(lu.cases, [AC, STATUTS_V4.cases[1], AC, STATUTS_V4.cases[3]]);
  assert.ok(lu.cases.flat().every((s) => s !== 'prouvee'));
  const v4cfg = { ...TVA, odCabinet: 'OD inventée non lue' }; delete v4cfg.odCabinetTextes; // ancienne clé seule : mêmes statuts
  assert.deepEqual(statuts(calculerCa3(base({ tvaCfg: v4cfg }))), STATUTS_V4);
});

test('OD3-2 : liquidation lue sur la seule pièce de liquidation, sommes directes, montants « lu-cabinet » jamais dans une case', () => {
  const r = calculerCa3(base({ cabinet: LU() }));
  const q1 = Q(r, 1);
  assert.equal(q1.piece, '2503-RTVA-000001');
  assert.equal(q1.nature, 'lu-cabinet');
  assert.equal(q1.collectee_cabinet, 2000); // inventé
  assert.equal(q1.deductible_cabinet, 300); // inventé
  assert.equal(q1.a_decaisser_cabinet, 1700); // inventé
  assert.equal(q1.credit_reporte_cabinet, null);
  assert.equal(Q(r, 3).credit_reporte_cabinet, 200); // inventé
  const sans = calculerCa3(base());
  for (const q of [0, 1, 2, 3]) for (const c of CASES) assert.deepEqual(r.trimestres[q].cases[c].valeur, sans.trimestres[q].cases[c].valeur, `T${q + 1} ${c}`);
  assert.deepEqual(r.totaux.collectee.valeur, sans.totaux.collectee.valeur);
});

test('OD3-3 : pièce avec imputation et nouveau crédit : imputé = Σ crédits 44567, à reporter = Σ débits 44567, jamais un solde net', () => {
  const q4 = Q(calculerCa3(base({ cabinet: LU() })), 4);
  assert.equal(q4.credit_impute_cabinet, 200); // inventé
  assert.equal(q4.credit_reporte_cabinet, 100); // inventé
  assert.equal(q4.ecarts.credit_impute.comparee_a, 'credit_reporte');
});

test('OD3-4 : OD de clôture du dernier jour et OD d\'octobre dites à part, jamais additionnées à la liquidation du T4', () => {
  const q4 = Q(calculerCa3(base({ cabinet: LU() })), 4);
  assert.equal(q4.piece, '2512-RTVA-000004');
  assert.equal(q4.deductible_cabinet, null, 'aucune ligne de déductible dans la pièce');
  assert.deepEqual(q4.regularisations.map((x) => x.piece), ['OD-1031', 'OD-1231-1', 'OD-1231-2', 'OD-1231-3']);
  assert.equal(q4.collectee_cabinet, 100); // inventé
});

test('OD3-5 : AN et DK exclus avant la recherche : le T1 a une seule liquidation ; ouverture et inventaire dits à part', () => {
  const r = calculerCa3(base({ cabinet: LU() }));
  assert.equal(Q(r, 1).statut, 'compare');
  assert.deepEqual(r.comparaison_cabinet.ouverture.map((x) => x.piece), ['2412-RTVA-000009']);
  assert.deepEqual(r.comparaison_cabinet.inventaire.map((x) => x.piece), ['DK-0101', 'DK-1231']);
});

test('OD3-6 : VE et AC libellés « non comparable à la liquidation », jamais dans les écarts ni additionnés', () => {
  const q1 = Q(calculerCa3(base({ cabinet: LU() })), 1);
  assert.equal(q1.tva_facturee_ve.valeur, 2000); // inventé
  assert.equal(q1.tva_sur_factures_ac.valeur, 50); // inventé
  assert.match(q1.tva_facturee_ve.libelle, /TVA facturée \(VE\).*date de facture.*non comparable à la liquidation/);
  assert.match(q1.tva_sur_factures_ac.libelle, /TVA sur factures \(AC\)/);
  assert.equal(q1.collectee_cabinet, 2000, 'VE non additionnée'); // inventé
  assert.ok(!Object.keys(q1.ecarts).some((k) => /ve|ac/i.test(k)));
});

test('OD3-7 : paiements CA rattachés à la liquidation payée et appariés au prélèvement de même date et montant ; janvier face aux paiements de l\'exercice précédent', () => {
  const r = calculerCa3(base({ cabinet: LU() })), c = r.comparaison_cabinet;
  assert.equal(c.paiements_apparies, 3);
  assert.equal(c.paiements_non_apparies, 0);
  const jan = c.paiements.find((x) => x.date === '2025-01-23');
  assert.equal(jan.liquidation, '2412-RTVA-000009');
  assert.equal(jan.paye, 'exercice precedent');
  assert.equal(jan.a_decaisser_nature, 'lu-cabinet, repris aux à-nouveaux');
  assert.equal(jan.preleve, 'p0');
  assert.equal(c.paiements.find((x) => x.date === '2025-04-25').paye, 'T1');
  assert.equal(c.paiements.find((x) => x.date === '2025-07-24').paye, 'T2');
  // jamais dans l'écart du trimestre de leur date
  for (const q of c.trimestres) assert.ok(!JSON.stringify(q.ecarts).includes('CA-0'));
});

test('OD3-8 : paiement tardif de montant différent du « à décaisser » = non apparié ; rejet : un seul paiement, crédit dit à part', () => {
  const tard = [...GL, E('445510', 'CA', '2025-10-20', 1234, 0, 'CA-10')]; // inventé
  let c = calculerCa3(base({ cabinet: LU(tard) })).comparaison_cabinet;
  assert.equal(c.paiements.find((x) => x.piece_paiement === 'CA-10').statut, 'non apparie');
  assert.equal(c.paiements_apparies, 3);
  const rejet = [...GL, E('445510', 'CA', '2025-04-28', 0, 1700, 'CA-04R'), E('445510', 'CA', '2025-04-30', 1700, 0, 'CA-04B')]; // inventé
  c = calculerCa3(base({ cabinet: LU(rejet) })).comparaison_cabinet;
  assert.deepEqual(c.rejets.map((x) => x.piece), ['CA-04R']);
  assert.match(c.rejets[0].raison, /remboursement ou rejet/);
  assert.equal(c.paiements.find((x) => x.piece_paiement === 'CA-04B').statut, 'non apparie', 'une liquidation a au plus un paiement');
  assert.equal(c.paiements_apparies, 3);
  // deux paiements de même date et montant : un seul prélèvement
  const double = [...GL, E('445510', 'CA', '2025-04-25', 1700, 0, 'CA-04D')]; // inventé
  c = calculerCa3(base({ cabinet: LU(double) })).comparaison_cabinet;
  assert.equal(c.paiements_apparies, 3);
  assert.equal(c.paiements_non_apparies, 1);
});

test('OD3-9 : écarts contre la part lue de l\'appli, avec le manque ; écart null « aucune ligne au cabinet », jamais contre 0', () => {
  const r = calculerCa3(base({ cabinet: LU() }));
  const e1 = Q(r, 1).ecarts.collectee;
  assert.equal(e1.mention, 'contre la part lue de l\'appli');
  assert.equal(e1.appli, r.trimestres[0].cases.collectee.valeur);
  assert.equal(e1.ecart, e1.appli - 2000);
  assert.ok(Array.isArray(e1.manque));
  const d2 = Q(r, 2).ecarts.deductible;
  assert.deepEqual(d2.manque, r.trimestres[1].cases.deductible.manque);
  assert.ok(d2.manque.length > 0, 'manque de l\'appli listé');
  const d4 = Q(r, 4).ecarts.deductible;
  assert.equal(d4.cabinet, null);
  assert.equal(d4.ecart, null);
  assert.equal(d4.raison, 'aucune ligne au cabinet');
  assert.equal(Q(r, 1).ecarts.a_decaisser.comparee_a, 'nette_due');
});

test('OD3-10 : égalité au centime : écart 0 dit, statut de la case inchangé', () => {
  const egal = GL.map((x) => (x.piece === '2503-RTVA-000001' && x.compte === '445710' ? { ...x, debit: 2000 } : x)); // inventé
  const r = calculerCa3(base({ cabinet: LU(egal) }));
  assert.equal(Q(r, 1).ecarts.collectee.ecart, 0);
  assert.equal(r.trimestres[0].cases.collectee.statut, 'a-comparer');
});

test('OD3-11 : textes a, b, c par trimestre ; total et contrôle annuel portent les textes des 4 trimestres, jamais « non lu » une fois lu', () => {
  const r = calculerCa3(base({ cabinet: LU() }));
  for (const t of [1, 2, 3]) assert.ok(!r.trimestres[t - 1].cases.deductible.raisons.some((x) => /OD de TVA|grand livre/.test(x)), `T${t} : plus de texte c (lot FCI-32-5)`);
  const d4 = r.trimestres[3].cases.deductible.raisons;
  assert.ok(d4.includes('OD de TVA du cabinet du 2025-10-31, pièce OD-1031 : correction du cabinet hors liquidation, sans pièce lue par l\'appli qui l\'explique'));
  assert.equal(d4.filter((x) => /^OD de TVA du cabinet du/.test(x)).length, 4);
  assert.ok(r.trimestres[3].cases.nette_due.raisons.some((x) => /pièce OD-1231-2/.test(x)));
  const tout = JSON.stringify([r.totaux, r.controle_annuel, r.trimestres]);
  assert.ok(!tout.includes('grand livre du cabinet non lu'));
  assert.ok(!r.totaux.deductible.raisons.some((x) => x.startsWith('T1 : ')), 'lot FCI-32-5 : T1 sans OD hors liquidation, aucune raison');
  assert.ok(r.totaux.deductible.raisons.some((x) => x.startsWith('T4 : OD de TVA du cabinet du')));
  assert.ok(r.controle_annuel.raisons.some((x) => /^T\d : /.test(x)));
  // non lu : texte a partout, jamais un texte qui dit qu'une OD a été lue
  const n = calculerCa3(base());
  for (const q of n.trimestres) assert.ok(q.cases.deductible.raisons.includes(TEXTES.nonLu));
  assert.ok(n.totaux.deductible.raisons.includes(`T1 : ${TEXTES.nonLu}`));
  assert.ok(!JSON.stringify(n).includes('OD de TVA du cabinet du'));
  assert.equal(n.comparaison_cabinet.etat, 'en-attente');
  assert.equal(n.comparaison_cabinet.raison, TEXTES.nonLu);
});

test('OD3-12 : causeOd remplacé par la comparaison quand le grand livre est lu, gardé sinon', () => {
  const r = calculerCa3(base({ cabinet: LU() }));
  assert.ok(!r.controle_annuel.causes.possibles.includes(RAISONS_CA3.causeOd));
  assert.ok(r.controle_annuel.causes.possibles.some((x) => /comparaison au grand livre du cabinet/.test(x)));
  assert.ok(calculerCa3(base()).controle_annuel.causes.possibles.includes(RAISONS_CA3.causeOd));
});

test('OD3-13 : plusieurs grands livres : en attente sans montant ; autre version : non lu', () => {
  const r = calculerCa3(base({ cabinet: { etat: 'doute', raison: '2 grands livres' } }));
  assert.equal(r.comparaison_cabinet.etat, 'en-attente');
  assert.match(r.comparaison_cabinet.raison, /plusieurs grands livres, aucun ne fait foi/);
  assert.equal(r.comparaison_cabinet.trimestres, undefined);
  assert.ok(!/\d{3,}/.test(JSON.stringify(r.comparaison_cabinet)), 'aucun montant');
});

test('OD3-14 : liquidation absente ou en double = à prouver, sans montant du cabinet', () => {
  const sansT2 = GL.filter((x) => x.piece !== '2506-RTVA-000002');
  let q = Q(calculerCa3(base({ cabinet: LU(sansT2) })), 2);
  assert.equal(q.statut, 'a-prouver');
  assert.ok(q.raisons.includes('à prouver : liquidation du cabinet non trouvée ou en double'));
  assert.equal(q.collectee_cabinet, null);
  const double = [...GL, E('445710', 'OD', '2025-06-30', 10, 0, '2506-RTVA-000099'), E('445510', 'OD', '2025-06-30', 0, 10, '2506-RTVA-000099')]; // inventé
  q = Q(calculerCa3(base({ cabinet: LU(double) })), 2);
  assert.equal(q.statut, 'a-prouver');
  assert.equal(q.deductible_cabinet, null);
  assert.ok(q.lignes.length >= 5);
});

test('OD3-15 : code de liquidation en segment exact seulement', () => {
  assert.equal(estLiquidation('OD-RTVA-0325', 'RTVA'), true);
  assert.equal(estLiquidation('2503-rtva-000001', 'RTVA'), true);
  assert.equal(estLiquidation('XRTVAX-01', 'RTVA'), false);
  assert.equal(estLiquidation('RTVAB', 'RTVA'), false);
  assert.equal(estLiquidation(null, 'RTVA'), false);
});

test('OD3-16 : ligne de liquidation non classée (arrondi hors 445) = trimestre à prouver ; compte 445 hors liste et journal non classé dits', () => {
  const arr = [...GL, E('658000', 'OD', '2025-03-31', 1, 0, '2503-RTVA-000001')]; // inventé
  let r = calculerCa3(base({ cabinet: LU(arr) }));
  assert.equal(Q(r, 1).statut, 'a-prouver');
  assert.ok(Q(r, 1).raisons.includes('ligne de liquidation non classée'));
  const hors = [...GL, E('445800', 'OD', '2025-05-10', 5, 0, 'OD-0510'), E('445660', 'BQ2', '2025-08-10', 7, 0, 'BQ-01')]; // inventé
  r = calculerCa3(base({ cabinet: LU(hors, [...EGAUX, '445800']) }));
  assert.ok(Q(r, 2).raisons.some((x) => /compte de TVA non classé : 445800/.test(x)));
  assert.ok(Q(r, 3).raisons.some((x) => /journal non classé : BQ2/.test(x)));
});

test('OD3-17 : compte de TVA absent de ecritures.egaux = « à prouver : écritures incomplètes »', () => {
  const r = calculerCa3(base({ cabinet: LU(GL, EGAUX.filter((c) => c !== '445660')) }));
  for (const t of [1, 2, 3, 4]) assert.ok(Q(r, t).raisons.includes('à prouver : écritures incomplètes (compte 445660)'), `T${t}`);
  assert.equal(Q(r, 1).statut, 'a-prouver');
});

test('OD3-18 : ecrituresGlDe : option piece et lecture sans condition ; sans option, sortie inchangée (appelants actuels)', async () => {
  const D = `doc:${'a'.repeat(64)}:gl-x`;
  const faits = { lire: async (cles) => new Map(cles.map((k) => [k, { texte_sha: 't1' }])),
    faitsDuDoc: async () => [['k', { reference: '445660', date: '2030-03-31', texte_sha: 't1', champs: { etiquette: 'ecriture', journal: 'OD', debit: 0, credit: 5, piece: 'X-RTVA-1' } }]] }; // inventé
  assert.equal(await ecrituresGlDe({}, { docs: [D] }, faits), null);
  assert.deepEqual(await ecrituresGlDe({}, { docs: [D] }, faits, { tous: true, piece: true }), [{ compte: '445660', journal: 'OD', date: '2030-03-31', debit: 0, credit: 5, piece: 'X-RTVA-1' }]); // inventé
  assert.deepEqual(await ecrituresGlDe({ banque_cabinet: {} }, { docs: [D] }, faits), [{ compte: '445660', journal: 'OD', date: '2030-03-31', debit: 0, credit: 5 }]); // inventé
});

test('OD3-19 : trois versions du lecteur, même texte_sha : chaque écriture lue une fois (faitsDuDoc filtre la version)', async () => {
  const faits = creerFaits(stockageMemoire());
  const sha = 'c'.repeat(64), TS = 'f'.repeat(64);
  const paires = [];
  for (const v of ['gl-entite-v2', 'gl-entite-v3', 'gl-entite-v4']) {
    paires.push([cleDoc(sha, v), { nom: 'gl inventé', sources: ['x'], modifie: null, pages: 1, origine: 'texte', texte_sha: TS, version_code: v }]);
    paires.push([cleFait({ type: 'gl', sha, page: 1, rang: 1, version: v }), { reference: '445660', date: '2030-03-31', texte_sha: TS, champs: { etiquette: 'ecriture', journal: 'OD', debit: 0, credit: 7, piece: 'X-RTVA-1' } }]); // inventé
  }
  await faits.ajouter(paires);
  const r = await ecrituresGlDe({}, { docs: [cleDoc(sha, 'gl-entite-v4')] }, faits, { tous: true, piece: true });
  assert.equal(r.length, 1);
});

test('OD3-20 : rangerTvaEntite : grand livre absent, en double ou d\'une autre version = en attente ; lu = comparaison rangée', async () => {
  const { rangerTvaEntite } = await import('../api/_compta_faits_tva.js');
  const { COLONNES } = await import('../compta/faits/banque-entite.js');
  const { VERSIONS } = await import('../compta/faits/pieces-entite.js');
  const enLigne = (l) => COLONNES.map((k) => (k in l ? l[k] : null));
  const classement = ['jeu:classement-fci:2025:inventé', { lignes: LIGNES.map(enLigne) }];
  const D = `doc:${'d'.repeat(64)}:${VERSIONS.gl}`;
  const essai = async (gl) => {
    const ecrits = [];
    const faits = { jeuActif: async (n) => (n === 'gl-fci' ? gl : null), ajouter: async (js) => { ecrits.push(...js); return { ecrites: js.length }; },
      lire: async (cles) => new Map(cles.map((k) => [k, { texte_sha: 't1' }])),
      faitsDuDoc: async () => GL.map((x, i) => [`k${i}`, { reference: x.compte, date: x.date, texte_sha: 't1', champs: { etiquette: 'ecriture', journal: x.journal, debit: x.debit, credit: x.credit, piece: x.piece } }]) };
    await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: base().ventes, factures: base().factures });
    return ecrits[0][1];
  };
  assert.equal((await essai(null)).comparaison_cabinet.etat, 'en-attente');
  assert.match((await essai({ cle: 'g', valeur: { version_code: VERSIONS.gl, docs: [D, `doc:${'e'.repeat(64)}:${VERSIONS.gl}`] } })).comparaison_cabinet.raison, /plusieurs grands livres/);
  assert.equal((await essai({ cle: 'g', valeur: { version_code: 'gl-entite-v1', docs: [D] } })).comparaison_cabinet.etat, 'en-attente');
  const lu = await essai({ cle: 'g', valeur: { version_code: VERSIONS.gl, docs: [D], ecritures: { egaux: EGAUX } } });
  assert.equal(lu.comparaison_cabinet.etat, 'lu');
  assert.equal(lu.comparaison_cabinet.source, 'g');
  assert.equal(lu.version_code, 'ca3-entite-10');
});

test('OD3-21 : config FCI : code de liquidation, liste des comptes et trois textes ; plus de texte brut odCabinet', () => {
  const t = reglesDe('FCI').tva;
  assert.equal(t.odCabinet, undefined);
  assert.equal(t.pieceLiquidation, 'RTVA');
  assert.ok(String(t.pieceLiquidationSource || '').length > 20);
  assert.deepEqual(t.comptesCabinet, ['44551', '44562', '44566', '44567', '44571', '44586', '44587']);
  assert.deepEqual(Object.keys(t.odCabinetTextes).sort(), ['nonLu', 'regul']); // lot FCI-32-5 : sansRegul retiré
  assert.match(t.odCabinetTextes.regul, /\{date\}.*\{piece\}.*correction du cabinet hors liquidation/);
});
