// Lot nuit-legere-1 (28/12/2026, étape 50) : à l'horaire, Classement et Journal recalculent depuis la base ; le jour, rien ne change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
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
    // une étape de calcul sautée ou dont l'échec est caché donnerait une nuit verte sans calcul
    assert.doesNotMatch(b, /continue-on-error|\|\||; *true|set \+e/); assert.deepEqual([...b.matchAll(/^ {8}if: (.*)$/gm)].map((m) => m[1]), w === 'journal' ? ['always()', 'always()'] : ['always()']);
    const calcul = b.split(/\n {6}- /).find((x) => x.includes(prog)) || ''; assert.doesNotMatch(calcul, /\bif:/); assert.ok(calcul.endsWith(`run: node compta/preuves/${prog}`), calcul);
    assert.match(b, /GH_TOKEN: \$\{\{ github\.token \}\}\n {8}run: node scripts\/garde-fou\.mjs debut-compta\n/);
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

/** Le vrai programme, appels réseau remplacés et comptés (jamais envoyés) ; accord = place accordée par le garde-fou, null = fichier absent. @param {number | null} accord */
async function vraiProgramme(accord) {
  const d = mkdtempSync(join(tmpdir(), 'nuit-')), journal = join(d, 'appels'), garde = join(d, 'garde.json'), MO = 1e6;
  writeFileSync(journal, ''); if (accord !== null) writeFileSync(garde, JSON.stringify({ accorde: accord * MO, appel: 5 * MO, hebergement: 0, base: 0, enVol: 0, nuit: true }));
  writeFileSync(join(d, 'faux.mjs'), `import { appendFileSync } from 'node:fs';\nglobalThis.fetch = async (u) => { const jeton = String(u).startsWith('https://jeton.invalid'); if (!jeton) appendFileSync(${JSON.stringify(journal)}, new URL(String(u)).searchParams.get('entite') + '\\n'); return new Response(JSON.stringify(jeton ? { value: 'x' } : { ok: false, erreur: 'refus lisible' }), { status: 200, headers: { 'content-type': 'application/json' } }); };\n`);
  try {
    const env = { ...process.env, GARDE_COMPTA: garde, MONQG_URL: 'https://appli.invalid', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton.invalid/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x' };
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(d, 'faux.mjs')).href, 'compta/preuves/societe-base.mjs', '--an=2025', '--toutes'], { cwd: RACINE.pathname, env, encoding: 'utf8', timeout: 25000 });
    return { code: r.status, dit: r.stdout + r.stderr, appels: readFileSync(journal, 'utf8').split('\n').filter(Boolean) };
  } finally { rmSync(d, { recursive: true, force: true }); }
}
test('NUIT-1 : le vrai programme : sans place accordée, aucun appel ; place épuisée en route, la suite nommée ; refus de l’appli, rouge', async () => {
  const S = societesReglees(); assert.ok(S.length >= 2);
  const sans = await vraiProgramme(null); assert.equal(sans.code, 1, sans.dit); assert.deepEqual(sans.appels, []); assert.match(sans.dit, new RegExp(`::error::pas fini : ${S.join(', ')}\\n`));
  const court = await vraiProgramme(6); assert.equal(court.code, 1, court.dit); assert.deepEqual(court.appels, [S[0]]); assert.match(court.dit, /arrêt avant la limite gratuite/); assert.match(court.dit, new RegExp(`::error::pas fini : ${S.slice(1).join(', ')}\\n`));
  const refus = await vraiProgramme(25); assert.equal(refus.code, 1, refus.dit); assert.deepEqual(refus.appels, S, 'une demande chacune, refus lisible jamais redemandé'); assert.doesNotMatch(refus.dit, /pas fini/);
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
