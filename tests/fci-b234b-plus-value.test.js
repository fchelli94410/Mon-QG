// Lot FCI-B2-3-4b (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-4.md v2.1, relu « pro ») : solde du compte de produit
// de cession de titres prouvé par le relevé annuel des cessions et l'historique du compte-titres. Données inventées (comptes, ISIN,
// montants en centimes entiers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventaireEntite, RAISONS_INVENTAIRE, isinValide, memeIsin } from '../compta/faits/inventaire-entite.js';
import { lectureTitres } from '../compta/faits/historique-titres.js';

const T = '511111', F = '622222', P = '766666';
const ti = { id: 'ti', objet: 'o', comptes: [T, F, P], regle: 'x', source: 'S', piece: 'pi', preuve: { type: 'titres', entree: 'titres', compte: T, frais: F } };
const soldes = { racines: [], comptes: [T, P], fouille: '', pieces: {}, plusValue: { compte: P, entree: 'cessions' } };
const cfg = { journaux: ['OD'], rubriques: [ti], soldes };
const e = (compte, piece, date, debit, credit, journal = 'OD') => ({ compte, piece, date, journal, libelle: 'L', debit, credit });
// pièces du cabinet : achat (brut au débit, net au crédit, frais) ; vente (brut au crédit, net au débit, frais) ; banque (journal BQ)
const achat = (p, d, brut, frais) => [e(T, p, d, brut, 0), e(T, p, d, 0, brut + frais), e(F, p, d, frais, 0), e(T, `b${p}`, d, brut + frais, 0, 'BQ')];
const vente = (p, d, brut, frais) => [e(T, p, d, 0, brut), e(T, p, d, brut - frais, 0), e(F, p, d, frais, 0), e(T, `b${p}`, d, 0, brut - frais, 'BQ')];
const constat = (d, g) => [e(T, 'K', d, g, 0), e(P, 'K', d, 0, g)];
const ISIN = 'XX0000000010', VAL = `VALEUR INVENTEE - ${ISIN}`;
const op = (cle, date, type, montant, frais, quantite = '10', valeur = VAL) => ({ cle, date, type, montant, frais, quantite, valeur });
// achat brut 100 000, frais 200 ; vente brut 110 000, frais 300 ; gain imprimé = 110 000 − 300 − 100 200 = 9 500 ; produit = 10 000
const EC = [...achat('A', '2030-03-02', 100000, 200), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 10000)]; // inventé
const OPS = [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200), op('o2', '2030-04-02', 'VENTE COMPTANT', 109700, 300), op('o3', '2030-05-02', 'PAIEMENT DE COUPON', 500, 0)]; // inventé
const CES = [{ cle: 'c1', date: '2030-04-02', isin: ISIN, brut: 110000, gain: 9500 }]; // inventé
const totaux = (ec) => { const t = {}; for (const x of ec) { const s = (t[x.compte] = t[x.compte] || { debit: 0, credit: 0, solde: 0 }); s.debit += x.debit; s.credit += x.credit; s.solde += x.debit - x.credit; } return t; };
const run = ({ ec = EC, ops = OPS, ces = CES, mv = 0, cesDoc = 'doc:c', manq = [] } = {}) => inventaireEntite({ an: 2030, ecritures: ec, refus: 0, comptesTotalLu: [T, F, P], ecartsGl: 0, cfg,
  titres: { doc: 'doc:t', operations: ops, manquantes: [] }, totauxGl: totaux(ec), cessions: { doc: cesDoc, moinsValues: mv, cessions: ces, manquantes: manq } });
const pv = (r) => r.soldes.find((x) => x.compte === P);

test('B34b-1 : produit de cession prouvé (vente ↔ cession, coût = achat de l\'exercice, frais en charges, pièce de constatation seule à prouver)', () => {
  const r = run();
  assert.deepEqual(r.erreurs, []);
  assert.equal(pv(r).statut, 'prouvee'); assert.deepEqual(pv(r).preuves, ['doc:c', 'doc:t']); assert.equal(pv(r).solde, -10000); // inventé
  assert.equal(r.compteurs.soldesProuves, 2); // produit + compte titres (lot c)
  assert.equal(r.pieces.find((p) => p.piece === 'K').statut, 'a-prouver');
});

test('B34b-2 : chaque condition cassée → à prouver avec sa raison', () => {
  const ko = (o, raison) => { const x = pv(run(o)); assert.equal(x.statut, 'a-prouver', raison); assert.ok(x.raisons.includes(raison), `${raison} / ${x.raisons}`); };
  ko({ manq: ['x'] }, RAISONS_INVENTAIRE.plusValueDocs);
  ko({ cesDoc: null }, RAISONS_INVENTAIRE.plusValueDocs);
  ko({ ces: [{ ...CES[0], date: '2030-04-03' }] }, RAISONS_INVENTAIRE.plusValueVente);
  ko({ ces: [{ ...CES[0], brut: 110001 }] }, RAISONS_INVENTAIRE.plusValueVente); // inventé
  ko({ ces: [{ ...CES[0], isin: 'QQ0000000026' }] }, RAISONS_INVENTAIRE.plusValueVente);
  ko({ ces: [] }, RAISONS_INVENTAIRE.plusValueVente);
  ko({ ces: [{ ...CES[0], date: null }] }, RAISONS_INVENTAIRE.plusValueVente);
  ko({ ces: [{ ...CES[0], gain: 9400 }] }, RAISONS_INVENTAIRE.plusValueAchat); // inventé
  ko({ ops: [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200, '9'), OPS[1]] }, RAISONS_INVENTAIRE.plusValueAchat); // inventé
  ko({ ops: [op('o1', '2030-04-03', 'ACHAT COMPTANT', -100200, 200), OPS[1]] }, RAISONS_INVENTAIRE.plusValueAchat); // inventé
  ko({ mv: 100 }, RAISONS_INVENTAIRE.plusValuePerte); // inventé
});

test('B34b-3 : position d\'ouverture compensée (vente sans achat de même quantité, totaux annuels égaux) → à prouver', () => {
  // deux ventes et deux achats de l'exercice, totaux égaux, mais quantités croisées : aucun achat de même quantité que la 1re vente
  const ops = [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200, '7'), op('o2', '2030-04-02', 'VENTE COMPTANT', 109700, 300, '10')]; // inventé
  assert.ok(pv(run({ ops })).raisons.includes(RAISONS_INVENTAIRE.plusValueAchat));
  // vente sans aucun achat de l'exercice (titres détenus à l'ouverture)
  assert.ok(pv(run({ ops: [OPS[1]] })).raisons.includes(RAISONS_INVENTAIRE.plusValueAchat));
  // achat de l'exercice non cédé (position de fin)
  assert.ok(pv(run({ ops: [...OPS, op('o4', '2030-06-02', 'ACHAT COMPTANT', -5000, 100)] })).raisons.includes(RAISONS_INVENTAIRE.plusValueAchat)); // inventé
});

test('B34b-4 : compte titres à-nouveau ou non soldé ; solde ≠ attendu ; pièces du compte titres', () => {
  const ko = (ec, raison) => assert.ok(pv(run({ ec })).raisons.includes(raison), raison);
  ko([...EC, e(T, 'N', '2030-01-01', 500, 0, 'AN'), e(T, 'N2', '2030-12-31', 0, 500, 'BQ')], RAISONS_INVENTAIRE.plusValueCompte); // inventé
  ko([...EC, e(T, 'Z', '2030-12-31', 500, 0, 'BQ')], RAISONS_INVENTAIRE.plusValueCompte); // inventé
  ko([...achat('A', '2030-03-02', 100000, 200), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 10000), e(F, 'Z', '2030-12-31', 1000, 0, 'BQ'), e(P, 'Z', '2030-12-31', 0, 1000, 'BQ')], RAISONS_INVENTAIRE.plusValueEcart); // inventé
  // deux pièces de constatation
  ko([...achat('A', '2030-03-02', 100000, 200), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 5000), ...constat('2030-04-03', 5000).map((x) => ({ ...x, piece: 'K2' }))], RAISONS_INVENTAIRE.plusValuePieces); // inventé
  // pièce d'achat à prouver (frais au mauvais compte) : opération non citée
  ko([e(T, 'A', '2030-03-02', 100000, 0), e(T, 'A', '2030-03-02', 0, 100200), e('699999', 'A', '2030-03-02', 200, 0), e(T, 'bA', '2030-03-02', 100200, 0, 'BQ'), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 10000)], RAISONS_INVENTAIRE.plusValuePieces); // inventé
});

test('B34b-5 : ISIN (clé de contrôle, lettre O lue pour 0), coupon ignoré, deux cessions le même jour de même montant', () => {
  assert.ok(isinValide(ISIN)); assert.ok(!isinValide('XX0000000011'));
  assert.ok(memeIsin(ISIN, 'XX000000O010')); assert.ok(!memeIsin('QQ0000000026', 'QQ0000000027')); assert.ok(!memeIsin('XX0000000011', 'XX0000000011'));
  assert.equal(pv(run({ ces: [{ ...CES[0], isin: 'XX000000O010' }] })).statut, 'prouvee');
  // deux cessions identiques le même jour : appariement ambigu → à prouver (jamais choisi au hasard)
  const ec = [...achat('A', '2030-03-02', 100000, 200), ...achat('A2', '2030-03-02', 100000, 200), ...vente('V', '2030-04-02', 110000, 300), ...vente('V2', '2030-04-02', 110000, 300), ...constat('2030-04-02', 20000)]; // inventé
  const ops = [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200), op('o1b', '2030-03-02', 'ACHAT COMPTANT', -100200, 200), op('o2', '2030-04-02', 'VENTE COMPTANT', 109700, 300), op('o2b', '2030-04-02', 'VENTE COMPTANT', 109700, 300)]; // inventé
  assert.equal(pv(run({ ec, ops, ces: [CES[0], { ...CES[0], cle: 'c2' }] })).statut, 'a-prouver');
  assert.equal(pv(run({ ec, ops, ces: [CES[0]] })).statut, 'a-prouver');
  // deux valeurs différentes, même jour : chacune appariée par son ISIN → prouvé
  const I2 = 'QQ0000000026', V2 = `AUTRE VALEUR - ${I2}`;
  const ec2 = [...EC.filter((x) => x.piece !== 'K'), ...achat('A2', '2030-03-02', 50000, 100), ...vente('V2', '2030-04-02', 52000, 150), ...constat('2030-04-02', 12000)]; // inventé
  const ops2 = [...OPS, op('o4', '2030-03-02', 'ACHAT COMPTANT', -50100, 100, '5', V2), op('o5', '2030-04-02', 'VENTE COMPTANT', 51850, 150, '5', V2)]; // inventé
  assert.equal(pv(run({ ec: ec2, ops: ops2, ces: [CES[0], { cle: 'c2', date: '2030-04-02', isin: I2, brut: 52000, gain: 1750 }] })).statut, 'prouvee'); // inventé
});

test('B34b-6 : lectureTitres rend la valeur et la quantité imprimées', () => {
  const l = lectureTitres([['k', { periode_imprimee: '02/03/2030', libelle_imprime: 'ACHAT COMPTANT', montant: -100200, champs: { etiquette: 'operation', quantite: '10', frais: 200, valeur: VAL } }]]); // inventé
  assert.equal(l.operations[0].valeur, VAL); assert.equal(l.operations[0].quantite, '10');
});

// Lot FCI-B2-3-4c (22/12/2026) : compte titres soldé prouvé par les mêmes conditions ; MOYEN de la relecture du lot b.
const ti2 = (r) => r.soldes.find((x) => x.compte === T);
test('B34c-1 : compte titres soldé prouvé avec le produit de cession, sinon à prouver avec sa raison', () => {
  const r = run();
  assert.equal(ti2(r).statut, 'prouvee'); assert.deepEqual(ti2(r).preuves, ['doc:c', 'doc:t']); assert.equal(ti2(r).solde, 0);
  assert.equal(r.compteurs.soldesProuves, 2);
  const k = ti2(run({ mv: 100 })); // inventé
  assert.equal(k.statut, 'a-prouver'); assert.ok(k.raisons.includes(RAISONS_INVENTAIRE.titresSolde));
});

test('B34c-2 : quantité vide, opération sans pièce prouvée, vente sans cession → à prouver', () => {
  const vide = [op('o1', '2030-03-02', 'ACHAT COMPTANT', -100200, 200, ''), op('o2', '2030-04-02', 'VENTE COMPTANT', 109700, 300, '')]; // inventé
  assert.ok(pv(run({ ops: vide })).raisons.includes(RAISONS_INVENTAIRE.plusValueAchat));
  // l'achat passé hors des journaux d'inventaire : aucune pièce prouvée ne cite l'opération o1
  const horsInv = [...achat('A', '2030-03-02', 100000, 200).map((x) => ({ ...x, journal: 'BQ' })), ...vente('V', '2030-04-02', 110000, 300), ...constat('2030-04-02', 10000)]; // inventé
  assert.ok(pv(run({ ec: horsInv })).raisons.includes(RAISONS_INVENTAIRE.plusValuePieces));
  assert.ok(pv(run({ ops: [...OPS, op('o9', '2030-06-02', 'VENTE COMPTANT', 1000, 10)] })).raisons.includes(RAISONS_INVENTAIRE.plusValueVente)); // inventé
});
