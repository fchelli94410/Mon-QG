// Faux téléphone : fait tourner le VRAI écran (public/v2.js) dans Node, branché sur le VRAI serveur (api/*.js)
// lui-même branché sur le faux Notion (tests/faux.js). Aucun navigateur, aucune vraie donnée.
import crypto from 'node:crypto';
import { creerMonde, installer, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'faux';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

const cookie = 'qg_session=' + crypto.createHmac('sha256', 'mdp').update('mon-qg-session-v1').digest('hex');

// ---------- mini navigateur ----------
const el = () => ({ innerHTML: '', textContent: '', value: '', dataset: {}, style: {}, children: [], classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {}, remove() {}, closest: () => null, setAttribute() {}, focus() {}, blur() {} });
const memoire = new Map();
globalThis.localStorage = { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k), clear: () => memoire.clear() };
const ecouteurs = {};
globalThis.document = {
  getElementById: () => el(), querySelector: () => null, querySelectorAll: () => [], createElement: () => el(),
  addEventListener: (t, f) => { (ecouteurs[t] = ecouteurs[t] || []).push(f); }, body: el(), visibilityState: 'visible'
};
globalThis.window = globalThis;
const ecouteursFenetre = {}; // focus, pageshow, blur… : enregistrés, déclenchés seulement par les tests (revenir)
globalThis.addEventListener = (t, f) => { (ecouteursFenetre[t] = ecouteursFenetre[t] || []).push(f); };
globalThis.matchMedia = () => ({ matches: false });
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', platform: 'node', maxTouchPoints: 0, onLine: true }, configurable: true });
globalThis.location = { search: '', pathname: '/', protocol: 'http:', href: 'http://localhost/', reload() {} };
globalThis.history = { replaceState() {} };
globalThis.caches = { keys: async () => [], delete: async () => true };
globalThis.BroadcastChannel = class { postMessage() {} };
export const minuteries = []; // minuteries de l'écran : notées, jamais lancées toutes seules (un test peut en déclencher une)
globalThis.setInterval = (f, ms) => { minuteries.push({ f, ms }); return 0; }; // pas de minuterie qui tourne toute seule pendant les tests
const vraiTimeout = setTimeout;
globalThis.setTimeout = (f, ms, ...a) => { const t = vraiTimeout(f, ms, ...a); if (t && t.unref) t.unref(); return t; };
export const cacher = () => { document.visibilityState = 'hidden'; (ecouteurs.visibilitychange || []).forEach((f) => f()); document.visibilityState = 'visible'; };
// Franck revient dans l'appli : 'visibilitychange' (onglet / appli remis au premier plan), 'focus' (fenêtre) ou 'pageshow'
// (focus seul = fenêtre d'ordinateur restée visible derrière Claude : la page est visible, aucun visibilitychange)
export const revenir = (comment) => {
  document.visibilityState = 'visible';
  if (comment === 'visibilitychange') { (ecouteurs.visibilitychange || []).forEach((f) => f()); return; }
  (ecouteursFenetre[comment] || []).forEach((f) => f(comment === 'pageshow' ? { persisted: false } : {}));
};
export const quitter = () => { document.visibilityState = 'hidden'; (ecouteurs.visibilitychange || []).forEach((f) => f()); };

// ---------- serveur ----------
let M = creerMonde();
installer(M);
const fauxNotion = globalThis.fetch;
const routes = {
  '/api/items': (await import('../api/items.js')).default,
  '/api/item': (await import('../api/item.js')).default,
  '/api/relance': (await import('../api/relance.js')).default,
  '/api/home': (await import('../api/home.js')).default,
  '/api/batch': (await import('../api/batch.js')).default
};
const C = await import('../api/_cascade.js');
export const rappels = [];
C.brancherRappels((r) => rappels.push(r));

export const appelsEcran = [];
export let panneServeur = false;
export const panne = (v) => { panneServeur = v; };
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (!u.startsWith('/')) return fauxNotion(url, opts);
  const chemin = u.split('?')[0];
  appelsEcran.push({ url: u, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
  if (panneServeur && (opts.method || 'GET') !== 'GET') return { ok: false, status: 502, json: async () => ({ message: 'serveur en panne' }), headers: { get: () => null } };
  const h = routes[chemin];
  if (!h) return { ok: true, status: 200, json: async () => ({}), headers: { get: () => null } };
  const req = { method: opts.method || 'GET', url: u, headers: { cookie }, query: Object.fromEntries(new URL(u, 'http://x').searchParams), body: opts.body ? JSON.parse(opts.body) : undefined };
  let status = 200, corps = '';
  const res = { setHeader() {}, getHeader() {}, set statusCode(v) { status = v; }, get statusCode() { return status; }, end(b) { corps = b || ''; } };
  await h(req, res);
  const data = corps ? JSON.parse(corps) : {};
  return { ok: status >= 200 && status < 300, status, json: async () => data, headers: { get: () => null } };
};
export const monde = () => M;
// remet tout à zéro entre deux tests (même faux Notion, vidé)
export function vider() {
  M.pages.clear(); M.events.clear(); M.mails.clear(); M.appels.length = 0; M.fige = null; M.blocs = new Map();
  for (const k of Object.keys(M.schemas)) M.schemas[k] = {};
  appelsEcran.length = 0; rappels.length = 0; panneServeur = false;
  memoire.clear();
}

globalThis.__QG_TEST__ = true;
await import('../public/v2.js');
export const Q = globalThis.__QG__;
export const attendre = (ms = 30) => new Promise((r) => vraiTimeout(r, ms));
