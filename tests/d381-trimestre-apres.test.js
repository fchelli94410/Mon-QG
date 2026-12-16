// D381 (16/12/2026, FCI « Ce qui manque ») : le relevé trimestriel du compte-titres T4 était « manque » dès le 11/12, alors que
// la banque l'émet après la fin du trimestre (relevé T3 lu : « situation au 30.09.2026 », émis « le 07 octobre 2026 »).
// Règle : un document trimestriel marqué « apresTrimestre » a pour limite la fin du trimestre + sa marge (sinon : inchangé).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cases } from '../api/_lmnp.js';

const doc = (apres) => ({ id: 'x', freq: 'trimestre', marge: 11, mots: /releve titres/i, ...(apres ? { apresTrimestre: true } : {}) });

test('BLOQUANT D381 : T4 émis après le trimestre : « à venir » le 16/12, limite 11/01 de l’année suivante', () => {
  const t4 = cases(doc(true), [], 2026, '2026-12-16').find((c) => c.periode === '2026-T4');
  assert.equal(t4.etat, 'a_venir');
  assert.equal(t4.limite, '2027-01-11');
  const t3 = cases(doc(true), [], 2026, '2026-12-16').find((c) => c.periode === '2026-T3');
  assert.equal(t3.limite, '2026-10-11');
});

test('BLOQUANT D381 : sans « apresTrimestre », limite inchangée (fin de l’avant-dernier mois + marge)', () => {
  const t4 = cases(doc(false), [], 2026, '2026-12-16').find((c) => c.periode === '2026-T4');
  assert.equal(t4.limite, '2026-12-11');
});

// D381 (suite) : l'avis de couponnement est émis après le coupon (avis lu « Le 02 novembre 2026 », « Du 31.07.2026 au 02.11.2026 »,
// coupon STMicroelectronics net 8,07 = relevé espèces titres du 02/10). Daté des premiers jours d'un mois (≤ 12), il couvre le mois d'avant.
test('BLOQUANT D381 : avis de couponnement daté du 02/11 = coupons d’octobre ; avis du 31/07 = juillet', () => {
  const coupons = { id: 'coupons', freq: 'mois', mois: [7, 10, 11], jour: 28, marge: 11, activite: true, mots: /couponnement/i, couvrePrecedent: true };
  const f = (nom) => ({ id: nom, nom, lien: null });
  const r = cases(coupons, [f('2026-11-02 - Avis couponnement CA titres - FCI.pdf'), f('2026-07-31 - Avis couponnement CA titres - FCI.pdf')], 2026, '2026-12-16');
  assert.equal(r.find((c) => c.periode === '2026-10').etat, 'ok');
  assert.equal(r.find((c) => c.periode === '2026-07').etat, 'ok');
  assert.notEqual(r.find((c) => c.periode === '2026-11').etat, 'ok');
});
