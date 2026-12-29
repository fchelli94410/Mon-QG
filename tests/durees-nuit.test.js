// Lot durees-nuit-1 (28/12/2026, étape 50) : durée de chaque robot, à côté de son maximum, au journal du bilan de nuit. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { journalDurees } from '../scripts/durees-robots.mjs';
import { metrique17 } from '../scripts/tableau-pro.mjs';

const RACINE = new URL('../', import.meta.url).pathname, T0 = Date.parse('2026-12-23T06:00:00Z'), JETON = ['jeton', 'invente'].join('-');
const H = (/** @type {number} */ min) => new Date(T0 + min * 60000).toISOString();
const tache = (/** @type {number} */ debut, /** @type {number} */ duree, plus = {}) => ({ name: 'vrai', conclusion: 'success', runner_id: 9, steps: [{}], started_at: H(debut), completed_at: H(debut + duree), ...plus });
const passage = (/** @type {number} */ id, /** @type {number} */ quand, /** @type {any[]} */ jobs, conclusion = 'success') => ({ id, conclusion, created_at: H(quand), jobs });
const annule = (/** @type {number} */ id, /** @type {number} */ quand, /** @type {any[]} */ jobs) => passage(id, quand, jobs, 'cancelled');
/** faux GitHub @param {any[]} l @param {(u: string, o: any) => any} [force] */
const github = (l, force = () => null) => /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ o) => {
  const f = await force(url, o); if (f) return f;
  const j = url.match(/runs\/(\d+)\/jobs/), q = new URL(url).searchParams.get('created');
  if (j) { const t = l.find((x) => x.id === Number(j[1])).jobs; return { ok: true, json: async () => ({ total_count: t.length, jobs: t }) }; }
  const [a, b] = (q || '2000-01-01T00:00:00Z..2100-01-01T00:00:00Z').split('..').map(Date.parse), r = l.filter((x) => Date.parse(x.created_at) >= a && Date.parse(x.created_at) <= b);
  return { ok: true, json: async () => ({ total_count: r.length, workflow_runs: r.map(({ jobs, ...x }) => x) }) };
});
const ROBOT = { workflow: 'robot.yml', tache: 'vrai', nom: 'Robot', minutes: 10 };
/** @param {any[]} l @param {any} [o] */
const journal = async (l, { force, robots = [ROBOT], ...o } = {}) => { const /** @type {string[]} */ dit = []; await journalDurees(robots, { token: JETON, depot: 'a/b', fetch: github(l, force), maintenant: T0 + 60 * 60000, dire: (x) => dit.push(x), ...o }); return dit; };

test('durée, maximum et date de Paris du passage mesuré ; au-dessus du maximum = dit, même suivi d\'un passage court', async () => {
  assert.deepEqual(await journal([passage(7, 0, [tache(1, 4)])]), ['Robot : 4 min, maximum 10 min, passage du 23/12 à 07 h 00 (run 7)']);
  assert.deepEqual(await journal([passage(7, 0, [tache(0, 10)])]), ['Robot : 10 min, maximum 10 min, passage du 23/12 à 07 h 00 (run 7)'], 'égal au maximum : pas trop long');
  assert.deepEqual(await journal([passage(7, 0, [tache(0, 1)]), passage(6, -120, [tache(-120, 12)])]), ['::warning::TROP LONG, Robot : 12 min, maximum 10 min, passage du 23/12 à 05 h 00 (run 6)']);
});

test('passage annulé : compté seulement s\'il a tourné au moins son maximum, sans l\'attente en file', async () => {
  const court = passage(5, -60, [tache(-60, 2)]), dit = ['Robot : 2 min, maximum 10 min, passage du 23/12 à 06 h 00 (run 5)'];
  const long = '::warning::TROP LONG, Robot : 10 min, maximum 10 min, passage du 23/12 à 07 h 00 (run 8, annulé après son maximum)';
  assert.deepEqual(await journal([annule(8, 0, [tache(0, 10, { conclusion: 'cancelled' })]), court]), [long], 'dernier de tous');
  assert.deepEqual(await journal([passage(9, 30, [tache(30, 1)]), annule(8, 0, [tache(0, 10, { conclusion: 'cancelled' })]), court]), [long], 'suivi d\'un passage court');
  // robot d'une fois par jour : coupé la veille, dernier réussi l'avant-veille ; puis seulement un passage coupé ; puis coupé après un échec
  const coupe = annule(8, 0, [tache(0, 10.2)]), dit11 = '::warning::TROP LONG, Robot : 11 min, maximum 10 min, passage du 23/12 à 07 h 00 (run 8, annulé après son maximum)';
  for (const l of [[coupe, passage(5, -1440, [tache(-1440, 2)])], [coupe], [coupe, passage(5, -1440, [], 'failure')]]) assert.deepEqual(await journal(l, { maintenant: T0 + 22 * 3600000 }), [dit11]);
  assert.match((await journal([coupe], { maintenant: T0 + 30 * 3600000 }))[0], /aucun passage terminé depuis 30 heures/);
  for (const n of [9, 9.9]) assert.deepEqual(await journal([annule(8, 0, [tache(0, n)]), court]), dit, 'relancé avant son maximum, même à quelques secondes');
  const r = metrique17([ROBOT], new Map([['robot.yml', { minutes: 10, run: 8, coupe: true }]])); assert.equal(r.vert, false, 'métrique 17 : coupé pile à son maximum = rouge');
  assert.deepEqual(await journal([annule(8, 0, [tache(0, 5), { ...tache(-90, 90), name: 'autre' }]), court]), dit, 'autre tâche ou attente : pas la vraie tâche');
  for (const j of [[], [tache(0, 90, { runner_id: 0 })], [tache(0, 90, { steps: [] })], [tache(0, -5, { runner_id: null, steps: [] })], [{ name: 'vrai', conclusion: 'cancelled', started_at: null, completed_at: null }]]) assert.deepEqual(await journal([annule(8, 0, j), court]), dit, JSON.stringify(j));
  assert.match((await journal([annule(8, 0, [tache(0, 1)]), court], { force: (/** @type {string} */ u) => (/runs\/8\/jobs/.test(u) ? { ok: false, status: 502 } : null) }))[0], /non mesurée \(API GitHub 502\)/);
});

test('vieux passage, échec, aucun passage : non mesurée avec la raison, jamais une vieille durée', async () => {
  const l = [passage(7, 0, [tache(0, 4)])];
  assert.match((await journal(l, { maintenant: T0 + 26 * 3600000 }))[0], /^Robot : 4 min/);
  assert.deepEqual(await journal(l, { maintenant: T0 + 27.5 * 3600000 }), ['Robot : non mesurée (aucun passage terminé depuis 27 heures), maximum 10 min']);
  assert.match((await journal([passage(9, 30, [], 'failure'), ...l]))[0], /non mesurée \(dernier passage terminé en « failure » \(run 9\)\)/);
  assert.match((await journal([]))[0], /non mesurée \(aucun passage réussi\)/);
});

test('GitHub muet, illisible ou trop lent, jeton ou maximum absent : une ligne par robot, les mesurés gardés', async () => {
  const l = [passage(7, 0, [tache(0, 4)])], deux = [ROBOT, { ...ROBOT, workflow: 'lent.yml', nom: 'Lent' }, { ...ROBOT, workflow: 'suite.yml', nom: 'Suite' }];
  const r = await journal(l, { robots: deux, budget: 60, force: (/** @type {string} */ u) => (/lent\.yml/.test(u) ? new Promise(() => {}) : null) });
  assert.equal(r.length, 3); assert.match(r[0], /^Robot : 4 min/); for (const i of [1, 2]) assert.match(r[i], /non mesurée \(temps de lecture dépassé\)/);
  await journal(l, { force: (/** @type {string} */ _u, /** @type {any} */ o) => { assert.ok(o.signal instanceof AbortSignal, '15 s par appel'); return null; } });
  assert.match((await journal(l, { force: () => { throw new Error('réseau'); } }))[0], /API GitHub injoignable/);
  assert.match((await journal(l, { force: () => ({ ok: true, json: async () => { throw new Error('x'); } }) }))[0], /API GitHub illisible/);
  assert.match((await journal(l, { force: () => ({ ok: true, json: async () => null }) }))[0], /API GitHub illisible/);
  const sansDate = await journal(l, { force: (/** @type {string} */ u) => (/robot\.yml/.test(u) ? { ok: true, json: async () => ({ total_count: 1, workflow_runs: [{ id: 7, conclusion: 'success', created_at: null }] }) } : null), robots: [ROBOT, { ...ROBOT, workflow: 'suite.yml', nom: 'Suite' }] }); assert.equal(sansDate.length, 2); assert.match(sansDate[0], /durée non lue \(run 7\)/);
  assert.match((await journal(l, { token: undefined }))[0], /jeton GitHub absent/);
  assert.deepEqual(await journal(l, { robots: undefined, token: '' }), ['Robot : non mesurée (jeton GitHub absent), maximum 10 min']);
  assert.deepEqual(await journal(l, { robots: [] }), ['durée des robots : non mesurée (aucun maximum écrit)']);
});

test('copie partielle du bilan : le fichier se charge et écrit une ligne par robot, code 0', () => {
  const y = readFileSync(`${RACINE}.github/workflows/bilan-nuit.yml`, 'utf8'), d = mkdtempSync(join(tmpdir(), 'bilan-'));
  assert.match(y, /sparse-checkout: \|\n +scripts\n +config\n +\.github\/actions\n/);
  for (const x of ['scripts', 'config', '.github/actions']) cpSync(RACINE + x, join(d, x), { recursive: true });
  const r = spawnSync(process.execPath, ['scripts/durees-robots.mjs'], { cwd: d, encoding: 'utf8', env: { PATH: process.env.PATH } });
  const pl = JSON.parse(readFileSync(`${RACINE}config/tableau-pro.json`, 'utf8')).plafondsRobots;
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(r.stdout.trim().split('\n'), pl.map((/** @type {any} */ p) => `${p.nom} : non mesurée (jeton GitHub absent), maximum ${p.minutes} min`));
});

test('étape du bilan : après la fermeture de l\'alerte, même si le bilan échoue, sans effet sur son résultat', () => {
  const y = readFileSync(`${RACINE}.github/workflows/bilan-nuit.yml`, 'utf8'), [avant, apres] = y.split('      - name: Durée de chaque robot\n'), etape = apres.split('\n      - name:')[0];
  assert.ok(avant.includes('- name: Fermer l\'alerte du bilan') && avant.includes('quoi=bilan-nuit'));
  for (const x of ['if: ${{ !cancelled() }}', 'continue-on-error: true', 'timeout-minutes: 1', 'GH_TOKEN: ${{ github.token }}']) assert.ok(etape.includes(x), x);
  assert.match(y, /permissions:\n  id-token: write\n  contents: read\n  actions: read/); assert.equal(y.split('GH_TOKEN').length, 3, 'jeton donné à cette étape et à celle des nuits de calcul seulement');
});

test('chaque robot : la limite de temps de sa tâche est au moins égale à son maximum', () => {
  for (const p of JSON.parse(readFileSync(`${RACINE}config/tableau-pro.json`, 'utf8')).plafondsRobots) {
    const bloc = readFileSync(`${RACINE}.github/workflows/${p.workflow}`, 'utf8').split(new RegExp(`^  ${p.tache}:\\s*$`, 'm'))[1].split(/^  [\w-]+:\s*$/m)[0];
    const l = /^    timeout-minutes: (.*)$/m.exec(bloc), n = l && l[1].replace(/#.*/, '').match(/\d+/g);
    assert.ok(n && Math.min(...n.map(Number)) >= p.minutes, p.workflow);
  }
});
