// 05/12 : le dépôt gratuit en ligne n'existe qu'au réel simplifié ; la règle des plafonds se teste aux bornes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { regimeDepot } = await import('../api/_regime.js');
const { FISCALITE } = await import('../api/_config.js');

test('plafonds : source écrite et valeurs vérifiées le 05/12/2026', () => {
  const c = FISCALITE.regimeSimplifie;
  assert.match(c.source, /service-public\.fr/);
  assert.equal(c.plafonds.services['2026'], 286000);
  assert.equal(c.plafonds.meuble_tourisme_non_classe['2025'], 254000);
});

test('LMNP 2025 (88 955 €), FCI (42 055 €) : simplifié, dépôt gratuit', () => {
  assert.equal(regimeDepot(88955, 'meuble_tourisme_non_classe', 2025).statut, 'simplifie');
  assert.equal(regimeDepot(42055, 'services', 2025).statut, 'simplifie');
  assert.equal(regimeDepot(88955, 'meuble_tourisme_non_classe', 2025).marge, 254000 - 88955);
});

test('bornes : 80 % du plafond = à surveiller, plafond exact = encore simplifié, 1 € de plus = dépassé', () => {
  assert.equal(regimeDepot(228799, 'meuble_tourisme_non_classe', 2026).statut, 'simplifie'); // 286 000 x 0,8 = 228 800
  assert.equal(regimeDepot(228800, 'meuble_tourisme_non_classe', 2026).statut, 'a_surveiller');
  assert.equal(regimeDepot(286000, 'services', 2026).statut, 'a_surveiller');
  assert.equal(regimeDepot(286001, 'services', 2026).statut, 'depasse');
});

test('entrée inconnue ou invalide : erreur claire, jamais un résultat inventé', () => {
  assert.throws(() => regimeDepot(1000, 'services', 2031), /Plafond du réel simplifié inconnu/);
  assert.throws(() => regimeDepot(1000, 'autre', 2026), /inconnu/);
  assert.throws(() => regimeDepot(-1, 'services', 2026), /invalide/);
  assert.throws(() => regimeDepot('abc', 'services', 2026), /invalide/);
});

test('2033-E : exigée seulement au-dessus de 152 500 € de chiffre d’affaires (notice officielle)', async () => {
  const { exige2033E } = await import('../api/_regime.js');
  assert.match(FISCALITE.formulairesRSI.source, /2033-NOT-SD/);
  assert.equal(exige2033E(88955), false); // LMNP 2025
  assert.equal(exige2033E(42055), false); // FCI 2025
  assert.equal(exige2033E(152500), false);
  assert.equal(exige2033E(152501), true);
  assert.equal(exige2033E(80000, 6), true); // 6 mois : ramené à 12 mois = 160 000 €
  assert.throws(() => exige2033E(-1), /invalide/);
  assert.throws(() => exige2033E(1000, 0), /invalide/);
});
