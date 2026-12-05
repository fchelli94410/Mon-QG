// S2 (étape 6, 05/12/2026 ; option B « instantané signé », D20) : exercice clos figé, recalculé chaque nuit, jamais réécrit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instantane, cloturer, verifierClotures, differences } from '../api/_cloture.js';

const base = () => { const m = new Map([['sauvegarde', { quand: new Date().toISOString() }]]); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); } }; };

test('S2 : clôture FCI 2025 = instantané déposé sans écraser, empreinte gardée ; deuxième clôture refusée', async () => {
  const b = base(), depots = [];
  const r = await cloturer({ op: 'fci', an: 2025, ...b, deposer: async (c, t) => depots.push([c, t]) });
  assert.match(r.fichier, /217 - Bilans et impôts\/2025\/cloture-2025\.json$/);
  assert.equal(depots.length, 1);
  assert.equal(b.m.get('cloture:fci:2025').empreinte, (await instantane('fci', 2025)).empreinte);
  await assert.rejects(cloturer({ op: 'fci', an: 2025, ...b, deposer: async () => {} }), (e) => e.status === 409);
  await assert.rejects(cloturer({ op: 'fci', an: 2026, ...base(), deposer: async () => {} }), (e) => e.status === 409, 'exercice pas arrêté');
});

test('CP27 : chaque nuit, exercice clos recalculé ; un centime de différence = alerte bloquante avec le compte en cause', async () => {
  const b = base();
  await cloturer({ op: 'chelsy', an: 2025, ...b });
  assert.deepEqual(await verifierClotures({ lire: b.lire, annees: [2025] }), []);
  const c = b.m.get('cloture:chelsy:2025');
  const faux = { ...c, empreinte: 'x', contenu: { ...c.contenu, comptes: c.contenu.comptes.map(([n, v], i) => [n, i === 0 ? v.replace(/^(-?\d+)/, (d) => String(Number(d) + 1)) : v]) } };
  b.m.set('cloture:chelsy:2025', faux);
  const a = await verifierClotures({ lire: b.lire, annees: [2025] });
  assert.equal(a.length, 1);
  assert.equal(a[0].bloquant, true);
  assert.match(a[0].message, /exercice clos modifié : compte \d+/);
  assert.equal(differences(c.contenu, c.contenu).length, 0);
});
