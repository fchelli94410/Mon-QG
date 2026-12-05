// Faille A10 : une règle fiscale sans source, sans date de contrôle récente ou non confirmée pour l'année est signalée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reglesAVerifier } from '../api/_veille.js';
import { FISCALITE } from '../api/_config.js';

const ok = { source: 'BOI', verifieLe: '2026-06-01', annees: [2026], taux: 0.3 };

test('règle sourcée, contrôlée cette année et confirmée : rien à revoir', () => {
  assert.deepEqual(reglesAVerifier({ ok }, 2026, '2026-12-05'), []);
});

test('règle sans source ni date : signalée', () => {
  const [r] = reglesAVerifier({ r: { taux: 1, annees: [2026] } }, 2026, '2026-12-05');
  assert.deepEqual(r.raisons, ['sans source', 'jamais contrôlée']);
});

test('contrôle de plus d’un an, ou dans le futur : signalé', () => {
  assert.match(reglesAVerifier({ ok: { ...ok, verifieLe: '2025-11-01' } }, 2026, '2026-12-05')[0].raisons[0], /plus d’un an/);
  assert.match(reglesAVerifier({ ok: { ...ok, verifieLe: '2027-01-01' } }, 2026, '2026-12-05')[0].raisons[0], /futur/);
});

test('année non confirmée par la source : signalée (parAnnee compte aussi)', () => {
  assert.match(reglesAVerifier({ ok: { ...ok, annees: [2025] } }, 2026, '2026-12-05')[0].raisons[0], /pas confirmée pour les revenus 2026/);
  const sans = { source: 's', verifieLe: '2026-06-01', parAnnee: { 2026: { t: 1 } } };
  assert.deepEqual(reglesAVerifier({ sans }, 2026, '2026-12-05'), []);
  assert.match(reglesAVerifier({ x: { source: 's', verifieLe: '2026-06-01' } }, 2026, '2026-12-05')[0].raisons[0], /non dites/);
});

test('config réelle : chaque règle a verifieLe et annees, objets vides ignorés', () => {
  const regles = Object.entries(FISCALITE).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length);
  for (const [k, v] of regles) { assert.ok('verifieLe' in v, `${k} sans verifieLe`); assert.ok('annees' in v || v.parAnnee, `${k} sans annees`); }
  assert.ok(!reglesAVerifier(FISCALITE, 2026, '2026-12-05').some((r) => r.regle === 'chemins'));
});

test('une loi de finances en discussion n’est pas listée comme règle à revérifier (elle a son propre suivi)', () => {
  const r = reglesAVerifier({ loiFinances2027: { source: 'PLF', verifieLe: '2026-12-01', annees: [2026] } }, 2025, '2026-12-05');
  assert.deepEqual(r, []);
});
