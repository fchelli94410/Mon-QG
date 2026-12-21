// Tableau « travail pro » (demande de Franck du 21/12/2026) : une métrique rouge sans raison écrite bloque la recette ;
// la feuille de route du dépôt : chaque action a un état et un « fini quand » ; une action ✅ ne change plus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metriques, tableau, RAISONS, actions, rouvertes } from '../scripts/tableau-pro.mjs';
import { masquerMontants, structure } from '../scripts/feuille-de-route.mjs';

test('tableau pro : 14 métriques, chaque rouge a sa raison écrite', () => {
  const ms = metriques(), r = RAISONS();
  assert.equal(ms.length, 14);
  for (const m of ms) if (!m.vert) assert.ok(typeof r[m.id] === 'string' && r[m.id].trim().length >= 20, `métrique ${m.id} rouge sans raison`);
  assert.doesNotMatch(tableau(ms, r), /SANS RAISON/);
});

test('feuille de route du dépôt : chaque action a un état et un « fini quand » (sauf raison écrite de la métrique 1)', () => {
  const as = actions(require_('docs/FEUILLE-DE-ROUTE.md'));
  assert.ok(as.length >= 50, 'feuille de route absente ou tronquée');
  const sans = as.filter((a) => !a.fini);
  if (sans.length) assert.ok(RAISONS()['1'], `actions sans « fini quand » : ${sans.map((a) => a.n).join(', ')}`);
});

test('feuille de route : une action ✅ n’est jamais rouverte (historique git)', () => {
  const rv = rouvertes();
  if (rv !== null) assert.deepEqual(rv, [], `actions ✅ modifiées après coche : ${rv.join(', ')}`);
});

test('feuille de route : copie sans montants (exemples inventés)', () => {
  assert.equal(masquerMontants('écart 12,34 et 5 678,90 et 250 € et 20 240 / 20 000'), 'écart [montant] et [montant] et [montant] et [montant] / [montant]');
  assert.equal(structure('# T\nrègle\n## A\n1. ⬜ x\n   - Fait : détail\n   - Fini quand : y'), '# T\nrègle\n## A\n1. ⬜ x\n   - Fini quand : y');
  const g = (/** @type {string[]} */ a) => (a[0] === 'log' ? 'a\nb\n' : a[1].startsWith('a') ? '1. ✅ x\n   - Fini quand : y\n' : '1. ✅ x\n   - Fini quand : z\n');
  assert.deepEqual(rouvertes(g), [1], 'action cochée puis modifiée : vue');
});

import fs from 'node:fs';
function require_(/** @type {string} */ f) { return fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); }
