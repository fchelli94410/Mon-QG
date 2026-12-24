// Métrique 17 du tableau « travail pro » (lot « robot incrémental », 21/12/2026) : durée du dernier passage réussi de chaque robot
// ≤ son plafond écrit dans config/tableau-pro.json ; non mesurée = rouge avec sa raison (jamais un faux vert). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

/** Faux GitHub : passages (du plus récent au plus ancien) et leurs tâches. */
const H = (/** @type {number} */ min) => new Date(Date.parse('2026-12-23T06:00:00Z') + min * 60000).toISOString();
const tache = (/** @type {string} */ name, /** @type {number} */ debut, /** @type {number} */ duree, conclusion = 'success') => ({ name, conclusion, status: 'completed', started_at: H(debut), completed_at: H(debut + duree) });
const passage = (/** @type {number} */ id, /** @type {number} */ quand, /** @type {any[]} */ jobs, plus = {}) => ({ id, conclusion: 'success', created_at: H(quand), run_started_at: H(quand), updated_at: H(quand + 2500), jobs, ...plus });
/** @param {any[]} passages @param {{ vues?: string[], reponse?: (url: string) => any }} [o] */
const github = (passages, { vues = [], reponse = () => null } = {}) => /** @type {any} */ (async (/** @type {string} */ url) => {
  vues.push(url);
  const force = reponse(url); if (force) return force;
  const u = new URL(url), n = Number(u.searchParams.get('per_page') || 30), page = Number(u.searchParams.get('page') || 1);
  const j = url.match(/\/runs\/(\d+)\/jobs/);
  if (j) { const l = passages.find((x) => x.id === Number(j[1])).jobs; return { ok: true, json: async () => ({ total_count: l.length, jobs: l.slice((page - 1) * n, page * n) }) }; }
  const [de, a] = (u.searchParams.get('created') || '2000-01-01T00:00:00Z..2100-01-01T00:00:00Z').split('..').map(Date.parse);
  const l = passages.filter((x) => Date.parse(x.created_at) >= de && Date.parse(x.created_at) <= a);
  return { ok: true, json: async () => ({ total_count: l.length, workflow_runs: l.slice((page - 1) * n, page * n).map(({ jobs, ...x }) => x) }) };
});
const UN = [{ workflow: 'robot.yml', tache: 'vrai', nom: 'Robot', minutes: 10 }];
const mesure = async (/** @type {any[]} */ passages, /** @type {any} */ o = {}) => /** @type {any} */ ((await dureesRobots(UN, { token: ['jeton', 'invente'].join('-'), depot: 'a/b', fetch: github(passages, o) })).get('robot.yml'));

test('métrique 17 : durée lue dans les tâches, jamais dans la date de modification du passage', async () => {
  const /** @type {string[]} */ vues = [];
  assert.deepEqual(await mesure([passage(7, 0, [tache('vrai', 42, 0.8)])], { vues }), { minutes: 1, run: 7 }, 'ni les 41 heures de « updated_at », ni les 42 minutes d’attente en file');
  assert.match(vues[0], /\/repos\/a\/b\/actions\/workflows\/robot\.yml\/runs\?status=completed&branch=main/);
  assert.deepEqual(await mesure([passage(7, 0, [tache('fiches (lmnp)', 0, 12), tache('fiches (fci)', 0, 9), tache('sautée', 0, 90, 'skipped'), tache('vrai', 13, 2)])]), { minutes: 15, run: 7 }, 'du début de la première à la fin de la dernière, tâches sautées écartées');
});

test('métrique 17 : le plus long des passages réussis des 24 h avant le dernier, jamais le seul dernier', async () => {
  const long = passage(5, -300, [tache('vrai', -300, 25)]);
  assert.deepEqual(await mesure([passage(7, 0, [tache('vrai', 0, 1)]), long]), { minutes: 25, run: 5 }, 'passage court du matin après une nuit longue');
  assert.deepEqual(await mesure([passage(7, 0, [tache('petit', 0, 1), tache('vrai', 0, 0, 'skipped')]), long]), { minutes: 25, run: 5 }, 'passage de secours : vraie tâche sautée, pas mesuré');
  assert.deepEqual(await mesure([passage(7, 0, [tache('vrai', 0, 1)]), passage(4, -1441, [tache('vrai', -1441, 58)])]), { minutes: 1, run: 7 }, 'plus de 24 h avant : pas retenu');
  const vues = /** @type {string[]} */ ([]), beaucoup = Array.from({ length: 150 }, (_, i) => passage(1000 - i, -i, [tache('vrai', -i, i === 139 ? 18 : 1)]));
  assert.deepEqual(await mesure(beaucoup, { vues }), { minutes: 18, run: 861 }, '140e rang : toutes les pages sont lues');
  assert.ok(vues.some((u) => /[&?]page=2(&|$)/.test(u)));
});

test('métrique 17 : dernier passage échoué = rouge ; échec plus ancien ou passage annulé = écarté', async () => {
  const bon = passage(5, -10, [tache('vrai', -10, 3)]);
  assert.match((await mesure([passage(9, 0, [], { conclusion: 'failure' }), bon])).erreur, /failure.*run 9/);
  assert.deepEqual(await mesure([passage(9, 0, [], { conclusion: 'cancelled' }), bon, passage(4, -20, [], { conclusion: 'failure' })]), { minutes: 3, run: 5 });
  assert.deepEqual(await mesure([]), { erreur: 'aucun passage réussi' });
});

test('métrique 17 : toute lecture manquante est dite, jamais une durée trop courte', async () => {
  const bon = passage(7, 0, [tache('vrai', 0, 1)]), autre = passage(6, -5, [tache('vrai', -5, 2)]);
  const rend = (/** @type {RegExp} */ quoi, /** @type {any} */ r) => ({ reponse: (/** @type {string} */ u) => (quoi.test(u) ? r : null) });
  const json = (/** @type {any} */ x) => ({ ok: true, json: async () => x });
  assert.deepEqual(await mesure([bon], rend(/workflows/, { ok: false, status: 404 })), { erreur: 'API GitHub 404' });
  assert.deepEqual(await mesure([bon, autre], rend(/runs\/6\/jobs/, { ok: false, status: 503 })), { erreur: 'API GitHub 503' }, 'un seul passage illisible suffit');
  assert.deepEqual(await mesure([bon], { reponse: () => { throw new Error('réseau'); } }), { erreur: 'API GitHub injoignable' });
  assert.match((await mesure([bon, autre], rend(/created=/, json({ total_count: 2, workflow_runs: [{ id: 7, conclusion: 'success', created_at: H(0) }] })))).erreur, /liste des passages incomplète/);
  assert.match((await mesure([bon, autre], rend(/created=/, json({})))).erreur, /liste des passages incomplète/);
  for (const r of [{}, { jobs: [], total_count: 0 }, { total_count: 101, jobs: [tache('vrai', 0, 1)] }]) assert.match((await mesure([bon], rend(/jobs/, json(r)))).erreur, /durée non lue \(run 7\)/, JSON.stringify(r));
  for (const x of [{ completed_at: null }, { started_at: 'abîmée' }, { completed_at: H(-9) }]) assert.match((await mesure([passage(7, 0, [{ ...tache('vrai', 0, 1), ...x }])])).erreur, /durée non lue \(run 7\)/, JSON.stringify(x));
  assert.match((await mesure([passage(7, 0, [tache('nouveau nom', 0, 1)])])).erreur, /tâche « vrai » absente \(run 7\)/);
  assert.match((await mesure([passage(7, 0, [tache('vrai', 0, 0, 'skipped')])])).erreur, /aucun passage avec sa tâche « vrai »/);
});

test('métrique 17 : cinq robots de nuit ont leur plafond, et la tâche nommée existe dans le fichier du robot', () => {
  const pl = CONFIG().plafondsRobots, par = Object.fromEntries(pl.map((/** @type {any} */ x) => [x.workflow, x.minutes]));
  assert.deepEqual([par['bilan-nuit.yml'], par['controles-nuit.yml'], par['memoire.yml'], par['sauvegarde.yml'], par['pieces.yml']], [3, 10, 10, 35, 20]);
  for (const x of pl) {
    const y = fs.readFileSync(new URL(`../.github/workflows/${x.workflow}`, import.meta.url), 'utf8').split(/^jobs:\s*$/m)[1] || '';
    const bloc = y.split(new RegExp(`^  ${x.tache}:\\s*$`, 'm'))[1];
    assert.ok(x.tache && bloc !== undefined, `${x.workflow} : tâche « ${x.tache} »`);
    assert.doesNotMatch(bloc.split(/^  [\w-]+:\s*$/m)[0], /^    name:|^      matrix:/m, `${x.workflow} : un nom à part ou une matrice change le nom lu chez GitHub`);
  }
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
