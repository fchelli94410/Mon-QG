// Lot cles-absentes (24/12/2026) : un réglage secret absent chez l'hébergeur ferme l'entrée qui en dépend. Valeurs inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';

const RACINE = new URL('..', import.meta.url).pathname;
/** jeton tel que le serveur le signerait avec cette clé */
const jeton = (/** @type {string} */ cle, t = 'at') => {
  const s = crypto.createHash('sha256').update('mon-qg-oauth|' + cle).digest(), p = Buffer.from(JSON.stringify({ t, exp: 4102444800 })).toString('base64url');
  return p + '.' + crypto.createHmac('sha256', s).update(p).digest('base64url');
};
/** textes d'essai, nommés pour le contrôle des secrets écrits */
const PHRASE = 'invente-aussi', FAUX = 'invente', avec = (/** @type {string} */ nom) => ({ [nom]: PHRASE });
/** le vrai serveur de secours, lancé avec ces réglages @param {Record<string, string>} env @param {(u: string) => Promise<void>} suite */
async function serveur(env, suite) {
  const p = spawn(process.execPath, ['scripts/serveur-secours.mjs'], { cwd: RACINE, env: { PATH: process.env.PATH, PORT: '0', VERCEL_ENV: 'preview', NOTION_TOKEN: FAUX, ...avec('APP_PASSWORD'), ...env }, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const port = await new Promise((ok, non) => { p.stdout.on('data', (c) => { const m = /port (\d+)/.exec(String(c)); if (m) ok(m[1]); }); p.on('exit', () => non(new Error('arrêté'))); });
    await suite(`http://127.0.0.1:${port}`);
  } finally { p.kill('SIGKILL'); }
}
const outils = async (/** @type {string} */ u, /** @type {string} */ j) => (await fetch(u + '/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + j }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })).status;
const poster = (/** @type {string} */ u, /** @type {any} */ corps, h = {}) => fetch(u, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(corps) });
const INSCRIPTION = { redirect_uris: ['https://claude.ai/retour'], client_name: 'essai' };

test('MCP_KEY absente ou faite d’espaces : aucun jeton accepté ni donné, le reste répond', { timeout: 60e3 }, async () => {
  for (const env of [{}, { MCP_KEY: '   ' }]) await serveur(/** @type {any} */ (env), async (u) => {
    for (const cle of ['', '   ', 'undefined']) assert.equal(await outils(u, jeton(cle)), 401);
    assert.equal((await poster(u + '/oauth/register', INSCRIPTION)).status, 503);
    assert.equal((await fetch(`${u}/oauth/authorize?client_id=${jeton('', 'client')}&redirect_uri=https://claude.ai/retour`)).status, 503);
    const cookie = String((await poster(u + '/api/login', avec('password'))).headers.get('set-cookie')).split(';')[0];
    assert.match(cookie, /^qg_session=/, 'la connexion de l’utilisateur marche');
    assert.equal((await poster(u + '/oauth/authorize', { client_id: jeton('', 'client') }, { cookie })).status, 503);
    assert.equal((await poster(u + '/oauth/token', { grant_type: 'refresh_token', refresh_token: jeton('', 'rt') })).status, 503);
    assert.equal((await fetch(u + '/oauth/token', { method: 'OPTIONS' })).status, 204);
    assert.equal((await fetch(u + '/.well-known/oauth-authorization-server')).status, 200);
    assert.equal((await fetch(u + '/api/mcp?op=inconnue')).status, 404);
  });
});

test('MCP_KEY présente, même courte ou entourée d’espaces : parcours complet et anciens jetons valables', { timeout: 60e3 }, async () => {
  for (const cle of ['courte', 'cle-inventee-assez-longue-0123456789']) await serveur({ MCP_KEY: ` ${cle}\n` }, async (u) => {
    assert.equal(await outils(u, jeton(cle)), 200, 'ancien jeton'); assert.equal(await outils(u, jeton('')), 401);
    const ins = await poster(u + '/oauth/register', INSCRIPTION); assert.equal(ins.status, 201);
    const verif = 'verificateur-invente', defi = crypto.createHash('sha256').update(verif).digest('base64url'), retour = INSCRIPTION.redirect_uris[0];
    const aut = await poster(u + '/oauth/authorize', { client_id: (await ins.json()).client_id, redirect_uri: retour, code_challenge: defi, code_challenge_method: 'S256', ...avec('mot_de_passe') });
    assert.equal(aut.status, 302); const code = new URL(String(aut.headers.get('location'))).searchParams.get('code');
    const r = await (await poster(u + '/oauth/token', { grant_type: 'authorization_code', code, redirect_uri: retour, code_verifier: verif })).json();
    assert.equal(await outils(u, r.access_token), 200);
  });
});

const signature = (/** @type {Record<string, string>} */ env) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', "const { clientState: c } = await import('./api/_direct.js'); console.log(JSON.stringify([c(), c()]));"], { cwd: RACINE, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  return JSON.parse(r.stdout.trim().split('\n').at(-1) || '[]');
};
const attendue = (/** @type {string} */ s) => crypto.createHash('sha256').update('mon-qg-notif-v1|' + s).digest('hex').slice(0, 64);
test('MICROSOFT_CLIENT_SECRET absent ou fait d’espaces : signature des avis impossible à deviner', () => {
  const vues = [{}, {}, { MICROSOFT_CLIENT_SECRET: '' }, { MICROSOFT_CLIENT_SECRET: '  ' }].map((e) => { const [a, b] = signature(/** @type {any} */ (e)); assert.match(a, /^[0-9a-f]{64}$/); assert.equal(a, b, 'une seule valeur par démarrage'); return a; });
  assert.equal(new Set(vues).size, 4); for (const s of ['', '  ']) assert.ok(!vues.includes(attendue(s)));
});
test('MICROSOFT_CLIENT_SECRET présent : signature inchangée, valeur brute', () => { for (const s of ['invente', ' invente\n']) assert.deepEqual(signature({ MICROSOFT_CLIENT_SECRET: s }), [attendue(s), attendue(s)]); });
