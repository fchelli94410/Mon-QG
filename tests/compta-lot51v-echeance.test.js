// Lot 51v (étape 51, 23/12/2026) : la règle « échéance de prêt » (config/decisions-compta.json › lmnp-echeance-pret), un essai par phrase,
// avec le résultat attendu écrit en clair. Prêts, tableaux, montants (centimes entiers), dates et libellés : tous inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFGC, LCL, CA, NUM, APRES, J, T, ep, jambes, banque, pret, codes, solde } from './aide-journal-prets.js';

const P = (o = {}, autres = CFGC.prets.slice(1)) => ({ cfgc: { prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'], compte_differes: '164890', delai_retard_jours: 7, ...o }, ...autres] } });
const ecrits = (/** @type {any} */ j) => ep(j).map((/** @type {any} */ e) => [e.date, ...jambes(e)]);
const rien = (/** @type {any} */ j, /** @type {RegExp} */ raison) => { assert.equal(j.erreur, undefined); assert.deepEqual(ecrits(j), []); assert.match(String(pret(j).raison), raison); };
const ouverture = (/** @type {number} */ differes) => ({ ouvertures: [{ compte: '213000', debit: 100000 + differes, credit: 0 }, { compte: '164900', debit: 0, credit: 100000 }, ...(differes ? [{ compte: '164890', debit: 0, credit: differes }] : [])] }); // inventé

test('échéance : capital seul au 164, intérêts au 661, assurance au 616, à la date imprimée', () => {
  const j = J([['p1', '2031-03-05', -1130]], [T('p1')], { p1: LCL(100000, [['2031-03-05', 1000, 100, 30], APRES]) });
  assert.deepEqual(ecrits(j), [['2031-03-05', ['661900', 100, 0], ['616900', 30, 0], ['164900', 0, 130]]]);
  assert.equal(solde(j, '164900'), -99000, 'emprunt diminué du capital seul');
});

test('assurance du prêt : à prouver tant que l\'offre de prêt n\'est pas lue', () => {
  const x = ep(J([['p1', '2031-03-05', -1130]], [T('p1')], { p1: LCL(100000, [['2031-03-05', 1000, 100, 30], APRES]) }))[0].lignes.find((/** @type {any} */ l) => l.compte === '616900');
  assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /offre de prêt/);
});

test('prêt hors du bilan : même débit et même tableau, aucun partage', () => {
  const t = LCL(100000, [['2031-03-05', 1000, 100], APRES]);
  assert.equal(ep(J([['p1', '2031-03-05', -1100]], [T('p1')], { p1: t })).length, 1);
  const j = J([['p-prive', '2031-03-05', -1100]], [T('p-prive')], { 'p-prive': t }); assert.equal(j.erreur, undefined);
  assert.equal(ep(j).length, 0); assert.equal(pret(j, 'p-prive'), undefined);
});

/** échéance payée avant l'exercice : aucun intérêt reporté dû au 1er janvier ; prêt de 100 500, donc 100 000 dus à l'ouverture (inventé) */
const AVANT = ['2030-12-15', 500, 10];
// pause : deux mois reportés, puis paiement de 270 d'intérêts dont 180 reportés
const PAUSE = [AVANT, ['2031-02-05', 90], ['2031-03-05', 90], ['2031-04-05', 10000, 270, 180], ['2032-01-05', 10000, 80]];
test('pause : intérêts reportés en charge à leur date, emprunt augmenté d\'autant, jamais recomptés au remboursement', () => {
  const j = J([['p1', '2031-04-05', -10270]], [T('p1', 'ca')], { p1: CA(100500, PAUSE) });
  assert.deepEqual(ecrits(j), [['2031-02-05', ['661900', 90, 0], ['164900', 0, 90]], ['2031-03-05', ['661900', 90, 0], ['164900', 0, 90]], ['2031-04-05', ['661900', 90, 0], ['164900', 0, 90]]]);
  assert.equal(solde(j, '661900'), 270); assert.equal(solde(j, '164900'), -90000);
});

test('pause : intérêts reportés à prouver, des frais peuvent y être compris', () => {
  const x = ep(J([['p1', '2031-04-05', -10270]], [T('p1', 'ca')], { p1: CA(100500, PAUSE) }))[0].lignes[0];
  assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /frais/);
});

test('prêt d\'un bien à un tiers : un tiers de chaque part au bilan et en charge, le reste du débit au 108', () => {
  const j = J([['p1', '2031-03-05', -3390]], [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: LCL(100000, [['2031-03-05', 3000, 300, 90], APRES]) });
  assert.deepEqual(ecrits(j), [['2031-03-05', ['661900', 100, 0], ['616900', 30, 0], ['108000', 2260, 0], ['164900', 0, 2390]]]);
  assert.equal(solde(j, '164900'), -99000, 'le capital du bien privé ne diminue pas l\'emprunt');
});

test('part privée : fraction en taux, ou bien à usage mixte sans fraction : rien de partagé', () => {
  const l = [['p1', '2031-03-05', -1100]], t = { p1: LCL(100000, [['2031-03-05', 1000, 100], APRES]) };
  rien(J(l, [T('p1', 'lcl', { quotePart: 'vieux' })], t), /quote-part/);
  rien(J(l, [T('p1')], t, { biensQuotePart: ['b1'] }), /usage mixte/);
});

// différés hors du restant dû : deux mois reportés, payés le mois suivant
const HORS = [AVANT, ['2031-06-05', 0, 0, 0, 0, 98], ['2031-07-05', 0, 0, 0, 0, 195], ['2031-08-05', 1000, 291], APRES];
test('intérêts reportés hors du restant dû : charge à leur date contre le 1648 du prêt ; au paiement le 1648 est soldé et le 164 ne garde que le capital', () => {
  const j = J([['p1', '2031-08-05', -1291]], [T('p1')], { p1: LCL(100500, HORS) }, P());
  assert.deepEqual(ecrits(j), [['2031-06-05', ['661900', 98, 0], ['164890', 0, 98]], ['2031-07-05', ['661900', 97, 0], ['164890', 0, 97]], ['2031-08-05', ['661900', 96, 0], ['164890', 195, 0], ['164900', 0, 291]]]);
  assert.deepEqual([solde(j, '164890'), solde(j, '164900')], [0, -99000]);
});

test('sous-compte des intérêts reportés : commence par 1648, propre au prêt, ni un emprunt ni les intérêts courus de fin d\'année', () => {
  const j = (/** @type {any} */ o, /** @type {any[]} */ autres = CFGC.prets.slice(1)) => J([['p1', '2031-08-05', -1291]], [T('p1')], { p1: LCL(100500, HORS) }, P(o, autres));
  assert.equal(ep(j({})).length, 3);
  rien(j({ compte_differes: '168890' }), /illisible/);
  rien(j({ compte_differes: '164800' }), /fin d'année/);
  rien(j({}, [{ id: 'p2', bien: 'b2', comptes: ['164890'] }]), /d'un emprunt/);
  rien(j({}, [{ id: 'p2', bien: 'b2', comptes: ['164910'], compte_differes: '164890' }]), /pour deux prêts/);
});

test('intérêts reportés encore dus au 31 décembre : le solde du 1648 est gardé', () => {
  const j = J([], [T('p1')], { p1: LCL(100500, [AVANT, ['2031-12-05', 0, 0, 0, 0, 40], ['2032-01-05', 1000, 130]]) }, P());
  assert.deepEqual(ecrits(j), [['2031-12-05', ['661900', 40, 0], ['164890', 0, 40]]]); assert.equal(solde(j, '164890'), -40);
});

test('intérêts reportés dus à l\'ouverture : jamais rechargés, et seulement contre un à-nouveau du même montant', () => {
  const j = (/** @type {number} */ an) => J([['p1', '2031-01-05', -1150]], [T('p1')], { p1: LCL(100000, [['2030-12-20', 0, 0, 0, 0, 50], ['2031-01-05', 1000, 150], APRES]) }, { ...P(), ...ouverture(an) });
  assert.deepEqual(ecrits(j(50)), [['2031-01-05', ['661900', 100, 0], ['164890', 50, 0], ['164900', 0, 150]]]);
  assert.equal(solde(j(50), '661900'), 100);
  rien(j(0), /sans à-nouveau/); rien(j(49), /sans à-nouveau/); rien(j(51), /sans à-nouveau/);
});

test('intérêts reportés ajoutés au capital dans l\'exercice : rien de partagé', () => {
  const t = ['MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 0,50', // inventé
    'DBL 01/12/2030   0,00   0,00   0,00   0,00   0,00   1 000,00   0,00   1 000,00', 'ECH 05/04/2031   0,00   0,00   0,00   0,00   0,00   1 000,00   0,00   1 000,00', // inventé
    'ECH 05/05/2031   0,00   0,00   0,00   0,00   0,00   1 000,00   0,50   1 000,50', 'ECH 05/06/2031   0,00   0,00   0,00   0,00   0,00   1 000,50   0,00   1 000,50', // inventé
    'ECH 05/01/2032   1,00   0,01   0,00   0,00   1,01   999,50   0,00   999,50'].join('\n'); // inventé
  rien(J([], [T('p1')], { p1: t }, P()), /capitalisés/);
});

test('débit d\'un centime de plus ou de moins que l\'échéance : rien de partagé pour elle, les autres le sont', () => {
  const t = { p1: LCL(100000, [['2031-03-05', 1000, 100], ['2031-04-05', 1000, 99], APRES]) }, j = (/** @type {number} */ m) => J([['p1', '2031-03-05', -m], ['p1', '2031-04-05', -1099]], [T('p1')], t);
  assert.deepEqual(ecrits(j(1100)).map((/** @type {any} */ x) => x[0]), ['2031-03-05', '2031-04-05']);
  for (const m of [1099, 1101]) { assert.deepEqual(ecrits(j(m)).map((/** @type {any} */ x) => x[0]), ['2031-04-05'], String(m)); assert.equal(banque(j(m), 1).statut, 'a-prouver'); assert.match(banque(j(m), 1).raison, /différent de l'échéance/); }
});

test('échéance payée en deux débits : partagée à la date imprimée si la somme est juste et dans le délai de retard', () => {
  const j = (/** @type {number} */ reste, date = '2031-03-12', o = {}) => J([['p1', '2031-03-05', -600], ['p1', date, -reste, 'SOLDE RETARD PRET']], [T('p1')], { p1: LCL(100000, [['2031-03-05', 1000, 100], APRES]) }, P(o));
  assert.deepEqual(ecrits(j(500)), [['2031-03-05', ['661900', 100, 0], ['164900', 0, 100]]]);
  for (const x of [j(499), j(501), j(500, '2031-03-13')]) assert.deepEqual(ecrits(x), []);
  assert.deepEqual(ecrits(j(500, '2031-03-12', { delai_retard_jours: undefined })), [], 'délai non déclaré');
});

// débit rendu : le 5 décembre, le nouveau tableau n'imprime que l'assurance
const TB = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-11-07' } }), T('t2', 'lcl-num', { pretDe: 'p1', periode: { du: '2031-11-08' } })];
const X = { t1: LCL(100000, [['2031-11-05', 1000, 99], ['2031-12-05', 1000, 98], APRES]), t2: NUM(99000, '2031-11-07', [['2031-12-05', 0, 0, 25], ['2032-01-05', 0, 0, 25]]) };
const DEBITS = [['p1', '2031-11-05', -1099], ['p1', '2031-12-05', -1098]], RENDU = (date = '2031-12-09', /** @type {number} */ m = 1098, lib = 'RBT ECHE 05122031') => ['p1', date, m, lib];
test('échéance débitée puis rendue : débit et crédit s\'annulent au 164, aucun partage de cette échéance', () => {
  const j = J([...DEBITS, RENDU()], TB, X, P());
  assert.deepEqual(ecrits(j), [['2031-11-05', ['661900', 99, 0], ['164900', 0, 99]]]); assert.equal(solde(j, '164900'), -99000);
  for (const n of [2, 3]) assert.deepEqual([banque(j, n).compte, banque(j, n).statut], ['164900', 'reliee']);
});

test('débit rendu égal à la seule assurance imprimée ce jour-là : la paire s\'annule, l\'assurance n\'est pas déduite', () => {
  const j = J([DEBITS[0], ['p1', '2031-12-05', -25], RENDU('2031-12-09', 25)], TB, X, P());
  assert.equal(solde(j, '616900'), 0); assert.deepEqual(ecrits(j).map((/** @type {any} */ x) => x[0]), ['2031-11-05']);
});

test('débit rendu : chaque condition manquante refuse tout le prêt, avec sa raison', () => {
  rien(J([...DEBITS, RENDU()], [T('t1', 'lcl', { pretDe: 'p1' })], { t1: X.t1 }, P()), /imprime du capital ou des intérêts/);
  for (const [k, i] of [[1000, 0], [0, 98]]) rien(J([DEBITS[0], ['p1', '2031-12-05', -(k + i)], RENDU('2031-12-09', k + i)], [T('t1', 'lcl', { pretDe: 'p1' })], { t1: LCL(100000, [['2031-11-05', 1000, 99], ['2031-12-05', k, i], APRES]) }, P()), /imprime du capital ou des intérêts/);
  rien(J([...DEBITS, RENDU('2031-12-09', 1097)], TB, X, P()), /aucun débit du même montant/);
  rien(J([...DEBITS, RENDU('2031-12-09', 1098, 'RBT ECHE 06122031')], TB, X, P()), /aucun débit du même montant/);
  rien(J([...DEBITS, RENDU('2031-12-09', 1098, 'REMBOURSEMENT')], TB, X, P()), /sans date/);
  for (const d of ['2031-12-05', '2031-12-04']) rien(J([...DEBITS, RENDU(d)], TB, X, P()), /antérieur/);
  for (const n of [1, 2]) rien(J([...DEBITS, RENDU()], TB, X, { ...P(), classe: (/** @type {number} */ i) => (i === n ? { statut: 'a-prouver', raison: 'x' } : null) }), /pas écrit/);
});

test('débit rendu un jour sans tableau en vigueur : rien de partagé, la raison le dit', () => {
  const t = LCL(100000, [['2030-12-05', 1000, 100], ['2031-01-05', 1000, 99], APRES]);
  rien(J([['p1', '2031-01-05', -1099], ['p1', '2031-06-05', -500], ['p1', '2031-06-09', 500, 'RBT ECHE 05062031']], [T('p1', 'lcl', { periode: { au: '2031-05-31' } })], { p1: t }, P()), /aucun tableau en vigueur/);
});

test('écritures de fin d\'année absentes : le journal le dit, les intérêts courus manquent', () => {
  const t = { p1: LCL(100000, [['2031-03-05', 1000, 100], APRES]) }, l = [['p1', '2031-03-05', -1100]];
  assert.ok(codes(J(l, [T('p1')], t)).includes('ecritures-de-fin-d-annee-non-fournies'));
});
