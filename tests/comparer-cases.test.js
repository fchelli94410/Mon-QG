// Cases d'une année sur l'autre (05/12, faille A08) : l'oubli Pinel (7JW) de 2025 doit être trouvé tout seul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerCases, comparaisons } from '../api/_comparer_cases.js';
import { PERSO } from '../api/_config.js';

test('2024 → 2025 : seul le déficit LMNP 2020 (5GG) reste sans raison ; 7JW, 5RO, 5RP, 0VA ont leur cause écrite (vérifiée le 05/12)', () => {
  const c = comparaisons(PERSO).find((x) => x.annee === 2025);
  assert.equal(c.ok, false);
  const aVoir = c.aVoir.map((x) => x.case);
  assert.deepEqual(aVoir, ['5GG']);
  for (const k of ['7JW', '5RO', '5RP', '0VA']) assert.ok(c.disparues.some((x) => x.case === k && x.explication), k);
  assert.ok(!aVoir.includes('DSCA') && !aVoir.includes('DSEA'), 'cause écrite : réforme de la DRI');
  assert.deepEqual(c.variations.map((x) => x.case), ['4BA']);
});

test('une cause écrite fait taire l’alerte ; nouvelle case et montant très différent montrés', () => {
  const c = comparerCases({ cases: { '7JW': 4340, '1GB': 100, '4BA': 10 } }, { cases: { '1GB': 300, '4BA': 12, '6DE': 5 }, expliquees: { '7JW': 'fin de la période Pinel' } });
  assert.equal(c.ok, true);
  assert.deepEqual(c.nouvelles.map((x) => x.case), ['6DE']);
  assert.deepEqual(c.variations.map((x) => x.case), ['1GB']);
  assert.equal(comparerCases(undefined, { cases: {} }).absent, true);
});
