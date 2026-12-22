// Lot FCI-B3-78a-2b-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2b2.md v2.1, relu « pro ») : plus-value de cession
// de titres construite par l'appli depuis les paires cession ↔ vente ↔ achat lues (relevé annuel des cessions + historique du compte-titres),
// prouvée seulement avec les lignes de banque reliées ; un seul achat candidat ; pièce de constatation du cabinet = comparaison.
// Données inventées (comptes, ISIN, montants en centimes entiers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, pairesCessions, RAISONS_INVENTAIRE, VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';

const T = '511111', F = '622222', P = '766666', FA = '627100', PA = '767999';
const ti = { id: 'ti', objet: 'o', comptes: [T, F, P], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'titres', entree: 'titres', compte: T, frais: F, fraisAppli: FA } };
const soldes = { racines: [], comptes: [T, P], fouille: '', pieces: {}, plusValue: { compte: P, entree: 'cessions' } };
const cfg = { journaux: ['OD'], rubriques: [ti], soldes };
const e = (compte, piece, date, debit, credit, journal = 'OD') => ({ compte, piece, date, journal, libelle: 'L', debit, credit });
const achat = (p, d, brut, frais) => [e(T, p, d, brut, 0), e(T, p, d, 0, brut + frais), e(F, p, d, frais, 0), e(T, `b${p}`, d, brut + frais, 0, 'BQ')];
const vente = (p, d, brut, frais) => [e(T, p, d, 0, brut), e(T, p, d, brut - frais, 0), e(F, p, d, frais, 0), e(T, `b${p}`, d, 0, brut - frais, 'BQ')];
const constat = (d, g) => [e(T, 'K', d, g, 0), e(P, 'K', d, 0, g)];
const ISIN = 'XX0000000010', VAL = `VALEUR INVENTEE - ${ISIN}`;
const op = (cle, date, type, montant, frais, quantite = '10', valeur = VAL) => ({ cle, date, type, montant, frais, quantite, valeur });
// achat brut 100 000, frais 200 ; vente brut 110 000, frais 300 ; gain imprimé 9 500 ; produit = 10 000
const EC = [...achat('A', '2030-03-02', 100000, 200), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 10000)]; // inventé
const OPS = [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200), op('o2', '2030-04-02', 'VENTE COMPTANT', 109700, 300)]; // inventé
const CES = [{ cle: 'c1', date: '2030-04-02', isin: ISIN, brut: 110000, gain: 9500 }]; // inventé
const totaux = (ec) => { const t = {}; for (const x of ec) { const s = (t[x.compte] = t[x.compte] || { debit: 0, credit: 0, solde: 0 }); s.debit += x.debit; s.credit += x.credit; s.solde += x.debit - x.credit; } return t; };
const doc = (ops = OPS, ces = CES, mv = 0) => ({ titres: { doc: 'doc:t', operations: ops, manquantes: [] }, cessions: { doc: 'doc:c', moinsValues: mv, cessions: ces, manquantes: [] } });
const run = ({ ec = EC, ops = OPS, ces = CES, mv = 0, c = cfg } = {}) => inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [T, F, P], ecartsGl: 0, cfg: c, totauxGl: totaux(ec), ...doc(ops, ces, mv) });
const PAIRE = { date: '2030-04-02', cession: 'c1', vente: 'o2', achat: 'o1', montant: 10000 }; // inventé

test('78a-2b-2-1 : paire unique → plusValueAppli lu, montant = gain + frais ; pièce de constatation couverte « plus-value » ; version 16', () => {
  const r = run();
  assert.deepEqual(r.plusValueAppli, { lu: true, paires: [PAIRE] });
  assert.equal(r.pieces.find((p) => p.piece === 'K').couverte, 'plus-value');
  assert.equal(r.soldes.find((x) => x.compte === P).statut, 'prouvee');
  assert.equal(VERSION_INVENTAIRE, 'inventaire-entite-17');
});

test('78a-2b-2-2 : deux achats candidats (frais différents) → à prouver, jamais un choix ; preuve du solde aussi', () => {
  const ops = [op('o0', '2030-02-01', 'ACHAT COMPTANT', -100200, 150), ...OPS]; // inventé
  const r = run({ ops });
  assert.deepEqual(r.plusValueAppli, { lu: false, raison: RAISONS_INVENTAIRE.plusValueAchat });
  assert.equal(r.soldes.find((x) => x.compte === P).statut, 'a-prouver');
  assert.equal(r.pieces.find((p) => p.piece === 'K').couverte, undefined);
});

test('78a-2b-2-3 : gardes de pairesCessions (moins-values, achat non cédé, montant ≤ 0, année sans cession, documents)', () => {
  const pc = (o) => pairesCessions(2030, o.titres, o.cessions);
  assert.deepEqual(pc(doc(OPS, CES, 1)), { ok: false, raison: RAISONS_INVENTAIRE.plusValuePerte }); // inventé
  assert.deepEqual(pc(doc([...OPS, op('o9', '2030-06-01', 'ACHAT COMPTANT', -500, 0)])), { ok: false, raison: RAISONS_INVENTAIRE.plusValueAchat }); // inventé
  // vente au prix brut d'achat : gain imprimé −500 = −(frais) → montant 0
  const ces0 = [{ ...CES[0], brut: 100000, gain: -500 }], ops0 = [OPS[0], op('o2', '2030-04-02', 'VENTE COMPTANT', 99700, 300)]; // inventé
  assert.deepEqual(pc(doc(ops0, ces0)), { ok: false, raison: RAISONS_INVENTAIRE.plusValueMontant });
  assert.deepEqual(pc(doc([], [])), { ok: true, paires: [] });
  assert.deepEqual(pc(doc([], [], 3)), { ok: false, raison: RAISONS_INVENTAIRE.plusValuePerte }); // inventé
  assert.deepEqual(pc({ titres: null, cessions: doc().cessions }), { ok: false, raison: RAISONS_INVENTAIRE.plusValueDocs });
  assert.deepEqual(pc(doc(OPS, [{ ...CES[0], date: null }])), { ok: false, raison: RAISONS_INVENTAIRE.plusValueVente });
});

test('78a-2b-2-4 : pièce sautée seulement si Σ pièces marquées = Σ paires ; sans plusValue configurée : rien', () => {
  const r = run({ ec: [...EC.filter((x) => x.piece !== 'K'), ...constat('2030-04-02', 9999)] }); // inventé
  assert.equal(r.pieces.find((p) => p.piece === 'K').couverte, undefined);
  const sans = run({ c: { ...cfg, soldes: { ...soldes, plusValue: undefined } } });
  assert.equal(sans.plusValueAppli, undefined);
  const sansFrais = run({ c: { ...cfg, rubriques: [{ ...ti, preuve: { ...ti.preuve, fraisAppli: undefined } }] } });
  assert.equal(sansFrais.plusValueAppli, undefined);
});

// journal
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { tit: T },
  correspondance: { [FA]: F, [PA]: P }, od: { inventaire: { journal: 'OD', titres: { compte: T, frais: FA, banque: 'bt', plusValue: PA } } } };
const ligne = (id, date, montant, statut, preuve, regle = 'tit') => [id, 'bt', date, montant, 'L', regle, 'piece', 14, statut, null, null, preuve];
const BQ = [ligne('l1', '2030-03-02', -100200, 'reliee', 'o1 doc:t'), ligne('l2', '2030-04-02', 109700, 'reliee', 'o2 doc:t')]; // inventé
const TA = { lu: true, cles: ['o1', 'o2'], autresFrais: 0, operations: [{ cle: 'o1', date: '2030-03-02', frais: 200 }, { cle: 'o2', date: '2030-04-02', frais: 300 }] }; // inventé
const K = { journal: 'OD', piece: 'K', date: '2030-04-02', statut: 'a-prouver', raisons: ['r'], couverte: 'plus-value', lignes: [{ compte: T, debit: 10000, credit: 0 }, { compte: P, debit: 0, credit: 10000 }] }; // inventé
const jeu = (plusValueAppli, pieces = [K], titresAppli = TA) => ({ version_code: VERSION_INVENTAIRE, pieces, titresAppli, plusValueAppli });
const jr = (lignes, inventaire, cfg = CFG) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, inventaire });
const pvs = (r) => r.journal.ecritures.filter((x) => String(x.source).startsWith('plus-value-'));
const st = (r) => r.statuts;

test('78a-2b-2-5 : bout en bout : OD prouvée D titres / C plus-value ; pièce du cabinet à prouver sautée ; compte titres soldé ; 767 prouvé', () => {
  const r = jr(BQ, jeu({ lu: true, paires: [PAIRE] }));
  assert.deepEqual(pvs(r).map((x) => [x.date, x.lignes.map((y) => [y.compte, y.debit, y.credit, y.statut, y.preuve])]), [
    ['2030-04-02', [[T, 10000, 0, 'prouve', 'c1 o2 o1'], [PA, 0, 10000, 'prouve', 'c1 o2 o1']]]]);
  assert.ok(!st(r).some((s) => /pièce d'inventaire OD K/.test(s.quoi)));
  assert.notEqual(r.journal.balance[PA].statut, 'a-prouver');
  assert.equal(r.journal.balance[T].solde ?? (r.journal.balance[T].debit - r.journal.balance[T].credit), 0);
});

test('78a-2b-2-6 : banque de la vente ou de l\'achat absente, en double, clé en sous-chaîne → jambes à prouver ; une paire sur deux', () => {
  const cas = [[BQ[0]], [BQ[1]], [...BQ, ligne('l3', '2030-04-02', 109700, 'reliee', 'o2 doc:t')], [BQ[0], ligne('l2', '2030-04-02', 109700, 'reliee', 'o2x doc:t')]]; // inventé
  for (const l of cas) assert.ok(pvs(jr(l, jeu({ lu: true, paires: [PAIRE] })))[0].lignes.every((y) => y.statut === 'a-prouver'), JSON.stringify(l));
  const P2 = { date: '2030-05-02', cession: 'c2', vente: 'o4', achat: 'o3', montant: 500 }; // inventé
  const r = jr(BQ, jeu({ lu: true, paires: [PAIRE, P2] }, [K], { ...TA, cles: [...TA.cles, 'o3', 'o4'] }));
  assert.deepEqual(pvs(r).map((x) => x.lignes[0].statut), ['prouve', 'a-prouver']);
});

test('78a-2b-2-7 : plus-value non lue → statut à prouver [767, titres] et pièce du cabinet gardée ; historique non lu n\'empêche pas l\'OD', () => {
  const r = jr(BQ, jeu({ lu: false, raison: 'non lu (inventé)' }));
  const s = st(r).find((x) => x.quoi === 'plus-value sur titres');
  assert.deepEqual(s.comptes, [PA, T]); assert.equal(pvs(r).length, 0);
  assert.ok(st(r).some((x) => /pièce d'inventaire OD K/.test(x.quoi)));
  const h = jr(BQ, jeu({ lu: true, paires: [PAIRE] }, [K], { lu: false, raison: 'x' }));
  assert.equal(pvs(h).length, 1);
  assert.deepEqual(st(h).find((x) => x.quoi === 'frais sur titres').comptes, [FA, T, PA]);
});

test('78a-2b-2-8 : ligne de banque titres orpheline → 767 de l\'appli à prouver ; paires vides : pièce gardée ; sans plusValue configurée : inchangé', () => {
  const r = jr([...BQ, ligne('l9', '2030-07-01', -900, 'a-prouver', null)], jeu({ lu: true, paires: [PAIRE] })); // inventé
  assert.ok(st(r).find((x) => x.quoi === 'frais sur titres').comptes.includes(PA));
  assert.equal(r.journal.balance[PA].statut, 'a-prouver');
  const v = jr(BQ, jeu({ lu: true, paires: [] }));
  assert.equal(pvs(v).length, 0); assert.ok(st(v).some((x) => /pièce d'inventaire OD K/.test(x.quoi)));
  const cfgSans = { ...CFG, od: { inventaire: { journal: 'OD', titres: { compte: T, frais: FA, banque: 'bt' } } } };
  const s = jr(BQ, jeu({ lu: true, paires: [PAIRE] }), cfgSans);
  assert.equal(pvs(s).length, 0); assert.ok(!st(s).some((x) => x.quoi === 'plus-value sur titres'));
});
