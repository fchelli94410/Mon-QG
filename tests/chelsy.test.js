// 20/11 : outil Chelsy Invest — le bilan 2025 se recalcule exactement, l'estimation 2026 lit la base commune.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testVraisSocietes } from './aide-reglages-prives.js';
const { etatChelsy, estimerAnnee, impotSocietes } = await import('../api/_chelsy.js');
const { BASE, fusion } = await import('../api/_commun.js');

testVraisSocietes('bilan 2025 : charges et produits redonnent le bénéfice (4 349 €) et le résultat fiscal (−226 €)', () => {
  const e = etatChelsy();
  assert.ok(e.anClos.controleOk);
  assert.ok(e.anClos.controleFiscal);
  assert.equal(e.anClos.loyerCommun, 2988);
});

testVraisSocietes('estimation 2026 : à peu près à l’équilibre, pas d’impôt', () => {
  const e = estimerAnnee();
  assert.equal(e.resultat, -46);
  assert.equal(e.impot, 0);
  assert.equal(estimerAnnee(BASE, { loyerToutLAnnee: false }).resultat, 452);
});

testVraisSocietes('le loyer vient de la base commune : une correction change l’estimation', () => {
  const b = fusion(BASE, { 'flux.loyer_bureau_sm_chelsy.annees.2026': 0 });
  assert.equal(estimerAnnee(b, { loyerToutLAnnee: false }).resultat, 2942);
});

test('impôt sur les sociétés : 15 % jusqu’à 42 500 €', () => {
  assert.equal(impotSocietes(-500), 0);
  assert.equal(impotSocietes(10000), 1500);
  assert.equal(impotSocietes(50000), 6375 + 1875);
});
