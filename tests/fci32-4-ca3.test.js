// Lot FCI-32-4 (fiche docs/lancements/LOT-FCI-32-4.json, nouveau critère de l'étape 32 du 27/12/2026) : chaque case a une valeur
// (part lue) et un statut, périodicité reconstituée d'après les prélèvements « 3310CA3 », paiements rattachés par le mois du motif,
// dernier trimestre lu dans le classement de l'exercice suivant, contrôle annuel au centime. Test écrit avant le code.
// Montants inventés, en centimes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCa3, RAISONS_CA3, VERSION_CA3, CASES } from '../compta/faits/ca3-entite.js';

const TVA = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 15, 'sans-regle'], source: 'inventé',
  motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3' };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (id, date, montant, famille, statut = 'reliee', preuve = null, libelle = '') => ({ id, compte: 'c', date, montant, famille, statut, preuve, libelle, regle: famille === null ? null : `r${famille}` });
const P = (id, date, montant, mmaaaa, famille = 5) => L(id, date, montant, famille, 'a-prouver', null, `Prlv B2B Dgfip TVA1-${mmaaaa}-3310CA3`); // inventé
const V = [{ cle: 'fa', ht: 10000, tva: 2000, ttc: 12000 }, { cle: 'fb', ht: 5000, tva: 1000, ttc: 6000 }]; // inventé
const F = [{ cle: 'k1', tva: 50, ht: 250, avoir: false }]; // inventé
const SUIV = (lignes = [], couvertJusqu = '2026-11-30') => ({ cle: 'jeu:classement-provisoire-x:2026:inventé', lignes, couvertJusqu });
const base = (o = {}) => ({ an: 2025, lignes: [], ventes: V, factures: F, societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, suivant: SUIV(), ...o });
const T = (r, t) => r.trimestres[t - 1].cases;
// prélèvements des trimestres 1 à 3 de l'exercice + prélèvement de janvier (exercice précédent)
const PREL = [P('p0', '2025-01-23', -9000, '012025'), P('p1', '2025-04-25', -400, '042025'), P('p2', '2025-07-24', -1900, '072025')]; // inventé

test('FCI32-4-1 : version 3, les 28 cases ont toujours une valeur (jamais vide) quand le motif est en config', () => {
  const r = calculerCa3(base({ lignes: [...PREL, L('x', '2025-05-28', 9000, 12, 'a-prouver'), L('y', '2025-06-03', -2700, 15, 'a-prouver')] })); // inventé
  assert.equal(r.version, VERSION_CA3);
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  for (const q of r.trimestres) for (const c of CASES) assert.equal(typeof q.cases[c].valeur, 'number', `T${q.t} ${c}`);
});

test('FCI32-4-2 : périodicité reconstituée d\'après les prélèvements (janvier, avril, juillet, octobre) = « a-comparer », jamais prouvée', () => {
  const r = calculerCa3(base({ lignes: PREL }));
  assert.equal(r.periodicite.valeur, 'trimestrielle');
  assert.equal(r.periodicite.statut, 'a-comparer');
  assert.equal(r.periodicite.raison, RAISONS_CA3.reconstituee);
  const r2 = calculerCa3(base({ lignes: [...PREL, P('pz', '2025-09-20', -100, '092025')] })); // inventé
  assert.equal(r2.periodicite.statut, 'a-prouver');
  for (const t of [1, 2, 3]) assert.equal(T(r2, t).paiement.statut, 'a-prouver');
  assert.equal(r2.controle_annuel.statut, 'a-prouver');
  assert.ok(r2.debits_3310ca3_non_attribues.length >= 3);
});

test('FCI32-4-3 : paiement d\'un trimestre = prélèvement du mois qui suit, « a-comparer », clé en preuve ; janvier de l\'exercice écarté', () => {
  const r = calculerCa3(base({ lignes: PREL }));
  assert.equal(T(r, 1).paiement.valeur, 400);
  assert.equal(T(r, 1).paiement.statut, 'a-comparer');
  assert.ok(T(r, 1).paiement.raisons.includes(RAISONS_CA3.ca3NonLue));
  assert.deepEqual(T(r, 1).paiement.preuves, ['p1']);
  assert.equal(T(r, 2).paiement.valeur, 1900);
  assert.deepEqual(r.paiements_exercice_precedent.map((d) => d.id), ['p0']);
  assert.ok(!r.debits_3310ca3_non_attribues.some((d) => d.id === 'p0'));
});

test('FCI32-4-4 : trimestre sans prélèvement au mois de dépôt = 0 « a-comparer », jamais prouvé', () => {
  const r = calculerCa3(base({ lignes: PREL }));
  assert.equal(T(r, 3).paiement.valeur, 0);
  assert.equal(T(r, 3).paiement.statut, 'a-comparer');
  assert.ok(T(r, 3).paiement.raisons.includes(RAISONS_CA3.aucunPrelevement));
});

test('FCI32-4-5 : dernier trimestre lu dans le classement de l\'exercice suivant ; avril suivant jamais rattaché ; non couvert = à prouver', () => {
  let r = calculerCa3(base({ lignes: PREL, suivant: SUIV([P('s1', '2026-01-22', -300, '012026'), P('s2', '2026-04-22', -500, '042026')]) })); // inventé
  assert.equal(T(r, 4).paiement.valeur, 300);
  assert.deepEqual(T(r, 4).paiement.preuves, ['s1']);
  r = calculerCa3(base({ lignes: PREL, suivant: SUIV([P('s2', '2026-04-22', -500, '042026')]) })); // inventé
  assert.equal(T(r, 4).paiement.valeur, 0);
  assert.equal(T(r, 4).paiement.statut, 'a-comparer');
  r = calculerCa3(base({ lignes: PREL, suivant: null }));
  assert.equal(T(r, 4).paiement.statut, 'a-prouver');
  assert.ok(T(r, 4).paiement.raisons.includes(RAISONS_CA3.suivantAbsent));
  assert.equal(r.controle_annuel.statut, 'a-prouver');
  r = calculerCa3(base({ lignes: PREL, suivant: SUIV([], '2026-01-15') })); // inventé
  assert.equal(T(r, 4).paiement.statut, 'a-prouver');
  assert.ok(T(r, 4).paiement.raisons.includes(RAISONS_CA3.moisNonCouvert));
  r = calculerCa3(base({ lignes: PREL, suivant: SUIV([P('s1', '2026-02-10', -300, '012026')], '2026-01-31') })); // inventé : débité après le mois du motif
  assert.equal(T(r, 4).paiement.statut, 'a-prouver');
  assert.equal(r.paiement_suivant_cle, 'jeu:classement-provisoire-x:2026:inventé');
});

test('FCI32-4-6 : collectée = part lue + « manque » ligne par ligne ; déductible idem', () => {
  const r = calculerCa3(base({ lignes: [L('a', '2025-06-20', 12000, 12, 'reliee', 'fa'), L('x', '2025-05-28', 9000, 12, 'a-prouver'), L('d', '2025-06-02', -300, 2, 'reliee', 'k1 doc'), L('y', '2025-06-03', -2700, 15, 'a-prouver')] })); // inventé
  const c = T(r, 2);
  assert.equal(c.collectee.valeur, 2000);
  assert.equal(c.base_ht.valeur, 10000);
  assert.equal(c.collectee.statut, 'a-prouver');
  assert.deepEqual(c.collectee.manque.map((m) => [m.id, m.date, m.montant]), [['x', '2025-05-28', 9000]]);
  assert.equal(c.deductible.valeur, 50);
  assert.equal(c.deductible.statut, 'a-prouver');
  assert.deepEqual(c.deductible.manque.map((m) => [m.id, m.montant]), [['y', -2700]]);
});

test('FCI32-4-7 : facture encaissée en partie = pas comptée, sa ligne dans « manque » (raison partiel)', () => {
  const r = calculerCa3(base({ lignes: [L('a', '2025-07-10', 6000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 3).collectee.valeur, 0);
  assert.equal(T(r, 3).collectee.statut, 'a-prouver');
  assert.deepEqual(T(r, 3).collectee.manque.map((m) => [m.id, m.raison]), [['a', RAISONS_CA3.partiel]]);
});

test('FCI32-4-8 : cases calculées sur des parts lues = valeur + « a-prouver » ; crédit reporté et crédit à reporter enchaînés', () => {
  const r = calculerCa3(base({ lignes: [L('a', '2025-07-10', 6000, 12, 'reliee', 'fb'), L('d', '2025-07-12', -300, 2, 'reliee', 'k1 doc'), L('y', '2025-07-20', -9000, 15, 'a-prouver')] })); // inventé
  assert.equal(T(r, 1).credit_reporte.valeur, 0);
  assert.equal(T(r, 1).credit_reporte.statut, 'a-prouver');
  assert.ok(T(r, 1).credit_reporte.raisons.includes(RAISONS_CA3.partLue));
  assert.equal(T(r, 3).nette_due.valeur, 950);
  assert.equal(T(r, 3).nette_due.statut, 'a-prouver');
  assert.ok(T(r, 3).nette_due.raisons.includes(RAISONS_CA3.calculPartiel));
  assert.equal(T(r, 3).credit_a_reporter.valeur, 0);
  const r2 = calculerCa3(base({ lignes: [L('d', '2025-07-12', -300, 2, 'reliee', 'k1 doc')] })); // inventé : crédit
  assert.equal(T(r2, 3).credit_a_reporter.valeur, 50);
  assert.equal(T(r2, 4).credit_reporte.valeur, 50);
  assert.equal(T(r2, 3).nette_due.valeur, 0);
});

test('FCI32-4-9 : compte hors suivi actif au mois de dépôt = paiement à prouver ; période du trimestre = cases à prouver, valeur gardée', () => {
  const hs = [{ id: 'banque-x', debut: null, fin: '2025-04-17', raison: 'inventé', source: 'inventé' }];
  const r = calculerCa3(base({ horsSuivi: hs, lignes: [...PREL, L('a', '2025-02-20', 12000, 12, 'reliee', 'fa')] })); // inventé
  assert.equal(T(r, 1).paiement.statut, 'a-prouver');
  assert.ok(T(r, 1).paiement.raisons.some((x) => x.includes('banque-x')));
  assert.equal(T(r, 1).collectee.valeur, 2000);
  assert.equal(T(r, 1).collectee.statut, 'a-prouver');
  assert.equal(T(r, 2).paiement.statut, 'a-comparer');
});

test('FCI32-4-10 : prélèvement « 3310CA3 » hors famille impôts : listé, jamais compté, périodicité et contrôle à prouver', () => {
  const r = calculerCa3(base({ lignes: [...PREL, P('h', '2025-10-20', -700, '102025', null)] })); // inventé
  assert.deepEqual(r.hors_famille_impots.map((d) => d.id), ['h']);
  assert.equal(T(r, 3).paiement.valeur, 0);
  assert.equal(r.periodicite.statut, 'a-prouver');
  assert.equal(r.controle_annuel.statut, 'a-prouver');
});

test('FCI32-4-11 : deux prélèvements au même mois = somme, « a-prouver », deux clés ; remboursement sous le même motif soustrait', () => {
  const r = calculerCa3(base({ lignes: [...PREL, P('p1b', '2025-04-28', -100, '042025'), P('rb', '2025-07-30', 200, '072025')] })); // inventé
  assert.equal(T(r, 1).paiement.valeur, 500);
  assert.equal(T(r, 1).paiement.statut, 'a-prouver');
  assert.deepEqual(T(r, 1).paiement.preuves.sort(), ['p1', 'p1b']);
  assert.equal(T(r, 2).paiement.valeur, 1700);
});

test('FCI32-4-12 : impôt sans motif « 3310CA3 » jamais compté ; motif partiel listé non attribué', () => {
  const r = calculerCa3(base({ lignes: [...PREL, L('is', '2025-04-15', -800, 5, 'a-prouver', null, 'Prlv Dgfip IS 2571'), L('pp', '2025-04-16', -50, 5, 'a-prouver', null, 'Prlv Dgfip 3310CA3')] })); // inventé
  assert.equal(T(r, 1).paiement.valeur, 400);
  assert.ok(r.debits_3310ca3_non_attribues.some((d) => d.id === 'pp'));
  assert.ok(!r.debits_3310ca3_non_attribues.some((d) => d.id === 'is'));
});

test('FCI32-4-13 : contrôle annuel égal mais entrées à prouver = pire statut (jamais « prouvee ») ; deux côtés et écart écrits', () => {
  // collectée 2000 (T2) − déductible 0 − crédit d'ouverture 0 + crédit final 0 = 2000 = paiement T3 (07) inventé
  const r = calculerCa3(base({ lignes: [L('a', '2025-06-20', 12000, 12, 'reliee', 'fa'), P('p2', '2025-07-24', -2000, '072025')], suivant: SUIV([]) }));
  const c = r.controle_annuel;
  assert.equal(c.gauche, 2000);
  assert.equal(c.droite, 2000);
  assert.equal(c.ecart, 0);
  assert.notEqual(c.statut, 'prouvee', 'crédit d\'ouverture non lu, périodicité reconstituée');
  assert.equal(c.statut, 'a-prouver');
  const r2 = calculerCa3(base({ creditInitial: { valeur: 0, statut: 'prouvee', raisons: [], preuves: [] }, societe: { ...SOC, tva: { periodiciteLue: { 2025: { valeur: 'trimestrielle', source: 'inventé' } } } },
    tvaCfg: { ...TVA, arrondi: { source: 'inventé' } }, lignes: [L('a', '2025-06-20', 12000, 12, 'reliee', 'fa'), P('p2', '2025-07-24', -2000, '072025')], suivant: SUIV([]) })); // inventé
  assert.equal(r2.controle_annuel.ecart, 0);
  assert.equal(r2.controle_annuel.statut, 'a-comparer', 'collectée plafonnée (option non lue) : pire statut des entrées');
});

test('FCI32-4-14 : contrôle annuel avec écart : chiffré, causes = lignes « manque » et causes possibles sans montant, à prouver', () => {
  const r = calculerCa3(base({ lignes: [...PREL, L('a', '2025-06-20', 12000, 12, 'reliee', 'fa'), L('x', '2025-05-28', 9000, 12, 'a-prouver'), L('y', '2025-06-03', -2700, 15, 'a-prouver')] })); // inventé
  const c = r.controle_annuel;
  assert.equal(c.gauche, 2000);
  assert.equal(c.droite, 2300);
  assert.equal(c.ecart, -300);
  assert.equal(c.statut, 'a-prouver');
  assert.deepEqual(c.causes.lignes.map((m) => m.id).sort(), ['x', 'y']);
  assert.ok(c.causes.possibles.includes(RAISONS_CA3.causeLigne29));
  assert.ok(c.causes.possibles.includes(RAISONS_CA3.causeNonDeclaree));
});

test('FCI32-4-15 : statut de chaque trimestre et écart paiement / nette due', () => {
  const r = calculerCa3(base({ lignes: PREL }));
  for (const q of r.trimestres) assert.ok(['a-prouver', 'a-comparer'].includes(q.statut));
  assert.equal(r.trimestres[0].statut, 'a-prouver', 'crédit d\'ouverture non lu');
  assert.deepEqual(r.trimestres[0].a_prouver.includes('credit_reporte'), true);
  assert.equal(r.trimestres[0].ecart_paiement, 400 - T(r, 1).nette_due.valeur);
});

test('FCI32-4-16 : exercice tenu par Mon QG inchangé ; montant non entier refusé', () => {
  assert.match(calculerCa3(base({ an: 2026 })).erreur, /tenu par Mon QG/);
  assert.match(calculerCa3(base({ lignes: [L('a', '2025-06-20', 120.5, 12, 'reliee', 'fa')] })).erreur, /centimes/);
});

test('FCI32-4-17 : rangerTvaEntite lit le classement de l\'exercice suivant (définitif, sinon provisoire), couverture par les relevés, clé dans l\'empreinte', async () => {
  const { rangerTvaEntite } = await import('../api/_compta_faits_tva.js');
  const { COLONNES } = await import('../compta/faits/banque-entite.js');
  const enLigne = (/** @type {any} */ l) => COLONNES.map((k) => (k in l ? l[k] : null));
  const classement = ['jeu:classement-fci:2025:inventé', { lignes: PREL.map(enLigne) }];
  const prov = { lignes: [enLigne(P('s1', '2026-01-22', -300, '012026'))], provisoire: { comptes: [{ compte: 'a', dernier: '2026-11-30', releves_exercice: 11 }, { compte: 'b', dernier: '2026-10-31', releves_exercice: 7 }] } }; // inventé
  const essai = async (/** @type {Record<string, any>} */ jeux) => {
    const ecrits = [], lus = [];
    const faits = { jeuActif: async (/** @type {string} */ n, /** @type {number} */ a) => { lus.push(`${n}:${a}`); return jeux[`${n}:${a}`] || null; }, ajouter: async (/** @type {any[]} */ js) => { ecrits.push(...js); return { ecrites: js.length }; } };
    const r = await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: V, factures: F });
    return { r, jeu: ecrits[0] && ecrits[0][1], lus };
  };
  let { r, jeu, lus } = await essai({ 'classement-provisoire-fci:2026': { cle: 'jeu:classement-provisoire-fci:2026:x', valeur: prov } });
  assert.equal(r.ok, true);
  assert.ok(lus.includes('classement-fci:2026') && lus.includes('classement-provisoire-fci:2026'));
  assert.equal(jeu.trimestres[3].cases.paiement.valeur, 300);
  assert.equal(jeu.paiement_suivant_cle, 'jeu:classement-provisoire-fci:2026:x');
  assert.equal(jeu.version_code, 'ca3-entite-10');
  assert.ok(r.controle && 'ecart' in r.controle);
  const sha1 = jeu.config_sha;
  ({ jeu } = await essai({ 'classement-provisoire-fci:2026': { cle: 'jeu:classement-provisoire-fci:2026:y', valeur: prov } }));
  assert.notEqual(jeu.config_sha, sha1, 'clé du classement suivant dans l\'empreinte');
  ({ jeu } = await essai({}));
  assert.ok(jeu.trimestres[3].cases.paiement.raisons.includes(RAISONS_CA3.suivantAbsent));
  ({ jeu } = await essai({ 'classement-fci:2026': { cle: 'jeu:classement-fci:2026:z', valeur: { lignes: [] } }, 'classement-provisoire-fci:2026': { cle: 'p', valeur: prov } }));
  assert.equal(jeu.paiement_suivant_cle, 'jeu:classement-fci:2026:z', 'le définitif gagne');
  assert.equal(jeu.trimestres[3].cases.paiement.valeur, 0);
});
