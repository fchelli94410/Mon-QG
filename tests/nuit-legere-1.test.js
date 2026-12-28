// Lot nuit-legere-1 (28/12/2026, étape 50) : à l'horaire, Classement et Journal recalculent depuis la base ; le jour, rien ne change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { societesReglees, toutesLesSocietes } from '../compta/preuves/societe-base.mjs';
import { dureesRobots } from '../scripts/durees-robots.mjs';
import { cibleAlerte } from '../api/_cible_alerte.js';

const RACINE = new URL('../', import.meta.url), lire = (/** @type {string} */ f) => readFileSync(new URL(f, RACINE), 'utf8');
const ROBOTS = /** @type {const} */ ([['classement', 'classement'], ['journal', 'journal']]);
const calc = (/** @type {string} */ e, /** @type {string} */ evenement, /** @type {any} */ inputs = {}) => new Function('github', 'inputs', 'format', `return (${e})`)({ event_name: evenement, workflow: 'R', run_id: 7 }, inputs, (/** @type {string} */ t, /** @type {string} */ v) => t.replace('{0}', v));
/** tâches du fichier : { nom: texte } @param {string} y */
const taches = (y) => Object.fromEntries(y.slice(y.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[a-z]+:\n)/).map((b) => { const m = /^\s*([a-z]+):\n/.exec(b); return [m ? m[1] : '?', b]; }));

test('NUIT-1 : une seule tâche part : « nuit » à l’horaire, l’ordinaire à la main', () => {
  for (const [w, t] of ROBOTS) {
    const j = taches(lire(`.github/workflows/compta-${w}.yml`)); assert.deepEqual(Object.keys(j), [t, 'nuit'], w);
    const si = (/** @type {string} */ n) => (/^ {4}if: (.*?)(?: #.*)?$/m.exec(j[n]) || [])[1];
    for (const [ev, partent] of /** @type {[string, string][]} */ ([['schedule', 'nuit'], ['workflow_dispatch', t]])) assert.deepEqual(Object.keys(j).filter((n) => calc(si(n), ev)), [partent], `${w} ${ev}`);
  }
});

test('NUIT-1 : tâche de nuit : garde-fou d’abord, secours seul, année des réglages, compte à la fin, limite assez longue pour être mesurée', () => {
  const plafonds = JSON.parse(lire('config/tableau-pro.json')).plafondsRobots;
  for (const [w, prog] of [['classement', 'classement-base.mjs --an="$AN"'], ['journal', 'societe-base.mjs --an="$AN" --toutes']]) {
    const b = taches(lire(`.github/workflows/compta-${w}.yml`)).nuit, ou = (/** @type {string} */ x) => { const i = b.indexOf(x); assert.ok(i > 0, `${w} : ${x}`); return i; };
    assert.ok(ou('garde-fou.mjs debut-compta') < ou('id: annee') && ou('id: annee') < ou(prog) && ou(prog) < ou('uses: ./.github/actions/compte-compta'));
    assert.match(b, /\n {4}concurrency:\n {6}group: compta-secours\n {6}cancel-in-progress: false\n/); assert.match(b, /\n {6}GARDE_COMPTA: \$\{\{ github\.workspace \}\}\/garde-compta\.json/);
    assert.equal((b.match(/MONQG_URL: https:\/\/mon-qg-secours\.onrender\.com/g) || []).length, 1); assert.doesNotMatch(b, /inputs\.|secrets\.|apt-get|vars\./);
    assert.match(b, /if: always\(\)\n {8}uses: \.\/\.github\/actions\/compte-compta\s*$/);
    const p = plafonds.find((/** @type {any} */ x) => x.workflow === `compta-${w}.yml`); assert.equal(p.tache_nuit, 'nuit'); assert.ok(Number((/timeout-minutes: (\d+)/.exec(b) || [])[1]) > p.minutes);
  }
  assert.match(taches(lire('.github/workflows/compta-journal.yml')).nuit, /if: always\(\)\n {8}run: node compta\/preuves\/annees\.mjs --limite\n/, 'exercice clos pas jugé : rouge, comme avant');
});

test('NUIT-1 : nom du passage : la nuit ne ferme pas l’alerte d’un passage complet, et ferme la sienne', () => {
  for (const [w] of ROBOTS) {
    const y = lire(`.github/workflows/compta-${w}.yml`), nom = (/^name: (.*)$/m.exec(y) || [])[1], r = (/^run-name: (.*)$/m.exec(y) || [])[1];
    const titre = (/** @type {string} */ ev, i = {}) => r.replace(/\$\{\{(.*?)\}\}/g, (_, e) => String(new Function('github', 'inputs', 'format', `return (${e})`)({ workflow: nom, event_name: ev }, i, (/** @type {string} */ t, /** @type {string} */ v) => t.replace('{0}', v)) ?? ''));
    const nuit = titre('schedule'); assert.equal(nuit, `${nom} · nuit · depuis la base`);
    assert.equal(titre('workflow_dispatch'), nom); assert.equal(titre('workflow_dispatch', { an: '2025', depuis_la_base: 'oui' }), `${nom} · 2025 · depuis la base`);
    for (const autre of [titre('workflow_dispatch'), titre('workflow_dispatch', { an: '2025' }), titre('workflow_dispatch', { an: '2025', depuis_la_base: 'oui' })]) assert.notEqual(cibleAlerte(nuit), cibleAlerte(autre), autre);
    assert.equal(cibleAlerte(nuit), cibleAlerte(titre('schedule')));
  }
});

const J = { fec: { AAA: {}, BBB: { journal: false }, CCC: {} } }, A = { jugees: [2025], limite: '04-30' };
const jouer = async (/** @type {any} */ rep, /** @type {any} */ journal = J, an = 2025) => {
  const vus = /** @type {any[]} */ ([]), dits = /** @type {string[]} */ ([]), restantes = /** @type {string[]} */ ([]);
  const code = await toutesLesSocietes(an, { journal, annees: A, jour: '2026-12-29', dire: (t) => dits.push(t), restantes, passer: async (_, e, d) => { vus.push([e, d.juger, [...restantes]]); const x = rep[e]; if (x instanceof Error) throw x; return x ?? 0; } });
  return { code, vus, dit: dits.join('\n'), restantes };
};
test('NUIT-1 : sociétés l’une après l’autre ; un écart ou une panne laisse passer la suivante et rend rouge ; rien de réglé = rouge', async () => {
  const bon = await jouer({}); assert.equal(bon.code, 0); assert.deepEqual(bon.vus, [['AAA', true, ['AAA', 'CCC']], ['CCC', true, ['CCC']]]); assert.deepEqual(bon.restantes, []); assert.match(bon.dit, /location meublée .* non jugés ici/);
  for (const x of [1, new Error('coupure 123456')]) { const r = await jouer({ AAA: x }); assert.equal(r.code, 1); assert.deepEqual(r.vus.map((v) => v[0]), ['AAA', 'CCC']); assert.match(r.dit, /AAA 2025/); assert.doesNotMatch(r.dit, /123456/); }
  for (const vide of [{ fec: {} }, {}, { fec: { AAA: { journal: false } } }]) { const r = await jouer({}, vide); assert.equal(r.code, 1); assert.deepEqual(r.vus, []); assert.match(r.dit, /::error::aucune société/); }
  for (const an of [NaN, 2099]) { const r = await jouer({}, J, an); assert.equal(r.code, 1); assert.deepEqual(r.vus, []); assert.match(r.dit, /refusé/); }
  assert.ok(societesReglees().length > 0, 'vrais réglages'); assert.ok(!societesReglees().includes('LMNP'));
});

test('NUIT-1 : le vrai programme arrêté faute de place : rouge, sociétés non faites nommées, aucun appel à l’appli', async () => {
  const appels = /** @type {string[]} */ ([]), srv = createServer((q, r) => { appels.push(String(q.url)); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ value: 'jeton' })); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  try {
    const u = `http://127.0.0.1:${/** @type {any} */ (srv.address()).port}`, env = { ...process.env, GARDE_COMPTA: '/inexistant/garde.json', MONQG_URL: u, ACTIONS_ID_TOKEN_REQUEST_URL: `${u}/jeton?x=1`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x' };
    const c = spawn(process.execPath, ['compta/preuves/societe-base.mjs', '--an=2025', '--toutes'], { cwd: RACINE.pathname, env, timeout: 60000 });
    let dit = ''; c.stdout.on('data', (d) => { dit += d; }); c.stderr.on('data', (d) => { dit += d; });
    const code = await new Promise((ok) => c.on('close', ok));
    assert.equal(code, 1, dit); assert.match(dit, /aucune place accordée/); assert.match(dit, new RegExp(`::error::pas fini : ${societesReglees().join(', ')}`));
    assert.deepEqual(appels.filter((x) => !x.startsWith('/jeton')), []);
  } finally { srv.close(); }
});

test('NUIT-1 : durée : la tâche qui a travaillé est mesurée ; ancien passage sans tâche de nuit, nuit sautée, nuit coupée', async () => {
  const h = (/** @type {number} */ m) => new Date(Date.parse('2026-12-29T06:00:00Z') + m * 60000).toISOString(), P = { workflow: 'r.yml', tache: 'jour', tache_nuit: 'nuit', nom: 'R', minutes: 10 };
  const t = (/** @type {string} */ name, /** @type {number} */ d, conclusion = 'success') => ({ name, conclusion, started_at: h(0), completed_at: h(d), runner_id: 1, steps: [{}] });
  const mesure = async (/** @type {any[]} */ jobs, conclusion = 'success') => {
    const run = { id: 5, conclusion, created_at: h(0) };
    const f = /** @type {any} */ (async (/** @type {string} */ u) => ({ ok: true, json: async () => (u.includes('/jobs') ? { jobs, total_count: jobs.length } : { workflow_runs: [run], total_count: 1 }) }));
    return /** @type {any} */ ((await dureesRobots([P], { token: 't', depot: 'a/b', fetch: f })).get('r.yml'));
  };
  assert.equal((await mesure([t('jour', 0, 'skipped'), t('nuit', 4)])).minutes, 4); assert.equal((await mesure([t('jour', 7), t('nuit', 0, 'skipped')])).minutes, 7);
  assert.equal((await mesure([t('jour', 6)])).minutes, 6, 'ancien passage'); assert.match((await mesure([t('jour', 0, 'skipped')])).erreur, /aucun passage avec sa tâche/);
  const c = await mesure([t('jour', 0, 'skipped'), t('nuit', 30, 'cancelled')], 'cancelled'); assert.equal(c.minutes, 30); assert.equal(c.coupe, true);
});
