// Lot A63f2 (action 63, 24/12/2026) : dans un seul mois, seul le mois entier explique ; commission commune à deux produits : aucune cause.
// Écrit avant le code. Cas : docs/lancements/LOT-A63f2.json. Montants, dates et comptes de biens inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerFec, VERSION_FEC_COMPTES } from '../compta/preuves/fec-comptes.js';

const CFG = { comptes: { A: '512010' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
const V = '706910', T = '622910', P = '467910', AUTRE = '708910', BN = 'brut-ou-net', RG = 'regroupement';
/** @typedef {[string, string, ...[string, number][]]} Ecriture source, date, puis [compte, montant signé] */
const debit = (/** @type {number} */ m) => ({ debit: Math.max(m, 0), credit: Math.max(-m, 0) });
/** types des causes trouvées @param {Ecriture[]} app @param {Ecriture[]} cab */
function types(app, cab) {
  const ecritures = app.map(([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m]) => ({ compte, ...debit(m), statut: 'reliee' })) })), /** @type {any} */ balance = {};
  for (const l of ecritures.flatMap((e) => e.lignes)) { const b = (balance[l.compte] ??= { debit: 0, credit: 0, solde: 0 }); b.debit += l.debit; b.credit += l.credit; b.solde += l.debit - l.credit; }
  const fec = cab.flatMap(([ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${ecriture}-${i}`, journal: 'VE', ecriture, date, compte, libelle: 'x', ...debit(m) })));
  const r = comparerFec(/** @type {any} */ ({ an: 2031, cfg: CFG, journal: { ecritures, balance, prets: [], raisons: [], statut: 'brouillon' }, fec, biensQuotePart: [], dotationsEcartees: [], calculees: true }));
  assert.equal(r.erreur ?? null, null);
  return r.resultat.passage.map((/** @type {any} */ k) => k.type).sort();
}
/** vente de l'appli : brut, commission @returns {Ecriture} */
const S = (/** @type {string} */ n, /** @type {string} */ jour, /** @type {number} */ brut, com = 0) => [`vente|${n}`, `2031-${jour}`, [V, -brut], ...(com ? [/** @type {[string, number]} */ ([T, com])] : []), [P, brut - com]];
/** ligne nette du cabinet @returns {Ecriture} */
const K = (/** @type {string} */ n, /** @type {string} */ jour, /** @type {number} */ m) => [n, `2031-${jour}`, [V, -m], ['108000', m]];

test('ventes seules d\'un seul mois, ligne du cabinet après le délai : aucune cause ; dans le délai, le mois explique', () => {
  const app = [S('a', '05-03', 900, 100), S('b', '05-20', 700, 90)];
  assert.deepEqual(types(app, [K('1', '12-31', 1410)]), []);
  assert.deepEqual(types(app, [K('1', '06-01', 1410)]), [BN]);
  assert.equal(VERSION_FEC_COMPTES, 'fec-comptes-7'); // fusion de causes-pret-expliquees-1 et a-part-1
});

test('mois incomplet, une vente déjà rapprochée : aucune cause pour l\'autre', () => {
  assert.deepEqual(types([S('a', '05-03', 900, 100), S('b', '05-20', 333)], [K('1', '05-20', 333), K('2', '06-01', 800)]), []);
});

test('encaissements égaux d\'un seul mois, incomplet ou hors délai : aucune cause ; mois entier dans le délai : gardée', () => {
  const app = [S('a', '05-03', 80), S('b', '05-20', 80)];
  assert.deepEqual(types([...app, S('c', '05-21', 333)], [K('1', '05-21', 333), K('2', '06-01', 160)]), []);
  assert.deepEqual(types(app, [K('1', '12-31', 160)]), []);
  assert.deepEqual(types(app, [K('1', '06-01', 160)]), [RG]);
  assert.deepEqual(types([S('a', '05-03', 80), S('b', '05-20', 15)], [K('1', '05-31', 95)]), [RG]);
});

test('deux ventes égales et une troisième dans le mois, deux lignes du cabinet possibles : aucune cause, comme avant', () => {
  assert.deepEqual(types([S('a', '05-03', 80), S('b', '05-20', 80), S('c', '05-21', 50)], [K('1', '06-01', 160), K('2', '06-01', 210)]), []);
});

test('vente et autre produit avec une commission commune : aucune cause ; sans commission : gardée', () => {
  const app = (/** @type {number} */ com) => /** @type {Ecriture[]} */ ([S('a', '05-03', 900, 100), ['vente|b', '2031-05-20', [V, -700], [AUTRE, -60], ...(com ? [[T, com]] : []), [P, 760 - com]]]);
  assert.deepEqual(types(app(90), [K('1', '06-01', 1410)]), []);
  assert.deepEqual(types(app(0), [K('1', '06-01', 1500)]), [BN]);
});

test('plusieurs mois : la ligne annuelle et les loyers égaux de l\'année restent expliqués', () => {
  assert.deepEqual(types([S('a', '02-03', 900, 100), S('b', '07-20', 700, 90)], [K('1', '12-31', 1410)]), [BN]);
  const mm = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')), app = mm.flatMap((m) => [S(`x${m}`, `${m}-05`, 80), S(`y${m}`, `${m}-06`, 25)]);
  assert.deepEqual(types(app, [K('1', '12-31', 960), K('2', '12-31', 300)]), [RG, RG]);
});
