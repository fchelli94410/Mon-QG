// Métrique 17 du tableau « travail pro » (lot « robot incrémental », 21/12/2026) : durée du dernier passage réussi de chaque robot
// ≤ son plafond écrit dans config/tableau-pro.json ; non mesurée = rouge avec sa raison (jamais un faux vert). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metrique17, dureesRobots, metriques, CONFIG, RAISONS } from '../scripts/tableau-pro.mjs';

const P = [{ workflow: 'compta-classement.yml', nom: 'Classement (compta)', minutes: 10 }, { workflow: 'compta-journal.yml', nom: 'Journal', minutes: 10 }];

test('métrique 17 : verte seulement si chaque robot est mesuré sous son plafond', () => {
  const ok = metrique17(P, new Map([['compta-classement.yml', { minutes: 4, run: 1 }], ['compta-journal.yml', { minutes: 10, run: 2 }]]));
  assert.equal(ok.vert, true); assert.match(ok.valeur, /Classement \(compta\) 4 min \/ 10 \(run 1\)/);
  const trop = metrique17(P, new Map([['compta-classement.yml', { minutes: 85, run: 1 }], ['compta-journal.yml', { minutes: 2, run: 2 }]]));
  assert.equal(trop.vert, false, 'dépassement = rouge');
  const manque = metrique17(P, new Map([['compta-classement.yml', { minutes: 4, run: 1 }], ['compta-journal.yml', { erreur: 'API GitHub 403' }]]));
  assert.equal(manque.vert, false); assert.match(manque.valeur, /Journal non mesurée \(API GitHub 403\)/);
  assert.equal(metrique17(P, new Map()).vert, false, 'aucune mesure = rouge');
  const sansJeton = metrique17(P, null);
  assert.equal(sansJeton.vert, false); assert.match(sansJeton.valeur, /non mesurée \(GH_TOKEN absent\)/);
  assert.equal(metrique17([], new Map()).vert, false, 'aucun plafond = rouge');
  assert.equal(metrique17(undefined, null).id, '17');
});

test('métrique 17 : durée lue dans l’API GitHub (dernier passage terminé sur main, annulés écartés), erreurs dites', async () => {
  /** @type {string[]} */ const vues = [];
  const f = /** @type {any} */ (async (/** @type {string} */ url) => {
    vues.push(url);
    if (url.includes('compta-journal.yml')) return { ok: false, status: 404 };
    return { ok: true, json: async () => ({ workflow_runs: [{ id: 78, conclusion: 'cancelled' }, { id: 77, conclusion: 'success', run_started_at: '2026-12-21T06:40:00Z', updated_at: '2026-12-21T06:44:30Z' }] }) };
  });
  const d = await dureesRobots(P, { token: ['jeton', 'invente'].join('-'), depot: 'proprietaire/depot', fetch: f });
  assert.deepEqual(d.get('compta-classement.yml'), { minutes: 5, run: 77 });
  assert.deepEqual(d.get('compta-journal.yml'), { erreur: 'API GitHub 404' });
  assert.match(vues[0], /\/repos\/proprietaire\/depot\/actions\/workflows\/compta-classement\.yml\/runs\?status=completed&branch=main&per_page=10$/);
  const echec = await dureesRobots(P.slice(0, 1), { token: 't', depot: 'a/b', fetch: /** @type {any} */ (async () => ({ ok: true, json: async () => ({ workflow_runs: [{ id: 9, conclusion: 'failure' }, { id: 8, conclusion: 'success', run_started_at: '2026-12-21T06:40:00Z', updated_at: '2026-12-21T06:41:00Z' }] }) })) });
  assert.match(String(/** @type {any} */ (echec.get('compta-classement.yml')).erreur), /failure.*run 9/, 'passage échoué plus récent = rouge, jamais l’ancien passage court');
  const vide = await dureesRobots(P.slice(0, 1), { token: 't', depot: 'a/b', fetch: /** @type {any} */ (async () => ({ ok: true, json: async () => ({ workflow_runs: [] }) })) });
  assert.deepEqual(vide.get('compta-classement.yml'), { erreur: 'aucun passage réussi' });
  const panne = await dureesRobots(P.slice(0, 1), { token: 't', depot: 'a/b', fetch: /** @type {any} */ (async () => { throw new Error('réseau'); }) });
  assert.deepEqual(panne.get('compta-classement.yml'), { erreur: 'API GitHub injoignable' });
});

test('métrique 17 dans le tableau : plafonds écrits en config (Classement ≤ 10 min), rouge non mesurée avec sa raison', () => {
  const pl = CONFIG().plafondsRobots;
  assert.ok(Array.isArray(pl) && pl.length >= 1);
  assert.deepEqual(pl.find((x) => x.workflow === 'compta-classement.yml')?.minutes, 10);
  for (const x of pl) assert.ok(Number.isInteger(x.minutes) && x.minutes > 0 && /^[\w.-]+\.yml$/.test(x.workflow) && x.nom, JSON.stringify(x));
  const m = metriques().find((x) => x.id === '17');
  assert.ok(m, 'métrique 17 présente');
  assert.equal(m.vert, false, 'sans mesure : rouge');
  assert.ok(String(RAISONS()['17'] || '').length >= 20, 'raison écrite du rouge');
  assert.equal(metriques().length, 17);
});
