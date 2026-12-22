// D7 (audit du 22/12/2026) : le tri des mails ne se lance plus sans connexion, et le nom de navigateur « vercel-cron »
// (qui s'imite) n'ouvre plus rien. Les horaires partent d'une fonction privée Vercel. Aucun réseau, aucune vraie donnée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { opTri, lancerHoraire, HORAIRES } from '../api/_tri_route.js';
import { POST } from '../api/tri-horloge.js';
import handler from '../api/home.js';
import { lectureSeule, setLectureCookie } from '../api/_lib.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/** Route du tri avec de faux lanceurs : ce qui est parti, et la réponse. */
async function route(url, { connecte = false, github = false, headers = {}, plante = false } = {}) {
  const lances = []; let rep = /** @type {any} */ (null);
  await opTri({ url, method: 'GET', headers }, {}, {
    send: (_r, code, corps) => { rep = { code, corps }; }, isLoggedIn: () => connecte, vientDeGithub: async () => github,
    trierMails: async (o) => { lances.push(['tri', o]); if (plante) throw new Error('détail interne'); return { fait: true, statut: 'OK', resume: 'rangé' }; },
    passageTri: async (fn, o) => { lances.push(['passage', o]); return fn(); }
  });
  return { lances, ...rep };
}

test('sans connexion : 401 et rien n’est lancé, même en se nommant vercel-cron', async () => {
  const headers = { 'user-agent': 'vercel-cron/1.0', 'x-vercel-cron-schedule': '47 22 * * *' };
  for (const u of ['/api/tri', '/api/tri?nuit=1', '/api/tri?entretien=1', '/api/tri?passage=robot', '/api/home?op=tri']) {
    const r = await route(u, { headers });
    assert.equal(r.code, 401, u); assert.deepEqual(r.lances, [], u);
  }
});

test('la vraie route refuse aussi : inconnu, faux jeton, session en lecture seule', async () => {
  const appel = async (headers) => {
    let code = 0;
    const res = { statusCode: 200, headersSent: false, writableEnded: false, setHeader() { return this; }, status(c) { this.statusCode = c; return this; }, json() { code = this.statusCode; return this; }, end() { code = this.statusCode; return this; }, writeHead(c) { this.statusCode = c; return this; }, write() { return true; } };
    await handler({ url: '/api/tri?nuit=1', method: 'GET', query: { op: 'tri', nuit: '1' }, headers }, res);
    return code;
  };
  assert.equal(await appel({ 'user-agent': 'vercel-cron/1.0' }), 401);
  assert.equal(await appel({ authorization: 'Bearer faux.jeton.ici' }), 401);
  const avant = process.env.ROBOT_LECTURE; process.env.ROBOT_LECTURE = 'secret-invente-de-plus-de-32-caracteres';
  try {
    let cookie = ''; setLectureCookie({ setHeader: (_n, v) => { cookie = v.split(';')[0]; } });
    assert.ok(lectureSeule({ headers: { cookie } }), 'vraie session en lecture seule');
    assert.equal(await appel({ cookie }), 401);
  } finally { if (avant === undefined) delete process.env.ROBOT_LECTURE; else process.env.ROBOT_LECTURE = avant; }
  assert.match(lire('api/_tri_route.js'), /isLoggedIn\(req\)/, 'session complète exigée : guard() laisserait passer la lecture seule si « op » manque dans l’adresse');
});

test('écran connecté : tri ordinaire ; ?nuit, ?entretien et ?passage=robot n’ouvrent rien de plus', async () => {
  for (const u of ['/api/tri', '/api/tri?nuit=1', '/api/tri?entretien=1', '/api/tri?passage=robot']) {
    const r = await route(u, { connecte: true });
    assert.equal(r.code, 200, u);
    assert.deepEqual(r.lances, [['passage', { nuit: false, robots: false }], ['tri', { nuit: false }]], u);
    assert.deepEqual(r.corps, { ok: true, fait: true, statut: 'OK', resume: 'rangé' });
  }
});

test('robot GitHub (jeton signé) : tri ordinaire avec lecture des robots, jamais la nuit', async () => {
  const r = await route('/api/tri?passage=robot&nuit=1', { github: true });
  assert.deepEqual([r.code, r.lances], [200, [['passage', { nuit: false, robots: true }], ['tri', { nuit: false }]]]);
});

test('tri planté : 500 sans détail interne', async () => {
  const r = await route('/api/tri', { connecte: true, plante: true });
  assert.equal(r.code, 500); assert.doesNotMatch(JSON.stringify(r.corps), /détail interne/);
});

test('horaires : chacun lance son travail et lui seul ; hors production ou nom inconnu, rien', async () => {
  const essai = async (nom, env = 'production') => {
    const l = [];
    const r = await lancerHoraire(nom, { env, trierMails: async (o) => { l.push(['tri', o]); return { fait: true, statut: 'OK' }; }, passageTri: async (fn, o) => { l.push(['passage', o]); return fn(); }, entretienListe: async () => { l.push(['entretien']); return {}; } });
    return [r.code, l];
  };
  assert.deepEqual(await essai('tri-matin'), [200, [['passage', { nuit: false, robots: true }], ['tri', { nuit: false }]]]);
  assert.deepEqual(await essai('tri-nuit'), [200, [['passage', { nuit: true, robots: true }], ['tri', { nuit: true }]]]);
  assert.deepEqual(await essai('tri-entretien'), [200, [['entretien']]]);
  for (const env of ['preview', 'development', '', undefined]) assert.deepEqual(await essai('tri-nuit', env === undefined ? '' : env), [200, []], 'version d’essai : le verrou de la nuit n’est jamais pris (13/12)');
  for (const nom of ['', 'autre', 'constructor', null]) assert.deepEqual(await essai(nom), [400, []], String(nom));
});

test('fonction privée : nom lu dans l’en-tête de Vercel ; rien hors production', async () => {
  const avant = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'preview';
    const r = await POST(new Request('http://x/', { method: 'POST', headers: { 'ce-vssschedulename': 'tri-nuit' } }));
    assert.deepEqual([r.status, (await r.json()).fait], [200, false]);
    process.env.VERCEL_ENV = 'production';
    assert.equal((await POST(new Request('http://x/', { method: 'POST' }))).status, 400);
  } finally { if (avant === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = avant; }
});

test('horaires : les pages écrites partent dans la mémoire aussitôt, comme par api/home.js', () => {
  assert.match(lire('api/tri-horloge.js'), /^import '\.\/_souvenirs\.js';/m, 'sans lui, l’écouteur des pages écrites n’est pas posé (relecture, M1)');
});

test('vercel.json : plus de cron public, 3 horaires vers la fonction privée, mêmes fichiers et durée que api/home.js', () => {
  const v = JSON.parse(lire('vercel.json')), f = v.functions['api/tri-horloge.js'];
  assert.equal(v.crons, undefined, 'garder les deux lancerait tout en double');
  assert.deepEqual(f.experimentalTriggers, [{ type: 'schedule/v1beta' }], 'ce déclencheur retire l’adresse publique');
  assert.deepEqual([f.maxDuration, f.includeFiles], [v.functions['api/home.js'].maxDuration, v.functions['api/home.js'].includeFiles]);
  assert.deepEqual(Object.fromEntries(Object.entries(v.schedules).map(([n, s]) => [n, s.schedule])), { 'tri-matin': '17 5 * * *', 'tri-nuit': '47 22 * * *', 'tri-entretien': '17 23 * * *' });
  for (const s of Object.values(v.schedules)) assert.deepEqual(Object.keys(s).sort(), ['function', 'schedule']);
  assert.ok(Object.values(v.schedules).every((s) => s.function === 'api/tri-horloge'));
  assert.deepEqual(Object.keys(v.schedules).sort(), Object.keys(HORAIRES).sort());
  assert.ok(!v.rewrites.some((r) => /tri-horloge/.test(r.source + r.destination)), 'aucune adresse vers elle');
  for (const x of ['api/home.js', 'api/_tri_route.js', 'api/tri-horloge.js']) assert.doesNotMatch(lire(x).replace(/^\s*\/\/.*$/gm, ''), /vercel-cron/, x);
});

test('le robot du tri envoie son jeton', () => {
  const l = lire('.github/workflows/tri-mails.yml').split('\n').find((x) => x.includes('/api/tri?') && !x.trim().startsWith('#')) || '';
  assert.match(l, /lire-qg\.sh/); assert.doesNotMatch(l, /--sans-jeton/);
});
