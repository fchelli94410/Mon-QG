// Lot calcul-a-part (24/12/2026) : un calcul d'un bloc ne bloque plus les pages de l'appli de secours, et la fin du robot
// « depuis la base » redemande quand la réponse s'est perdue. Serveurs réels, aucune clé ni donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { creerServeur } from '../scripts/serveur-secours.mjs';
import { aPart } from '../scripts/calcul-a-part.mjs';
import compta from '../api/compta.js';
import { effetSecours } from '../scripts/secours.mjs';
import { passageDepuisLaBase } from '../compta/preuves/classement-base.mjs';
import { rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';

const RACINE = new URL('..', import.meta.url).pathname, MODULE = new URL('./aide-calcul/module.mjs', import.meta.url).href;
/** @param {number} port @param {string} chemin @param {any} [o] @returns {Promise<{ code: number, h: any, t: Buffer, ms: number }>} */
const demander = (port, chemin, { method = 'POST', corps = '{}', type = 'application/json' } = {}) => new Promise((ok, non) => {
  const d = Date.now(), r = http.request({ port, path: chemin, method, headers: { 'content-type': type }, agent: false, timeout: 20e3 }, (res) => { const l = []; res.on('data', (c) => l.push(c)); res.on('end', () => ok({ code: res.statusCode, h: res.headers, t: Buffer.concat(l), ms: Date.now() - d })); });
  r.on('timeout', () => r.destroy(new Error('pas de réponse'))); r.on('error', non); r.end(method === 'GET' ? undefined : corps);
});
/** @param {(port: number, journal: string[]) => Promise<void>} suite @param {any} [o] @param {any} [module] */
async function avec(suite, o = {}, module = aPart(MODULE, o)) {
  const journal = [], s = creerServeur({ racine: RACINE, charger: async () => module, journal: (t) => journal.push(t) });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  try { await suite(/** @type {any} */ (s.address()).port, journal); } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); }
}
/** programme père, null = fini (Linux) @param {string} n */
const pere = (n) => { try { const t = readFileSync(`/proc/${n}/stat`, 'utf8'), l = t.slice(t.lastIndexOf(')') + 2).split(' '); return l[0] === 'Z' ? null : Number(l[1]); } catch { return null; } };
const op = (/** @type {string} */ q) => `/api/compta?op=${q}`, json = (/** @type {any} */ r) => JSON.parse(r.t.toString('utf8'));

test('calcul d’un bloc en route : « / » répond tout de suite, le calcul rend son résultat', async () => {
  await avec(async (port) => {
    await demander(port, op('attend&ms=1'));
    const calcul = demander(port, op('bloc&ms=2500')); await new Promise((ok) => setTimeout(ok, 200));
    const page = await demander(port, '/', { method: 'GET' });
    assert.equal(page.code, 200); assert.ok(page.ms < 1000, `${page.ms} ms`);
    const r = await calcul; assert.ok(r.ms >= 2400); assert.deepEqual(json(r), { fini: true });
  });
});

test('demandes en même temps : chacune sa réponse ; grosse réponse, accents et octets intacts', async () => {
  await avec(async (port) => {
    const l = await Promise.all([80, 10, 40, 1].map((ms) => demander(port, op(`attend&ms=${ms}`), { corps: JSON.stringify({ ms, a: 'é' }) })));
    assert.deepEqual(l.map(json), [80, 10, 40, 1].map((ms) => ({ corps: { ms, a: 'é' } })));
    const g = await demander(port, op('gros')); assert.equal(json(g).t, 'é€'.repeat(1e6)); assert.equal(g.h['x-essai'], '3');
    assert.deepEqual([...(await demander(port, op('octets'))).t], [0, 255, 128]);
    assert.deepEqual(json(await demander(port, op('corps'), { corps: Buffer.from([1, 2, 3]), type: 'application/octet-stream' })), { octets: true, l: 3 });
  });
});

test('la vraie route : même état, mêmes en-têtes, même texte que sans le programme à part', async () => {
  const relever = async (/** @type {any} */ module) => { /** @type {any[]} */ const l = []; await avec(async (port) => { for (const q of ['intrus', 'journallmnp&an=2025']) { const r = await demander(port, op(q)); const { date, ...h } = r.h; l.push([r.code, h, r.t.toString('utf8')]); } }, {}, module); return l; };
  const a = await relever(aPart(new URL('../api/compta.js', import.meta.url).href)), b = await relever({ default: compta });
  assert.deepEqual(a, b); assert.equal(a[0][0], 401);
});

test('calcul arrêté, à court de mémoire ou route en erreur : 500 sans détail, pages servies, programme neuf ensuite', async () => {
  await avec(async (port, journal) => {
    for (const q of ['arret', 'memoire', 'tranches', 'erreur', 'suite']) {
      const r = await demander(port, op(q)); assert.equal(r.code, 500, q); assert.equal(r.t.toString(), 'Erreur du serveur.');
      assert.equal((await demander(port, '/', { method: 'GET' })).code, 200);
      assert.deepEqual(json(await demander(port, op('attend&ms=1'))), { corps: {} }, q);
    }
    assert.doesNotMatch(journal.join(), /SECRET/); assert.ok(journal.includes('erreur /api/compta : TypeError'), 'nom de l’erreur gardé');
  }, { memoireMo: 32 });
});

test('promesse rejetée en arrière-plan : le calcul continue ; réglages et heure comme dans le serveur', async () => {
  process.env.VERCEL ||= '1';
  await avec(async (port) => {
    assert.deepEqual(json(await demander(port, op('rejet'))), { vivant: true });
    assert.deepEqual(json(await demander(port, op('env'))), { v: process.env.VERCEL, tz: new Date(2025, 0, 1).getTimezoneOffset() });
  });
});

test('calcul sans fin : programme muet arrêté puis remplacé ; demande suspendue : programme vivant gardé', async () => {
  await avec(async (port) => {
    const r = await demander(port, op('sans-fin')); assert.equal(r.code, 500); assert.ok(r.ms < 5000);
    assert.equal((await demander(port, op('attend&ms=1'))).code, 200);
  }, { dureeMs: 200, muetMs: 200 });
  await avec(async (port) => {
    demander(port, op('suspendu')).catch(() => {});
    const longue = await demander(port, op('attend&ms=900')); assert.equal(longue.code, 200, 'autre demande du même programme : pas coupée');
  }, { dureeMs: 100, muetMs: 300 });
});

test('vrai serveur : la route compta ouvre un programme à part ; arrêté par l’hébergeur, il s’arrête et l’emporte avec lui', async () => {
  const p = spawn(process.execPath, ['scripts/serveur-secours.mjs'], { cwd: RACINE, env: { PATH: process.env.PATH, PORT: '0', VERCEL_ENV: 'preview' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const port = await new Promise((ok) => p.stdout.on('data', (t) => { const m = /port (\d+)/.exec(String(t)); if (m) ok(Number(m[1])); }));
    const enfants = () => readdirSync('/proc').filter((x) => /^\d+$/.test(x) && pere(x) === p.pid);
    assert.equal((await demander(port, '/', { method: 'GET' })).code, 200); assert.equal(enfants().length, 0, 'ouvert à la première demande seulement');
    assert.equal((await demander(port, op('journallmnp&an=2025'))).code, 401);
    const [e, ...plus] = enfants(); assert.ok(e); assert.deepEqual(plus, []); assert.match(readFileSync(`/proc/${e}/cmdline`, 'utf8'), /calcul-a-part\.mjs.*api\/compta\.js/);
    process.kill(Number(e), 'SIGSTOP'); // calcul d'un bloc : il ne répond plus à rien
    const d = Date.now(); p.kill('SIGTERM');
    assert.equal(await new Promise((ok) => p.on('exit', ok)), 0); assert.ok(Date.now() - d < 5000);
    await new Promise((ok) => setTimeout(ok, 200)); assert.equal(pere(e), null, 'calcul arrêté avec le serveur');
  } finally { p.kill('SIGKILL'); }
});

test('octets reçus de la base : comptés dans le programme de calcul, en-tête transmis au robot', async () => {
  const base = http.createServer((_, res) => res.end('x'.repeat(5000))); await new Promise((ok) => base.listen(0, '127.0.0.1', () => ok(null)));
  try { await avec(async (port) => { assert.equal((await demander(port, op('mesure'), { corps: JSON.stringify({ base: `http://127.0.0.1:${/** @type {any} */ (base.address()).port}/` }) })).h['x-qg-base-octets'], '6000;1'); }); } finally { base.closeAllConnections(); base.close(); }
});

test('un correctif du programme de calcul fait avancer le secours', () => { assert.equal(effetSecours('scripts/calcul-a-part.mjs'), true); assert.equal(effetSecours('scripts/controle-lot.mjs'), false); });

test('journal LMNP demandé deux fois pour la même année : un seul calcul ; autre année à part ; après un 504 on le rejoint encore ; suspendu depuis 600 s = plus attendu', async (t) => {
  const vrai = globalThis.fetch, env = { ...process.env }; let n = 0; /** @type {(() => void)[]} */ let lacher = [];
  t.after(() => { globalThis.fetch = vrai; process.env = env; });
  process.env.SUPABASE_URL = 'https://exemple.invalid'; process.env.SUPABASE_SERVICE_KEY = 'x'.repeat(40);
  globalThis.fetch = /** @type {any} */ (() => { n++; return new Promise((_, non) => lacher.push(() => non(new Error('coupé')))); });
  const tour = () => new Promise((ok) => setTimeout(ok, 30));
  const a = rangerJournalLmnp(2025); await tour(); const seul = n; assert.ok(seul > 0, 'la base est demandée');
  const b = rangerJournalLmnp(2025); await tour(); assert.equal(n, seul, 'rien de plus demandé à la base');
  const c = rangerJournalLmnp(2024); await tour(); assert.equal(n, 2 * seul, 'autre année');
  const heure = Date.now, dans = async (/** @type {number} */ s) => { Date.now = () => heure() + s * 1000; try { return [rangerJournalLmnp(2025)]; } finally { Date.now = heure; } };
  const [f] = await dans(395); await tour(); assert.equal(n, 2 * seul, 'redemande après un 504 : rejoint le premier');
  const [e] = await dans(601); await tour(); assert.equal(n, 3 * seul, 'plus attendu');
  const fin = setInterval(() => { for (const f of lacher.splice(0)) f(); }, 5);
  try { for (const r of await Promise.all([a, b, c, e, f])) assert.deepEqual(r, { ok: false, code: 'lecture-ratee' }); } finally { clearInterval(fin); }
  const avant = n; const g = rangerJournalLmnp(2025); await tour(); assert.ok(n > avant, 'calcul fini = le suivant repart'); for (const f of lacher.splice(0)) f(); const h = setInterval(() => { for (const f of lacher.splice(0)) f(); }, 5); await g; clearInterval(h);
});

test('fin du robot : réponse illisible = attente puis nouvelle demande ; « déjà rangé » finit sans écart ; refus lisible jamais redemandé', async () => {
  const bon = { ok: true, lignes: 100, pieces: 1, reliees: 1, sans_lien: 0, sans_regle: 0, exceptions: 5, releves_lus_le: '2025-12-20T01:00:00.000Z', classement: { ecrites: 0, deja: true, lignes: 100, a_prouver: 0, sans_classement: 0 } };
  const range = { ok: true, deja: true, ecritures: 7, a_prouver: 0, raisons: [], banque: { lignes: 7, ecritures: 7, comptes: 2, comptes_controles: 2 }, fec: null }, perdue = { ok: false, erreur: 'réponse illisible (502)' };
  const passer = async (/** @type {any[]} */ suite) => {
    /** @type {string[]} */ const ops = [], dits = [], attentes = [];
    const n = await passageDepuisLaBase(2025, { cfg: { regles: [] }, code: 'c', dire: (t) => dits.push(t), attendre: async (ms) => { attentes.push(ms); }, appel: async (q) => { ops.push(q.slice(3).split('&')[0]); if (q === 'op=recalculbase') return bon; if (/^op=taxe/.test(q)) return { ok: true, couples: 1 }; const r = suite.shift(); if (r instanceof Error) throw r; return r; } });
    return { n, ops: ops.filter((x) => x === 'journallmnp').length, autres: ops.filter((x) => x !== 'journallmnp').length, attentes, texte: dits.join('\n') };
  };
  const direct = await passer([range]); assert.equal(direct.ops, 1); assert.deepEqual(direct.attentes, []);
  for (const raté of [perdue, new Error('fetch failed'), { ok: false, erreur: 'réponse illisible (504)' }]) {
    const r = await passer([raté, range]);
    assert.equal(r.n, direct.n); assert.deepEqual(r.attentes, [30e3]); assert.equal(r.autres, 2); assert.match(r.texte, /réponse illisible, nouvelle demande dans 30 s[\s\S]*déjà rangé, 7 écritures/);
  }
  const rouge = await passer([perdue, perdue, perdue, range]);
  assert.equal(rouge.n, direct.n + 1); assert.deepEqual(rouge.attentes, [30e3, 60e3]); assert.equal(rouge.ops, 3); assert.match(rouge.texte, /ÉCART journal LMNP : lecture-ratee/);
  for (const refus of [{ ok: false, code: 'classement-perime' }, { ok: false, erreur: 'réservé au robot du dépôt (main)' }]) { const r = await passer([refus]); assert.equal(r.ops, 1); assert.equal(r.n, direct.n + 1); }
});
