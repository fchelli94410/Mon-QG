#!/usr/bin/env node
// Mon QG sans Vercel (lot serveur-secours, 23/12/2026) : sert la même appli (public/, api/, réécritures et en-têtes de vercel.json).
//   node scripts/serveur-secours.mjs            → http://localhost:3000, cet ordinateur seulement
//   HOTE=0.0.0.0 PORT=… MONQG_URL=https://… ENTETE_VISITEUR=…   → chez un hébergeur, qui fournit le HTTPS (obligatoire : cookies « Secure »)
// ENTETE_VISITEUR = l'en-tête où CET hébergeur écrit lui-même l'adresse du visiteur (« x-forwarded-for » : la dernière de la liste) ;
// à contrôler au branchement : un en-tête qu'un visiteur peut écrire rend les essais de mot de passe illimités. Absent = adresse de la prise.
// En http://localhost, la connexion Microsoft et le connecteur ne marchent pas (MONQG_URL doit être en https) : lecture sur ce PC seulement.
// Mêmes variables que l'appli (clés), données par l'hébergeur ou le système, jamais écrites ici.
// Bascule : 1) Vercel arrêté ; 2) MONQG_URL posée ici ET dans les variables du dépôt GitHub (robots compta : Journal, Classement,
// Comptes intermédiaires, Garde ; robots de l'organisation, C199 : tri des mails et son secours, mémoire, bilan de nuit, surveillance) ; 3) adresse <MONQG_URL>/api/auth/callback déclarée chez Microsoft. Une seule adresse active à la fois,
// sinon chaque mail est trié deux fois (un abonnement Outlook par adresse). Restent sur l'adresse officielle, donc arrêtés avec elle :
// tri de nuit et entretien, tri depuis l'écran, page Siri et tous les autres robots (GitHub et PC).
import http from 'node:http';
import { readFileSync, realpathSync } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aPart } from './calcul-a-part.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Seules adresses ouvertes ; api/tri-horloge.js est privée sur Vercel, elle n'existe pas ici. */
// robots compta : calculs d'un bloc, dans un programme à part, pour que « / » réponde toujours (contrôle de santé de l'hébergeur)
const compta = aPart(new URL('../api/compta.js', import.meta.url).href);
/** @type {Record<string, () => Promise<any>>} */
const FONCTIONS = {
  compta: async () => compta, home: () => import('../api/home.js'), journal: () => import('../api/journal.js'),
  login: () => import('../api/login.js'), mcp: () => import('../api/mcp.js'),
  'auth/login': () => import('../api/auth/login.js'), 'auth/callback': () => import('../api/auth/callback.js')
};
export const ROUTES = Object.keys(FONCTIONS);
const CORPS_MAX = 4.5 * 1024 * 1024, DUREE_MAX = 300e3; // comme Vercel
/** @type {Record<string, string>} */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };

const echapper = (/** @type {string} */ t) => t.replace(/[.*+?^${}|[\]\\]/g, '\\$&');
/** Motif de vercel.json (« /a », « /a/:path* », « /(.*) ») en expression régulière. @param {string} source */
export function motif(source) {
  if (source === '/(.*)') return /^\/.*$/;
  if (/[()]/.test(source) || /:(?!path\*$)/.test(source)) throw new Error(`motif de vercel.json non prévu : ${source}`);
  return new RegExp('^' + (source.endsWith('/:path*') ? echapper(source.slice(0, -7)) + '(?:/.*)?' : echapper(source)) + '$');
}

class Refus extends Error { /** @param {number} code */ constructor(code) { super(String(code)); this.code = code; } }

/** Corps lu une fois, comme sur Vercel : objet (JSON, formulaire), texte ou octets ; vide = {} (jamais un flux déjà lu). @param {http.IncomingMessage} req */
async function corps(req) {
  if (Number(req.headers['content-length']) > CORPS_MAX) throw new Refus(413);
  const l = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > CORPS_MAX) throw new Refus(413); l.push(c); }
  const b = Buffer.concat(l), type = String(req.headers['content-type'] || '').toLowerCase();
  if (!b.length) return {};
  if (/^application\/(?:[\w.-]+\+)?json\b/.test(type)) { try { return JSON.parse(b.toString('utf8')) || {}; } catch { throw new Refus(400); } }
  if (type.startsWith('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(b.toString('utf8')));
  return !type || type.startsWith('text/') ? b.toString('utf8') : b;
}

/** @param {URLSearchParams} q */
function parametres(q) {
  /** @type {Record<string, string | string[]>} */ const o = Object.create(null);
  for (const k of new Set(q.keys())) { const v = q.getAll(k); o[k] = v.length > 1 ? v : v[0]; }
  return o;
}

/**
 * @param {{ racine?: string, enteteVisiteur?: string, charger?: (route: string) => Promise<{ default: Function }>, journal?: (t: string) => void, version?: string }} [o] version : commit servi, donné par l'hébergeur (contrôle après publication, scripts/secours.mjs)
 */
export function creerServeur({ racine = RACINE, enteteVisiteur = '', charger, journal = console.error, version = '' } = {}) {
  const reglages = JSON.parse(readFileSync(path.join(racine, 'vercel.json'), 'utf8'));
  const reecritures = reglages.rewrites.map((/** @type {any} */ r) => ({ re: motif(r.source), vers: new URL(r.destination, 'http://x') }));
  const entetes = reglages.headers.map((/** @type {any} */ h) => ({ re: motif(h.source), l: h.headers }));
  const dossier = realpathSync(path.join(racine, 'public')) + path.sep;
  const module = charger || ((/** @type {string} */ route) => FONCTIONS[route]());

  /** Fichier de public/, ou null. @param {string} chemin @param {http.IncomingMessage} req @param {http.ServerResponse} res */
  async function fichier(chemin, req, res) {
    if (chemin.includes('\0')) return false;
    let f; try { f = realpathSync(path.join(dossier, chemin === '/' ? 'index.html' : chemin)); } catch { return false; }
    if (!f.startsWith(dossier)) return false;
    const h = await open(f, 'r');
    try {
      const s = await h.stat();
      if (!s.isFile()) return false;
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refus(405);
      const marque = `W/"${s.size.toString(16)}-${Math.round(s.mtimeMs).toString(16)}"`;
      res.setHeader('ETag', marque);
      if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      if (req.headers['if-none-match'] === marque) { res.statusCode = 304; res.end(); return true; }
      res.setHeader('Content-Type', TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream');
      res.setHeader('Content-Length', s.size);
      res.end(req.method === 'HEAD' ? undefined : await h.readFile());
      return true;
    } finally { await h.close(); }
  }

  const serveur = http.createServer(async (/** @type {any} */ req, /** @type {any} */ res) => {
    let route = '';
    try {
      if (/^[0-9a-f]{40}$/.test(version)) res.setHeader('X-Version', version);
      let u, chemin;
      try { u = new URL(req.url || '/', 'http://x'); chemin = decodeURIComponent(u.pathname); } catch { throw new Refus(400); }
      for (const { re, l } of entetes) if (re.test(chemin)) for (const { key, value } of l) res.setHeader(key, value);
      if (enteteVisiteur) res.setHeader('Strict-Transport-Security', 'max-age=63072000');
      // adresse du visiteur (limite des essais de mot de passe) : jamais celle qu'il écrit lui-même
      const chaine = String((enteteVisiteur && req.headers[enteteVisiteur.toLowerCase()]) || '').split(',').map((x) => x.trim()).filter(Boolean);
      const ip = chaine.at(-1) || req.socket.remoteAddress || '';
      req.headers['x-forwarded-for'] = ip; req.headers['x-real-ip'] = ip;

      const trouver = () => { const m = /^\/api\/([a-z/-]+)$/.exec(chemin); return m && ROUTES.includes(m[1]) ? m[1] : ''; };
      route = trouver();
      if (!route) {
        if (await fichier(chemin, req, res)) return;
        const r = reecritures.find((/** @type {any} */ x) => x.re.test(chemin));
        if (!r) throw new Refus(404);
        chemin = r.vers.pathname;
        for (const k of new Set(r.vers.searchParams.keys())) u.searchParams.set(k, r.vers.searchParams.get(k)); // la réécriture gagne
        route = trouver();
        if (!route) { if (await fichier(chemin, req, res)) return; throw new Refus(404); }
      }
      req.url = `/api/${route}${u.search}`; req.query = parametres(u.searchParams);
      req.body = req.method === 'GET' || req.method === 'HEAD' ? {} : await corps(req);
      res.status = (/** @type {number} */ c) => { res.statusCode = c; return res; };
      res.json = (/** @type {any} */ x) => { if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(x)); return res; };
      res.send = (/** @type {any} */ x) => (x !== null && typeof x === 'object' && !Buffer.isBuffer(x) ? res.json(x) : (res.end(x), res));
      res.redirect = (/** @type {any} */ c, /** @type {any} */ vers) => { res.statusCode = vers ? c : 307; res.setHeader('Location', vers || c); res.end(); return res; };
      const garde = setTimeout(() => { if (!res.headersSent) { res.statusCode = 504; res.end('Délai dépassé.'); } else res.destroy(); }, DUREE_MAX);
      res.once('close', () => clearTimeout(garde));
      await (await module(route)).default(req, res);
    } catch (/** @type {any} */ e) {
      const code = e instanceof Refus ? e.code : 500;
      // ni message ni adresse complète : ils peuvent contenir un code ou un nom
      if (code === 500) journal(`erreur ${route ? '/api/' + route : 'page'} : ${String((e && e.name) || 'inconnue').replace(/\W/g, '').slice(0, 40)}`);
      if (res.writableEnded) return; // réponse déjà finie : la laisser partir
      if (res.headersSent) return void res.destroy();
      res.statusCode = code; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
      if (code === 413) res.setHeader('Connection', 'close');
      res.end({ 400: 'Demande illisible.', 404: 'Page introuvable.', 405: 'Méthode refusée.', 413: 'Envoi trop gros.' }[code] || 'Erreur du serveur.');
    }
  });
  serveur.headersTimeout = 30e3; serveur.requestTimeout = 120e3;
  return serveur;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.env.VERCEL ||= '1'; // seul signe lu par api/_porte.js : les écritures compta d'une période restent coupées, comme en ligne
  process.env.TZ ||= 'UTC'; // comme Vercel
  const hote = process.env.HOTE || '127.0.0.1', port = Number(process.env.PORT || 3000);
  // un travail lancé après la réponse (waitUntil) qui échoue n'arrête pas l'appli
  const nom = (/** @type {any} */ e) => String((e && e.name) || 'inconnue').replace(/\W/g, '').slice(0, 40);
  process.on('unhandledRejection', (e) => console.error(`travail en arrière-plan raté : ${nom(e)}`));
  process.on('uncaughtException', (e) => { console.error(`arrêt : ${nom(e)}`); process.exit(1); }); // sans détail ; l'hébergeur relance
  const s = creerServeur({ enteteVisiteur: process.env.ENTETE_VISITEUR || '', version: process.env.RENDER_GIT_COMMIT || '' });
  s.listen(port, hote, () => console.log(`Mon QG prêt : port ${/** @type {any} */ (s.address()).port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { s.close(() => process.exit(0)); setTimeout(() => process.exit(0), 10e3).unref(); });
}
