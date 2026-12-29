// Lot FCI-B3-78a-1b (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a1.md v3 § 7-8) : journal en partie double de FCI
// par le moteur commun (config entites.FCI), étape « pièces et journal » du robot pour FCI (dat, fac, not facultatives), grand livre et
// inventaire gardés par charger.mjs ; MOYEN de la relecture du lot 78a-1a. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { controlerConfigJournal, journalDe } from '../compta/faits/journal.js';
import { controlesOk } from '../api/_compta_journal_entite.js';
import { journalEntite as etapeJournal } from '../compta/preuves/pieces-entite.mjs';

const req = createRequire(import.meta.url);
const J = req('../config/journal-entites.json');
const CL = req('../config/classement-entites.json');
const F = journalDe('FCI');
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'statut', 'raison'];
const lig = (/** @type {string} */ id, /** @type {string} */ lib, /** @type {string | null} */ regle, statut = 'reliee', montant = 1000, compte = 'fci-ca-courant') => [id, compte, '2029-03-01', montant, lib, regle, statut, statut === 'a-prouver' ? 'r' : null];
const run = (/** @type {any[]} */ lignes, /** @type {any} */ cfg, /** @type {any} */ x = {}) => journalEntite({ an: 2029, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: x.fec || [], releves: null, suivants: [], fiches: [], dat: null, gl: x.gl || null }).journal;
const jambe = (/** @type {any} */ j, /** @type {string} */ id) => j.ecritures.find((/** @type {any} */ e) => e.source === id).lignes[1];
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { 'fci-ca-courant': '512001' }, journaux: { 'fci-ca-courant': { code: 'BQ1' } }, contreparties: { av: '471000', ve: '411000', it: '768000', in: '580000' } };

test('78a-1b-1 : config FCI valide ; chaque règle de classement FCI a sa contrepartie ; règles à plusieurs comptes = 471 + nom imprimé ; options du plan actives', () => {
  assert.deepEqual(controlerConfigJournal(F), []);
  const regles = CL.entites.FCI.regles.map((/** @type {any} */ r) => r.id);
  assert.deepEqual(Object.keys(F.contreparties).sort(), [...regles].sort());
  const parNom = F.compte_libelle.flatMap((/** @type {any} */ t) => t.regles);
  for (const r of parNom) assert.equal(F.contreparties[r], F.attente, `${r} : sans nom lu = 471 (feuille 78 c')`);
  for (const r of regles.filter((/** @type {string} */ r) => !parNom.includes(r))) assert.notEqual(F.contreparties[r], F.attente, `${r} : compte unique`);
  assert.deepEqual(Object.keys(F.comptes).sort(), Object.keys(CL.entites.FCI.comptes ? Object.fromEntries(CL.entites.FCI.comptes.map((/** @type {string} */ c) => [c, 1])) : {}).sort());
  assert.equal(F.annulation, F.virement_interne); assert.equal(F.plan_comptes, true); assert.equal(F.comparaison, 'a-comparer');
  // lot FCI-34-portefeuille-1 : 503128 sorti de lignes_a_prouver (jambes levées seulement par la clôture des titres prouvée, sinon à prouver avec la raison)
  for (const c of ['764000']) assert.ok(F.lignes_a_prouver[c], `${c} à prouver (relecture 2 du plan, G1)`);
  assert.equal(F.lignes_a_prouver['503128'], undefined);
  // lot 78a-2a-1 : 518000 et 768000 sortis de lignes_a_prouver (courus de l'exercice construits depuis les ICNE lus ; extourne à prouver par ouverture.a_prouver)
  for (const c of ['518000', '768000']) assert.equal(F.lignes_a_prouver[c], undefined, c);
  assert.deepEqual(F.od.extourne, ['518000']); const { cloture, ...titresSansCloture } = F.od.inventaire.titres;
  assert.deepEqual({ ...F.od.inventaire, titres: titresSansCloture }, { journal: 'OD', titres: { compte: '503128', frais: '627100', banque: 'fci-ca-titres', plusValue: '767100' } });
  assert.deepEqual([cloture.entree, cloture.historique, cloture.delai_jours], ['portefeuille', 'titres', 31]); assert.equal(F.ouverture.a_prouver, undefined);
  assert.ok(F.aux_libelle.obligatoire); assert.ok(F.compte_libelle.find((/** @type {any} */ t) => t.regles.includes('fci-avances')).verifier_gl);
  assert.equal(J.fec.FCI.journal, undefined, 'étape « pièces et journal » active pour FCI');
  assert.ok(!/\b\d{1,3}(?:[ .]\d{3})*,\d\d\b/.test(JSON.stringify(F)), 'aucun montant');
});

test('78a-1b-2 : FCI : prêt, impôts, titres, prévoyance, avances choisis par le nom imprimé (formes du relevé), sinon 471 à prouver', () => {
  const gl = { totaux: Object.fromEntries(['455003', '455004', '455005', '455006', '455009'].map((c, i) => [c, { debit: 0, credit: 0, solde: 0, lib: ['C/C SOC UN', 'C/C LE TRIDENT', 'DORMEZ BIEN CHEZ NOUS', 'OTHENYS', 'BOOST INVEST'][i] }])), a_prouver: [] };
  const L = [lig('k', '04.09 Ech Prêt 0001 04/09/29 Capital | ¨', 'fci-pret'), lig('i', '04.09 Ech Prêt 0001 04/09/29 Intérêts | ¨', 'fci-pret'), lig('g', '04.09 Ech Prêt 0001 04/09/29 Com Gar Eta', 'fci-pret'),
    lig('t', '23.01 Prlv B2B Dgfip | TVA1-012029-3310CA3++0000DGFIP | FR00ZZZ0 B2B', 'fci-impots'), lig('c', '29.12 Prlv Direction Générale Des Finances | 0000 ECH0000 Impôt Cfe | NN', 'fci-impots'),
    lig('v', '26.05 Vente Socx | ¨', 'fci-titres'), lig('a', '27.05 Achat Socx', 'fci-titres'), lig('o', '25.06 Coupons Socx', 'fci-titres'),
    lig('x', '01.04 Prlv AXA France Coll', 'fci-prevoyance'), lig('r', '05.09 Prlv La Mondiale Retraite Supplementa | La Mondiale Retraite Supplementaire', 'fci-prevoyance'), lig('m', '06.01 Prlv La Mondiale | La MONDIALE/AN000', 'fci-prevoyance'),
    lig('d', '27.01 Virement Le Trident', 'fci-avances'), lig('s', '24.01 Virement Web sleeping paris apport compte', 'fci-avances'), lig('b', '21.10 Virement Vir Inst vers boost invest', 'fci-avances')];
  const j = run(L, { ...F, plan_comptes: false, lignes_a_prouver: undefined }, { gl });
  const att = { k: '164100', i: '661160', g: '627503', t: '445510', c: '635110', v: '503128', a: '503128', o: '764000', x: '646200', r: '646210', m: '471000', d: '455004', s: '455005', b: '455009' };
  for (const [id, c] of Object.entries(att)) assert.equal(jambe(j, id).compte, c, id);
  assert.equal(jambe(j, 'm').statut, 'a-prouver');
  assert.equal(jambe(j, 'd').statut, 'reliee', 'nom dans le libellé du compte au grand livre');
  assert.equal(jambe(j, 's').statut, 'a-prouver', 'nom commercial absent du libellé du compte : à prouver');
});

test('78a-1b-3 (MOYEN 1 de 78a-1a) : verifier_gl par nom entier ; avec correspondance', () => {
  const cfg = { ...BASE, compte_libelle: [{ regles: ['av'], noms: { 'LES 3 M': '455001' }, verifier_gl: true }], correspondance: { 455001: '455100' } };
  const L = [lig('p', 'VIR LES 3 M', 'av')];
  const court = run(L, cfg, { gl: { totaux: { 455100: { debit: 0, credit: 0, solde: 0, lib: 'C/C LES 3 MOULINS' } }, a_prouver: [] } });
  assert.equal(jambe(court, 'p').statut, 'a-prouver', '« LES 3 M » n\'est pas « LES 3 MOULINS »');
  const juste = run(L, cfg, { gl: { totaux: { 455100: { debit: 0, credit: 0, solde: 0, lib: 'C/C LES 3 M' } }, a_prouver: [] } });
  assert.equal(jambe(juste, 'p').statut, 'reliee', 'libellé lu sous le numéro du grand livre (correspondance)');
});

test('78a-1b-4 (MOYEN 2 de 78a-1a) : options sans effet sur une ligne annulée ; 580 soldé non marqué ; compteur de la balance', () => {
  const cfg = { ...BASE, annulation: '580000', plan_comptes: true, aux_libelle: { regles: ['ve'], obligatoire: true, alias: { X1: 'CX1' } }, comparaison: 'a-comparer' };
  const j = run([lig('d', 'Vir inconnu', 've', 'annulee', -1000), lig('c', 'Annul. Vir inconnu', 've', 'annulee', 1000), lig('t', 'Interets', 'it', 'reliee', 70)], cfg);
  assert.equal(jambe(j, 'd').statut, 'reliee'); assert.equal(jambe(j, 'd').raison, null, 'ni auxiliaire obligatoire ni plan de comptes');
  assert.equal(j.controles.virement_interne_solde, 0);
  assert.ok(j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => y.compte === '580000').every((/** @type {any} */ y) => y.statut === 'reliee'), '580 soldé : non marqué');
  assert.equal(jambe(j, 't').statut, 'a-prouver', '768000 absent du plan de comptes (aucun FEC ni grand livre)');
  assert.equal(j.balance['768000'].a_prouver, 1); assert.equal(j.balance['768000'].statut, 'a-prouver');
  const k = { ...j.controles, soldes_banque: [{ egal: true }] };
  assert.equal(controlesOk({ ...k, equilibre: false }, { absent: false, sansCause: 0 }, cfg), false, 'a-comparer : équilibre bloquant');
  assert.equal(controlesOk({ ...k, soldes_banque: [] }, { absent: false, sansCause: 0 }, cfg), false, 'a-comparer : nombre de soldes bloquant');
});

test('78a-1b-5 : plan_comptes : compte du FEC N-1 (numéro brut) ou du grand livre (après correspondance) accepté', () => {
  const cfg = { ...BASE, plan_comptes: true, correspondance: { 411000: '41' } };
  const fec = [{ compte_fec: '411000', date: '2028-12-31', libelle_imprime: null, journal_fec: 'VE', champs: { debit: 0, credit: 0 } }];
  assert.equal(jambe(run([lig('v', 'Fact', 've', 'reliee', 60)], cfg, { fec }), 'v').statut, 'reliee');
  assert.equal(jambe(run([lig('v', 'Fact', 've', 'reliee', 60)], cfg, { gl: { totaux: { 41: { debit: 0, credit: 0, solde: 0 } }, a_prouver: [] } }), 'v').statut, 'reliee');
});

test('78a-1b-6 : robot : FCI : dat, fac, not, sci sautées, journal appelé, code 0 ; lot FCI-B3-34-1 : plaquette rangée et liasse de l\'appli calculée', async () => {
  /** @type {string[]} */ const vus = [], log = [];
  const appel = async (/** @type {string} */ q) => {
    vus.push(q);
    if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1, deja: true };
    if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true };
    if (q.startsWith('op=ouvertureentite')) return { ok: true, deja: true, statut: 'repris-egal', depot: 'non-prouve', raisons: [], dits: [], compteurs: { lignes: 2, egales: 2, zero: 0, ecarts: 0, non_lues: 0, non_comparees: 0 } }; // lot ouverture-entites-2026-1
    if (q.startsWith('op=formefec')) return { ok: true, statut: 'forme-brouillard', ecritures: 1, lignes: 2, erreurs: {}, alertes: {}, dits: {} }; // étape 71
    return { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true };
  };
  assert.equal(await etapeJournal(2029, 'FCI', appel, (m) => log.push(m), J), 0);
  assert.ok(vus.includes('op=piecesentite&an=2029&entite=FCI&sorte=gl'));
  assert.ok(!vus.some((q) => /sorte=(dat|fac|not|sci)/.test(q)));
  assert.ok(vus.includes('op=piecesentite&an=2029&entite=FCI&sorte=liasse'), 'lot FCI-B3-34-1 : plaquette de l\'exercice');
  assert.ok(vus.includes('op=liasseentite&an=2029&entite=FCI'), 'lot FCI-B3-34-1 : liasse de l\'appli');
  for (const s of ['dat', 'fac', 'not']) assert.ok(log.includes(`${s} FCI 2029 : aucun réglage, sautée`), s);
  assert.ok(vus.includes('op=journalentite&an=2029&entite=FCI'));
});
