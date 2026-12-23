// 20/11 : outil FCI — le bilan 2025 se recalcule exactement, l'estimation 2026 lit la base commune.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testVraisSocietes } from './aide-reglages-prives.js';
const { etatFci, estimerAnnee } = await import('../api/_fci.js');
const { BASE, fusion } = await import('../api/_commun.js');

testVraisSocietes('bilan 2025 : charges et produits redonnent la perte (−41 422 €) et le résultat fiscal (−31 825 €)', () => {
  const e = etatFci();
  assert.ok(e.anClos.controleOk);
  assert.ok(e.anClos.controleFiscal);
  assert.ok(e.anClos.communOk);
});

testVraisSocietes('estimation 2026 : perte, pas d’impôt, pertes à reporter 262 863 €', () => {
  const e = estimerAnnee();
  assert.equal(e.resultat, -13416);
  assert.equal(e.impot, 0);
  assert.equal(e.deficitsReportes, 262863);
  assert.equal(estimerAnnee(BASE, { loyerToutLAnnee: true }).resultat, -17411);
});

testVraisSocietes('le PER vient de la base commune : une correction change l’estimation', () => {
  const b = fusion(BASE, { 'flux.per_ag2r.annees.2026': 0 });
  assert.equal(estimerAnnee(b).resultat, -13416 + 3688);
});

testVraisSocietes('les pertes passées effacent un gros bénéfice futur', () => {
  assert.equal(estimerAnnee(BASE, { missions: 200000 }).impot, 0);
});
