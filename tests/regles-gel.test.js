// R1, R2 (étape 6, 05/12/2026) : règles rangées par année ; une règle gelée ne change plus (CP32).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FISCALITE_BRUT } from '../api/_config.js';
import { empreinteRegles, sansAnnees, gelsRompus, geler, reglesDeLAnnee } from '../api/_regles_gel.js';

const fisc = /** @type {any} */ (JSON.parse(JSON.stringify(FISCALITE_BRUT)));

test('R1 : chaque règle dit les années qu’elle couvre ; une règle 2027 ne change ni 2025 ni 2026', () => {
  assert.deepEqual(sansAnnees(fisc), []);
  const avant = [2025, 2026].map((a) => empreinteRegles(fisc, a));
  const f2 = { ...fisc, baremeIR2027: { annees: [2027], tranches: [[12000, 0]] } };
  assert.deepEqual([2025, 2026].map((a) => empreinteRegles(f2, a)), avant);
  assert.notEqual(empreinteRegles(f2, 2027), empreinteRegles(fisc, 2027));
  assert.ok(Object.keys(reglesDeLAnnee(fisc, 2025)).includes('baremeIR'));
});

test('R2 : année gelée puis règle modifiée = gel rompu (refus, alerte bloquante) ; config actuelle sans gel rompu', () => {
  assert.deepEqual(gelsRompus(fisc), [], 'aucune règle gelée n’a changé');
  const gele = { ...fisc, gels: geler(fisc, 2026, '2027-01-15') };
  assert.deepEqual(gelsRompus(gele), []);
  const modifie = { ...gele, pfu: { ...gele.pfu, taux: 0.5 } };
  assert.equal(gelsRompus(modifie)[0].an, 2026);
  const autre = { ...gele, baremeIR: { ...gele.baremeIR, note2: 'x' } }; // baremeIR couvre 2025 seulement
  assert.deepEqual(gelsRompus(autre), [], 'changer une règle 2025 ne rompt pas le gel 2026');
});
