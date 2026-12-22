// Lot serveur-secours (23/12/2026) : la même appli servie sans Vercel. Serveur réel, sans aucune clé ni donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { creerServeur, motif, ROUTES } from '../scripts/serveur-secours.mjs';
import { adresse, OFFICIELLE } from '../api/_adresse.js';

const racine = new URL('..', import.meta.url).pathname;
const reglages = JSON.parse(readFileSync(racine + 'vercel.json', 'utf8'));

/** Demande brute : fetch corrigerait « /../ » et « % ». @param {number} port @param {string} chemin @param {any} [o] */
const demander = (port, chemin, { method = 'GET', headers = {}, corps } = {}) => new Promise((ok, non) => {
  const r = http.request({ port, path: chemin, method, headers, agent: false, timeout: 20e3 }, (res) => { const l = []; res.on('data', (c) => l.push(c)); res.on('end', () => ok({ code: res.statusCode, h: res.headers, t: Buffer.concat(l).toString('utf8') })); });
  r.on('timeout', () => r.destroy(new Error('pas de réponse'))); r.on('error', non); r.end(corps);
});
/** Serveur avec une fausse fonction. @param {Function} fn @param {(port: number, journal: string[]) => Promise<void>} suite @param {any} [o] */
async function avec(fn, suite, o = {}) {
  const journal = [], s = creerServeur({ racine, charger: async () => ({ default: fn }), journal: (t) => journal.push(t), ...o });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  try { await suite(s.address().port, journal); } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); }
}
const echo = (req, res) => res.json({ url: req.url, query: req.query, body: Buffer.isBuffer(req.body) ? 'octets' : req.body, ip: req.headers['x-forwarded-for'] });

test('l’adresse suit MONQG_URL ; vide, fausse ou sans https = adresse officielle', () => {
  assert.equal(OFFICIELLE, 'https://mon-qg.vercel.app');
  for (const v of [undefined, '', '  ', 'nimporte', 'http://exemple.fr', 'javascript:alert(1)', 'https://a:b@exemple.fr']) assert.equal(adresse({ MONQG_URL: v }), OFFICIELLE, String(v));
  assert.equal(adresse({ MONQG_URL: ' https://exemple.fr/ ' }), 'https://exemple.fr');
  for (const f of ['api/_ms.js', 'api/_oauth.js', 'api/_direct.js', 'api/_outlookpc.js', 'compta/preuves/charger.mjs', 'compta/garde/garde.mjs']) {
    assert.doesNotMatch(readFileSync(racine + f, 'utf8'), /['"`]https:\/\/mon-qg\.vercel\.app/, `${f} : adresse écrite en dur`);
  }
});

test('liste des routes = fonctions publiques du dépôt, sans l’horaire privé', () => {
  const l = [...readdirSync(racine + 'api').filter((f) => /^[^_].*\.js$/.test(f)), ...readdirSync(racine + 'api/auth').map((f) => 'auth/' + f)].map((f) => f.replace(/\.js$/, ''));
  assert.deepEqual(l.filter((r) => r !== 'tri-horloge').sort(), [...ROUTES].sort());
});

test('motif de vercel.json inconnu = refus au démarrage, jamais ignoré', () => {
  assert.throws(() => motif('/a/:nom'), /non prévu/); assert.throws(() => motif('/a/(b|c)'), /non prévu/);
  assert.ok(motif('/.well-known/x/:path*').test('/.well-known/x/api/mcp')); assert.ok(!motif('/.well-known/x').test('/Awell-known/x'));
});

test('chaque réécriture arrive au bon endroit, avec les paramètres d’origine ; l’op de la réécriture gagne', async () => {
  await avec(echo, async (port) => {
    for (const r of reglages.rewrites) {
      const rep = await demander(port, r.source.replace('/:path*', '/suite') + '?an=2025&op=intrus');
      assert.equal(rep.code, 200, r.source);
      const vers = new URL(r.destination, 'http://x');
      if (!vers.pathname.startsWith('/api/')) { assert.equal(rep.t, readFileSync(racine + 'public' + vers.pathname, 'utf8'), r.source); continue; }
      const j = JSON.parse(rep.t), q = new URL(j.url, 'http://x');
      assert.equal(q.pathname, vers.pathname); assert.equal(j.query.an, '2025');
      for (const [k, v] of vers.searchParams) { assert.equal(j.query[k], v, r.source); assert.deepEqual(q.searchParams.getAll(k), [v], r.source); }
      for (const { key, value } of reglages.headers[0].headers) assert.equal(rep.h[key.toLowerCase()], value);
    }
  });
});

test('rien du dépôt ne sort hors de public et des routes', async () => {
  await avec(echo, async (port) => {
    for (const c of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%2e%2e%2fconfig/profil.json', '/api/_ms', '/api/_ms.js', '/api/tri-horloge', '/api/auth/../_ms', '/api/home.js', '/config/profil.json', '/public/index.html', '/a%00b', '/js', '/api/']) {
      const r = await demander(port, c); assert.equal(r.code, 404, c); assert.equal(r.t, 'Page introuvable.', c);
    }
    assert.equal((await demander(port, '/%')).code, 400);
    assert.equal((await demander(port, '/index.html', { method: 'POST' })).code, 405);
    const un = await demander(port, '/index.html'); assert.equal(un.code, 200); assert.match(String(un.h['content-type']), /text\/html/);
    const deux = await demander(port, '/index.html', { headers: { 'If-None-Match': un.h.etag } }); assert.equal(deux.code, 304); assert.equal(deux.t, '');
    const tete = await demander(port, '/index.html', { method: 'HEAD' }); assert.equal(tete.code, 200); assert.equal(tete.t, ''); assert.equal(tete.h['content-length'], un.h['content-length']);
    assert.equal((await demander(port, '/sw.js')).h['cache-control'], 'no-cache');
  });
});

test('corps : JSON, formulaire, texte, vide, illisible, trop gros', async () => {
  await avec(echo, async (port) => {
    const post = (type, corps, h = {}) => demander(port, '/api/home?op=x', { method: 'POST', headers: { ...(type ? { 'Content-Type': type } : {}), ...h }, corps });
    const lu = async (...a) => JSON.parse((await post(...a)).t).body;
    assert.deepEqual(await lu('application/json', '{"a":1}'), { a: 1 });
    assert.deepEqual(await lu('application/x-www-form-urlencoded', 'a=1&b=c%20d'), { a: '1', b: 'c d' });
    assert.equal(await lu('text/plain', 'bonjour'), 'bonjour');
    assert.equal(await lu('', 'bonjour'), 'bonjour'); assert.deepEqual(await lu('application/json', 'null'), {}, 'null : jamais d’attente');
    assert.equal(await lu('application/octet-stream', 'x'), 'octets');
    for (const t of ['', 'application/json', 'text/plain']) assert.deepEqual(await lu(t, ''), {}, `vide ${t}`);
    assert.equal((await post('application/json', '{"a":')).code, 400);
    assert.equal((await post('application/json', '', { 'Content-Length': String(5 * 1024 * 1024) })).code, 413);
  });
});

test('adresse du visiteur : jamais celle qu’il écrit', async () => {
  const ip = async (port) => JSON.parse((await demander(port, '/api/home', { headers: { 'X-Forwarded-For': '1.1.1.1, 9.9.9.9' } })).t).ip;
  await avec(echo, async (port) => assert.equal(await ip(port), '127.0.0.1'));
  await avec(echo, async (port) => assert.equal(await ip(port), '9.9.9.9'), { enteteVisiteur: 'X-Forwarded-For' });
  await avec(echo, async (port) => assert.equal(await ip(port), '127.0.0.1', 'en-tête prévu absent : adresse de la prise, jamais x-forwarded-for'), { enteteVisiteur: 'cf-connecting-ip' });
});

test('fonction en erreur : 500 sans détail, ni à l’écran ni au journal ; le serveur continue', async () => {
  await avec((req) => { if (req.query.op === 'x') throw new TypeError('valeur-secrete'); req.res = null; }, async (port, journal) => {
    const r = await demander(port, '/api/home?op=x&cle=valeur-secrete');
    assert.equal(r.code, 500); assert.equal(r.t, 'Erreur du serveur.'); assert.deepEqual(journal, ['erreur /api/home : TypeError']);
    assert.equal((await demander(port, '/jour')).code, 200);
  });
});

test('erreur après la fin d’une grosse réponse : la réponse part entière', async () => {
  await avec((req, res) => { res.end('x'.repeat(8e6)); throw new Error('tard'); }, async (port) => assert.equal((await demander(port, '/api/home')).t.length, 8e6));
});

test('res.status, send et redirect comme sur Vercel', async () => {
  await avec((req, res) => (req.query.op === 'r' ? res.redirect(302, '/?a=1') : res.status(201).send('ok')), async (port) => {
    const r = await demander(port, '/api/auth/callback?op=r'); assert.equal(r.code, 302); assert.equal(r.h.location, '/?a=1');
    const s = await demander(port, '/api/home'); assert.equal(s.code, 201); assert.equal(s.t, 'ok');
  });
});

test('vraie appli, lancée seule sans aucune clé : écrans servis, accès fermés, adresse du réglage, écritures compta coupées', { timeout: 60e3 }, async () => {
  const p = spawn(process.execPath, ['scripts/serveur-secours.mjs'], { cwd: racine, env: { PATH: process.env.PATH, HOTE: '0.0.0.0', PORT: '0', ENTETE_VISITEUR: 'x-forwarded-for', MONQG_URL: 'https://exemple.fr/' }, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const port = await new Promise((ok, non) => { p.stdout.on('data', (c) => { const m = /port (\d+)/.exec(String(c)); if (m) ok(Number(m[1])); }); p.on('exit', () => non(new Error('arrêté'))); });
    assert.equal((await demander(port, '/')).code, 200);
    for (const c of ['/api/compta?op=lignes', '/api/mcp', '/api/tri']) assert.equal((await demander(port, c)).code, 401, c);
    const o = await demander(port, '/.well-known/oauth-authorization-server'); assert.equal(o.code, 200); assert.equal(JSON.parse(o.t).issuer, 'https://exemple.fr');
    assert.equal((await demander(port, '/api/auth/callback?code=x')).code, 302);
    assert.match(String((await demander(port, '/')).h['strict-transport-security']), /max-age/);
  } finally { p.kill('SIGKILL'); }
  assert.match(readFileSync(racine + 'scripts/serveur-secours.mjs', 'utf8'), /process\.env\.VERCEL \|\|= '1'/);
  const { ecritureComptaCoupee } = await import('../api/_porte.js'); assert.equal(ecritureComptaCoupee(/** @type {any} */ ({ VERCEL: '1' })), true);
});

test('robots compta : la variable du dépôt est transmise, rien d’autre ne change', () => {
  for (const n of ['journal', 'classement', 'intermediaires', 'garde']) assert.match(readFileSync(`${racine}.github/workflows/compta-${n}.yml`, 'utf8'), /^ {6}MONQG_URL: \$\{\{ vars\.MONQG_URL \}\}/m, n);
});
