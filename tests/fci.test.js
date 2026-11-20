// 20/11 : outil FCI — le bilan 2025 se recalcule exactement, l'estimation 2026 lit la base commune.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { etatFci, estimer2026 } = await import('../api/_fci.js');
const { BASE, fusion } = await import('../api/_commun.js');

test('bilan 2025 : charges et produits redonnent la perte (−41 422 €) et le résultat fiscal (−31 825 €)', () => {
  const e = etatFci();
  assert.ok(e.a2025.controleOk);
  assert.ok(e.a2025.controleFiscal);
  assert.ok(e.a2025.communOk);
});

test('estimation 2026 : perte, pas d’impôt, pertes à reporter 262 863 €', () => {
  const e = estimer2026();
  assert.equal(e.resultat, -13416);
  assert.equal(e.impot, 0);
  assert.equal(e.deficitsReportes, 262863);
  assert.equal(estimer2026(BASE, { loyerToutLAnnee: true }).resultat, -17411);
});

test('le PER vient de la base commune : une correction change l’estimation', () => {
  const b = fusion(BASE, { 'flux.per_ag2r.annees.2026': 0 });
  assert.equal(estimer2026(b).resultat, -13416 + 3688);
});

test('les pertes passées effacent un gros bénéfice futur', () => {
  assert.equal(estimer2026(BASE, { missions: 200000 }).impot, 0);
});
