// Lot C2-37f : cause de l'écart du résultat avant IS (feuille de route, action 37) = somme exacte des écarts des comptes de résultat,
// chacun avec sa cause ; sinon aucune cause. Comptes et montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparer } from '../compta/faits/journal-entite.js';

const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const t = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit });

test('37f-1 : résultat avant IS égal = aucune cause ; écart = somme des écarts causés des comptes 6 / 7 = « ecarts-des-comptes »', () => {
  const j = { balance: { 512000: b(500, 0), 706000: b(0, 300), 768000: b(0, 200, 'a-prouver'), 627000: b(100, 0) }, auxiliaires: {}, ecritures: [] };
  const eg = comparer(j, { totaux: { 512000: t(500, 0), 706000: t(0, 300), 768000: t(0, 200), 627000: t(100, 0) } }, {});
  assert.equal(eg.resultat_avant_is.egal, true); assert.equal(eg.resultat_avant_is.cause, null); assert.deepEqual(eg.resultat_avant_is.ecarts_comptes, []);
  const ec = comparer(j, { totaux: { 512000: t(500, 0), 706000: t(0, 300), 768000: t(0, 150), 627000: t(100, 0) } }, {});
  assert.equal(ec.resultat_avant_is.appli - ec.resultat_avant_is.gl, 50);
  assert.equal(ec.resultat_avant_is.cause, 'ecarts-des-comptes');
  assert.deepEqual(ec.resultat_avant_is.ecarts_comptes, [{ compte: '768000', ecart: 50, cause: 'a-prouver' }]);
});

test('37f-2 : un écart de compte sans cause, ou une somme différente, laisse le résultat sans cause', () => {
  // compte prouvé, deux côtés, soldes différents, aucune cause en config : écart sans cause
  const j = { balance: { 706000: b(0, 300), 627000: b(100, 0) }, auxiliaires: {}, ecritures: [] };
  const r = comparer(j, { totaux: { 706000: t(0, 250), 627000: t(100, 0) } }, {});
  assert.equal(r.sansCause, 1); assert.equal(r.resultat_avant_is.cause, null);
  // écart d'un compte 695 / 699 (IS) hors du résultat avant IS : n'entre pas dans la somme
  const j2 = { balance: { 706000: b(0, 300), 699500: b(0, 40, 'a-prouver') }, auxiliaires: {}, ecritures: [] };
  const r2 = comparer(j2, { totaux: { 706000: t(0, 300), 699500: t(0, 0) } }, {});
  assert.equal(r2.resultat_avant_is.egal, true); assert.equal(r2.resultat_avant_is.cause, null);
  // compte de l'appli rattaché par correspondance à un compte du grand livre d'une autre classe : exclu, la somme ne tombe pas juste
  const j3 = { balance: { 706000: b(0, 300), 471000: b(0, 0) }, auxiliaires: {}, ecritures: [] };
  const r3 = comparer({ ...j3, balance: { ...j3.balance, 768100: b(0, 20, 'a-prouver') } }, { totaux: { 706000: t(0, 300), 471000: t(0, 20) } }, { correspondance: { 768100: '471000' } });
  assert.notEqual(r3.resultat_avant_is.appli, r3.resultat_avant_is.gl); assert.equal(r3.resultat_avant_is.cause, null);
});
