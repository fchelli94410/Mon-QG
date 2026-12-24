// Lot prets-credit-tiers-1 (24/12/2026, étape 77) : un virement reçu d'un tiers au plus tard le jour du débit ne met pas l'échéance de prêt en doute.
// Un essai par cas de docs/lancements/LOT-prets-credit-tiers-1.json. Tableaux, montants (centimes), dates et libellés : tous inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { C, CA, CFG, CFGC, J, L, LCL, NUM, T, banque, ep, fige, pret } from './aide-journal-prets.js';

const REEL = createRequire(import.meta.url)('../config/journal-entites.json').lmnp.credit_tiers;
/** réglage réel, la banque « A » des essais prend le nom inventé d'une banque du réglage */
const TIERS = { ...REEL, banques: { A: REEL.banques.CA } }, VIR = '05.06 Virement Banque Inventée | Vir Carte Magasin';
const JUIN = CA(100000, [['2031-05-05', 10000, 110], ['2031-06-05', 10000, 100], ['2031-07-05', 10000, 90], ['2032-01-05', 10000, 80]]);
const TROIS = [['p1', '2031-05-05', -10110], ['p1', '2031-06-05', -6000], ['p1', '2031-06-05', -3000], ['p1', '2031-06-10', -1100, 'ECH PRET SOLDE RETARD PRET 0042'], ['p1', '2031-07-05', -10090]];
const P1 = { id: 'p1', bien: 'b1', comptes: ['164900'], compte_differes: '164890', delai_retard_jours: 7 };
/** journal avec des crédits que rien ne classe : [date, montant, libellé] */
const joue = (/** @type {any[]} */ credits, /** @type {any} */ reglage = TIERS, debits = TROIS, texte = JUIN) => {
  const l = [...debits, ...credits.map((c) => ['?', ...c])], bq = l.map(([, d, m, lib], i) => ({ ...L(i + 1, d, m), ...(l[i].length > 3 ? { libelle: lib } : {}) }));
  return J(debits, [T('p1', 'ca')], { p1: texte }, { cfgc: { prets: [P1, ...CFGC.prets.slice(1)] }, cfg: { ...CFG, credit_tiers: reglage }, banque: bq, classement: debits.map((x, i) => C(bq[i], x[0])) });
};
const RENDUE = /crédit à prouver du même montant/;
const partagee = (/** @type {any} */ j) => { assert.equal(j.erreur, undefined); assert.deepEqual([pret(j).complet, pret(j).echeances_peut_etre_rendues], [true, 0]); for (const n of [2, 3, 4]) assert.deepEqual([banque(j, n).statut, banque(j, n).raison], ['reliee', null]); };
const doute = (/** @type {any} */ j, n = 1) => { assert.equal(j.erreur, undefined); assert.deepEqual([pret(j).complet, pret(j).echeances_peut_etre_rendues], [false, n]); assert.equal(ep(j).length, 3, 'aucune écriture perdue'); };

test('virement d\'un tiers le même jour ou la veille du débit : échéance en trois débits partagée ; le virement reste à justifier', () => {
  for (const d of ['2031-06-05', '2031-06-04']) { const j = joue([[d, 3000, VIR]]); partagee(j); const v = banque(j, 6); assert.equal(v.statut, 'a-prouver'); assert.ok(v.raison); assert.doesNotMatch(v.raison, RENDUE); }
  assert.deepEqual(ep(joue([['2031-06-05', 3000, VIR]])), ep(joue([])), 'mêmes écritures que sans le crédit');
});

test('même virement après le débit : doute gardé', () => {
  for (const d of ['2031-06-06', '2031-06-20']) { const j = joue([[d, 3000, VIR]]); doute(j); for (const n of [2, 3, 4]) assert.match(banque(j, n).raison, RENDUE); }
});

test('libellé qui n\'est pas un virement reçu, mot de retour, d\'échéance ou de prêt : doute gardé, accents et majuscules compris', () => {
  for (const lib of ['05.06 Remise de chèque', 'AVOIR CARTE', '05.06 Virement émis Untel', 'VIREMENT VERS UNTEL', '05.06 VIREMENT ANNULÉ', 'Virement Rejet prélèvement', 'VIR RETOUR UNTEL', 'Virement Remboursement', 'VIR RBT UNTEL', 'Virement extourne', 'Virement régularisation', 'Virement Échéance 05/06', 'VIR ECH 0042', 'Virement prêt 0042', 'Vir impayé', 'Virement contre-passation', 'Virement restitution', 'VIR REJ PAPIER', 'VIREMENT REMB 0042', 'VIREMENT ANN PAPIER', 'Virement refusé', 'VIR PRLV 0042', 'Virement prélèvement', 'VIR RMB UNTEL', 'Virement mensualité', 'Virement crédit immobilier', 'Virement permanent Untel']) doute(joue([['2031-06-05', 3000, lib]]));
});

test('virement qui nomme la banque du compte débité, ou banque absente du réglage : doute gardé', () => {
  for (const lib of ['Virement Crédit Agricole', 'VIR CRCAM ILE INVENTEE', '05.06 Virement CA Inventé', 'VIR C.A. INVENTE']) doute(joue([['2031-06-05', 3000, lib]]));
  doute(joue([['2031-06-05', 3000, VIR]], { ...TIERS, banques: { B: 'x' } }));
});

test('libellé vide ou absent : doute gardé ; crédit sans date lisible : jamais pris pour un virement d\'un tiers', () => {
  for (const lib of ['', '   ', null]) doute(joue([['2031-06-05', 3000, lib]]));
  for (const d of ['', null, '2031-06-31']) { const j = joue([[d, 3000, VIR]]); assert.equal(j.erreur, undefined); assert.equal(pret(j).complet, false); }
});

test('deux crédits du même montant, l\'un d\'un tiers, l\'autre non : doute gardé', () => { doute(joue([['2031-06-05', 3000, VIR], ['2031-06-12', 3000, 'AVOIR']])); doute(joue([['2031-06-05', 3000, VIR], ['2031-06-12', 3000, VIR]])); });

test('crédit du montant de l\'échéance entière : au plus tard le jour du premier débit, pas de doute ; après, doute', () => { partagee(joue([['2031-06-05', 10100, VIR]])); doute(joue([['2031-06-08', 10100, VIR]])); });

test('deux échéances du même montant, virement entre les deux : la première garde le doute, la seconde est partagée', () => {
  const x = CA(100000, [['2031-05-05', 10000, 100], ['2031-06-05', 10000, 100], ['2032-01-05', 10000, 80]]), j = joue([['2031-05-20', 10100, VIR]], TIERS, [['p1', '2031-05-05', -10100], ['p1', '2031-06-05', -10100]], x);
  assert.equal(pret(j).echeances_peut_etre_rendues, 1); assert.match(banque(j, 1).raison, RENDUE); assert.equal(banque(j, 2).statut, 'reliee'); assert.equal(ep(j).length, 2);
});

test('deux débits partiels égaux et un virement entre les deux : toute l\'échéance garde le doute', () => {
  const deux = [TROIS[0], ['p1', '2031-06-05', -7100], ['p1', '2031-06-05', -1500], ['p1', '2031-06-10', -1500, 'ECH PRET SOLDE RETARD PRET 0042'], TROIS[4]];
  assert.equal(pret(joue([], TIERS, deux)).complet, true); const j = joue([['2031-06-08', 1500, VIR]], TIERS, deux); doute(j); for (const n of [2, 3, 4]) assert.match(banque(j, n).raison, RENDUE);
});

test('échéance en un seul débit, virement d\'un tiers le même jour : partagée ; le lendemain : doute', () => { partagee(joue([['2031-05-05', 10110, VIR]])); doute(joue([['2031-05-06', 10110, VIR]])); });

test('réglage absent, vide ou motif invalide : comportement d\'avant, journal gardé', () => {
  for (const r of [null, false, {}, 3, { ...TIERS, motif: '(' }, { ...TIERS, sauf: '' }, { ...TIERS, sauf: undefined }, { ...TIERS, banques: null }, { ...TIERS, banques: { A: '[' } }]) doute(joue([['2031-06-05', 3000, VIR]], r));
});

test('aucun crédit du même montant : mêmes écritures et même résumé avec ou sans le réglage', () => { for (const c of [[], [['2031-06-05', 2999, VIR]]]) assert.deepEqual(fige(joue(c)), fige(joue(c, null))); });

test('crédit déjà apparié à son débit par sa date « ECHE » : paire annulée, avec ou sans le réglage', () => {
  const vieux = LCL(100000, [['2031-10-05', 1000, 100], ['2031-11-05', 1000, 99], ['2031-12-05', 1000, 98], ['2032-01-05', 100, 1]]), neuf = NUM(98000, '2031-11-07', [['2031-12-05', 0, 0, 25], ['2032-01-05', 0, 0, 25]]);
  const tabs = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-11-07' } }), T('t2', 'lcl-num', { pretDe: 'p1', periode: { du: '2031-11-08' } })], d = [['p1', '2031-10-05', -1100], ['p1', '2031-11-05', -1099], ['p1', '2031-12-05', -1098], ['p1', '2031-12-09', 1098, 'RBT ECHE 05122031 X9']];
  const o = (/** @type {any} */ r) => J(d, tabs, { t1: vieux, t2: neuf }, { cfg: { ...CFG, credit_tiers: r }, cfgc: { prets: [P1, ...CFGC.prets.slice(1)] } }), a = o(TIERS), b = o(null);
  assert.equal(a.erreur, undefined); assert.deepEqual(a.ecritures, b.ecritures); assert.deepEqual(a.prets, b.prets); for (const n of [3, 4]) assert.equal(banque(a, n).statut, 'reliee');
});

test('réglage réel : chaque compte suivi a sa banque, chaque motif se lit', () => {
  const comptes = Object.keys(createRequire(import.meta.url)('../config/journal-entites.json').lmnp.comptes); assert.deepEqual(Object.keys(REEL.banques).sort(), comptes.sort());
  for (const m of [REEL.motif, REEL.sauf, ...Object.values(REEL.banques)]) assert.ok(new RegExp(m));
});
