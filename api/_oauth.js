// Connexion « OAuth » de Mon QG pour l'appli Claude (bouton « Connecter » d'un connecteur personnalisé).
// Sans base de données : chaque jeton est un petit texte signé (HMAC) avec une clé dérivée de MCP_KEY.
// Parcours : Claude s'inscrit (register) -> Franck autorise avec le mot de passe de l'appli (authorize)
// -> Claude échange le code contre un jeton (token, avec PKCE) -> /api/mcp accepte « Authorization: Bearer ».
// Adresses publiques (réécrites vers /api/mcp?op=… dans vercel.json) : /.well-known/oauth-*, /oauth/register,
// /oauth/authorize, /oauth/token.
import crypto from 'node:crypto';
import { isLoggedIn, checkPassword } from './_lib.js';
import { adresse } from './_adresse.js';

const BASE = adresse();
const RESOURCE = BASE + '/api/mcp';
const DUREE = { code: 5 * 60, at: 30 * 24 * 3600, rt: 365 * 24 * 3600 }; // secondes

const cle = () => (process.env.MCP_KEY || '').trim(); // absente chez l'hébergeur : aucun jeton donné ni accepté (lot cles-absentes)
const secret = () => crypto.createHash('sha256').update('mon-qg-oauth|' + cle()).digest();
const b64u = (buf) => Buffer.from(buf).toString('base64url');

function signer(type, data, duree) {
  const p = b64u(JSON.stringify({ t: type, ...data, ...(duree ? { exp: Math.floor(Date.now() / 1000) + duree } : {}) }));
  return p + '.' + b64u(crypto.createHmac('sha256', secret()).update(p).digest());
}
function lire(jeton, type) {
  const [p, s] = String(jeton || '').split('.');
  if (!cle() || !p || !s) return null;
  const want = b64u(crypto.createHmac('sha256', secret()).update(p).digest());
  if (want.length !== s.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(s))) return null;
  let d; try { d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); } catch { return null; }
  if (d.t !== type || (d.exp && d.exp < Date.now() / 1000)) return null;
  return d;
}

// Jeton d'accès valide dans l'en-tête Authorization ?
export function bearerOk(req) {
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  return !!(m && lire(m[1].trim(), 'at'));
}
export const WWW_AUTH = `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource"`;

async function corps(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === 'string' ? req.body : '';
  if (!raw) { const ch = []; for await (const c of req) ch.push(c); raw = Buffer.concat(ch).toString('utf8'); }
  if (/json/i.test(req.headers['content-type'] || '')) { try { return JSON.parse(raw || '{}'); } catch { return {}; } }
  return Object.fromEntries(new URLSearchParams(raw));
}
const json = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Access-Control-Allow-Origin', '*'); res.end(JSON.stringify(obj)); };
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Retour autorisé seulement vers Claude (claude.ai, claude.com) ou l'ordinateur lui-même (Claude Code) :
// un autre site ne peut pas se faire donner un accès à Mon QG avec un lien piégé.
const redirOk = (u) => {
  let x; try { x = new URL(u); } catch { return false; }
  if (x.protocol === 'https:') return /(^|\.)claude\.(ai|com)$/i.test(x.hostname);
  return x.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(x.hostname);
};

function page(res, q, erreur, connecte, qui) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const champs = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource']
    .map((k) => `<input type="hidden" name="${k}" value="${esc(q[k])}">`).join('');
  res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mon QG — autoriser Claude</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f4ef;color:#1d1d1f;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{background:#fff;border-radius:20px;padding:28px;max-width:380px;width:100%;box-shadow:0 8px 30px rgba(0,0,0,.08)}h1{font-size:22px;margin:0 0 8px}p{line-height:1.45;margin:0 0 18px;color:#555}input[type=password]{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #ccc;border-radius:12px;font-size:16px;margin-bottom:14px}button{width:100%;padding:13px;border:0;border-radius:999px;background:#1d1d1f;color:#fff;font-size:16px;font-weight:700;cursor:pointer}.err{color:#b00020;font-weight:600}</style></head>
<body><main><h1>Autoriser Claude</h1><p>Claude veut accéder à Mon QG : tes tâches, projets, journal et relances. Il ne pourra jamais rien supprimer.</p><p>Demande venant de : <b>${esc(qui)}</b>. Si tu n'es pas en train de connecter Claude, ferme cette page.</p>
${erreur ? `<p class="err">${esc(erreur)}</p>` : ''}<form method="post">${champs}${connecte ? '' : '<input type="password" name="mot_de_passe" placeholder="Mot de passe de Mon QG" autofocus required>'}<button type="submit">Autoriser</button></form></main></body></html>`);
}

export async function oauth(req, res, op) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*'); res.statusCode = 204; return res.end(); }
  if (op === 'prm') return json(res, 200, { resource: RESOURCE, authorization_servers: [BASE], bearer_methods_supported: ['header'] });
  if (op === 'asm') {
    return json(res, 200, {
      issuer: BASE, authorization_endpoint: BASE + '/oauth/authorize', token_endpoint: BASE + '/oauth/token', registration_endpoint: BASE + '/oauth/register',
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'], scopes_supported: ['monqg']
    });
  }
  if (['register', 'authorize', 'token'].includes(op) && !cle()) return json(res, 503, { error: 'temporarily_unavailable', error_description: 'Connexion de Claude pas réglée sur ce serveur.' });
  if (op === 'register') {
    if (req.method !== 'POST') return json(res, 405, { error: 'invalid_request' });
    const b = await corps(req);
    const uris = (Array.isArray(b.redirect_uris) ? b.redirect_uris : []).map(String).filter(redirOk).slice(0, 10);
    if (!uris.length) return json(res, 400, { error: 'invalid_redirect_uri' });
    const client_id = signer('client', { r: uris, n: String(b.client_name || 'client').slice(0, 60) });
    return json(res, 201, { client_id, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: uris, client_name: b.client_name || 'client', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
  }
  if (op === 'authorize') {
    const q = req.method === 'POST' ? await corps(req) : Object.fromEntries(new URL(req.url, BASE).searchParams);
    const client = lire(q.client_id, 'client');
    if (!client || !client.r.includes(q.redirect_uri) || !redirOk(q.redirect_uri)) { res.statusCode = 400; return res.end('Demande de connexion invalide (client inconnu ou adresse de retour refusée).'); }
    if (!q.code_challenge || (q.code_challenge_method && q.code_challenge_method !== 'S256')) { res.statusCode = 400; return res.end('PKCE S256 obligatoire.'); }
    const connecte = isLoggedIn(req);
    const qui = `${client.n} (${new URL(q.redirect_uri).hostname})`;
    if (req.method !== 'POST') return page(res, q, '', connecte, qui);
    if (!connecte && !checkPassword(String(q.mot_de_passe || ''))) {
      await new Promise((r) => setTimeout(r, 800)); // freine les essais au hasard, comme /api/login
      return page(res, q, 'Mot de passe incorrect.', false, qui);
    }
    const code = signer('code', { c: q.client_id.slice(0, 40), r: q.redirect_uri, p: q.code_challenge }, DUREE.code);
    const u = new URL(q.redirect_uri);
    u.searchParams.set('code', code);
    if (q.state) u.searchParams.set('state', q.state);
    res.statusCode = 302; res.setHeader('Location', u.toString()); return res.end();
  }
  if (op === 'token') {
    if (req.method !== 'POST') return json(res, 405, { error: 'invalid_request' });
    const b = await corps(req);
    const emettre = () => json(res, 200, { access_token: signer('at', {}, DUREE.at), token_type: 'Bearer', expires_in: DUREE.at, refresh_token: signer('rt', {}, DUREE.rt), scope: 'monqg' });
    if (b.grant_type === 'refresh_token') return lire(b.refresh_token, 'rt') ? emettre() : json(res, 400, { error: 'invalid_grant' });
    if (b.grant_type !== 'authorization_code') return json(res, 400, { error: 'unsupported_grant_type' });
    const c = lire(b.code, 'code');
    if (!c || (b.redirect_uri && b.redirect_uri !== c.r)) return json(res, 400, { error: 'invalid_grant' });
    const verif = b64u(crypto.createHash('sha256').update(String(b.code_verifier || '')).digest());
    if (verif !== c.p) return json(res, 400, { error: 'invalid_grant', error_description: 'PKCE' });
    return emettre();
  }
  return json(res, 404, { error: 'not_found' });
}
