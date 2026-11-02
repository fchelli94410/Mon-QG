// Mon QG — l'appli (affichage + actions). Les données viennent de Notion via /api.
'use strict';
import { startVoice } from './voix.js?v=76';

/* =========================================================
   1. Réglages et petites aides
   ========================================================= */
const DOMAINS = ['Personnel', 'Immobilier', 'Professionnel', 'Formation'];
const DOM_COLOR = { Professionnel: 'var(--dot-pro)', Immobilier: 'var(--dot-immo)', Personnel: 'var(--dot-perso)', Formation: 'var(--dot-form)' };
const ADD_TYPES = ['Tâche', 'Habitude', 'Agenda', 'Projet', 'Objectif', 'Idée', 'À trier'];
const TYPE_LABEL = { 'À trier': 'Note rapide', 'Idée': 'Idée business' };
const PROJ_STATES = ['En cours', 'À lancer', 'En attente'];
const STATE_COLOR = { 'En cours': 'var(--dot-pro)', 'À lancer': 'var(--dot-none)', 'En attente': 'var(--dot-immo)' };
// Les 4 cases du bloc « Ta journée » (colonne Notion « Case »).
const CASES = [
  { n: 1, label: 'Tout de suite', cls: 'c1' },
  { n: 2, label: 'Important, pas pressé', cls: 'c2' },
  { n: 3, label: 'Vite fait', cls: 'c3' },
  { n: 4, label: 'Peut attendre', cls: 'c4' }
];
const EVENING_HOUR = 21; // à partir de 21 h, les tâches faites s'effacent de « Ta journée »
const isEvening = () => new Date().getHours() >= EVENING_HOUR;
const VIEWS = ['jour', 'plus', 'taches', 'toutes', 'semaine', 'plustard', 'relances', 'idees', 'atrier', 'projets', 'projet', 'bilan'];
// L'écran « Tâches » regroupe plusieurs vues, choisies par les filtres en haut de l'écran.
const TASK_VIEWS = ['taches', 'toutes', 'semaine', 'plustard', 'relances'];
const tabOf = (v) => (TASK_VIEWS.includes(v) ? 'taches' : v === 'projet' || v === 'idees' ? 'projets' : v === 'atrier' ? 'jour' : v);
const CACHE_KEY = 'qg_cache_v1';
const HOME_KEY = 'qg_home_v1'; // ce que Claude écrit pour l'accueil (mails, bilan…)

const ICON = {
  sun: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  week: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="14" rx="1.5"/></svg>',
  cal: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  flag: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>',
  bulb: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  inbox: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13l2.5-7h13L21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/></svg>',
  plus: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  plusSm: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  report: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/><path d="M16 5l4 4-4 4"/></svg>',
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  left: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  sync: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/></svg>',
  ext: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  chat: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>',
  mic: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  speaker: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  kbd: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1M11 10h1M15 10h2M7 14h10"/></svg>',
  mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  file: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
  ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  redo: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/></svg>',
  logo: '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect x="5" y="8" width="24" height="18" rx="7" fill="#FFFFFF"/><circle cx="13" cy="17" r="2.6" fill="#17181C"/><circle cx="21" cy="17" r="2.6" fill="#17181C"/><path d="M17 3v5" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="3" r="2" fill="#EE8A2A"/></svg>',
  home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  tasks: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg>',
  folder: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h6l2 2h10v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>',
  moon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  mic2: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>',
  flame: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1 2.5 2 3 0-3 .5-5.5.5-8z"/></svg>',
  back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  calSm: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18"/></svg>'
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const domColor = (d) => DOM_COLOR[d] || 'var(--dot-none)';
const pad = (n) => String(n).padStart(2, '0');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Dates (toujours en heure locale du téléphone) ---------- */
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const todayKey = () => keyOf(new Date());
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const weekStart = (k) => { const d = parseKey(k); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return keyOf(d); };
const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);
const isDateTime = (s) => typeof s === 'string' && s.length > 10;
function itemDay(it) {
  if (!it.date || !it.date.start) return null;
  const s = it.date.start;
  return isDateTime(s) ? keyOf(new Date(s)) : s.slice(0, 10);
}
function itemTime(it) {
  if (!it.date || !isDateTime(it.date.start)) return '';
  const d = new Date(it.date.start);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function itemEndTime(it) {
  if (!it.date || !isDateTime(it.date.end)) return '';
  const d = new Date(it.date.end);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function toLocalISO(d) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${keyOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
// Déplace une date vers un autre jour en gardant l'heure et la durée.
function shiftDate(date, newDay) {
  const s = date.start;
  if (!isDateTime(s)) {
    const diff = daysBetween(s.slice(0, 10), newDay);
    return { start: newDay, end: date.end ? addDays(date.end.slice(0, 10), diff) : null };
  }
  const old = new Date(s);
  const nd = parseKey(newDay);
  nd.setHours(old.getHours(), old.getMinutes(), 0, 0);
  const ms = nd - old;
  return { start: toLocalISO(nd), end: date.end ? toLocalISO(new Date(new Date(date.end).getTime() + ms)) : null };
}
const fmt = (k, opts) => new Intl.DateTimeFormat('fr-FR', opts).format(parseKey(k));
const fmtShort = (k) => fmt(k, { day: 'numeric', month: 'short' });
function isoWeek(k) {
  const d = parseKey(k);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}
function lateText(it) {
  const n = daysBetween(itemDay(it), todayKey());
  return n <= 1 ? 'En retard depuis hier' : `En retard depuis ${n} jours`;
}
function fmtDuration(min) {
  if (!min || min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m}`;
}

/* =========================================================
   2. État de l'appli
   ========================================================= */
const S = {
  items: [],
  view: VIEWS.includes(localStorage.getItem('qg_view')) ? localStorage.getItem('qg_view') : 'jour',
  weekOffset: 0, monthOffset: 0, selDay: null,
  projFilter: 'En cours', openIdea: null, openTri: null,
  loading: true, error: null, syncedAt: null, needLogin: false, syncing: false,
  sessionDone: new Set(), dragging: false, justDragged: 0, scrollWeek: true,
  sheet: null, toastTimer: null,
  home: null, reading: false,
  projId: localStorage.getItem('qg_proj') || null, prevView: null
};
if (S.view === 'projet' && !S.projId) S.view = 'projets';
const byId = (id) => S.items.find((i) => i.id === id);
// Rendez-vous Outlook masqués : retenus sur cet appareil seulement (rien n'est changé dans Outlook).
const HIDDEN_KEY = 'qg_hidden_ms';
const isMs = (it) => it && it.source === 'outlook';
const msOn = () => S.outlook === 'ok' || S.outlook === 'error'; // Outlook connecté sur cet appareil
function hiddenSet() {
  try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')); } catch { return new Set(); }
}
function saveHidden(set) {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...set])); } catch { /* rien */ }
}
function applyHidden(items, prune) {
  const h = hiddenSet();
  if (prune) {
    const ids = new Set(items.filter(isMs).map((i) => i.id));
    let changed = false;
    h.forEach((id) => { if (!ids.has(id)) { h.delete(id); changed = true; } });
    if (changed) saveHidden(h);
  }
  items.forEach((i) => { if (isMs(i)) i.archived = h.has(i.id); });
  return items;
}
function hideMs(id, on) {
  const h = hiddenSet();
  if (on) h.add(id); else h.delete(id);
  saveHidden(h);
  const it = byId(id);
  if (it) it.archived = !!on;
  saveCache();
  render();
}
const active = (i) => !i.archived;
const projects = () => S.items.filter((i) => i.type === 'Projet');
function projectOf(it) {
  if (it.parent) return byId(it.parent) || null;
  return projects().find((p) => p.linked.includes(it.id)) || null;
}
function linkedOf(p) {
  const ids = new Set(p.linked);
  S.items.forEach((i) => { if (i.parent === p.id) ids.add(i.id); });
  ids.delete(p.id);
  return [...ids].map(byId).filter(Boolean);
}
const byDayThenTime = (a, b) => (itemDay(a) || '').localeCompare(itemDay(b) || '') || itemTime(a).localeCompare(itemTime(b));
const doneLast = (a, b) => (a.archived - b.archived) || itemTime(a).localeCompare(itemTime(b)) || (a.created || '').localeCompare(b.created || '');
// Ordre choisi à la main (colonne Notion « Ordre ») : les cartes déjà rangées passent d'abord, dans leur ordre ;
// les autres suivent avec le tri habituel.
const hasOrder = (i) => typeof i.order === 'number';
const byOrder = (fallback) => (a, b) => {
  const oa = hasOrder(a);
  const ob = hasOrder(b);
  if (oa && ob && a.order !== b.order) return a.order - b.order;
  if (oa !== ob) return oa ? -1 : 1;
  return fallback(a, b);
};
const newestFirst = (a, b) => (b.created || '').localeCompare(a.created || '');
const dayListSort = byOrder((a, b) => {
  const ta = itemTime(a) || (a.type === 'Agenda' ? '00:00' : '99:99');
  const tb = itemTime(b) || (b.type === 'Agenda' ? '00:00' : '99:99');
  return ta.localeCompare(tb) || (a.created || '').localeCompare(b.created || '');
});
const todayListSort = (a, b) => (a.archived - b.archived) || byOrder(doneLast)(a, b);

try { S.home = JSON.parse(localStorage.getItem(HOME_KEY) || 'null'); } catch { /* rien */ }
try {
  const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
  if (c && Array.isArray(c.items)) { S.items = applyHidden(c.items); S.loading = false; }
} catch { /* rien */ }

/* =========================================================
   3. Échanges avec le serveur
   ========================================================= */
async function api(path, opts = {}) {
  const r = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin'
  });
  let data = {};
  try { data = await r.json(); } catch { /* rien */ }
  if (r.status === 401 && data.error === 'login') {
    S.needLogin = true;
    localStorage.removeItem(CACHE_KEY);
    render();
    throw new Error('login');
  }
  if (!r.ok) throw new Error(data.message || `Erreur ${r.status}`);
  return data;
}

async function load(silent) {
  // pendant un enregistrement (ou un chargement déjà en cours), on recharge juste après : sinon l'écran
  // pourrait réafficher l'ancienne version d'une fiche qu'on vient de changer
  if (S.syncing || S.pending) { S.reloadAfter = true; return; }
  S.syncing = true;
  if (!silent) render();
  try {
    loadHome();
    const d = await api('/api/items');
    if (S.pending) { S.reloadAfter = true; return; } // une modification est partie entre-temps
    S.outlook = d.outlook || 'off';
    S.items = applyRecentWrites(applyHidden(d.items, S.outlook === 'ok'));
    if (d.outlook === 'expired') toast('Outlook déconnecté, reconnecte-le dans Réglages', { err: true });
    S.error = null;
    S.syncedAt = new Date();
    S.needLogin = false;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ items: d.items, at: d.at })); } catch { /* plein */ }
  } catch (e) {
    if (e.message !== 'login') S.error = navigator.onLine === false ? 'Pas de connexion internet.' : e.message;
  } finally {
    S.loading = false;
    S.syncing = false;
    render();
    if (S.reloadAfter && !S.pending) { S.reloadAfter = false; setTimeout(() => load(true), 300); }
  }
}

// Compte les enregistrements en cours ; une fois tous finis, recharge si un chargement a été repoussé
// (petite pause : Notion met quelques secondes à renvoyer la nouvelle version).
function writeStart() { S.pending = (S.pending || 0) + 1; }
function writeEnd() {
  S.pending = Math.max(0, (S.pending || 0) - 1);
  if (!S.pending && S.reloadAfter) { S.reloadAfter = false; setTimeout(() => load(true), 3000); }
}

// Infos écrites par Claude dans Notion à chaque passage. En cas de souci, on garde la dernière version.
// Tri des mails : lancé en arrière-plan à l'ouverture (le serveur ne le refait pas plus d'une fois toutes les 20 min).
// Ne bloque rien ; s'il a trié quelque chose, l'accueil est relu ensuite.
let triLance = 0;
function lancerTri() {
  if (Date.now() - triLance < 10 * 60 * 1000) return;
  triLance = Date.now();
  fetch('/api/tri', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => { if (d && d.fait) loadHome(); }).catch(() => {});
}
async function loadHome() {
  lancerTri();
  try {
    const d = await api('/api/home');
    S.home = d.home || null;
    try { localStorage.setItem(HOME_KEY, JSON.stringify(S.home)); } catch { /* plein */ }
    render(); // compteurs (relances, mails) visibles sur tous les écrans
  } catch { /* on garde l'ancienne version */ }
}

function saveCache() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ items: S.items, at: new Date().toISOString() })); } catch { /* plein */ }
}

function relinkLocally(id, oldParent, newParent) {
  if (oldParent === newParent) return;
  const o = oldParent && byId(oldParent);
  if (o) o.linked = o.linked.filter((x) => x !== id);
  const n = newParent && byId(newParent);
  if (n && !n.linked.includes(id)) n.linked = [...n.linked, id];
}

// Modifie une fiche : l'écran change tout de suite, Notion suit en arrière-plan.
// Notion met parfois quelques secondes à renvoyer une fiche qu'on vient de changer : pendant 90 s,
// un rechargement ne doit pas réafficher l'ancienne version (ex. tâche passée « Sans date » qui revenait).
const recentWrites = new Map();
function rememberWrite(id, patch) { const old = recentWrites.get(id); recentWrites.set(id, { patch: { ...(old ? old.patch : {}), ...patch }, at: Date.now() }); }
function applyRecentWrites(items) {
  const now = Date.now();
  for (const [id, w] of recentWrites) {
    if (now - w.at > 90000) { recentWrites.delete(id); continue; }
    const it = items.find((x) => x.id === id);
    if (it) Object.assign(it, w.patch);
  }
  return items;
}
async function update(id, patch) {
  const it = byId(id);
  if (!it) return;
  if (isMs(it)) { // rendez-vous Outlook : on ne touche ni à Notion ni à Outlook
    if ('archived' in patch) hideMs(id, patch.archived);
    return it;
  }
  const before = { ...it, linked: [...it.linked] };
  const oldParent = it.parent;
  Object.assign(it, patch);
  if ('parent' in patch) relinkLocally(id, oldParent, patch.parent || null);
  render();
  writeStart();
  try {
    const d = await api('/api/item?id=' + encodeURIComponent(id), { method: 'PATCH', body: patch });
    Object.assign(it, d.item, { linked: d.item.linked.length ? d.item.linked : it.linked });
    rememberWrite(id, patch);
    saveCache();
    render();
    return it;
  } catch (e) {
    if (e.message === 'login') return;
    Object.assign(it, before);
    if ('parent' in patch) relinkLocally(id, patch.parent || null, oldParent);
    render();
    toast('Pas enregistré : ' + e.message, { err: true });
    throw e;
  } finally {
    writeEnd();
  }
}

// Plusieurs fiches d'un coup (nouvel ordre d'une liste) : écran tout de suite, Notion en arrière-plan.
async function updateMany(changes, okText) {
  const list = changes.filter((c) => byId(c.id) && !isMs(byId(c.id)) && c.patch && Object.keys(c.patch).length);
  if (!list.length) { render(); return; }
  const before = list.map((c) => { const it = byId(c.id); return [it, { ...it, linked: [...it.linked] }]; });
  list.forEach((c) => Object.assign(byId(c.id), c.patch));
  render();
  writeStart();
  try {
    const d = list.length === 1
      ? { items: [(await api('/api/item?id=' + encodeURIComponent(list[0].id), { method: 'PATCH', body: list[0].patch })).item] }
      : await api('/api/batch', { method: 'POST', body: { updates: list } });
    (d.items || []).forEach((n) => { const it = byId(n.id); if (it) Object.assign(it, n, { linked: n.linked.length ? n.linked : it.linked }); });
    list.forEach((c) => rememberWrite(c.id, c.patch));
    if (d.failed && d.failed.length) {
      const bad = new Set(d.failed.map((f) => f.id));
      before.forEach(([it, b]) => { if (bad.has(it.id)) Object.assign(it, b); });
      render();
      toast('Pas tout enregistré : ' + d.message, { err: true });
      return;
    }
    saveCache();
    render();
    if (okText) toast(okText);
  } catch (e) {
    if (e.message === 'login') return;
    before.forEach(([it, b]) => Object.assign(it, b));
    render();
    toast('Pas enregistré : ' + e.message, { err: true });
  } finally {
    writeEnd();
  }
}

// Calcule le nouvel ordre d'une liste après un déplacement (le moins de fiches possible à modifier).
function orderPatches(ids, movedId) {
  const items = ids.map(byId).filter((i) => i && !isMs(i)); // les rendez-vous Outlook n'ont pas d'ordre
  const idx = items.findIndex((i) => i.id === movedId);
  const others = items.filter((_, i) => i !== idx);
  const sorted = others.every((it, i) => hasOrder(it) && (i === 0 || it.order > others[i - 1].order));
  if (idx > -1 && sorted) {
    const prev = items[idx - 1];
    const next = items[idx + 1];
    let v = 1000;
    if (prev && next) v = (prev.order + next.order) / 2;
    else if (prev) v = prev.order + 1000;
    else if (next) v = next.order - 1000;
    if (!(prev && next) || next.order - prev.order > 0.01) return [{ id: movedId, order: Math.round(v * 1000) / 1000 }];
  }
  return items.map((it, i) => ({ id: it.id, order: (i + 1) * 1000 })).filter((o) => byId(o.id).order !== o.order);
}

async function create(input) {
  const d = await api('/api/items', { method: 'POST', body: input });
  S.items.push(d.item);
  if (d.item.parent) relinkLocally(d.item.id, null, d.item.parent);
  saveCache();
  render();
  return d.item;
}

/* =========================================================
   4. Petits effets : célébration, messages
   ========================================================= */
const CHEERS = ['Bien joué !', 'Une de moins !', 'Bravo !', 'Bien envoyé !', 'Et hop !'];
function celebrate(x, y) {
  const cols = ['#5B9DFF', '#FF9F43', '#C084FC', '#34D399', '#FFD27A'];
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('i');
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const r = 70 + Math.random() * 70;
    p.className = 'confetti';
    p.style.left = x - 5 + 'px';
    p.style.top = y - 5 + 'px';
    p.style.background = cols[i % cols.length];
    p.style.borderRadius = i % 2 ? '50%' : '3px';
    p.style.setProperty('--dx', Math.round(Math.cos(a) * r) + 'px');
    p.style.setProperty('--dy', Math.round(Math.sin(a) * r) + 'px');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1000);
  }
  const c = document.createElement('div');
  c.className = 'cheer';
  c.textContent = CHEERS[Math.floor(Math.random() * CHEERS.length)];
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 1700);
  if (navigator.vibrate) navigator.vibrate(15);
}

function toast(text, opts = {}) {
  const root = document.getElementById('toast-root');
  clearTimeout(S.toastTimer);
  root.innerHTML = `<div class="toast ${opts.err ? 'err' : ''}" role="status"><span>${esc(text)}</span>${opts.undo ? '<button type="button" data-a="undo">Annuler</button>' : ''}</div>`;
  S.undo = opts.undo || null;
  S.toastTimer = setTimeout(() => { root.innerHTML = ''; S.undo = null; }, opts.err ? 4500 : 3200);
}

/* =========================================================
   5. Morceaux d'affichage réutilisés
   ========================================================= */
// catégorie = petit point coloré + nom en gris
const cat = (label, c) => `<span class="cat" style="--c:${c}"><i aria-hidden="true"></i>${esc(label)}</span>`;

function syncBtn() {
  return `<button class="icon-btn sm" type="button" data-a="sync" aria-label="Actualiser">${S.syncing ? ICON.sync.replace('<svg', '<svg class="spin"') : ICON.sync}</button>`;
}
function settingsBtn() {
  return `<button class="icon-btn qadd-btn" type="button" data-a="quickadd" aria-label="Ajouter">${ICON.plusSm}</button><button class="icon-btn" type="button" data-a="settings" aria-label="Réglages">${ICON.gear}</button>`;
}
function banner() {
  if (!S.error) return '';
  return `<div class="banner"><span>${esc(S.error)}</span><button class="btn-sm" type="button" data-a="sync">Réessayer</button></div>`;
}

// durée prévue : celle choisie, sinon calculée depuis l'heure de fin
function durOf(it) {
  if (it.duration) return it.duration;
  const d = it.date;
  if (!d || !d.start || !d.end || d.start.length <= 10) return null;
  const m = Math.round((new Date(d.end) - new Date(d.start)) / 60000);
  return m > 0 && m < 24 * 60 ? m : null;
}
const durBadge = (it) => { const m = durOf(it); return m ? `<span class="dur">⏱ ${esc(fmtDuration(m))}</span>` : ''; };

function cardHTML(it, o = {}) {
  const meta = [cat(it.domain || 'Sans catégorie', domColor(it.domain))];
  if (o.late) meta.push(`<span class="late-txt">${lateText(it)}</span>`);
  if (o.showDay && itemDay(it)) meta.push(`<span>${esc(fmtShort(itemDay(it)))}</span>`);
  if (itemTime(it)) meta.push(`<span>${itemTime(it)}</span>`);
  if (durOf(it)) meta.push(durBadge(it));
  const p = o.showProj === false ? null : projectOf(it);
  if (p) meta.push(`<span>${esc(p.title)}</span>`);
  const check = it.type === 'Tâche' || o.forceCheck
    ? `<button class="chk" type="button" data-a="done" data-id="${it.id}" aria-label="${it.archived ? 'Rouvrir' : 'Terminer'} : ${esc(it.title)}">${ICON.check}</button>`
    : '';
  return `<div class="card ${o.late ? 'is-late' : ''} ${it.archived ? 'is-done' : ''} ${S.justDropped === it.id ? 'just-dropped' : ''}" data-id="${it.id}"${o.dragType ? ` data-dtype="${o.dragType}"` : ''}>
    ${check}
    <button class="card-body" type="button" data-a="edit" data-id="${it.id}"><span class="card-title">${esc(it.title)}</span><span class="card-meta">${meta.join('')}</span></button>
    ${o.extra || ''}</div>`;
}

function rdvHTML(it) {
  const t = itemTime(it);
  const e = itemEndTime(it);
  const p = projectOf(it);
  return `<div class="rdv"><div class="rdv-time">${t || 'Journée'}${e ? `<span>${e}</span>` : ''}</div>
    <button class="rdv-card" type="button" data-a="edit" data-id="${it.id}"><b>${esc(it.title)}</b><span class="card-meta">${cat(it.domain || 'Agenda', it.domain ? domColor(it.domain) : 'var(--dot-rdv)')}${durBadge(it)}${p ? `<span>${esc(p.title)}</span>` : ''}</span></button></div>`;
}

/* =========================================================
   6. Les écrans
   ========================================================= */
// Tout ce qu'il faut pour « Ta journée » (aussi utilisé par « Lis-moi mon brief »).
function dayData() {
  const t = todayKey();
  const tasks = S.items.filter((i) => i.type === 'Tâche');
  const late = tasks.filter((i) => itemDay(i) && itemDay(i) < t && (active(i) || S.sessionDone.has(i.id) || (i.faitLe && i.faitLe >= addDays(t, -1)))).sort(byDayThenTime);
  // une tâche archivée sans être cochée (rangement, doublon) ne compte pas : ni faite, ni à faire
  const today = tasks.filter((i) => itemDay(i) === t && (!i.archived || (i.faitLe && i.faitLe >= addDays(t, -1)) || S.sessionDone.has(i.id)));
  const rdv = S.items.filter((i) => i.type === 'Agenda' && active(i) && itemDay(i) === t).sort(byDayThenTime);
  const all = [...late, ...today];
  const done = all.filter((i) => i.archived).length;
  // le soir, les tâches faites s'effacent (sauf celle qu'on vient de cocher, pour pouvoir annuler)
  // une tâche cochée disparaît des cases (juste le temps de l'animation) : écran plus aéré ; elle compte toujours dans l'avancement
  const shown = all.filter((i) => !i.archived || S.sessionDone.has(i.id)).sort(todayListSort);
  return {
    t, late, today, rdv, all, done, shown, total: all.length,
    lateIds: new Set(late.map((i) => i.id)),
    totalDur: today.reduce((sum, i) => sum + (durOf(i) || 0), 0)
  };
}

// Passages automatiques de Claude dans la journée.
const PASSAGES = [{ h: 7.5, label: '7 h 30' }, { h: 12, label: '12 h' }, { h: 17, label: '17 h' }, { h: 21, label: '21 h bilan' }];
function nextPassage() {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const i = PASSAGES.findIndex((p) => p.h > h);
  return i < 0 ? PASSAGES.length : i;
}
function nextPassText() {
  const next = PASSAGES[nextPassage()];
  return next ? `Prochain passage de Claude : ${next.label}` : 'Claude repasse demain à 7 h 30';
}

const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);
const claudeUrl = (q) => 'https://claude.ai/new' + (q ? '?q=' + encodeURIComponent(q) : '');
const H = () => (S.home && typeof S.home === 'object' ? S.home : {});
const bubble = (txt, me) => `<div class="bubble ${me ? 'me' : ''}">${esc(txt)}</div>`;

// Le soir (à partir de 21 h), carte « Faire mon bilan » : ouvre l'assistant, qui pose 3 questions.
// Elle disparaît une fois le bilan fait avec Claude (ligne d'activité « Bilan fait avec Franck » du jour).
function bilanCardHTML() {
  const h = new Date().getHours();
  if (h < 21) return '';
  const t = todayKey();
  const fait = (Array.isArray(H().activite) ? H().activite : []).some((a) => a && /bilan fait avec franck/i.test(a.texte || '') && a.quand && keyOf(new Date(a.quand)) === t);
  if (fait) return '';
  return `<section class="bilan-card" aria-label="Bilan du soir">
    ${new Date().getDay() === 5
      ? '<div><strong>C’est l’heure du bilan de la semaine</strong><span>Tes projets, ce qui traîne, tes objectifs de la semaine prochaine. Dis « bilan de la semaine » à ton assistant.</span></div>'
      : '<div><strong>C’est l’heure de ton bilan</strong><span>3 questions, 3 minutes. Dis « bilan » à ton assistant.</span></div>'}
    <button class="btn-blue" type="button" data-a="bilanvoix">Faire mon bilan</button>
  </section>`;
}

// Tâches du jour : les 4 cases (glisser-déposer d'une case à l'autre), retards, « Pas encore rangées ».
const dayCard = (D) => (i) => cardHTML(i, {
  late: D.lateIds.has(i.id) && !i.archived,
  extra: D.lateIds.has(i.id) && !i.archived ? `<button class="icon-mini" type="button" data-a="totoday" data-id="${i.id}" aria-label="Reporter à aujourd’hui : ${esc(i.title)}" title="Reporter à aujourd’hui">${ICON.report}</button>` : ''
});
// Accueil : plus de 4 cases (elles sont dans Tâches). Juste « À caser aujourd'hui » :
// les tâches du jour (ou en retard) sans heure, à glisser dans « Ma journée » (Franck, 02/11).
function daySectionHTML(D) {
  const card = dayCard(D);
  const loose = D.shown.filter((i) => !itemTime(i));
  return `<section class="block day" aria-labelledby="day-title">
      <div class="block-h"><h2 id="day-title">À caser aujourd’hui</h2><div class="block-links">
        <button class="link-sm" type="button" data-a="add" aria-label="Ajouter une tâche">${ICON.plusSm}<span class="hide-xs">Ajouter</span></button>
        <button class="link-sm" type="button" data-a="tab" data-v="taches">Toutes mes tâches</button></div></div>
      <p class="sub-line">Prévu aujourd’hui, pas encore d’heure : glisse-les dans ta journée.</p>
      <div class="sortlist" data-sort="caser" data-family="cases" data-empty="Tout est calé dans ta journée">${loose.map(card).join('')}</div>
    </section>`;
}

// « Ta journée » : barre d'avancement, tâches faites, durée prévue, rendez-vous.
function journeeHTML(D, pill) {
  const pct = D.total ? Math.round((D.done / D.total) * 100) : 0;
  const sub = !D.total ? 'Rien de prévu aujourd’hui'
    : D.done === D.total ? 'Tout est fait, bravo !'
    : D.totalDur ? `${fmtDuration(D.totalDur)} de travail prévues` : 'Pas de durée prévue';
  return `<section class="block journee" aria-labelledby="jr-title">
    <div class="block-h"><h2 id="jr-title">Ta journée</h2>${pill ? `<span class="pc-only">${pill}</span>` : ''}<span class="jr-count">${D.done} sur ${D.total} tâche${D.total > 1 ? 's' : ''} · ${pct} %</span></div>
    <div class="pbar-lg" role="progressbar" aria-label="Avancement de la journée" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-pct="${pct}" style="width:${pct}%"></i></div>
    <p class="jr-sub">${esc(sub)} · ${D.rdv.length} rendez-vous</p>
  </section>`;
}

// « Le mot du coach » : le bilan d'hier (sinon une phrase calculée) + 3 priorités. Toucher la carte ouvre l'assistant.
function coachData(D) {
  const rank = (i) => i.case || 5;
  const open = D.today.filter(active).sort((a, b) => rank(a) - rank(b) || byOrder(doneLast)(a, b));
  const late = D.late.filter(active);
  const pri = [...open, ...late].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  const fromBilan = (H().bilan || {}).pour_aujourdhui;
  let msg = fromBilan;
  if (!msg) {
    const urgent = open.find((i) => i.case === 1);
    if (urgent) msg = `Ta vraie urgence aujourd’hui : « ${urgent.title} ». Commence par là.`;
    else if (late.length) msg = late.length > 3 ? `${late.length} tâches en retard. Commence par ces 3, une à la fois.` : `${late.length} tâche${late.length > 1 ? 's' : ''} en retard à rattraper. Une à la fois.`;
    else if (open.length) msg = `Rien d’urgent aujourd’hui. ${open.length} tâche${open.length > 1 ? 's' : ''} au programme, à ton rythme.`;
    else msg = 'Rien d’urgent aujourd’hui. Profite, ou avance sur un projet.';
  }
  return { msg, pri, fromBilan: !!fromBilan };
}
function coachHTML(D) {
  const c = coachData(D);
  return `<section class="coach" aria-labelledby="coach-title">
    <button class="coach-main" type="button" data-a="voice">
      <span class="coach-h" id="coach-title">Le mot du coach${c.fromBilan ? '<small> · d’après ton bilan d’hier</small>' : ''}</span>
      <span class="coach-msg">${esc(c.msg)}</span>
      ${c.pri.length ? `<span class="coach-list" role="list">${c.pri.map((i, n) => `<span class="coach-li" role="listitem"><b class="${n ? '' : 'first'}">${n + 1}</b><span>${esc(i.title)}</span></span>`).join('')}</span>` : ''}
      <span class="sr"> — Toucher pour parler à ton assistant</span>
    </button>
    <div class="coach-foot">
      <button class="coach-read" type="button" data-a="readbrief" aria-pressed="${S.reading}">${ICON.speaker}${S.reading ? 'Arrêter la lecture' : 'Lis-moi mon brief'}</button>
      <span>${esc(nextPassText())}</span>
    </div>
  </section>`;
}

// Deux compteurs : mails à valider et relances dues. Toucher descend jusqu'au bloc.
function tilesHTML() {
  const mails = mailsTodo();
  const r = relData();
  return `<div class="tiles">
    <button class="tile" type="button" data-a="goto" data-target="mails-title"><b>${mails}</b><strong>Mails importants</strong><small>${mails ? 'à valider aujourd’hui' : 'rien à valider'}</small></button>
    <button class="tile tile-rel ${r.nb ? '' : 'calm'}" type="button" data-a="goto" data-target="rel-title"><b>${r.nb}</b><strong>Relance${r.nb > 1 ? 's' : ''} à faire</strong><small>${esc(r.sub)}</small></button>
  </div>`;
}

function rdvBlockHTML(D) {
  return `<section class="block rdvs" aria-labelledby="rdv-title">
    <div class="block-h"><h2 id="rdv-title">Rendez-vous</h2></div>
    ${D.rdv.length ? `<ul class="rdv-list">${D.rdv.map((i) => `<li><button class="rdv-row" type="button" data-a="edit" data-id="${i.id}" style="--c:${i.domain ? domColor(i.domain) : 'var(--accent)'}"><b>${itemTime(i) || 'Journée'}</b><i aria-hidden="true"></i><span>${esc(i.title)}</span></button></li>`).join('')}</ul>`
      : '<p class="empty-line">Aucun rendez-vous aujourd’hui</p>'}
  </section>`;
}

// Mes habitudes : à cocher chaque jour (ou une fois dans la semaine). « Fait le » = dernier jour fait.
const habits = () => S.items.filter((i) => i.type === 'Habitude' && active(i));
function habitDone(h) {
  if (!h.faitLe) return false;
  const t = todayKey();
  return h.frequence === 'Chaque semaine' ? h.faitLe >= weekStart(t) : h.faitLe === t;
}
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const jourOf = (k) => JOURS[(parseKey(k).getDay() + 6) % 7];
// Prévue ce jour-là ? (aucun jour choisi = tous les jours)
const habitOn = (h, k) => !(h.jours && h.jours.length) || h.jours.includes(jourOf(k));
function habitsPageHTML() {
  const t = todayKey();
  const list = habits().sort((a, b) => (itemTime(a) || '99').localeCompare(itemTime(b) || '99') || a.title.localeCompare(b.title, 'fr'));
  if (!list.length) return '<div class="empty-card">Aucune habitude. Ajoute-en une avec « + Habitude ».</div>';
  return `<p class="hab-help">Touche le rond quand c’est fait aujourd’hui. Touche les jours pour choisir quand elle revient : elle s’affiche ces jours-là dans « Ma journée » si elle a une heure.</p>
  <div class="habp-list">${list.map((h) => {
    const d = habitDone(h);
    const on = habitOn(h, t);
    const days = h.jours && h.jours.length ? h.jours : JOURS;
    return `<article class="habp ${d ? 'on' : ''}">
      <button class="habp-chk" type="button" data-a="habit" data-id="${h.id}" aria-pressed="${d}" aria-label="${d ? 'Décocher' : 'Fait aujourd’hui'} : ${esc(h.title)}"><i aria-hidden="true">${d ? ICON.check : ''}</i></button>
      <button class="habp-t" type="button" data-a="edit" data-id="${h.id}"><strong>${esc(h.title)}</strong><small>${itemTime(h) ? `à ${itemTime(h).replace(':00', ' h').replace(':', ' h ')}` : 'sans heure'}${on ? '' : ' · pas prévue aujourd’hui'}</small></button>
      <div class="habp-days" role="group" aria-label="Jours de ${esc(h.title)}">${JOURS.map((j) => `<button type="button" data-a="habday" data-id="${h.id}" data-d="${j}" aria-pressed="${days.includes(j)}">${j[0]}</button>`).join('')}</div>
    </article>`;
  }).join('')}</div>
  <button class="btn-soft hab-add" type="button" data-a="add" data-type="Habitude">+ Habitude</button>`;
}
// « Ma journée heure par heure » : rendez-vous (fixes) + tâches calées sur un créneau (taille = durée).
// Les créneaux libres se touchent pour y placer une tâche ; « Remplir » cale tout seul les tâches
// dans l'ordre des cases (1 → 4). Une tâche calée = date avec heure dans Notion.
const TL_PX = 44; // hauteur d'une heure
const TL_GAP = 0; // pas de battement entre deux blocs (choix de Franck, 02/11)
const TL_DEF = 30; // durée par défaut d'une tâche sans durée (min)
const minOfDay = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
// Après 20 h, l'agenda montre demain (on prépare sa journée la veille au soir).
const TL_END = 20;
const tlDay = () => (new Date().getHours() >= TL_END ? addDays(todayKey(), 1) : todayKey());
function tlData(D) {
  const t = tlDay();
  const tomorrow = t !== D.t;
  const timed = (i) => itemDay(i) === t && isDateTime(i.date.start);
  const blocks = [];
  S.items.filter((i) => i.type === 'Agenda' && active(i) && timed(i)).forEach((i) => { const a = minOfDay(i.date.start); blocks.push({ it: i, kind: 'rdv', a, b: a + (durOf(i) || 60) }); });
  habits().filter((h) => h.frequence !== 'Chaque semaine' && habitOn(h, t) && h.date && isDateTime(h.date.start)).forEach((h) => { const a = minOfDay(h.date.start); blocks.push({ it: h, kind: 'habit', a, b: a + (durOf(h) || 60) }); });
  S.items.filter((i) => i.type === 'Tâche' && active(i) && timed(i)).forEach((i) => { const a = minOfDay(i.date.start); blocks.push({ it: i, kind: 'task', a, b: a + (durOf(i) || TL_DEF) }); });
  blocks.sort((x, y) => x.a - y.a || y.b - x.b);
  // deux colonnes quand deux blocs se chevauchent
  const ends = [];
  blocks.forEach((b) => { let l = ends.findIndex((e) => e <= b.a); if (l < 0) { l = ends.length; ends.push(0); } ends[l] = b.b; b.lane = l; });
  blocks.forEach((b) => { b.lanes = blocks.some((o) => o !== b && o.a < b.b && b.a < o.b) ? 2 : 1; if (b.lane > 1) b.lane = 1; });
  const now = new Date();
  const nowMin = tomorrow ? -1 : now.getHours() * 60 + now.getMinutes();
  // les heures déjà passées disparaissent (on garde l'heure en cours) : la journée raccourcit au fil des heures
  const endH = Math.max(TL_END, ...blocks.map((b) => Math.ceil(b.b / 60)));
  const startH = Math.min(Math.max(8, tomorrow ? 0 : now.getHours()), endH - 1, ...blocks.filter((b) => b.b > nowMin).map((b) => Math.floor(b.a / 60)));
  for (let k = blocks.length - 1; k >= 0; k--) if (blocks[k].b <= startH * 60) blocks.splice(k, 1);
  // créneaux libres (à partir de maintenant, arrondi au quart d'heure suivant)
  const from = Math.max(startH * 60, Math.ceil(nowMin / 15) * 15);
  const free = [];
  let cur = from;
  [...blocks].sort((x, y) => x.a - y.a).forEach((b) => {
    if (b.a - TL_GAP - cur >= 30) free.push({ a: cur, b: b.a - TL_GAP });
    cur = Math.max(cur, b.b + (b.b > cur ? TL_GAP : 0));
  });
  if (endH * 60 - cur >= 30) free.push({ a: cur, b: endH * 60 });
  const busy = blocks.reduce((s, b) => s + (b.b - b.a), 0);
  const freeMin = free.reduce((s, f) => s + (f.b - f.a), 0);
  // tâches du jour (et en retard) pas encore calées sur une heure, dans l'ordre des cases
  const pool = tomorrow ? S.items.filter((i) => i.type === 'Tâche' && itemDay(i) === t) : D.shown;
  const loose = pool.filter((i) => active(i) && !(itemDay(i) === t && isDateTime(i.date && i.date.start)))
    .sort((a, b) => (a.case || 5) - (b.case || 5) || byOrder(doneLast)(a, b));
  const looseMin = loose.reduce((s, i) => s + (durOf(i) || TL_DEF), 0);
  return { t, tomorrow, blocks, startH, endH, nowMin, free, busy, freeMin, loose, looseMin };
}
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
// Style « fil de la journée » (façon Structured) : une pastille par moment, les trous = « libre ».
const SV = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TL_ICON = {
  rdv: SV('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>'),
  Immobilier: SV('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'),
  Professionnel: SV('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'),
  Formation: SV('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>'),
  Personnel: SV('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
  habit: SV('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>'),
  autre: SV('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')
};
function timelineHTML(D) {
  const T = tlData(D);
  const over = T.looseMin > T.freeMin;
  const sub = T.loose.length
    ? `${T.loose.length} tâche${T.loose.length > 1 ? 's' : ''} à caler (${fmtDuration(T.looseMin)}) · ${fmtDuration(T.freeMin) || '0 min'} de libre${over ? ' · journée trop chargée' : ''}`
    : T.blocks.length ? 'Tout est calé' : 'Rien de prévu';
  const rows = [];
  const gap = (f) => rows.push(`<li class="fl-gap"><span class="fl-rail" aria-hidden="true"></span><button type="button" data-drop-slot="${f.a}" data-a="slot" data-m="${f.a}" data-end="${f.b}">${fmtDuration(f.b - f.a)} libre · ${hhmm(f.a)} – ${hhmm(f.b)}${T.loose.length ? ' <b>+ placer</b>' : ''}</button></li>`);
  const free = [...T.free];
  const list = [...T.blocks].sort((x, y) => x.a - y.a);
  list.forEach((b) => {
    while (free.length && free[0].a <= b.a) gap(free.shift());
    const it = b.it;
    const now = T.nowMin >= b.a && T.nowMin < b.b;
    const k = tlColor(b);
    const ic = b.kind === 'rdv' ? TL_ICON.rdv : b.kind === 'habit' ? TL_ICON.habit : (TL_ICON[it.domain] || TL_ICON.autre);
    rows.push(`<li class="fl-it ${k} ${now ? 'now' : ''}"${b.kind === 'task' ? ` data-id="${it.id}"` : ''}>
      <span class="fl-rail" aria-hidden="true"><span class="fl-dot">${ic}</span></span>
      <button class="fl-body" type="button" data-a="edit" data-id="${it.id}"><b>${esc(it.title)}</b><span>${now ? `En cours · encore ${fmtDuration(b.b - T.nowMin)}` : `${hhmm(b.a)} – ${hhmm(b.b)} · ${fmtDuration(b.b - b.a)}`}</span></button>
      ${b.kind === 'task' ? `<button class="tl-x" type="button" data-a="unslot" data-id="${it.id}" aria-label="Retirer de l’horaire : ${esc(it.title)}">×</button>` : ''}
    </li>`);
  });
  free.forEach(gap);
  const st = tlStyle();
  const body = st === 2 ? tlBar(T) : st === 3 ? tlNow(T) : (rows.length ? `<ul class="fl" data-sort="tl" data-family="tl">${rows.join('')}</ul>` : '<p class="empty-line">Rien de prévu</p>');
  return `<section class="block tl" aria-labelledby="tl-title">
    <div class="block-h"><h2 id="tl-title">${T.tomorrow ? 'Demain' : 'Ma journée'}</h2>${T.loose.length && T.free.length ? `<button class="btn-soft" type="button" data-a="fillday">Remplir ${T.tomorrow ? 'demain' : 'ma journée'}</button>` : ''}</div>
    ${!T.tomorrow && D.total ? (() => { const pct = Math.round((D.done / D.total) * 100); return `<div class="tl-prog"><div class="pbar-lg" role="progressbar" aria-label="Avancement de la journée" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-pct="${pct}" style="width:${pct}%"></i></div><span>${D.done} sur ${D.total} tâche${D.total > 1 ? 's' : ''} · ${pct} %</span></div>`; })() : ''}
    <p class="jr-sub ${over ? 'tl-over' : ''}">${esc(sub)}</p>
    ${body}
    <div class="tl-style" role="group" aria-label="Style de l’agenda"><span>Style</span>${[1, 2, 3].map((n) => `<button type="button" data-a="tlstyle" data-n="${n}" aria-pressed="${st === n}">${n}</button>`).join('')}</div>
  </section>`;
}
// Style de l'agenda choisi (1 fil, 2 barre, 3 maintenant / ensuite), gardé sur l'appareil.
function tlStyle() { try { return Number(localStorage.getItem('qg_tlstyle')) || 1; } catch { return 1; } }
const tlColor = (b) => (b.kind === 'rdv' ? 'rdv' : b.kind === 'habit' ? 'habx' : 'k' + (b.it.case || 0));
const tlLine = (b, T) => `<li class="tl-li ${tlColor(b)}"${b.kind === 'task' ? ` data-id="${b.it.id}"` : ''}><i aria-hidden="true"></i><button type="button" data-a="edit" data-id="${b.it.id}"><b>${hhmm(b.a)}</b><span>${esc(b.it.title)}</span><em>${fmtDuration(b.b - b.a)}</em></button>${b.kind === 'task' ? `<button class="tl-x" type="button" data-a="unslot" data-id="${b.it.id}" aria-label="Retirer de l’horaire : ${esc(b.it.title)}">×</button>` : ''}</li>`;
const tlFreeLine = (f, T) => `<li class="tl-li libre"><i aria-hidden="true"></i><button type="button" data-drop-slot="${f.a}" data-a="slot" data-m="${f.a}" data-end="${f.b}"><b>${hhmm(f.a)}</b><span>${fmtDuration(f.b - f.a)} libre${T.loose.length ? ' · <u>placer une tâche</u>' : ''}</span></button></li>`;
function tlMerged(T) {
  const out = [];
  const free = [...T.free];
  [...T.blocks].sort((x, y) => x.a - y.a).forEach((b) => { while (free.length && free[0].a <= b.a) out.push({ f: free.shift() }); out.push({ b }); });
  free.forEach((f) => out.push({ f }));
  return out;
}
// Style 2 : la barre de la journée (8 h → 20 h) + la liste.
function tlBar(T) {
  const span = (T.endH - T.startH) * 60;
  const pc = (m) => ((m - T.startH * 60) / span) * 100;
  const segs = T.blocks.map((b) => `<i class="${tlColor(b)}" style="left:${pc(b.a)}%;width:${Math.max(1.5, pc(b.b) - pc(b.a))}%"></i>`).join('');
  const nowM = T.nowMin >= T.startH * 60 && T.nowMin <= T.endH * 60 ? `<s style="left:${pc(T.nowMin)}%"></s>` : '';
  const ticks = [];
  for (let k = T.startH; k <= T.endH; k += 4) ticks.push(`<span style="left:${pc(k * 60)}%">${k} h</span>`);
  const items = tlMerged(T).map((x) => (x.b ? tlLine(x.b, T) : tlFreeLine(x.f, T))).join('');
  return `<div class="tlb" aria-hidden="true">${segs}${nowM}</div><div class="tlb-ticks">${ticks.join('')}</div>
    ${items ? `<ul class="tl-ul" data-sort="tl" data-family="tl">${items}</ul>` : '<p class="empty-line">Rien de prévu</p>'}`;
}
// Style 3 : ce que tu fais maintenant (gros), puis ce qui vient ensuite.
function tlNow(T) {
  const all = tlMerged(T);
  const cur = T.blocks.find((b) => T.nowMin >= b.a && T.nowMin < b.b);
  const curFree = !cur && T.free.find((f) => T.nowMin >= f.a - 15 && T.nowMin < f.b);
  let card;
  if (cur) {
    const pct = Math.round(((T.nowMin - cur.a) / (cur.b - cur.a)) * 100);
    card = `<button class="tln ${tlColor(cur)}" type="button" data-a="edit" data-id="${cur.it.id}"><small>Maintenant · encore ${fmtDuration(cur.b - T.nowMin)}</small><strong>${esc(cur.it.title)}</strong><span class="tln-bar"><i style="width:${pct}%"></i></span></button>`;
  } else if (curFree) {
    card = `<button class="tln libre" type="button" data-drop-slot="${Math.max(curFree.a, T.nowMin < 0 ? curFree.a : Math.ceil(T.nowMin / 15) * 15)}" data-a="slot" data-m="${Math.max(curFree.a, T.nowMin < 0 ? curFree.a : Math.ceil(T.nowMin / 15) * 15)}" data-end="${curFree.b}"><small>Maintenant</small><strong>Temps libre jusqu’à ${hhmm(curFree.b)}</strong><span class="tln-sub">${T.loose.length ? 'Touche pour placer une tâche' : 'Profite'}</span></button>`;
  } else {
    const nx = T.blocks.find((b) => b.a >= T.nowMin);
    card = nx ? `<button class="tln ${tlColor(nx)}" type="button" data-a="edit" data-id="${nx.it.id}"><small>${T.nowMin < 0 ? 'Pour commencer' : `Dans ${fmtDuration(nx.a - T.nowMin)}`} · ${hhmm(nx.a)}</small><strong>${esc(nx.it.title)}</strong></button>` : '<p class="empty-line">Rien de prévu</p>';
  }
  const shownId = cur ? cur.it.id : null;
  const next = all.filter((x) => (x.b ? x.b.it.id !== shownId && x.b.b > Math.max(T.nowMin, 0) : x.f !== curFree)).slice(0, 4);
  return `${card}${next.length ? `<p class="tln-h">Ensuite</p><ul class="tl-ul" data-sort="tl" data-family="tl">${next.map((x) => (x.b ? tlLine(x.b, T) : tlFreeLine(x.f, T))).join('')}</ul>` : ''}`;
}

// Glisser une tâche dans « Ma journée » : elle prend la place juste après l'élément au-dessus d'elle,
// puis les tâches suivantes se décalent si besoin (selon leur durée, sans battement) ;
// les rendez-vous ne bougent jamais : une tâche qui tomberait dessus passe juste après.
function tlReflow(ids, movedId) {
  const T = tlData(dayData());
  const tasks = new Map(T.blocks.filter((b) => b.kind === 'task').map((b) => [b.it.id, b]));
  const rdvs = T.blocks.filter((b) => b.kind !== 'task');
  const order = ids.filter((id) => tasks.has(id));
  const k = order.indexOf(movedId);
  if (k < 0) return [];
  const floor = Math.max(T.startH * 60, T.nowMin < 0 ? 0 : Math.ceil(T.nowMin / 15) * 15);
  const prev = k > 0 ? tasks.get(order[k - 1]) : null;
  const next = order[k + 1] ? tasks.get(order[k + 1]) : null;
  let cursor = prev ? prev.b + TL_GAP : Math.max(floor, Math.min(next ? next.a : floor, tasks.get(movedId).a));
  const fit = (a, len) => { let x = a; for (let guard = 0; guard < 20; guard++) { const hit = rdvs.find((r) => x < r.b + TL_GAP && r.a < x + len + TL_GAP); if (!hit) return x; x = hit.b + TL_GAP; } return x; };
  const changes = [];
  for (let i = k; i < order.length; i++) {
    const b = tasks.get(order[i]);
    const len = b.b - b.a;
    let a = i === k ? cursor : Math.max(b.a, cursor);
    a = fit(a, len);
    if (a !== b.a) changes.push({ id: b.it.id, patch: slotPatch(b.it, a) });
    cursor = a + len + TL_GAP;
  }
  return changes;
}
// Cale une tâche à une heure du jour (minutes depuis minuit).
function slotPatch(it, m) {
  const d = parseKey(tlDay());
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  const e = new Date(d.getTime() + (durOf(it) || TL_DEF) * 60000);
  return { date: { start: toLocalISO(d), end: toLocalISO(e) }, ...(it.duration ? {} : { duration: TL_DEF }) };
}
function fillDay() {
  const T = tlData(dayData());
  const free = T.free.map((f) => ({ ...f }));
  const changes = [];
  let left = 0;
  T.loose.forEach((it) => {
    const need = durOf(it) || TL_DEF;
    const f = free.find((x) => x.b - x.a >= need);
    if (!f) { left++; return; }
    changes.push({ id: it.id, patch: slotPatch(it, f.a) });
    f.a += need + TL_GAP;
  });
  if (!changes.length) { toast('Plus de créneau libre'); return; }
  updateMany(changes, `${changes.length} tâche${changes.length > 1 ? 's' : ''} calée${changes.length > 1 ? 's' : ''}${left ? ` · ${left} ne rentre${left > 1 ? 'nt' : ''} pas` : ''}`);
}
// Menu « + » (téléphone) : choisir quoi ajouter. « À trier » en premier pour noter vite sans réfléchir.
const QUICK = [['À trier', 'Note rapide', 'Je classerai plus tard'], ['Tâche', 'Tâche', 'Une chose à faire'], ['Agenda', 'Rendez-vous', 'Avec une date et une heure'], ['Habitude', 'Habitude', 'À refaire chaque jour ou chaque semaine'], ['Idée', 'Idée business', 'Une idée qui peut devenir un projet']];
function quickSheetHTML() {
  return `<div class="backdrop" data-a="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Ajouter">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>Ajouter</h2>
    <div class="quick-list">${QUICK.map(([t, l, d]) => `<button class="quick-pick" type="button" data-a="add" data-type="${t}"><strong>${l}</strong><small>${d}</small></button>`).join('')}</div>
  </section>`;
}
function slotSheetHTML() {
  const T = tlData(dayData());
  const m = S.sheet.m;
  const room = S.sheet.end - m;
  return `<div class="backdrop" data-a="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Placer une tâche">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>Que fais-tu à ${hhmm(m)} ?</h2>
    ${T.loose.length ? `<div class="slot-list">${T.loose.map((i) => { const d = durOf(i) || TL_DEF; return `<button class="slot-pick" type="button" data-a="slotto" data-id="${i.id}" data-m="${m}"><span class="case-dot k${i.case || 0}">${i.case || '–'}</span><span>${esc(i.title)}</span><small>${esc(fmtDuration(d))}${d > room ? ' · déborde' : ''}</small></button>`; }).join('')}</div>`
      : '<p class="empty-line">Toutes tes tâches du jour sont déjà calées.</p>'}
  </section>`;
}

const projSort = (a, b) => byOrder((x, y) => (itemDay(x) || '9999').localeCompare(itemDay(y) || '9999') || x.title.localeCompare(y.title, 'fr'))(a, b);
function projectsHomeHTML() {
  const list = projects().filter(active).filter((p) => (p.projState || 'À lancer') === 'En cours').sort(projSort).slice(0, 6);
  return `<section class="block" aria-labelledby="hp-title">
    <div class="block-h"><h2 id="hp-title">Projets</h2><button class="link-sm" type="button" data-a="tab" data-v="projets">Tout voir</button></div>
    ${list.length ? `<div class="hprojs">${list.map((p) => {
      const st = projectStats(p);
      return `<button class="hproj" type="button" data-a="proj" data-id="${p.id}" aria-label="${esc(p.title)}, ${st.pct} %"><span class="hproj-t"><strong>${esc(p.title)}</strong><span>${st.pct} %</span></span><span class="hbar"><i style="width:${st.pct}%"></i></span></button>`;
    }).join('')}</div>` : '<p class="empty-line">Aucun projet en cours.</p>'}
  </section>`;
}

function tagClass(txt) {
  const t = String(txt).toLowerCase();
  if (t.includes('tâche') || t.includes('projet')) return 'tag-green';
  if (t.includes('pdf') || t.includes('onedrive') || t.includes('pièce')) return 'tag-orange';
  return '';
}
function mailList() {
  const m = H().mails || {};
  const done = S.mailsDone || (S.mailsDone = new Set());
  return Array.isArray(m.liste) ? m.liste.filter((x) => x && typeof x === 'object' && !done.has(x.rowId)) : [];
}
const mailsTodo = () => mailList().filter((x) => x.question).length;
function mailsHTML() {
  const m = H().mails || {};
  const list = mailList();
  const todo = mailsTodo();
  const items = list.map((x) => {
    const draft = safeUrl(x.brouillon);
    const tags = Array.isArray(x.etiquettes) ? x.etiquettes : [];
    return `<article class="mail">
      <div class="mail-top"><strong>${esc(x.de || 'Mail')}</strong>${x.heure ? `<span>${esc(x.heure)}</span>` : ''}</div>
      ${x.sujet ? `<span class="mail-subj">${esc(x.sujet)}</span>` : ''}
      ${x.question ? `<div class="mail-q">Claude : ${esc(x.question)}</div>` : ''}
      ${tags.length ? `<div class="tags">${tags.map((t) => `<span class="tag ${tagClass(t)}">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="mail-btns">
        ${draft ? `<a class="btn-blue" href="${esc(draft)}" target="_blank" rel="noopener">Voir le brouillon</a>` : ''}
        <button class="btn-soft" type="button" data-a="voice">Répondre avec Claude</button>
        ${x.rowId ? `<button class="btn-soft btn-done" type="button" data-a="maildone" data-id="${esc(x.rowId)}">${ICON.check} Traité</button>` : ''}
      </div>
    </article>`;
  }).join('');
  return `<section class="block mails" aria-labelledby="mails-title">
    <div class="block-h"><div class="block-t"><span class="num n-mail">${ICON.mail}</span><h2 id="mails-title">Mes mails</h2></div>${todo ? `<span class="badge-red">${todo} à valider</span>` : ''}</div>
    ${items || `<div class="empty-card">${H().maj ? 'Rien de nouveau depuis le dernier passage de Claude.' : 'Claude n’a pas encore trié tes mails : ils arriveront ici à son prochain passage.'}</div>`}
    ${m.resume ? `<div class="mail-sum">${esc(m.resume)}</div>` : ''}
  </section>`;
}

// Mes relances : dossiers où Franck attend une réponse (base Notion « Relances »), comme sur la maquette
// (« Relances dues »). Ne montre que celles à relancer aujourd'hui ou en retard ; Claude les ajoute à l'oral.
const relDays = (k) => (k && /^\d{4}-\d{2}-\d{2}/.test(k) ? Math.max(0, daysBetween(k.slice(0, 10), todayKey())) : null);
function relData() {
  const r = H().relances && typeof H().relances === 'object' ? H().relances : null;
  if (!r) return { ok: false, dues: [], nb: 0, attente: 0, sub: 'aucun dossier suivi' };
  const done = S.relDone || (S.relDone = new Set());
  const dues = (Array.isArray(r.dues) ? r.dues : []).filter((x) => x && typeof x === 'object' && x.id && !done.has(x.id));
  const nb = Math.max(0, (Number(r.nb_dues) || 0) - (Array.isArray(r.dues) ? r.dues.length - dues.length : 0));
  const attente = (Number(r.attente) || 0) + (S.relPushed || 0);
  const oldest = Math.max(0, ...dues.map((x) => relDays(x.envoye_le) || 0));
  const sub = nb ? (oldest ? `sans réponse depuis ${oldest} j` : 'à relancer aujourd’hui')
    : attente ? `${attente} dossier${attente > 1 ? 's' : ''} en attente` : 'aucun dossier en attente';
  return { ok: true, dues, nb, attente, sub };
}
function relItemsHTML(dues) {
  return dues.map((x) => {
    const j = relDays(x.envoye_le);
    const meta = [x.contact, x.canal, j != null ? (j ? `envoyé il y a ${j} j` : 'envoyé aujourd’hui') : '', x.nombre_relances ? `déjà relancé ${x.nombre_relances} fois` : ''].filter(Boolean).join(' · ');
    return `<article class="rel-item">
      <strong>${esc(x.dossier || 'Relance')}</strong>
      ${meta ? `<span>${esc(meta)}</span>` : ''}
      <div class="mail-btns">
        <button class="btn-soft" type="button" data-a="relaction" data-act="relance" data-id="${esc(x.id)}">${ICON.redo} Je relance</button>
        <button class="btn-soft btn-done" type="button" data-a="relaction" data-act="repondu" data-id="${esc(x.id)}">${ICON.check} C’est réglé</button>
      </div>
    </article>`;
  }).join('');
}
function relancesHTML() {
  const r = relData();
  if (!r.ok) return '';
  const { dues, nb, sub } = r;
  return `<section class="block rels" aria-labelledby="rel-title">
    <div class="block-h"><div class="block-t"><span class="num n-rel">${ICON.redo.replace('width="14" height="14"', 'width="18" height="18"')}</span><h2 id="rel-title">Mes relances</h2></div></div>
    <div class="rel-count ${nb ? '' : 'calm'}"><b>${nb}</b><span><strong>Relance${nb > 1 ? 's' : ''} à faire</strong><small>${esc(sub)}</small></span></div>
    ${relItemsHTML(dues)}
    ${nb > dues.length ? `<div class="empty-line">Et ${nb - dues.length} autre${nb - dues.length > 1 ? 's' : ''} : demande-les à ton assistant.</div>` : ''}
    ${!nb ? '<div class="empty-line">Pour en suivre une, dis à ton assistant : « suis cette relance ».</div>' : ''}
  </section>`;
}

// Activité du jour : ce qu'a fait Claude (lignes « activite » de la fiche Notion de l'accueil)
// + ce qui s'est passé dans l'appli (fiches ajoutées, tâches cochées aujourd'hui), les plus récentes d'abord.
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function activityList() {
  const t = todayKey();
  const out = [];
  const claude = Array.isArray(H().activite) ? H().activite : [];
  claude.forEach((a) => {
    if (!a || !a.texte) return;
    const when = a.quand ? new Date(a.quand) : null;
    if (when && !isNaN(when) && keyOf(when) !== t) return;
    if (!when && a.date && a.date !== t) return;
    out.push({ at: when && !isNaN(when) ? when.getTime() : 0, heure: a.heure || (when && !isNaN(when) ? hm(when) : ''), texte: a.texte, who: 'claude' });
  });
  S.items.forEach((i) => {
    if (isMs(i)) return;
    const c = i.created ? new Date(i.created) : null;
    if (c && keyOf(c) === t) out.push({ at: c.getTime(), heure: hm(c), texte: `Ajouté : ${i.title}`, who: 'app' });
    const e = i.edited ? new Date(i.edited) : null;
    if (i.archived && i.type === 'Tâche' && e && keyOf(e) === t) out.push({ at: e.getTime(), heure: hm(e), texte: `Traité : ${i.title}`, who: 'app' });
  });
  return out.sort((a, b) => b.at - a.at || b.heure.localeCompare(a.heure));
}
function activityHTML(full) {
  const list = activityList();
  const shown = S.allActivity || full ? list : list.slice(0, 3);
  return `<section class="block" aria-labelledby="act-title">
    <div class="block-h"><h2 id="act-title">Activité du jour</h2>${list.length > 3 && !full ? `<button class="btn-soft" type="button" data-a="allact">${S.allActivity ? 'Voir moins' : `Tout voir (${list.length})`}</button>` : ''}</div>
    ${shown.length ? `<ul class="acts">${shown.map((a) => `<li class="act ${a.who}"><b>${esc(a.heure)}</b><i aria-hidden="true"></i><span>${esc(a.texte)}</span><em>${a.who === 'claude' ? 'Claude' : 'Mon QG'}</em></li>`).join('')}</ul>`
      : '<div class="empty-card">Rien encore aujourd’hui. Les passages de Claude et tes actions s’afficheront ici.</div>'}
  </section>`;
}

// Mes tâches automatiques : chaque tâche planifiée de Claude note son dernier passage dans « routines »
// (fiche Notion de l'accueil). Vert = a marché, rouge = a raté, orange = passage prévu dépassé (appli fermée ?).
// Une tâche sans nouvelles depuis 7 jours disparaît ; « Retirer » la cache sur tous les appareils
// (Statut « Masquée » dans Notion) jusqu'à son prochain passage.
function routineList() {
  const r = H().routines && typeof H().routines === 'object' ? H().routines : {};
  const hidden = S.routinesHidden || new Set();
  const now = Date.now();
  const WEEK = 7 * 86400000;
  return Object.entries(r).map(([name, v]) => {
    v = v && typeof v === 'object' ? v : {};
    const last = v.dernier ? new Date(v.dernier).getTime() : NaN;
    const next = v.prochain ? new Date(v.prochain).getTime() : NaN;
    const late = !isNaN(next) && now > next + 30 * 60000;
    const state = v.ok === false ? 'ko' : late ? 'late' : isNaN(last) ? 'new' : 'ok';
    const lastSeen = Math.max(isNaN(last) ? 0 : last, isNaN(next) ? 0 : next);
    return { name, v, last, next, state, gone: !lastSeen || now - lastSeen > WEEK };
  }).filter((x) => !x.gone && !x.v.masquee && !hidden.has(x.name))
    .sort((a, b) => (b.last || 0) - (a.last || 0));
}
function whenText(ms) {
  if (isNaN(ms)) return '';
  const d = new Date(ms);
  const k = keyOf(d);
  const t = todayKey();
  const day = k === t ? 'aujourd’hui' : k === addDays(t, -1) ? 'hier' : k === addDays(t, 1) ? 'demain' : fmt(k, { weekday: 'short', day: 'numeric' });
  return `${day} ${hm(d)}`;
}
function routinesHTML(full) {
  const list = routineList();
  const label = { ok: 'A marché', ko: 'A raté', late: 'En retard' };
  const shown = S.allRoutines || full ? list : list.slice(0, 3);
  return `<section class="block" aria-labelledby="rout-title">
    <div class="block-h"><h2 id="rout-title">Mes tâches automatiques</h2>${list.length > 3 && !full ? `<button class="btn-soft" type="button" data-a="allrout">${S.allRoutines ? 'Voir moins' : `Tout voir (${list.length})`}</button>` : '<span class="block-sub">Les tâches planifiées de Claude</span>'}</div>
    ${list.length ? `<ul class="routs">${shown.map((x) => `<li class="rout ${x.state}">
      <i aria-hidden="true"></i>
      <div class="rout-txt"><strong>${esc(x.name)}</strong><span>${isNaN(x.last) && x.state !== 'late' ? 'Pas encore lancée' : `${esc(label[x.state])} · ${esc(whenText(x.last) || '—')}${x.v.resume ? ` · ${esc(x.v.resume)}` : ''}`}</span>${!isNaN(x.next) ? `<small>Prochain passage : ${esc(whenText(x.next))}</small>` : ''}</div>
      <button class="btn-soft" type="button" data-a="hideroutine" data-name="${esc(x.name)}" data-id="${esc(x.v.rowId || '')}" data-ok="${x.v.ok === false ? '0' : '1'}">Retirer</button>
    </li>`).join('')}</ul>`
      : '<div class="empty-card">Tes tâches automatiques s’afficheront ici après leur prochain passage.</div>'}
  </section>`;
}

// Objectif en cours : n'apparaît que quand Claude travaille sur une mission.
function goalHTML() {
  const o = H().objectif || {};
  if (!o.titre) return '';
  const steps = Array.isArray(o.etapes) && o.etapes.length ? o.etapes : ['Recherche', 'Rédaction', 'Relecture', 'Vérification'];
  const cur = Number(o.etape) || 0;
  return `<section class="block follow goal-block" aria-labelledby="goal-title">
    <div class="block-t"><span class="num n5">${ICON.flag.replace('width="24" height="24"', 'width="18" height="18"')}</span><h2 id="goal-title">Objectif en cours</h2></div>
    <div class="goal">${esc(o.titre)}</div>
    <div class="steps">${steps.map((x, i) => `<div class="step ${i + 1 < cur ? 'done' : i + 1 === cur ? 'now' : ''}"><span>${i + 1 < cur ? ICON.ok : i + 1 === cur ? ICON.redo : ''}</span>${esc(x)}${i + 1 === cur && o.tour ? `<em>Tour ${esc(o.tour)} / 3</em>` : ''}</div>`).join('')}</div>
    ${o.note ? `<span class="block-sub">${esc(o.note)}</span>` : ''}
  </section>`;
}

const streakN = () => Number((H().bilan || {}).affilee) || 0;
function streakPill() {
  const n = streakN();
  return n ? `<span class="streak">${ICON.flame}Série : ${n} jour${n > 1 ? 's' : ''}</span>` : '';
}
function viewJour() {
  const D = dayData();
  const pill = streakPill();
  return `<main class="screen home">
    <header class="home-h">
      <div class="hdr-txt"><span class="eyebrow">${esc(cap(fmt(D.t, { weekday: 'long', day: 'numeric', month: 'long' })))}</span><h1>Bonjour Franck</h1></div>
      <div class="home-side">${pill}${talkPill()}${settingsBtn()}</div>
    </header>
    ${banner()}
    <form class="inbox-input home-note" id="inbox-form" autocomplete="off">
      <label class="sr" for="inbox-text">Note rapide</label>
      <input id="inbox-text" data-keep="inbox" type="text" placeholder="Note rapide : ce qui te passe par la tête…" enterkeyhint="done" maxlength="500">
      <button type="submit" aria-label="Ajouter la note">${ICON.plusSm}</button>
    </form>
    ${inboxCount() ? `<button class="home-note-link" type="button" data-a="tab" data-v="atrier">${inboxCount()} note${inboxCount() > 1 ? 's' : ''} rapide${inboxCount() > 1 ? 's' : ''} à trier →</button>` : ''}
    ${bilanCardHTML()}
    <div class="home-grid">
      <div class="home-a">
        <div class="o1">${coachHTML(D)}</div>
        <div class="o5">${daySectionHTML(D)}</div>
      </div>
      <div class="home-b">
        <div class="o2">${tilesHTML()}</div>
        <div class="o4">${timelineHTML(D)}</div>
      </div>
    </div>
    <button class="more-btn" type="button" data-a="tab" data-v="plus">Plus : mails, relances, projets, activité ${ICON.chev || '›'}</button>
  </main>`;
}

// « Plus » : tout ce qui n'a pas besoin d'être sous les yeux en permanence.
// « Plus » : une grille de 4 tuiles ; une tuile ouvre son sujet seul, en plein écran (S.plusSub), avec un retour.
function plusTiles() {
  const mails = mailsTodo();
  const o = H().objectif || {};
  const acts = activityList().length;
  const rout = routineList();
  const ko = rout.filter((x) => x.state === 'ko' || x.state === 'late').length;
  return [
    { k: 'mails', ic: ICON.mail, t: 'Mails', sub: mails ? `${mails} à valider` : 'rien à valider', warn: mails > 0 },
    { k: 'objectif', ic: ICON.flag, t: 'Objectif', sub: o.titre ? `étape ${Number(o.etape) || 1} sur ${(Array.isArray(o.etapes) && o.etapes.length) || 4}` : 'aucun en cours' },
    { k: 'activite', ic: ICON.sync, t: 'Activité du jour', sub: acts ? `${acts} aujourd’hui` : 'rien encore' },
    { k: 'habitudes', ic: TL_ICON.habit, t: 'Habitudes', sub: (() => { const t = todayKey(); const l = habits().filter((h) => habitOn(h, t)); return l.length ? `${l.filter(habitDone).length} sur ${l.length} aujourd’hui` : 'aucune aujourd’hui'; })() },
    { k: 'auto', ic: ICON.gear, t: 'Tâches automatiques', sub: ko ? `${ko} a raté` : rout.length ? 'tout va bien' : 'aucune', warn: ko > 0 }
  ];
}
function viewPlus() {
  const sub = S.plusSub;
  const T = plusTiles().find((x) => x.k === sub);
  if (T) {
    const body = sub === 'mails' ? mailsHTML() : sub === 'objectif' ? (goalHTML() || '<div class="empty-card">Aucun objectif en cours. Dis au gros micro « nouvel objectif » pour en lancer un.</div>')
      : sub === 'activite' ? activityHTML(true) : sub === 'habitudes' ? habitsPageHTML() : routinesHTML(true);
    return `<main class="screen home plus">
      <header class="home-h"><div class="hdr-txt"><button class="plus-back" type="button" data-a="plussub" data-v="">${ICON.back} Plus</button><h1>${esc(T.t)}</h1></div><div class="home-side">${settingsBtn()}</div></header>
      <div class="plus-one">${body}</div>
    </main>`;
  }
  return `<main class="screen home plus">
    <header class="home-h"><div class="hdr-txt"><span class="eyebrow">Mon QG</span><h1>Plus</h1></div><div class="home-side">${settingsBtn()}</div></header>
    <div class="plus-grid">${plusTiles().map((x) => `<button class="plus-tile ${x.warn ? 'warn' : ''}" type="button" data-a="plussub" data-v="${x.k}"><span class="plus-ic">${x.ic}</span><strong>${esc(x.t)}</strong><small>${esc(x.sub)}</small></button>`).join('')}</div>
  </main>`;
}

/* ---------- Parler à Claude : son mode vocal (fluide, coupable, recherche Internet, connecteurs) ----------
   Inclus dans l'abonnement. Claude devine seul si c'est un objectif, une tâche ou un mail. */
// Nouvelle discussion directement DANS le projet « QG » (paramètre project de claude.ai/new, non documenté mais utilisé ;
// si Claude l'ignore, il ouvre une discussion neuve). Ancienne adresse (page du projet) : claude.ai/project/<id>.
const CLAUDE_PROJECT_ID = '01a15a8c-6148-72d6-9616-685bd7b17c43';
const CLAUDE_PROJECT = 'https://claude.ai/new?project=' + CLAUDE_PROJECT_ID;
// Sur ordinateur : Claude s'ouvre dans une fenêtre étroite à gauche de l'écran.
// Mon QG garde sa fenêtre mais décale son contenu pour que rien ne soit caché sous Claude ;
// quand Claude est fermé, tout revient en grand. Un 2e appui ramène la même fenêtre Claude.
let claudeWin = null;
const isDesktop = () => window.matchMedia('(pointer: fine)').matches && screen.availWidth >= 1000;
function setClaudeSpace(px) {
  // à la fermeture, on garde la largeur (le panneau repart vers la droite en glissant), on retire juste la classe
  if (px > 0) document.documentElement.style.setProperty('--claude-space', Math.round(px) + 'px');
  document.body.classList.toggle('with-claude', px > 0);
}
// Gros micro : on parle directement dans Mon QG (voix Gemini). Si ça ne démarre pas, on passe par Claude.
function openVoice(target, debut) {
  stopReading();
  // Décision du 02/11 : le gros micro ouvre le vrai Claude (appli ou panneau à droite), plus la voix Google.
  if (!target) { openClaude(); return; }
  if (false) {
    startVoice({
      debut,
      onFail: (why) => {
        toast(why === 'micro' ? 'Autorise le micro pour Mon QG, puis réessaie.' : 'La voix ne répond pas : j’ouvre Claude.');
        if (why !== 'micro') openClaude();
      },
      onChange: () => { load(true); loadHome(); }
    });
    return;
  }
  openClaude(target);
}
function openClaude(target) {
  const url = safeUrl(target) || safeUrl(H().lien_claude) || CLAUDE_PROJECT;
  if (!isDesktop()) {
    // Téléphone : ouvrir l'APPLI Claude (déjà connectée) plutôt que le navigateur.
    // Si l'appli ne répond pas (pas installée), on retombe sur le site après 1,5 s.
    // l'appli iPhone ignore le paramètre « project » de /new (essai du 02/11) : on ouvre la page du projet QG
    const tel = url === CLAUDE_PROJECT ? 'https://claude.ai/project/' + CLAUDE_PROJECT_ID : url;
    const appUrl = /^https:\/\/claude\.ai\//.test(tel) ? tel.replace(/^https:\/\//, 'claude://') : null;
    if (appUrl) {
      let left = false;
      const onHide = () => { if (document.hidden) left = true; };
      document.addEventListener('visibilitychange', onHide);
      window.location.href = appUrl;
      setTimeout(() => {
        document.removeEventListener('visibilitychange', onHide);
        if (!left && !document.hidden) window.open(tel, '_blank', 'noopener');
      }, 1500);
    } else {
      window.open(url, '_blank', 'noopener');
    }
    toast('Dans Claude : « Nouvelle session », puis l’onde sonore pour parler');
    return;
  }
  // Claude déjà ouvert (ou réduit) : on le fait revenir au lieu d'en ouvrir un deuxième
  if (claudeWin && !claudeWin.closed) { claudeWin.focus(); return; }
  if (S.claudeSide && S.claudeEnd) S.claudeEnd(); // ancien panneau dont on a perdu la trace : on repart propre
  // Ordinateur : panneau à DROITE de l'écran (comme Copilot / Gemini / Notion IA) ; Mon QG se resserre à gauche.
  const aw = screen.availWidth, ax = screen.availLeft || 0;
  const cw = Math.max(460, Math.min(640, Math.round(aw * 0.38)));
  const cl = ax + aw - cw;
  claudeWin = window.open(url, 'claude-qg', `popup,width=${cw},height=${screen.availHeight},left=${cl},top=${screen.availTop || 0}`);
  if (!claudeWin) { window.open(url, '_blank', 'noopener'); return; }
  // Partie de Mon QG cachée par Claude = du bord gauche de Claude au bord droit de la fenêtre de Mon QG
  const space = () => { const v = Math.min(window.innerWidth - 420, window.screenX + window.outerWidth - cl); return v < 60 ? 0 : v; };
  setClaudeSpace(space());
  let lastSync = Date.now();
  const onFocus = () => { if (Date.now() - lastSync > 8000) { lastSync = Date.now(); load(true); loadHome(); } };
  window.addEventListener('focus', onFocus); // retour sur Mon QG pendant que Claude est ouvert : on se met à jour
  const t0 = Date.now();
  const finir = () => { clearInterval(watch); window.removeEventListener('focus', onFocus); claudeWin = null; S.claudeSide = false; setClaudeSpace(0); render(); load(true); loadHome(); toast('Mon QG mis à jour'); };
  S.claudeSide = true; S.claudeEnd = finir; render();
  const watch = setInterval(() => {
    if (!claudeWin || claudeWin.closed) {
      // claude.ai coupe parfois le lien avec la page qui l'a ouvert : la fenêtre paraît « fermée » tout de suite.
      // Dans ce cas, on garde la place à droite ; le bouton « Rendre la place » la libère.
      if (Date.now() - t0 < 4000) { claudeWin = null; return; }
      if (claudeWin === null && S.claudeSide) return;
      finir(); return;
    }
    setClaudeSpace(space());
  }, 700);
  toast('Claude s’ouvre à droite : touche l’onde sonore pour parler.');
}

function openWrite(text = '') {
  openSheet({ kind: 'write', text });
}
function writeSheetHTML() {
  const sh = S.sheet;
  return `<div class="backdrop" data-a="close"></div>
  <form class="sheet" id="write-form" role="dialog" aria-modal="true" aria-label="Ta demande à Claude" autocomplete="off">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>Ta demande à Claude</h2>
    <label class="sr" for="w-text">Ta demande</label>
    <textarea id="w-text" class="write-box" data-keep="write" rows="5" placeholder="Écris ou dicte ta demande…" data-autofocus>${esc(sh.text)}</textarea>
    <button class="primary" type="submit">Envoyer à Claude</button>
    <p class="note">Claude s’ouvre avec ta demande déjà écrite. Elle est aussi copiée : si elle n’apparaît pas, colle-la.</p>
  </form>`;
}
function sendToClaude(text) {
  const t = String(text || '').trim();
  try { if (navigator.clipboard && t) navigator.clipboard.writeText(t).catch(() => {}); } catch { /* rien */ }
  window.open(claudeUrl(t), '_blank', 'noopener');
}

/* ---------- Lis-moi mon brief : synthèse vocale gratuite du navigateur ---------- */
const sayTime = (hm) => { const [h, m] = hm.split(':'); return `${Number(h)} heures${m !== '00' ? ' ' + Number(m) : ''}`; };
function briefText() {
  const D = dayData();
  const h = H();
  const out = [`Bonjour Franck. Nous sommes ${fmt(D.t, { weekday: 'long', day: 'numeric', month: 'long' })}.`];
  if (D.rdv.length) out.push(`Tu as ${D.rdv.length} rendez-vous : ${D.rdv.map((i) => (itemTime(i) ? `à ${sayTime(itemTime(i))}, ` : '') + i.title).join(' ; ')}.`);
  else out.push('Pas de rendez-vous aujourd’hui.');
  const open = D.shown.filter(active);
  if (!open.length) out.push('Aucune tâche à faire, profite.');
  else {
    out.push(`Il te reste ${open.length} tâche${open.length > 1 ? 's' : ''}.`);
    CASES.forEach((c) => {
      const l = open.filter((i) => i.case === c.n);
      if (l.length) out.push(`${c.label} : ${l.map((i) => i.title).join(' ; ')}.`);
    });
    const loose = open.filter((i) => !i.case);
    if (loose.length) out.push(`Pas encore rangées : ${loose.map((i) => i.title).join(' ; ')}.`);
  }
  const lateN = D.late.filter(active).length;
  if (lateN) out.push(`Dont ${lateN} en retard.`);
  const mails = ((h.mails || {}).liste || []).filter((x) => x && x.question);
  if (mails.length) out.push(`${mails.length} mail${mails.length > 1 ? 's attendent' : ' attend'} ta réponse : ${mails.map((x) => x.de).join(', ')}.`);
  if (h.bilan && h.bilan.pour_aujourdhui) out.push(`Pour aujourd’hui, d’après ton bilan d’hier : ${String(h.bilan.pour_aujourdhui).replace(/[.\s]+$/, '')}.`);
  if (h.bilan && h.bilan.reponse) out.push(`À te rappeler : ${String(h.bilan.reponse).replace(/[.\s]+$/, '')}.`);
  out.push('Bonne journée !');
  return out.join(' ');
}
// « Lis-moi mon brief » : la même voix que le gros micro lit le brief (on peut l'interrompre et poser une question).
// Si la voix ne démarre pas, repli sur la voix de l'appareil.
function readBrief() {
  if (S.reading) { stopReading(); return; }
  startVoice({
    debut: 'Lis-moi mon brief, à voix haute, tel quel, sans rien ajouter avant, puis demande-moi en une phrase si j’ai une question : ' + briefText(),
    onFail: (why) => { if (why === 'micro') toast('Autorise le micro pour Mon QG, puis réessaie.'); else readBriefDevice(); },
    onChange: () => { load(true); loadHome(); }
  });
}
function readBriefDevice() {
  if (!('speechSynthesis' in window)) { toast('La lecture à voix haute ne marche pas dans ce navigateur', { err: true }); return; }
  const u = new SpeechSynthesisUtterance(briefText());
  u.lang = 'fr-FR';
  const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith('fr'));
  if (v) u.voice = v;
  u.onend = () => { S.reading = false; render(); };
  u.onerror = u.onend;
  speechSynthesis.cancel();
  S.reading = true;
  speechSynthesis.speak(u);
  render();
}
function stopReading() {
  if (!S.reading) return;
  S.reading = false;
  try { speechSynthesis.cancel(); } catch { /* rien */ }
  render();
}

function weekCardHTML(it, t) {
  const late = it.type === 'Tâche' && itemDay(it) < t;
  const label = it.type === 'Agenda' ? 'RDV' + (itemTime(it) ? ' · ' + itemTime(it) : '')
    : it.type === 'Projet' ? 'Échéance projet' : (it.domain || 'Tâche');
  const c = it.type === 'Agenda' && !it.domain ? 'var(--dot-rdv)' : domColor(it.domain);
  const p = it.type !== 'Projet' ? projectOf(it) : null;
  const extra = [it.type === 'Tâche' && itemTime(it) ? itemTime(it) : '', p ? p.title : ''].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
  const canCheck = (it.type === 'Tâche' || it.type === 'Agenda') && it.source !== 'outlook';
  const check = canCheck
    ? `<button class="chk" type="button" data-a="done" data-id="${it.id}" aria-label="Terminer : ${esc(it.title)}">${ICON.check}</button>`
    : '';
  return `<div class="wcard ${late ? 'is-late' : ''} ${S.justDropped === it.id ? 'just-dropped' : ''}" data-id="${it.id}" data-a="edit" role="button" tabindex="0" aria-label="${esc(it.title)}">
    ${check}<div class="wbody"><span class="card-title">${esc(it.title)}</span><span class="card-meta">${cat(label, c)}${late ? '<span class="late-txt">En retard</span>' : ''}${durBadge(it)}${extra}</span></div></div>`;
}

function viewSemaine() {
  const t = todayKey();
  const start = addDays(t, S.weekOffset * 7); // 7 jours glissants à partir d'aujourd'hui
  const days = [...Array(7)].map((_, i) => addDays(start, i));
  const shown = S.items.filter((i) => active(i) && ['Tâche', 'Agenda', 'Projet'].includes(i.type));
  const per = Object.fromEntries(days.map((d) => [d, shown.filter((i) => itemDay(i) === d).sort(dayListSort)]));
  const range = `${fmt(days[0], { day: 'numeric' })} – ${fmt(days[6], { day: 'numeric', month: 'long' })}`;

  const strip = days.map((d) => {
    const n = per[d].length;
    const hasLate = per[d].some((i) => i.type === 'Tâche' && d < t);
    return `<button type="button" class="${d === t ? 'today' : ''} ${n ? 'has' : ''} ${hasLate ? 'has-late' : ''}" data-a="gocol" data-day="${d}" aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric' }))}, ${n} élément${n > 1 ? 's' : ''}"><small>${fmt(d, { weekday: 'narrow' })}</small><b>${parseKey(d).getDate()}</b><i></i></button>`;
  }).join('');

  const cols = days.map((d) => `<section class="col ${d === t ? 'today' : ''}" id="col-${d}" data-drop aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}">
      <div class="col-h"><div><b>${d === t ? "Aujourd'hui" : fmt(d, { weekday: 'long' })}</b><span>${esc(fmt(d, { day: 'numeric', month: 'short' }))}</span></div><span class="count">${per[d].length}</span></div>
      <div class="col-list" data-day="${d}" data-sort="day:${d}" data-family="week">${per[d].map((i) => weekCardHTML(i, t)).join('')}</div>
      <button class="col-add" type="button" data-a="add" data-date="${d}">${ICON.plusSm} Ajouter</button>
    </section>`).join('');

  const nav = `<div class="week-nav">
      ${S.weekOffset ? '<button class="btn-sm" type="button" data-a="week" data-n="0">Aujourd’hui</button>' : ''}
      <button class="icon-btn sm" type="button" data-a="week" data-n="-1" aria-label="7 jours précédents">${ICON.left}</button>
      <button class="icon-btn sm" type="button" data-a="week" data-n="1" aria-label="7 jours suivants">${ICON.right}</button></div>`;

  return `<main class="screen wide">
    <div class="pad" style="display:flex;flex-direction:column;gap:14px">
      ${tasksHeader('')}
      ${banner()}
      <div class="week-bar"><div class="hdr-txt"><b>${S.weekOffset ? 'Semaine' : '7 prochains jours'}</b><span>${esc(range)}</span></div>${nav}</div>
      <div class="strip">${strip}</div>
    </div>
    <div class="week" id="week">${cols}</div>
  </main>`;
}

function viewPlusTard() {
  const t = todayKey();
  const base = parseKey(t);
  base.setDate(1);
  base.setMonth(base.getMonth() + S.monthOffset);
  const y = base.getFullYear();
  const m = base.getMonth();
  const first = keyOf(base);
  const nDays = new Date(y, m + 1, 0).getDate();
  const keys = [...Array(nDays)].map((_, i) => keyOf(new Date(y, m, i + 1)));
  const shown = S.items.filter((i) => active(i) && ['Tâche', 'Agenda', 'Projet'].includes(i.type));
  const inMonth = (k) => shown.filter((i) => itemDay(i) === k);
  if (!S.selDay || S.selDay.slice(0, 7) !== first.slice(0, 7)) {
    S.selDay = t.slice(0, 7) === first.slice(0, 7) ? t : (keys.find((k) => inMonth(k).length) || first);
  }
  const blanks = (parseKey(first).getDay() + 6) % 7;
  const cells = [...Array(blanks)].map(() => '<span class="mcell blank" aria-hidden="true"></span>').join('') + keys.map((k) => {
    const ev = inMonth(k);
    const dots = ev.slice(0, 3).map((i) => `<i style="--c:${i.type === 'Agenda' && !i.domain ? 'var(--dot-rdv)' : domColor(i.domain)}"></i>`).join('');
    return `<button type="button" class="mcell ${ev.length ? 'has' : ''} ${k === t ? 'is-today' : ''} ${k === S.selDay ? 'sel' : ''}" data-a="selday" data-day="${k}" aria-label="${esc(fmt(k, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${ev.length} élément${ev.length > 1 ? 's' : ''}" aria-pressed="${k === S.selDay}">${parseKey(k).getDate()}<span class="dots">${dots}</span></button>`;
  }).join('');
  const sel = inMonth(S.selDay);
  const selRdv = sel.filter((i) => i.type === 'Agenda').sort(byDayThenTime);
  const selCards = sel.filter((i) => i.type !== 'Agenda').sort(dayListSort);
  const todo = S.items.filter((i) => i.type === 'Tâche' && active(i) && !i.date).sort(byOrder(newestFirst));

  return `<main class="screen">
    ${tasksHeader('Plus tard · vue mois')}
    ${banner()}
    <section class="month" aria-label="Calendrier">
      <div class="month-h">
        <button class="icon-btn sm" type="button" data-a="month" data-n="-1" aria-label="Mois précédent">${ICON.left}</button>
        <b>${esc(fmt(first, { month: 'long', year: 'numeric' }))}</b>
        <button class="icon-btn sm" type="button" data-a="month" data-n="1" aria-label="Mois suivant">${ICON.right}</button>
      </div>
      <div class="month-days" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
      <div class="month-grid">${cells}</div>
    </section>
    <section class="sec"><div class="sec-h"><h2>${esc(fmt(S.selDay, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
      <button class="btn-sm btn-ghost" type="button" data-a="add" data-date="${S.selDay}">${ICON.plusSm} Ajouter</button></div>
      ${selRdv.map(rdvHTML).join('')}
      <div class="sortlist" data-sort="day:${S.selDay}" data-family="later" data-accept="later,later-p" data-empty="${selRdv.length ? 'Pas d’autre tâche ce jour-là' : 'Rien ce jour-là'}">${selCards.map((i) => cardHTML(i, { late: i.type === 'Tâche' && S.selDay < t, dragType: i.type === 'Tâche' ? 'later' : 'later-p' })).join('')}</div>
    </section>
    <section class="sec"><div class="sec-h"><h2>À planifier · sans date</h2><span class="count">${todo.length}</span></div>
      <div class="sortlist" data-sort="todo" data-family="later" data-empty="Tout est planifié">${todo.map((i) => cardHTML(i, { extra: `<button class="btn-sm" type="button" data-a="plan" data-id="${i.id}">${ICON.calSm} Planifier</button>` })).join('')}</div>
    </section>
  </main>`;
}

function projectStats(p) {
  const linked = linkedOf(p);
  const tasks = linked.filter((i) => i.type === 'Tâche');
  const done = tasks.filter((i) => i.archived).length;
  const t = todayKey();
  const dated = tasks.filter((i) => i.date).sort(byDayThenTime);
  const next = dated.find((i) => active(i) && itemDay(i) >= t) || tasks.find((i) => active(i) && !i.date) || dated.find(active);
  let marks = [];
  const s = p.date && itemDay(p);
  const e = p.date && p.date.end ? p.date.end.slice(0, 10) : null;
  if (s && e && e > s) {
    const span = daysBetween(s, e);
    marks = dated.map((i) => ({ left: Math.max(0, Math.min(100, (daysBetween(s, itemDay(i)) / span) * 100)), done: i.archived, title: i.title }));
  }
  return { linked, tasks, done, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, next, marks };
}
function projWhen(p) {
  if (!p.date) return '';
  const s = itemDay(p);
  return p.date.end ? `${fmtShort(s)} → ${fmtShort(p.date.end.slice(0, 10))}` : `échéance ${fmtShort(s)}`;
}

// Mes objectifs : le cap, ses paliers (objectifs rattachés), ses projets et habitudes.
function objectivesHTML() {
  const objs = S.items.filter((i) => i.type === 'Objectif' && active(i));
  const top = objs.filter((o) => !o.parent || !objs.some((x) => x.id === o.parent));
  if (!top.length) return '';
  const kids = (o) => S.items.filter((i) => i.parent === o.id && !(i.type === 'Tâche' && i.archived));
  const card = (o) => {
    const k = kids(o);
    const paliers = k.filter((i) => i.type === 'Objectif');
    const projs = k.filter((i) => i.type === 'Projet');
    const habs = k.filter((i) => i.type === 'Habitude' && active(i));
    const all = S.items.filter((i) => i.parent === o.id && (i.type === 'Objectif' || i.type === 'Projet'));
    const done = all.filter((i) => i.archived).length;
    const pct = all.length ? Math.round((done / all.length) * 100) : 0;
    const line = (i, lab) => `<li><button type="button" data-a="${i.type === 'Projet' ? 'proj' : 'edit'}" data-id="${i.id}"><small>${lab}</small> ${esc(i.title)}${i.date ? ` · ${esc(fmtShort(itemDay(i)))}` : ''}</button></li>`;
    // carte repliée : nom, échéance, barre, et seulement le prochain palier ; on la touche pour tout voir
    const open = (S.openObjs || (S.openObjs = new Set())).has(o.id);
    const pal = paliers.filter(active);
    const next = pal[0];
    const n = pal.length + projs.filter(active).length + habs.length;
    return `<article class="obj ${open ? 'open' : ''}" style="--c:${domColor(o.domain)}">
      <div class="obj-top"><button class="obj-h" type="button" data-a="edit" data-id="${o.id}"><span class="eyebrow">🎯 ${o.date ? 'Pour le ' + esc(fmt(itemDay(o), { day: 'numeric', month: 'short', year: 'numeric' })) : 'Objectif'}</span><h3>${esc(o.title)}</h3></button>
      ${n ? `<button class="obj-tog" type="button" data-a="objtog" data-id="${o.id}" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Voir le détail'}">${open ? '−' : n}</button>` : ''}</div>
      ${all.length ? `<span class="pbar"><i style="width:${Math.max(pct, 2)}%"></i></span><span class="obj-n">${done} sur ${all.length} étape${all.length > 1 ? 's' : ''}${next && !open ? ` · prochain palier : ${esc(next.title)}` : ''}</span>` : ''}
      ${open ? `<ul class="obj-l">${pal.map((i) => line(i, 'Palier')).join('')}${projs.filter(active).map((i) => line(i, 'Projet')).join('')}${habs.map((i) => line(i, 'Habitude')).join('')}</ul>` : (!n ? '<p class="obj-n">Rien de rattaché pour l’instant</p>' : '')}
    </article>`;
  };
  return `<section class="block objs" aria-labelledby="obj-title">
    <div class="block-h"><h2 id="obj-title">Mes objectifs</h2><button class="btn-soft" type="button" data-a="add" data-type="Objectif">+ Objectif</button></div>
    <div class="obj-grid">${top.map(card).join('')}</div>
  </section>`;
}
function viewProjets() {
  const all = projects().filter(active);
  const stateOf = (p) => p.projState || 'À lancer';
  const counts = { Tous: all.length };
  PROJ_STATES.forEach((s) => { counts[s] = all.filter((p) => stateOf(p) === s).length; });
  const f = S.projFilter;
  const order = (p) => PROJ_STATES.indexOf(stateOf(p));
  const list = all.filter((p) => f === 'Tous' || stateOf(p) === f).sort((a, b) =>
    order(a) - order(b) || byOrder((x, y) => (itemDay(x) || '9999').localeCompare(itemDay(y) || '9999') || x.title.localeCompare(y.title, 'fr'))(a, b));

  const cards = list.map((p) => {
    const st = projectStats(p);
    const c = domColor(p.domain);
    const s = stateOf(p);
    return `<button class="proj ${S.justDropped === p.id ? 'just-dropped' : ''}" type="button" style="--c:${c}" data-a="proj" data-id="${p.id}">
      <span class="proj-top">${cat(p.domain || 'Sans catégorie', c)}<span class="state" style="--s:${STATE_COLOR[s]}"><i aria-hidden="true"></i>${s}</span></span>
      <h3>${esc(p.title)}</h3>
      <span class="proj-info"><span>${st.tasks.length ? `${st.done} / ${st.tasks.length} tâches · ${st.pct} %` : 'Aucune tâche liée'}</span><span>${esc(projWhen(p))}</span></span>
      <span class="pbar"><i style="width:${Math.max(st.pct, 2)}%"></i>${st.marks.map((mk) => `<em class="${mk.done ? 'done' : ''}" style="left:${mk.left}%" title="${esc(mk.title)}"></em>`).join('')}</span>
      ${st.next ? `<span class="next-step">${esc(st.next.title)}${st.next.date ? ' · ' + esc(fmtShort(itemDay(st.next))) : ''}</span>` : ''}
    </button>`;
  }).join('');

  return `<main class="screen">
    <header class="hdr"><div class="hdr-txt"><span class="eyebrow">${all.length} projets · ${counts['En cours']} en cours</span><h1>Projets</h1></div>
      <div class="hdr-btns"><button class="add-btn" type="button" data-a="add" data-type="Projet">${ICON.plusSm} Nouveau projet</button></div></header>
    ${banner()}
    <div class="filters" role="group" aria-label="Filtrer par état">
      ${['En cours', 'À lancer', 'En attente', 'Tous'].map((k) => `<button class="pill" type="button" data-a="pfilter" data-v="${k}" aria-pressed="${f === k}">${k}<small>${counts[k]}</small></button>`).join('')}
    </div>
    ${f === 'Tous'
      ? (cards || '<div class="empty">Aucun projet</div>')
      : `<div class="sortlist" data-sort="projects" data-family="projects" data-empty="Aucun projet « ${esc(f)} »">${cards}</div>`}
    <div class="objs-after">${objectivesHTML()}</div>
    ${ideasZoneHTML()}
  </main>`;
}

function ideaHTML(it) {
  const c = domColor(it.domain);
  const open = S.openIdea === it.id;
  return `<article class="idea ${open ? 'open' : ''} ${S.justDropped === it.id ? 'just-dropped' : ''}" style="--c:${c}" data-id="${it.id}">
    <button class="idea-top" type="button" data-a="openidea" data-id="${it.id}" aria-expanded="${open}"><span class="card-title">${esc(it.title)}</span><span class="card-meta">${cat(it.domain || 'Sans catégorie', c)}</span></button>
    ${open ? `<div class="grid2">
      <button class="big light" type="button" data-a="totask" data-id="${it.id}">→ Tâche</button>
      <button class="big" type="button" data-a="toproj" data-id="${it.id}">→ Projet</button>
      <button class="big" type="button" data-a="edit" data-id="${it.id}">Modifier</button>
      <button class="big" type="button" data-a="archive" data-id="${it.id}">Archiver</button>
    </div>` : ''}
  </article>`;
}

const isIdea = (i) => i.type === 'Idée' || i.type === 'Idée business';
// Idées : rangées dans l'écran Projets (sous les projets), plus dans Tâches (Franck, 02/11).
const DOMAINS_ORDER = ['Professionnel', 'Immobilier', 'Personnel', 'Formation'];
function ideasZoneHTML() {
  const list = S.items.filter((i) => isIdea(i) && active(i)).sort(byOrder(newestFirst));
  return `<section class="zone ideas-zone" data-drop aria-label="Mes idées">
      <div class="zone-h"><h2>Mes idées business <small>${list.length}</small></h2><button class="btn-sm" type="button" data-a="add" data-type="Idée">${ICON.plusSm} Idée</button></div>
      ${!list.length ? '<div class="empty">Une idée qui pourrait devenir un projet ? Ajoute-la ici.</div>' : ''}
      ${[...DOMAINS_ORDER, ''].map((d) => {
        const g = list.filter((i) => (i.domain || '') === d);
        if (!g.length) return '';
        const k = d || 'Sans domaine';
        const open = (S.openIdeaDoms || (S.openIdeaDoms = new Set())).has(k);
        return `<div class="idea-grp ${open ? 'open' : ''}">
          <button class="idea-grp-h" type="button" data-a="ideagrp" data-k="${esc(k)}" aria-expanded="${open}">${cat(k, domColor(d))}<small>${g.length}</small><span aria-hidden="true">${open ? '−' : '+'}</span></button>
          ${open ? `<div class="sortlist" data-sort="ideas:all" data-family="ideas">${g.map(ideaHTML).join('')}</div>` : ''}
        </div>`;
      }).join('')}
    </section>`;
}
function viewIdees() { S.view = 'projets'; return viewProjets(); }

function viewATrier() {
  const list = S.items.filter((i) => i.type === 'À trier' && active(i)).sort(byOrder(newestFirst));
  if (!list.find((i) => i.id === S.openTri)) S.openTri = list[0] ? list[0].id : null;
  const ago = (iso) => {
    if (!iso) return '';
    const k = keyOf(new Date(iso));
    const n = daysBetween(k, todayKey());
    return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : fmtShort(k);
  };
  const cards = list.map((i) => {
    const open = i.id === S.openTri;
    return `<article class="tri ${open ? 'open' : ''} ${S.justDropped === i.id ? 'just-dropped' : ''}" data-id="${i.id}">
      <button class="tri-top" type="button" data-a="opentri" data-id="${i.id}" aria-expanded="${open}"><b>${esc(i.title)}</b><span>${ago(i.created)}</span></button>
      ${open ? `<span class="tri-q">C’est quoi ?</span>
      <div class="grid2">
        <button class="big light" type="button" data-a="sort" data-to="Tâche" data-id="${i.id}">Tâche</button>
        <button class="big" type="button" data-a="sort" data-to="Projet" data-id="${i.id}">Projet</button>
        <button class="big" type="button" data-a="sort" data-to="Idée" data-id="${i.id}">Idée business</button>
        <button class="big" type="button" data-a="sort" data-to="Habitude" data-id="${i.id}">Habitude</button>
        <button class="big full" type="button" data-a="sort" data-to="Agenda" data-id="${i.id}">Agenda (choisir date et heure)</button>
      </div>
      <div class="secondary-row"><button class="btn-sm btn-ghost" type="button" data-a="edit" data-id="${i.id}">Modifier</button><button class="btn-sm btn-ghost" type="button" data-a="archive" data-id="${i.id}">Archiver</button></div>` : ''}
    </article>`;
  }).join('');

  return `<main class="screen">
    <header class="hdr"><div class="hdr-txt"><span class="eyebrow">${list.length} note${list.length > 1 ? 's' : ''} à trier</span><h1>Notes rapides</h1></div>
      <div class="hdr-btns"><button class="add-btn" type="button" data-a="tab" data-v="jour">← Accueil</button></div></header>
    ${banner()}
    <form class="inbox-input" id="inbox-form" autocomplete="off">
      <label class="sr" for="inbox-text">Note en vrac</label>
      <input id="inbox-text" data-keep="inbox" type="text" placeholder="Note rapide…" enterkeyhint="done" maxlength="500">
      <button type="submit" aria-label="Ajouter à trier">${ICON.plusSm}</button>
    </form>
    ${cards ? `<div class="sortlist" data-sort="inbox" data-family="inbox">${cards}</div>` : `<div class="empty" style="padding:36px 16px"><b style="display:block;font-size:18px;color:var(--text);margin-bottom:6px">Tout est rangé</b>Boîte vide, tête légère.</div>`}
  </main>`;
}

/* ---------- Écran « Tâches » : filtres en haut, puis la vue choisie ---------- */
const CASE_DOT = { 1: 'var(--late)', 2: 'var(--accent)', 3: 'var(--ok)', 4: 'var(--dot-none)' };
function taskChips() {
  const v = S.view;
  const chip = (k, label, n) => `<button class="chip" type="button" data-a="tab" data-v="${k}" aria-pressed="${v === k}">${label}${n ? `<small aria-label="${n} à voir">${n}</small>` : ''}</button>`;
  return `<div class="chips" role="group" aria-label="Filtrer les tâches">
    ${chip('taches', 'Par urgence')}${chip('semaine', '<span class="hide-xs">Cette semaine</span><span class="show-xs">Semaine</span>')}${chip('plustard', 'Plus tard')}${chip('toutes', 'Toutes')}${chip('relances', 'Relances', relData().nb)}
  </div>`;
}
function tasksHeader(sub, extra = '') {
  return `<header class="hdr tasks-h"><div class="hdr-txt">${sub ? `<span class="eyebrow">${esc(sub)}</span>` : ''}<h1>Tâches</h1></div>
    <div class="hdr-btns">${extra}<button class="add-btn tasks-add" type="button" data-a="quickadd">${ICON.plusSm} Ajouter</button></div></header>
    ${taskChips()}`;
}
// Tâches : tout le stock des tâches ouvertes, rangé dans les 4 cases (matrice d'Eisenhower), une seule fois.
function viewTaches() {
  const D = dayData();
  const t = todayKey();
  const list = S.items.filter((i) => i.type === 'Tâche' && (!i.archived || S.sessionDone.has(i.id)))
    .sort(byOrder((a, b) => (itemDay(a) || '9999').localeCompare(itemDay(b) || '9999')));
  const card = (i) => {
    const d = itemDay(i);
    const late = d && d < t && !i.archived;
    return cardHTML(i, {
      late, showDay: !!d && d !== t && !late,
      extra: (d === t ? '<span class="today-tag">Aujourd’hui</span>' : '') + (late ? `<button class="icon-mini" type="button" data-a="totoday" data-id="${i.id}" aria-label="Reporter à aujourd’hui : ${esc(i.title)}" title="Reporter à aujourd’hui">${ICON.report}</button>` : '')
    });
  };
  const groups = [...CASES.map((c) => ({ n: c.n, label: c.label, items: list.filter((i) => i.case === c.n) })),
    { n: 0, label: 'Pas encore rangées', items: list.filter((i) => !i.case) }].filter((g) => g.n || g.items.length);
  const n = list.filter((i) => !i.archived).length;
  return `<main class="screen">
    ${tasksHeader(`${n} tâche${n > 1 ? 's' : ''} en cours`)}
    ${banner()}
    <p class="summary">Toutes tes tâches, rangées par urgence · « Aujourd’hui » = déjà prévue pour aujourd’hui</p>
    ${groups.map((g) => `<section class="tgroup" aria-label="${esc(g.label)}">
      <h2><i style="background:${CASE_DOT[g.n] || 'var(--line-strong)'}" aria-hidden="true"></i>${esc(g.label)}<small>${g.items.length}</small></h2>
      <div class="sortlist" data-sort="case:${g.n}" data-family="cases" data-empty="Glisse une tâche ici">${g.items.map(card).join('')}</div>
    </section>`).join('')}
  </main>`;
}
// « Toutes » : toutes les tâches ouvertes en une seule liste, par échéance.
function viewToutes() {
  const t = todayKey();
  const wEnd = addDays(weekStart(t), 6);
  const all = S.items.filter((i) => i.type === 'Tâche' && (!i.archived || S.sessionDone.has(i.id)));
  const when = (i) => { const d = itemDay(i); return !d ? 4 : d < t ? 0 : d === t ? 1 : d <= wEnd ? 2 : 3; };
  const labels = ['En retard', 'Aujourd’hui', 'Cette semaine', 'Plus tard', 'Sans date'];
  const dots = ['var(--late)', 'var(--accent)', 'var(--ok)', 'var(--dot-none)', 'var(--line-strong)'];
  const groups = labels.map((label, k) => ({ label, k, items: all.filter((i) => when(i) === k).sort(byOrder((a, b) => (itemDay(a) || '').localeCompare(itemDay(b) || '') || (a.case || 5) - (b.case || 5))) })).filter((g) => g.items.length);
  const n = all.filter((i) => !i.archived).length;
  return `<main class="screen">
    ${tasksHeader(`${n} tâche${n > 1 ? 's' : ''} ouverte${n > 1 ? 's' : ''}`)}
    ${banner()}
    <p class="summary">Toutes tes tâches, de la plus urgente à la plus lointaine</p>
    ${groups.map((g) => `<section class="tgroup" aria-label="${esc(g.label)}">
      <h2><i style="background:${dots[g.k]}" aria-hidden="true"></i>${esc(g.label)}<small>${g.items.length}</small></h2>
      <div class="mini-list">${g.items.map((i) => cardHTML(i, { showProj: true, showDay: true })).join('')}</div>
    </section>`).join('')}
    ${!groups.length ? '<div class="empty-big"><b>Aucune tâche ouverte</b><span>Tout est fait.</span></div>' : ''}
  </main>`;
}
function viewRelances() {
  const r = relData();
  return `<main class="screen">
    ${tasksHeader(r.nb ? `${r.nb} relance${r.nb > 1 ? 's' : ''} à faire` : 'Relances')}
    ${banner()}
    <p class="summary">${r.nb ? `${r.nb} à relancer · ${esc(r.sub)}` : esc(r.attente ? `${r.attente} dossier${r.attente > 1 ? 's' : ''} en attente de réponse, rien à relancer aujourd’hui` : 'Rien à relancer')}</p>
    ${r.dues.length ? `<div class="rel-list">${relItemsHTML(r.dues)}</div>` : `<div class="empty-big"><b>Aucune relance en attente</b><span>Dis à ton assistant « suis cette relance ».</span></div>`}
    ${r.nb > r.dues.length ? `<p class="empty-line">Et ${r.nb - r.dues.length} autre${r.nb - r.dues.length > 1 ? 's' : ''} : demande-les à ton assistant.</p>` : ''}
  </main>`;
}

/* ---------- Écran « Projet » : un projet en grand ---------- */
function viewProjet() {
  const p = byId(S.projId);
  if (!p) return viewProjets();
  const st = projectStats(p);
  const s = p.projState || 'À lancer';
  const tasks = st.linked.filter((i) => i.type === 'Tâche').sort((a, b) => (a.archived - b.archived) || byOrder(byDayThenTime)(a, b));
  const others = st.linked.filter((i) => i.type !== 'Tâche' && active(i));
  const nx = st.next;
  const t = todayKey();
  const step = (i) => {
    const late = !i.archived && itemDay(i) && itemDay(i) < t;
    const when = i.archived ? 'Fait' : itemDay(i) ? (late ? 'En retard · ' : '') + fmtShort(itemDay(i)) : 'Sans date';
    return `<div class="pstep ${i.archived ? 'is-done' : ''} ${nx && nx.id === i.id ? 'is-next' : ''}" data-id="${i.id}">
      <button class="chk" type="button" data-a="done" data-id="${i.id}" aria-label="${i.archived ? 'Rouvrir' : 'Terminer'} : ${esc(i.title)}">${ICON.check}</button>
      <button class="pstep-t" type="button" data-a="edit" data-id="${i.id}"><span>${esc(i.title)}</span></button>
      <span class="pstep-w ${late ? 'late-txt' : ''}">${esc(when)}</span>
    </div>`;
  };
  return `<main class="screen projet">
    <div class="back-row"><button class="icon-btn sm ghost" type="button" data-a="back" aria-label="Retour">${ICON.back}</button><span class="eyebrow">Projets · ${esc(p.domain || 'Sans catégorie')}</span></div>
    ${banner()}
    <section class="block p-hero">
      <div class="p-ring" role="img" aria-label="Avancement : ${st.pct} %" style="--p:${st.pct}"><span>${st.pct} %</span></div>
      <div class="p-id">
        <h1>${esc(p.title)}</h1>
        <span class="p-sub">${st.tasks.length ? `${st.done} sur ${st.tasks.length} étape${st.tasks.length > 1 ? 's' : ''} faite${st.done > 1 ? 's' : ''}` : 'Aucune étape pour l’instant'}${projWhen(p) ? ' · ' + esc(projWhen(p)) : ''}</span>
        <div class="p-states" role="group" aria-label="État du projet">${PROJ_STATES.map((v) => `<button class="state-pill" type="button" data-a="pstate" data-id="${p.id}" data-v="${v}" aria-pressed="${s === v}" style="--s:${STATE_COLOR[v]}">${v}</button>`).join('')}</div>
      </div>
    </section>
    <section class="next-card" aria-labelledby="pn-title">
      <h2 id="pn-title">Prochaine étape</h2>
      <p>${nx ? `${esc(nx.title)}${nx.date ? `, prévue ${esc(fmt(itemDay(nx), { weekday: 'long', day: 'numeric', month: 'long' }))}` : ''}.` : 'Aucune prochaine étape : dis-la à ton assistant.'}</p>
    </section>
    <section class="block" aria-labelledby="ps-title">
      <div class="block-h"><h2 id="ps-title">Étapes</h2>${st.tasks.length ? `<span class="block-sub">${st.done} / ${st.tasks.length}</span>` : ''}</div>
      <div class="sortlist psteps" data-sort="proj:${p.id}" data-family="projtasks" data-empty="Aucune étape pour l’instant">${tasks.map(step).join('')}</div>
      ${others.length ? `<div class="mini-list">${others.map((i) => cardHTML(i, { showProj: false, showDay: true })).join('')}</div>` : ''}
      <form class="inbox-input" id="proj-add-form" data-id="${p.id}" autocomplete="off">
        <label class="sr" for="proj-add">Nouvelle étape du projet</label>
        <input id="proj-add" data-keep="projadd" type="text" placeholder="Ajouter une étape…" maxlength="500" enterkeyhint="done">
        <button type="submit" aria-label="Ajouter l’étape">${ICON.plusSm}</button>
      </form>
    </section>
    <div class="p-actions">
      <button class="btn-blue big-btn" type="button" data-a="claudeproj" data-id="${p.id}">${ICON.chat.replace('width="48" height="48"', 'width="20" height="20"')} Ouvrir dans Claude</button>
      <button class="link-btn" type="button" data-a="edit" data-id="${p.id}">Modifier le projet</button>
      <a class="link-btn" href="${esc(p.url)}" target="_blank" rel="noopener">Ouvrir dans Notion ${ICON.ext}</a>
    </div>
  </main>`;
}

/* ---------- Écran « Bilan du soir » : prépare le bilan fait à l'oral avec l'assistant ---------- */
const BILAN_Q = [
  ['Qu’est-ce qui a avancé aujourd’hui ?', 'Même une petite chose compte.'],
  ['Qu’est-ce qui a coincé ?', 'Le coach cherche ce qui revient souvent.'],
  ['Quelle est ta priorité pour demain ?', 'Une seule phrase suffit.'],
  ['La question du coach', 'Choisie selon ta journée et tes projets.']
];
function viewBilan() {
  const D = dayData();
  const b = H().bilan || {};
  const n = streakN();
  const friday = new Date().getDay() === 5;
  return `<main class="screen bilan">
    <section class="bilan-dark" aria-labelledby="bl-title">
      <h1 id="bl-title">${friday ? 'Bilan de la semaine' : 'Bilan du soir'}</h1>
      <div class="bl-stats">
        <p><b>${D.done} / ${D.total}</b>tâches faites</p>
        <p><b>${mailsTodo()}</b>mail${mailsTodo() > 1 ? 's' : ''} à valider</p>
        <p><b>${n} j</b>de série</p>
      </div>
      ${b.pour_aujourdhui || b.reponse ? `<div class="bl-last"><h2>Ton dernier bilan</h2>
        ${b.pour_aujourdhui ? `<p class="bl-prio"><span>Ta priorité pour aujourd’hui</span>${esc(b.pour_aujourdhui)}</p>` : ''}
        ${b.reponse ? `<p class="bl-res">${esc(b.reponse)}</p>` : ''}</div>`
        : '<div class="bl-last"><p class="bl-res">Pas encore de bilan récent. Le premier commence ce soir.</p></div>'}
      <div class="bl-qs"><h2>Ce que ton assistant va te demander</h2>
        <ol>${BILAN_Q.map((q, i) => `<li><b>${i + 1}</b><span><strong>${esc(q[0])}</strong><small>${esc(q[1])}</small></span></li>`).join('')}</ol>
      </div>
      <button class="bl-go" type="button" data-a="bilanvoix"><span class="bl-mic">${ICON.mic2}</span>Faire mon bilan</button>
      <p class="bl-hint">${friday ? 'Dis « bilan de la semaine » à ton assistant.' : 'Dis « bilan » à ton assistant : 4 questions, 3 minutes.'}</p>
    </section>
  </main>`;
}

// Le pouce du bas (téléphone) : Accueil, Tâches, gros micro, Projets, Bilan.
// Sur ordinateur (≥ 1000 px), la même navigation devient une colonne à gauche.
function inboxCount() { return S.items.filter((i) => i.type === 'À trier' && active(i)).length; }
function tasksBadge() { return relData().nb; }
function navTab(v, icon, label, n) {
  const cur = tabOf(S.view) === v;
  return `<button class="tab" type="button" data-a="tab" data-v="${v}" ${cur ? 'aria-current="page"' : ''}${n ? ` aria-label="${label} (${n} à voir)"` : ''}><span class="tab-ic">${icon}${n ? `<span class="badge">${n}</span>` : ''}</span><span class="tab-l">${label}</span></button>`;
}
function tabbar() {
  const n = tasksBadge();
  return `<nav class="tabbar" aria-label="Navigation principale"><div class="tabbar-in">
    ${navTab('jour', ICON.home, 'Accueil')}${navTab('taches', ICON.tasks, 'Tâches', n)}
    <button class="tab-mic" type="button" data-a="voice" aria-label="Parler à ton assistant">${ICON.mic2}</button>
    ${navTab('projets', ICON.folder, 'Projets')}${navTab('bilan', ICON.moon, 'Bilan')}
  </div></nav>
  <nav class="sidenav" aria-label="Navigation principale (ordinateur)">
    <span class="side-logo"><span class="logo">${ICON.logo}</span>Mon QG</span>
    ${navTab('jour', ICON.home, 'Accueil')}${navTab('taches', ICON.tasks, 'Tâches', n)}${navTab('projets', ICON.folder, 'Projets')}${navTab('bilan', ICON.moon, 'Bilan du soir')}
    <span class="side-sep">Plus</span>
    ${plusTiles().map((x) => { const cur = S.view === 'plus' && S.plusSub === x.k; return `<button class="tab side-sub ${x.warn ? 'warn' : ''}" type="button" data-a="sidesub" data-v="${x.k}" ${cur ? 'aria-current="page"' : ''}><span class="tab-ic">${x.ic}</span><span class="tab-l">${esc(x.t)}</span></button>`; }).join('')}
    <button class="side-add" type="button" data-a="add">${ICON.plusSm} Ajouter</button>
    <button class="tab side-set" type="button" data-a="settings"><span class="tab-ic">${ICON.gear}</span><span class="tab-l">Réglages</span></button>
  </nav>`;
}
// Bouton « Parler au coach » en haut (ordinateur)
function talkPill() {
  if (S.claudeSide) return `<button class="talk talk-back" type="button" data-a="claudeend"><span class="talk-ic">${ICON.mic2}</span><span class="talk-t"><strong>Claude est à droite</strong><small>rendre la place à Mon QG</small></span></button>`;
  return `<button class="talk" type="button" data-a="voice"><span class="talk-ic">${ICON.mic2}</span><span class="talk-t"><strong>Parler à Claude</strong><small>en vocal, projet QG</small></span></button>`;
}

function viewLogin() {
  return `<main class="login"><form id="login-form" autocomplete="on">
    <img class="logo" src="/icons/icon-192.png" alt="">
    <h1>Mon QG</h1>
    <p>Entre ton mot de passe pour ouvrir ton tableau de bord.</p>
    <label class="sr" for="pw">Mot de passe</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" placeholder="Mot de passe" required>
    <span class="err" id="login-err"></span>
    <button class="primary" type="submit">Entrer</button>
  </form></main>`;
}

/* =========================================================
   7. Feuilles : création, modification, projet, planification
   ========================================================= */
function formFromItem(it) {
  const day = itemDay(it);
  return {
    title: it.title, type: it.type || 'Tâche', domain: it.domain || '',
    day: day || '', time: itemTime(it), parent: it.parent || (projectOf(it) || {}).id || '', projState: it.projState || 'À lancer', duration: it.duration || null, case: it.case || null, frequence: it.frequence || 'Chaque jour', jours: [...(it.jours || [])]
  };
}
function defaultsForAdd(extra = {}) {
  const t = todayKey();
  const v = S.view;
  const base = { title: '', type: 'Tâche', domain: '', day: t, time: '', parent: '', projState: 'À lancer', duration: null, case: null, invite: '' };
  if (v === 'plustard') base.day = S.selDay || t;
  if (v === 'projets') Object.assign(base, { type: 'Projet', day: '' });
  if (v === 'projet' && byId(S.projId)) Object.assign(base, { parent: S.projId, domain: byId(S.projId).domain || '', day: '' });
  if (v === 'idees') Object.assign(base, { type: 'Idée', day: '' });
  if (v === 'atrier') Object.assign(base, { type: 'À trier', day: '' });
  if (extra.date) base.day = extra.date;
  if (extra.type) { base.type = extra.type; if (['Idée', 'Idée business', 'À trier', 'Objectif', 'Projet'].includes(extra.type)) base.day = ''; }
  return base;
}

function openSheet(sheet) {
  S.sheet = sheet;
  document.body.classList.add('has-sheet');
  renderSheet();
  setTimeout(() => {
    const f = document.querySelector('#sheet-root [data-autofocus]');
    if (f && (sheet.kind === 'add' || sheet.kind === 'write')) { f.focus(); if (f.setSelectionRange) f.setSelectionRange(f.value.length, f.value.length); }
  }, 60);
}
function closeSheet() {
  S.sheet = null;
  document.body.classList.remove('has-sheet');
  document.getElementById('sheet-root').innerHTML = '';
  bindDnd();
}

function formSheetHTML() {
  const sh = S.sheet;
  const f = sh.form;
  const it = sh.id ? byId(sh.id) : null;
  const t = todayKey();
  const pills = (list, key, cur) => list.map((v) => `<button class="pill" type="button" data-a="fset" data-k="${key}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(TYPE_LABEL[v] || v)}</button>`).join('');
  // rattachement : une tâche va dans un projet ou un objectif ; un projet ou une habitude dans un objectif
  const parentPool = S.items.filter((p) => (p.type === 'Objectif' || (p.type === 'Projet' && !['Projet', 'Habitude', 'Objectif'].includes(f.type))) && (active(p) || p.id === f.parent) && p.id !== (S.sheet && S.sheet.id))
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'Objectif' ? -1 : 1) || a.title.localeCompare(b.title, 'fr'));
  const projOptions = parentPool.map((p) => `<option value="${p.id}" ${p.id === f.parent ? 'selected' : ''}>${p.type === 'Objectif' ? '🎯 ' : ''}${esc(p.title)}</option>`).join('');
  const quick = [['Aujourd’hui', t], ['Demain', addDays(t, 1)], ['Sans date', '']];
  return `<div class="backdrop" data-a="close"></div>
  <form class="sheet" id="sheet-form" role="dialog" aria-modal="true" aria-label="${sh.kind === 'add' ? 'Nouvel élément' : 'Modifier'}" autocomplete="off">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>${sh.kind === 'add' ? 'Nouvel élément' : sh.agendaPick ? 'Quand a lieu ce rendez-vous ?' : 'Modifier'}</h2>
    <div class="field"><label for="f-title">Titre</label>
      <input class="title" id="f-title" type="text" data-f="title" value="${esc(f.title)}" placeholder="Qu’est-ce qui te passe par la tête ?" maxlength="500" required data-autofocus enterkeyhint="done"></div>
    <div class="field"><span>Type</span><div class="pills">${pills(ADD_TYPES, 'type', f.type)}</div></div>
    <div class="field"><span>Domaine</span><div class="dom-grid">
      ${DOMAINS.map((d) => `<button class="dom" type="button" style="--c:${domColor(d)}" data-a="fset" data-k="domain" data-v="${d}" aria-pressed="${f.domain === d}"><i></i>${d}</button>`).join('')}
    </div></div>
    <div class="field"><span>Quand</span>
      <div class="pills">${quick.map(([l, v]) => `<button class="pill" type="button" data-a="fset" data-k="day" data-v="${v}" aria-pressed="${f.day === v}">${l}</button>`).join('')}</div>
      <div class="row2">
        <input type="date" data-f="day" value="${esc(f.day)}" aria-label="Date">
        <input type="time" data-f="time" value="${esc(f.time)}" aria-label="Heure (facultatif)" ${f.day ? '' : 'disabled'}>
      </div>
    </div>
    ${f.type === 'Tâche' || f.type === 'Agenda' ? `<div class="field"><span>Durée</span><div class="pills">${[30, 60, 90, 120, 150, 180, 240].map((v) => `<button class="pill" type="button" data-a="fset" data-k="duration" data-v="${v}" aria-pressed="${f.duration === v}">${fmtDuration(v)}</button>`).join('')}<button class="pill" type="button" data-a="fset" data-k="duration" data-v="" aria-pressed="${!f.duration}">Aucune</button></div></div>` : ''}
    ${f.type === 'Agenda' && S.sheet && S.sheet.kind === 'add' ? `<div class="field"><label for="f-invite">Inviter (facultatif)</label><input id="f-invite" type="text" inputmode="email" autocomplete="email" data-f="invite" value="${esc(f.invite || '')}" placeholder="adresse e-mail, une virgule entre chaque"></div>` : ''}
    ${f.type === 'Tâche' ? `<div class="field"><span>Case du jour</span><div class="pills">${CASES.map((c) => `<button class="pill" type="button" data-a="fset" data-k="case" data-v="${c.n}" aria-pressed="${f.case === c.n}">${c.n} · ${esc(c.label)}</button>`).join('')}<button class="pill" type="button" data-a="fset" data-k="case" data-v="" aria-pressed="${!f.case}">Aucune</button></div></div>` : ''}
    ${f.type === 'Projet' ? `<div class="field"><span>État du projet</span><div class="pills">${pills(['À lancer', 'En cours', 'En attente'], 'projState', f.projState)}</div></div>` : ''}
    ${f.type === 'Habitude' ? `<div class="field"><span>Jours (aucun = tous les jours)</span><div class="pills">${JOURS.map((j) => `<button class="pill" type="button" data-a="fjour" data-v="${j}" aria-pressed="${(f.jours || []).includes(j)}">${j}</button>`).join('')}</div></div>` : ''}
    <div class="field"><label for="f-parent">${['Projet', 'Habitude', 'Objectif'].includes(f.type) ? 'Objectif' : 'Projet ou objectif'}</label><select id="f-parent" data-f="parent"><option value="">Aucun</option>${projOptions}</select></div>
    <button class="primary" type="submit">${sh.kind === 'add' ? 'Ajouter' : 'Enregistrer'}</button>
    ${it ? `<div class="secondary-row">
      <button class="link-btn" type="button" data-a="done" data-id="${it.id}" data-close="1">${it.archived ? 'Rouvrir' : it.type === 'Tâche' ? 'Terminer' : 'Archiver'}</button>
      <a class="link-btn" href="${esc(it.url)}" target="_blank" rel="noopener">Ouvrir dans Notion ${ICON.ext}</a>
    </div>` : ''}
  </form>`;
}

function msSheetHTML() {
  const it = byId(S.sheet.id);
  if (!it) return '';
  const d = itemDay(it);
  const t = itemTime(it);
  const e = itemEndTime(it);
  const when = [d ? cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })) : '', t ? t + (e ? ' – ' + e : '') : 'Journée'].filter(Boolean).join(' · ');
  return `<div class="backdrop" data-a="close"></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Rendez-vous Outlook">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>${esc(it.title)}</h2>
    <p class="note">${esc(when)}</p>
    <p class="note">Rendez-vous Outlook. Masquer le retire de Mon QG sur cet appareil ; il reste dans Outlook.</p>
    <button class="primary" type="button" data-a="done" data-id="${it.id}" data-close="1">${it.archived ? 'Réafficher' : 'Masquer de Mon QG'}</button>
  </div>`;
}

function planSheetHTML() {
  const it = byId(S.sheet.id);
  if (!it) return '';
  const t = todayKey();
  const opts = [['Aujourd’hui', t], ['Demain', addDays(t, 1)], ['Lundi prochain', addDays(weekStart(t), 7)], ['Dans 2 semaines', addDays(t, 14)]];
  return `<div class="backdrop" data-a="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Planifier">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>Planifier « ${esc(it.title)} »</h2>
    <div class="grid2">${opts.map(([l, v]) => `<button class="big" type="button" data-a="planto" data-id="${it.id}" data-day="${v}">${l}</button>`).join('')}</div>
    <div class="field"><label for="plan-date">Autre date</label><input id="plan-date" type="date" value="${t}"></div>
    <button class="primary" type="button" data-a="planpick" data-id="${it.id}">Valider cette date</button>
  </section>`;
}

/* ---------- Réglages : thème clair (par défaut) ou sombre ---------- */
const THEME_KEY = 'qg_theme';
const currentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
function applyTheme(t) {
  const theme = t === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0E1014' : '#F3F2EF');
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* rien */ }
}
function settingsSheetHTML() {
  const t = currentTheme();
  const at = S.syncedAt ? `aujourd’hui à ${pad(S.syncedAt.getHours())}:${pad(S.syncedAt.getMinutes())}` : 'pas encore';
  return `<div class="backdrop" data-a="close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Réglages">
    <span class="grip" aria-hidden="true"></span><button class="icon-btn sm sheet-x" type="button" data-a="close" aria-label="Fermer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2>Réglages</h2>
    <div class="field"><span>Apparence</span>
      <div class="pills" role="group" aria-label="Thème">
        <button class="pill" type="button" data-a="theme" data-v="light" aria-pressed="${t === 'light'}">Clair</button>
        <button class="pill" type="button" data-a="theme" data-v="dark" aria-pressed="${t === 'dark'}">Sombre</button>
      </div>
    </div>
    <div class="field"><span>Notion</span>
      <p class="note">Dernière mise à jour : ${at}.</p>
      <button class="link-btn" type="button" data-a="sync">${S.syncing ? ICON.sync.replace('<svg', '<svg class="spin"') : ICON.sync} Actualiser maintenant</button>
    </div>
    <div class="field"><span>Outlook</span>
      <p class="note">${S.outlook === 'ok' ? '✓ Connecté sur cet appareil' : S.outlook === 'error' ? 'Connecté, mais Outlook ne répond pas pour le moment' : 'Non connecté sur cet appareil'}.</p>
      <button class="link-btn" type="button" data-a="ms_login">${msOn() ? 'Reconnecter Outlook' : 'Connecter Outlook'}</button>
      ${msOn() ? '<button class="link-btn" type="button" data-a="ms_logout">Déconnecter</button>' : ''}
    </div>
    <div class="field"><span>Voix du coach</span>
      <div class="pills" role="group" aria-label="Voix">
        ${[['Orus', 'Orus (grave)'], ['Puck', 'Puck (enjouée)'], ['Fenrir', 'Fenrir (énergique)']].map(([v, l]) => `<button class="pill" type="button" data-a="vxnom" data-v="${v}" aria-pressed="${vxPref('qg_vx_nom', 'Orus') === v}">${l}</button>`).join('')}
      </div>
      <div class="pills" role="group" aria-label="Débit">
        <button class="pill" type="button" data-a="vxdebit" data-v="accelere" aria-pressed="${vxPref('qg_vx_debit', 'accelere') === 'accelere'}">Accélérée</button>
        <button class="pill" type="button" data-a="vxdebit" data-v="naturel" aria-pressed="${vxPref('qg_vx_debit', 'accelere') === 'naturel'}">Rapide naturelle</button>
      </div>
      <label class="vol-row" for="vx-vol"><span>Volume</span><input id="vx-vol" type="range" min="0" max="100" step="5" value="${vxPref('qg_vx_vol', '100')}"><b id="vx-vol-n">${vxPref('qg_vx_vol', '100')} %</b></label>
      <p class="note">Change, puis appuie sur le gros micro pour écouter. Le volume change aussi pendant que la voix parle.</p>
    </div>
    <button class="link-btn" type="button" data-a="logout">Se déconnecter</button>
  </section>`;
}
const vxPref = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };

function renderSheet() {
  const root = document.getElementById('sheet-root');
  if (!S.sheet) { root.innerHTML = ''; return; }
  const k = S.sheet.kind;
  keep(root, () => {
    root.innerHTML = k === 'plan' ? planSheetHTML() : k === 'slot' ? slotSheetHTML() : k === 'quick' ? quickSheetHTML() : k === 'settings' ? settingsSheetHTML() : k === 'ms' ? msSheetHTML() : k === 'write' ? writeSheetHTML() : formSheetHTML();
  });
  if (!root.innerHTML.trim()) closeSheet();
  bindDnd();
}

async function submitForm() {
  const sh = S.sheet;
  const f = sh.form;
  const title = (f.title || '').trim();
  if (!title) { toast('Donne un titre', { err: true }); return; }
  if (f.type === 'Agenda' && !f.day) { toast('Choisis une date pour le rendez-vous', { err: true }); return; }
  let date = null;
  if (f.day) {
    if (f.time) { const [h, mi] = f.time.split(':').map(Number); const d = parseKey(f.day); d.setHours(h, mi, 0, 0); date = { start: toLocalISO(d), end: null }; }
    else date = { start: f.day, end: null };
  }
  const invites = f.type === 'Agenda' ? String(f.invite || '').split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean) : [];
  const bad = invites.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (bad) { toast(`Adresse e-mail incorrecte : ${bad}`, { err: true }); return; }
  if (invites.length && !msOn()) { toast('Pour inviter, connecte d’abord Outlook dans Réglages', { err: true }); return; }
  const btn = document.querySelector('#sheet-form .primary');
  if (btn) btn.disabled = true;

  // Un rendez-vous ajouté ici va directement dans l'agenda Outlook (si Outlook est connecté).
  if (sh.kind === 'add' && f.type === 'Agenda' && date && msOn()) {
    const end = f.duration && isDateTime(date.start) ? toLocalISO(new Date(new Date(date.start).getTime() + f.duration * 60000)) : null;
    try {
      await api('/api/event', { method: 'POST', body: { title, start: date.start, end, invites } });
      closeSheet();
      toast(invites.length ? `Rendez-vous ajouté dans Outlook, invitation envoyée à ${invites.join(', ')}` : 'Rendez-vous ajouté dans Outlook');
      load(true);
      return;
    } catch (e) {
      if (e.message === 'login') return;
      if (invites.length) { toast('Outlook : ' + e.message + ' Invitation non envoyée.', { err: true }); if (btn) btn.disabled = false; return; }
      toast('Outlook : ' + e.message + ' Enregistré dans Notion à la place.', { err: true });
    }
  }

  if (sh.kind === 'add') {
    const input = { title, type: f.type, domain: f.domain || undefined, date: date || undefined };
    if (f.type === 'Projet') input.projState = f.projState;
    if (f.type === 'Habitude') { input.frequence = 'Chaque jour'; if ((f.jours || []).length) input.jours = f.jours; }
    if (f.parent) input.parent = f.parent;
    if (f.duration) input.duration = f.duration;
    if (f.type === 'Tâche' && f.case) input.case = f.case;
    try {
      await create(input);
      closeSheet();
      toast(f.type === 'À trier' ? 'Note rapide ajoutée' : 'Ajouté');
    } catch (e) {
      if (btn) btn.disabled = false;
      if (e.message !== 'login') toast('Pas enregistré : ' + e.message, { err: true });
    }
    return;
  }

  const it = byId(sh.id);
  const o = sh.orig;
  const patch = {};
  if (title !== o.title) patch.title = title;
  if (f.type !== o.type) patch.type = f.type;
  if (f.domain !== o.domain) patch.domain = f.domain || null;
  if (f.day !== o.day || f.time !== o.time) {
    // garde une éventuelle date de fin (période) si elle reste après le début
    if (date && it.date && it.date.end && f.day !== o.day && !f.time && !isDateTime(it.date.end)) {
      const end = addDays(it.date.end.slice(0, 10), daysBetween(o.day || f.day, f.day));
      date.end = end > date.start ? end : null;
    } else if (date && it.date && it.date.end && f.day === o.day) {
      date.end = it.date.end;
    }
    patch.date = date;
  }
  if (f.type === 'Projet' && f.projState !== o.projState) patch.projState = f.projState;
  if (f.parent !== o.parent) patch.parent = f.parent || null;
  if (f.type === 'Habitude' && (f.jours || []).join() !== (o.jours || []).join()) patch.jours = f.jours || [];
  if (f.duration !== o.duration) patch.duration = f.duration || null;
  if (f.case !== o.case) patch.case = f.case || null;
  if (!Object.keys(patch).length) { closeSheet(); return; }
  closeSheet();
  try { await update(it.id, patch); toast('Enregistré'); } catch { /* message déjà affiché */ }
}

/* =========================================================
   8. Affichage général
   ========================================================= */
// Garde ce qui est en cours de saisie quand l'écran se redessine.
function keep(root, fn) {
  const saved = {};
  let focusKey = null;
  root.querySelectorAll('[data-keep]').forEach((el) => {
    saved[el.dataset.keep] = el.value;
    if (document.activeElement === el) focusKey = el.dataset.keep;
  });
  fn();
  Object.entries(saved).forEach(([k, v]) => {
    const el = root.querySelector(`[data-keep="${k}"]`);
    if (el) { el.value = v; if (focusKey === k) el.focus(); }
  });
}

function render() {
  if (S.dragging || S.dropping) { S.renderLater = true; return; }
  const app = document.getElementById('app');
  if (S.needLogin) { app.innerHTML = viewLogin(); closeSheet(); return; }
  if (S.loading && !S.items.length) {
    app.innerHTML = `<div class="loading">${ICON.sync.replace('<svg', '<svg class="spin"')} Chargement de Notion…</div>`;
    return;
  }
  const v = { jour: viewJour, plus: viewPlus, taches: viewTaches, toutes: viewToutes, semaine: viewSemaine, plustard: viewPlusTard, relances: viewRelances, projets: viewProjets, projet: viewProjet, bilan: viewBilan, idees: viewIdees, atrier: viewATrier }[S.view] || viewJour;
  const weekScroll = document.getElementById('week');
  const keepScrollX = weekScroll && S.view === 'semaine' && !S.scrollWeek ? weekScroll.scrollLeft : null;
  const fresh = S.lastView !== S.view;
  S.lastView = S.view;
  app.classList.toggle('no-anim', !fresh);
  document.body.dataset.view = S.view;
  keep(app, () => { app.innerHTML = v() + tabbar(); });
  animateBar();
  if (S.view === 'semaine') setupWeek(keepScrollX);
  if (S.sheet && ['plan', 'settings'].includes(S.sheet.kind)) renderSheet();
  bindDnd();
}

// La barre « Ta journée » glisse de l'ancienne valeur à la nouvelle.
function animateBar() {
  const bar = document.querySelector('#app .pbar-lg > i');
  if (!bar) return;
  const pct = Number(bar.dataset.pct);
  const from = typeof S.barPct === 'number' ? S.barPct : pct;
  S.barPct = pct;
  if (from === pct) return;
  bar.style.transition = 'none';
  bar.style.width = from + '%';
  bar.getBoundingClientRect();
  bar.style.transition = '';
  requestAnimationFrame(() => { bar.style.width = pct + '%'; });
}

function setupWeek(scrollX) {
  const wk = document.getElementById('week');
  if (!wk) return;
  if (scrollX != null) wk.scrollLeft = scrollX;
  else if (S.scrollWeek) {
    const col = document.getElementById('col-' + todayKey());
    if (col && S.weekOffset === 0) wk.scrollLeft = col.offsetLeft - 20;
    else wk.scrollLeft = 0;
  }
  S.scrollWeek = false;
}

/* ---------- Glisser-déposer partout (dnd-kit) ----------
   Toute liste marquée data-sort="<liste>" se réordonne : au doigt, appui long de 200 ms pour attraper une carte
   (un geste plus rapide fait défiler la page) ; à la souris, dès 4 px de mouvement.
   Un aperçu de la carte suit le doigt ; les autres cartes s'écartent ; la liste visée s'éclaire.
   Au lâcher, le nouvel ordre (colonne Notion « Ordre ») et, si besoin, le changement de jour ou de section partent vers Notion.
   data-family : les listes d'une même famille échangent leurs cartes (ex. les 7 jours, les 2 sections d'idées).
   data-lock   : liste dont on peut sortir des cartes, mais où l'on ne dépose pas (ex. « En retard »).
   data-accept / data-dtype : restreindre ce qu'une liste accepte (ex. « À planifier » n'accepte que des tâches). */
const DND = { manager: null, feedback: null, overlay: null, entities: [], fromGroup: null, lit: [], pending: null };
if (location.hostname === 'localhost') window.__DND = DND; // aide aux tests locaux

const NO_DRAG = '.chk, .icon-mini, .btn-sm, .big, .link-btn, input, select, textarea, a, [data-nodrag]';

function dndManager() {
  if (DND.manager || !window.DndKit) return DND.manager;
  const K = window.DndKit;
  const C = K.PointerActivationConstraints;
  const titleOf = (src) => { const it = src && byId(src.data.id); return it ? it.title : 'la carte'; };
  const m = new K.DragDropManager({
    sensors: [K.PointerSensor.configure({
      activationConstraints(event) {
        if (event.pointerType === 'mouse') return [new C.Distance({ value: 4 })];
        return [new C.Delay({ value: 200, tolerance: 8 })];
      },
      // on n'attrape pas une carte par sa case à cocher ou ses petits boutons
      preventActivation(event) {
        return event.target instanceof Element && !!event.target.closest(NO_DRAG);
      }
    })],
    plugins: [
      K.Feedback,
      K.AutoScroller,
      K.Cursor,
      K.PreventSelection,
      K.Accessibility.configure({
        screenReaderInstructions: { draggable: 'Appui long puis glisser pour changer la place de la carte. Ou ouvrir la carte pour la modifier.' },
        announcements: {
          dragstart: (e) => `${titleOf(e.operation.source)} attrapée.`,
          dragover: () => undefined,
          dragend: (e) => (e.canceled ? 'Déplacement annulé.' : `${titleOf(e.operation.source)} déposée.`)
        }
      })
    ]
  });
  DND.feedback = m.plugins.find((pl) => pl instanceof K.Feedback) || null;
  const ov = document.createElement('div');
  ov.className = 'drag-overlay';
  ov.setAttribute('data-dnd-overlay', '');
  ov.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ov);
  DND.overlay = ov;
  m.monitor.addEventListener('beforedragstart', onDndBefore);
  m.monitor.addEventListener('dragstart', onDndStart);
  m.monitor.addEventListener('dragover', onDndOver);
  m.monitor.addEventListener('dragend', onDndEnd);
  DND.manager = m;
  return m;
}

function unbindDnd() {
  DND.entities.forEach((e) => e.destroy());
  DND.entities = [];
}

const listEl = (group) => [...document.querySelectorAll('[data-sort]')].find((el) => el.dataset.sort === group) || null;
const dropBox = (list) => (list && (list.closest('[data-drop]') || list)) || null;
const listIds = (list) => (list ? [...list.children].map((el) => el.dataset.id).filter(Boolean) : []);

function bindDnd() {
  if (S.dragging || S.dropping) return;
  unbindDnd();
  const m = dndManager();
  if (!m) return;
  const K = window.DndKit;
  document.querySelectorAll('#app [data-sort], #sheet-root [data-sort]').forEach((list) => {
    const group = list.dataset.sort;
    const family = list.dataset.family || group;
    const accept = (list.dataset.accept || family).split(',');
    const lock = list.dataset.lock === '1';
    const items = [...list.children].filter((el) => el.dataset.id && !isMs(byId(el.dataset.id))); // Outlook : non déplaçable
    items.forEach((el, index) => {
      el.classList.add('drag-item');
      const type = el.dataset.dtype || family;
      DND.entities.push(new K.Sortable({
        id: group + '|' + el.dataset.id, index, group, element: el, type, accept,
        data: { id: el.dataset.id, group, family },
        disabled: lock ? { droppable: true } : false,
        transition: { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }
      }, m));
    });
    if (!lock) {
      // la liste entière accepte aussi un dépôt (liste vide, ou sous la dernière carte)
      DND.entities.push(new K.Droppable({
        id: 'list:' + group, element: dropBox(list), accept, collisionPriority: 1,
        data: { group, family, kind: 'list' }, collisionDetector: K.pointerIntersection
      }, m));
    }
  });
  // Ma journée : un temps libre accepte une carte des 4 cases → la tâche est calée à cette heure
  document.querySelectorAll('#app [data-drop-slot]').forEach((el) => {
    DND.entities.push(new K.Droppable({
      id: 'slot:' + el.dataset.dropSlot, element: el, accept: ['cases', 'tl'], collisionPriority: 4,
      data: { group: 'slot:' + el.dataset.dropSlot, family: 'cases', kind: 'slot', m: Number(el.dataset.dropSlot) }, collisionDetector: K.pointerIntersection
    }, m));
  });
  // Semaine : les pastilles des jours acceptent aussi une carte (pour un jour hors de l'écran)
  document.querySelectorAll('#app .strip button[data-day]').forEach((el) => {
    DND.entities.push(new K.Droppable({
      id: 'pill:' + el.dataset.day, element: el, accept: ['week'], collisionPriority: 3,
      data: { group: 'day:' + el.dataset.day, family: 'week', kind: 'pill' }, collisionDetector: K.pointerIntersection
    }, m));
  });
}

function onDndBefore(e) {
  const el = e.operation.source && e.operation.source.element;
  if (!el || !DND.overlay) return;
  const card = el.cloneNode(true);
  ['data-a', 'data-id', 'tabindex', 'id', 'role', 'aria-label', 'aria-describedby', 'aria-roledescription', 'aria-pressed', 'aria-disabled', 'aria-expanded']
    .forEach((a) => card.removeAttribute(a));
  card.classList.remove('just-dropped', 'is-source');
  card.classList.add('lifted');
  DND.overlay.replaceChildren(card);
  if (DND.feedback) {
    DND.feedback.overlay = DND.overlay;
    DND.feedback.dropAnimation = { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' };
  }
}

function onDndStart(e) {
  const src = e.operation.source;
  S.dragging = true;
  DND.fromGroup = src && src.sortable ? src.sortable.initialGroup : null;
  document.body.classList.add('dragging');
  if (src && src.element) src.element.classList.add('is-source');
  if (navigator.vibrate) navigator.vibrate(12);
}

function lightUp(group) {
  DND.lit.forEach((el) => el.classList.remove('drop-target'));
  DND.lit = [];
  if (!group || group === DND.fromGroup) return;
  const box = dropBox(listEl(group));
  const pill = group.startsWith('day:') ? document.querySelector(`#app .strip button[data-day="${group.slice(4)}"]`)
    : group.startsWith('slot:') ? document.querySelector(`#app [data-drop-slot="${group.slice(5)}"]`) : null;
  [box, pill].forEach((el) => { if (el) { el.classList.add('drop-target'); DND.lit.push(el); } });
}

function onDndOver(e) {
  const K = window.DndKit;
  const src = e.operation.source;
  const tgt = e.operation.target;
  let group = null;
  if (tgt && K.isSortable(tgt)) group = tgt.sortable.group;
  else if (tgt) group = tgt.data.group;
  // Au-dessus d'une liste (vide ou sous sa dernière carte) d'une autre liste : la carte y prend place tout de suite.
  if (tgt && !K.isSortable(tgt) && tgt.data.kind === 'list' && src && K.isSortable(src) && src.sortable.group !== tgt.data.group) {
    const list = listEl(tgt.data.group);
    if (list && src.element) {
      const oldGroup = src.sortable.group;
      const oldIndex = src.sortable.index;
      const sorts = DND.entities.filter((x) => x instanceof K.Sortable);
      sorts.filter((x) => x.group === oldGroup && x.index > oldIndex).forEach((x) => { x.index -= 1; });
      const count = sorts.filter((x) => x.group === tgt.data.group && x !== src.sortable).length;
      list.appendChild(src.element);
      src.sortable.group = tgt.data.group;
      src.sortable.index = count;
    }
  }
  lightUp(group);
  if (DND.overlay) DND.overlay.classList.toggle('over-pill', !!(tgt && tgt.data && tgt.data.kind === 'pill'));
}

function onDndEnd(e) {
  const K = window.DndKit;
  const src = e.operation.source;
  const tgt = e.operation.target;
  lightUp(null);
  if (DND.overlay) DND.overlay.classList.remove('over-pill');
  document.body.classList.remove('dragging');
  S.dragging = false;
  S.justDragged = Date.now();
  DND.pending = null;

  if (!e.canceled && src && K.isSortable(src) && src.element) {
    const id = src.data.id;
    const fromG = src.sortable.initialGroup;
    let toG = src.sortable.group;
    const moved = toG !== fromG || src.sortable.index !== src.sortable.initialIndex;
    if (tgt && tgt.data && tgt.data.kind === 'slot') {
      // déposée sur un temps libre de « Ma journée » : la carte revient à sa place, la tâche est calée à cette heure
      src.element.classList.remove('is-source');
      DND.pending = { id, slot: tgt.data.m };
    } else if (tgt && tgt.data && tgt.data.kind === 'pill' && tgt.data.group !== fromG) {
      // déposée sur une pastille de jour : la carte va à la fin de ce jour
      toG = tgt.data.group;
      const list = listEl(toG);
      const box = list && list.getBoundingClientRect();
      const visible = box && box.right > 0 && box.left < window.innerWidth;
      if (list) list.appendChild(src.element);
      if (DND.feedback && !visible) DND.feedback.dropAnimation = null;
      DND.pending = { id, fromG, toG, ids: listIds(list).concat(list ? [] : [id]) };
    } else if (moved) {
      DND.pending = { id, fromG, toG, ids: listIds(listEl(toG)) };
    } else {
      src.element.classList.remove('is-source');
    }
  } else if (src && src.element) {
    src.element.classList.remove('is-source');
  }
  S.dropping = true;
  setTimeout(finishDrop, 260); // laisse l'aperçu glisser jusqu'à sa place
}

// Ce que change un dépôt : jour, section, et toujours l'ordre de la liste d'arrivée.
function dropChanges(p) {
  const it = byId(p.id);
  if (!it) return { changes: [], text: '' };
  const map = new Map();
  const add = (id, patch) => map.set(id, { ...(map.get(id) || {}), ...patch });
  let text = 'Ordre enregistré';
  if (p.fromG !== p.toG) {
    const [kind, val] = p.toG.split(':');
    if (kind === 'day') {
      add(it.id, { date: it.date ? shiftDate(it.date, val) : { start: val, end: null } });
      text = 'Déplacé au ' + fmt(val, { weekday: 'long', day: 'numeric' });
    } else if (p.toG === 'today') {
      add(it.id, { date: it.date ? shiftDate(it.date, todayKey()) : { start: todayKey(), end: null } });
      text = 'Remis à aujourd’hui';
    } else if (p.toG === 'todo') {
      add(it.id, { date: null });
      text = 'Rangé dans « À planifier »';
    } else if (kind === 'case') {
      const n = Number(val) || null;
      add(it.id, { case: n });
      text = n ? 'Rangée en case ' + n + ' · ' + CASES[n - 1].label : 'Retirée des cases';
    } else if (kind === 'ideas') {
      if (!isIdea(it)) add(it.id, { type: 'Idée' });
      text = 'Rangée dans ta boîte à idées';
    }
  }
  orderPatches(p.ids, p.id).forEach((o) => add(o.id, { order: o.order }));
  return { changes: [...map].map(([id, patch]) => ({ id, patch })), text };
}

function finishDrop() {
  S.dropping = false;
  const p = DND.pending;
  DND.pending = null;
  if (DND.overlay) DND.overlay.replaceChildren();
  if (p && p.toG === 'tl' && p.fromG === 'tl') {
    const ch = tlReflow(p.ids, p.id);
    if (ch.length) updateMany(ch, ch.length > 1 ? `Déplacé · ${ch.length - 1} tâche${ch.length > 2 ? 's' : ''} décalée${ch.length > 2 ? 's' : ''}` : 'Déplacé'); else render();
  } else if (p && p.slot != null) {
    const it = byId(p.id);
    if (it) update(p.id, slotPatch(it, p.slot)).then(() => toast('Calé à ' + hhmm(p.slot))).catch(() => {});
    else render();
  } else if (p) {
    S.justDropped = p.id;
    const { changes, text } = dropChanges(p);
    updateMany(changes, text);
    setTimeout(() => { S.justDropped = null; }, 700);
  } else if (S.renderLater) render();
  S.renderLater = false;
}

/* =========================================================
   9. Actions (clics)
   ========================================================= */
function setView(v) {
  if (!VIEWS.includes(v)) return;
  if (v !== S.view && v === 'projet') S.prevView = S.view;
  S.view = v;
  try { localStorage.setItem('qg_view', v); } catch { /* rien */ }
  if (v === 'semaine') S.scrollWeek = true;
  closeSheet();
  render();
  window.scrollTo(0, 0);
}
function openProject(id) {
  if (!byId(id)) return;
  S.projId = id;
  try { localStorage.setItem('qg_proj', id); } catch { /* rien */ }
  setView('projet');
}

async function toggleDone(id, el) {
  const it = byId(id);
  if (!it) return;
  const now = !it.archived;
  if (now) {
    S.sessionDone.add(id);
    if (it.type === 'Tâche' && el) {
      const r = el.getBoundingClientRect();
      celebrate(r.left + r.width / 2, r.top + r.height / 2);
    }
  }
  try {
    // une tâche cochée garde le jour où elle a été faite : seul ce qui est vraiment fait compte dans l'avancement du jour
    await update(id, it.type === 'Tâche' ? { archived: now, faitLe: now ? todayKey() : null } : { archived: now });
    if (now) toast(isMs(it) ? 'Masqué de Mon QG' : it.type === 'Tâche' ? 'Terminé' : 'Archivé', { undo: () => update(id, { archived: false }).catch(() => {}) });
    if (now) setTimeout(() => { S.sessionDone.delete(id); render(); }, 1400);
  } catch { /* déjà signalé */ }
}

async function sortItem(id, to) {
  const it = byId(id);
  if (!it) return;
  if (to === 'Agenda') {
    const f = formFromItem(it);
    f.type = 'Agenda';
    if (!f.day) f.day = todayKey();
    if (!f.time) f.time = '09:00';
    openSheet({ kind: 'edit', id, form: f, orig: formFromItem(it), agendaPick: true });
    return;
  }
  const patch = { type: to };
  if (to === 'Projet') patch.projState = it.projState || 'À lancer';
  if (to === 'Habitude') patch.frequence = it.frequence || 'Chaque jour';
  try {
    await update(id, patch);
    const where = to === 'Tâche' ? (it.date ? 'tâche' : 'tâche (Plus tard › À planifier)') : to === 'Projet' ? 'projet' : to === 'Habitude' ? 'habitude' : 'idée';
    toast('Rangé en ' + where, { undo: () => update(id, { type: 'À trier' }).catch(() => {}) });
  } catch { /* déjà signalé */ }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  if (Date.now() - S.justDragged < 450) return; // pas de clic juste après un glisser-déposer
  const a = el.dataset.a;
  const id = el.dataset.id;
  switch (a) {
    case 'tab': if (el.dataset.v === 'plus') S.plusSub = null; setView(el.dataset.v); break;
    case 'voice': openVoice(); break;
    case 'claudeend': if (S.claudeEnd) S.claudeEnd(); break;
    case 'vxnom': try { localStorage.setItem('qg_vx_nom', el.dataset.v); } catch { /* rien */ } renderSheet(); toast('Voix : ' + el.dataset.v); break;
    case 'vxdebit': try { localStorage.setItem('qg_vx_debit', el.dataset.v); } catch { /* rien */ } renderSheet(); toast(el.dataset.v === 'naturel' ? 'Débit : rapide naturel' : 'Débit : accéléré'); break;
    case 'bilanvoix': openVoice(null, 'Je veux faire mon bilan du soir.'); break;
    case 'claudeproj': {
      // projet Claude dédié s'il est noté dans la fiche Notion de l'accueil (« projets »), sinon le projet QG
      const p = byId(id);
      const links = H().projets && typeof H().projets === 'object' ? H().projets : {};
      closeSheet();
      openVoice(p ? links[p.title] : null);
      break;
    }
    case 'write': stopReading(); openWrite(''); break;
    case 'readbrief': readBrief(); break;
    case 'allact': S.allActivity = !S.allActivity; render(); break;
    case 'allrout': S.allRoutines = !S.allRoutines; render(); break;
    case 'relaction': {
      // la relance disparaît tout de suite ; Notion suit ; « Annuler » remet les valeurs d'avant
      const act = el.dataset.act;
      const r = H().relances || {};
      const row = (Array.isArray(r.dues) ? r.dues : []).find((x) => x && x.id === id);
      if (!row) break;
      const avant = { statut: row.statut || 'En attente', envoye_le: row.envoye_le, prochaine_relance: row.prochaine_relance, nombre_relances: row.nombre_relances || 0 };
      const call = (action) => api('/api/relance?id=' + encodeURIComponent(id), { method: 'PATCH', body: action === 'retour' ? { action, avant } : { action } });
      const pushed = act === 'relance' ? 1 : 0;
      (S.relDone || (S.relDone = new Set())).add(id);
      S.relPushed = (S.relPushed || 0) + pushed;
      render();
      const back = () => { S.relDone.delete(id); S.relPushed = Math.max(0, (S.relPushed || 0) - pushed); render(); };
      call(act).then(() => toast(act === 'relance' ? 'Noté : prochaine relance dans 7 jours' : 'C’est réglé', {
        undo: () => { back(); return call('retour'); }
      })).catch((e) => {
        back();
        if (e.message !== 'login') toast('Pas enregistré : ' + e.message, { err: true });
      });
      break;
    }
    case 'maildone': {
      // le mail disparaît tout de suite ; Notion suit (Statut « Traité ») ; « Annuler » le remet
      const setStatut = (statut) => api('/api/journal?id=' + encodeURIComponent(id), { method: 'PATCH', body: { statut } });
      (S.mailsDone || (S.mailsDone = new Set())).add(id);
      render();
      setStatut('Traité').then(() => toast('Mail traité', {
        undo: () => { S.mailsDone.delete(id); render(); return setStatut('À valider'); }
      })).catch((e) => {
        S.mailsDone.delete(id);
        render();
        if (e.message !== 'login') toast('Pas enregistré : ' + e.message, { err: true });
      });
      break;
    }
    case 'hideroutine': {
      // cachée tout de suite ; Notion suit (Statut « Masquée », PC et iPhone) ; « Annuler » la remet
      const name = el.dataset.name;
      const back = el.dataset.ok === '0' ? 'Raté' : 'OK';
      const hidden = S.routinesHidden || (S.routinesHidden = new Set());
      hidden.add(name);
      render();
      if (!id) { toast('Retirée de cet écran.'); break; }
      const setStatut = (statut) => api('/api/journal?id=' + encodeURIComponent(id), { method: 'PATCH', body: { statut } });
      setStatut('Masquée').then(() => toast('Retirée. Elle reviendra à son prochain passage.', {
        undo: () => { hidden.delete(name); if (H().routines && H().routines[name]) H().routines[name].masquee = false; render(); return setStatut(back); }
      })).catch((e) => {
        hidden.delete(name);
        render();
        if (e.message !== 'login') toast('Pas enregistré : ' + e.message, { err: true });
      });
      break;
    }
    case 'sync': load(); break;
    case 'settings': openSheet({ kind: 'settings' }); break;
    case 'theme': applyTheme(el.dataset.v); renderSheet(); break;
    case 'logout': {
      closeSheet();
      fetch('/api/login', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
      try { localStorage.removeItem(CACHE_KEY); } catch { /* rien */ }
      S.items = [];
      S.needLogin = true;
      render();
      break;
    }
    case 'ms_login': {
      fetch('/api/auth/login').then(r => r.json()).then(d => {
        if (d.authUrl) window.location.href = d.authUrl;
        else toast('Outlook : ' + (d.error || 'configuration manquante'), { err: true });
      }).catch(() => toast('Erreur connexion Outlook', { err: true }));
      break;
    }
    case 'ms_logout': {
      api('/api/auth/login', { method: 'DELETE' }).then(() => {
        S.outlook = 'off';
        S.items = S.items.filter((i) => !isMs(i));
        renderSheet();
        render();
        toast('Outlook déconnecté sur cet appareil');
      }).catch((e) => { if (e.message !== 'login') toast('Pas déconnecté : ' + e.message, { err: true }); });
      break;
    }
    case 'quickadd': openSheet({ kind: 'quick' }); break;
    case 'add': openSheet({ kind: 'add', form: defaultsForAdd({ date: el.dataset.date, type: el.dataset.type }) }); break;
    case 'edit': {
      if (Date.now() - S.justDragged < 450) return;
      const it = byId(id);
      if (it && isMs(it)) openSheet({ kind: 'ms', id });
      else if (it) openSheet({ kind: 'edit', id, form: formFromItem(it), orig: formFromItem(it) });
      break;
    }
    case 'close': closeSheet(); break;
    case 'done': {
      const close = el.dataset.close;
      if (close) closeSheet();
      toggleDone(id, close ? null : el);
      break;
    }
    case 'totoday': {
      const it = byId(id);
      if (it && it.date) update(id, { date: shiftDate(it.date, todayKey()) }).then(() => toast('Remis à aujourd’hui')).catch(() => {});
      break;
    }
    case 'week': {
      const n = Number(el.dataset.n);
      S.weekOffset = n === 0 ? 0 : S.weekOffset + n;
      S.scrollWeek = true;
      render();
      break;
    }
    case 'gocol': {
      const col = document.getElementById('col-' + el.dataset.day);
      const wk = document.getElementById('week');
      if (col && wk) wk.scrollTo({ left: col.offsetLeft - 20, behavior: 'smooth' });
      break;
    }
    case 'month': S.monthOffset += Number(el.dataset.n); S.selDay = null; render(); break;
    case 'selday': S.selDay = el.dataset.day; render(); break;
    case 'plan': openSheet({ kind: 'plan', id }); break;
    case 'slot': openSheet({ kind: 'slot', m: Number(el.dataset.m), end: Number(el.dataset.end) }); break;
    case 'slotto': { const it = byId(id); closeSheet(); if (it) update(id, slotPatch(it, Number(el.dataset.m))).then(() => toast('Calé à ' + hhmm(Number(el.dataset.m)))).catch(() => {}); break; }
    case 'unslot': update(id, { date: { start: tlDay(), end: null } }).then(() => toast('Retiré de l’horaire')).catch(() => {}); break;
    case 'fillday': fillDay(); break;
    case 'habit': { const h = byId(id); if (!h) break; const on = habitDone(h); update(id, { faitLe: on ? null : todayKey() }).then(() => { if (!on) toast('Habitude faite, bravo !'); }).catch(() => {}); break; }
    case 'tlstyle': try { localStorage.setItem('qg_tlstyle', el.dataset.n); } catch { /* rien */ } render(); break;
    case 'planto': closeSheet(); update(id, { date: { start: el.dataset.day, end: null } }).then(() => toast('Planifié le ' + fmtShort(el.dataset.day))).catch(() => {}); break;
    case 'planpick': {
      const v = (document.getElementById('plan-date') || {}).value;
      if (!v) return;
      closeSheet();
      update(id, { date: { start: v, end: null } }).then(() => toast('Planifié le ' + fmtShort(v))).catch(() => {});
      break;
    }
    case 'pfilter': S.projFilter = el.dataset.v; render(); break;
    case 'proj': openProject(id); break;
    case 'objtog': { const o = S.openObjs || (S.openObjs = new Set()); if (o.has(id)) o.delete(id); else o.add(id); render(); break; }
    case 'ideagrp': { const o = S.openIdeaDoms || (S.openIdeaDoms = new Set()); const k = el.dataset.k; if (o.has(k)) o.delete(k); else o.add(k); render(); break; }
    case 'back': setView(S.prevView && S.prevView !== 'projet' ? S.prevView : 'projets'); break;
    case 'plussub': S.plusSub = el.dataset.v || null; render(); window.scrollTo(0, 0); break;
    case 'sidesub': S.plusSub = el.dataset.v; if (S.view === 'plus') { render(); window.scrollTo(0, 0); } else setView('plus'); break;
    case 'goto': {
      if (el.dataset.target === 'rel-title') { setView('relances'); break; }
      if (el.dataset.target === 'mails-title') { S.plusSub = 'mails'; setView('plus'); break; }
      if (!document.getElementById(el.dataset.target) && S.view !== 'plus') setView('plus');
      const t = document.getElementById(el.dataset.target);
      if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }
      break;
    }
    case 'pstate': update(id, { projState: el.dataset.v }).then(() => toast('Projet : ' + el.dataset.v)).catch(() => {}); break;
    case 'openidea': S.openIdea = S.openIdea === id ? null : id; render(); break;
    case 'totask': {
      const it = byId(id);
      if (!it) return;
      const prev = it.type;
      S.openIdea = null;
      update(id, { type: 'Tâche' }).then(() => toast(it.date ? 'Devenue une tâche' : 'Devenue une tâche (Plus tard › À planifier)', { undo: () => update(id, { type: prev }).catch(() => {}) })).catch(() => {});
      break;
    }
    case 'toproj': {
      const it = byId(id);
      if (!it) return;
      const prev = it.type;
      S.openIdea = null;
      update(id, { type: 'Projet', projState: 'À lancer' }).then(() => toast('Devenue un projet', { undo: () => update(id, { type: prev }).catch(() => {}) })).catch(() => {});
      break;
    }
    case 'archive': { const it = byId(id); update(id, { archived: true }).then(() => toast('Archivé', { undo: () => update(id, { archived: false }).catch(() => {}) })).catch(() => {}); if (it) S.openIdea = null; break; }
    case 'opentri': S.openTri = id; render(); break;
    case 'sort': sortItem(id, el.dataset.to); break;
    case 'undo': {
      const fn = S.undo;
      document.getElementById('toast-root').innerHTML = '';
      S.undo = null;
      if (fn) Promise.resolve(fn()).catch((e) => { if (e && e.message !== 'login') toast('Annulation pas enregistrée : ' + e.message, { err: true }); });
      break;
    }
    case 'fjour': {
      const f = S.sheet && S.sheet.form;
      if (!f) return;
      const v = el.dataset.v;
      f.jours = (f.jours || []).includes(v) ? f.jours.filter((x) => x !== v) : JOURS.filter((x) => x === v || (f.jours || []).includes(x));
      renderSheet();
      break;
    }
    case 'habday': {
      const h = byId(id);
      if (!h) break;
      const cur = h.jours && h.jours.length ? h.jours : JOURS;
      const v = el.dataset.d;
      let next = cur.includes(v) ? cur.filter((x) => x !== v) : JOURS.filter((x) => x === v || cur.includes(x));
      if (!next.length) { toast('Garde au moins un jour', { err: true }); break; }
      if (next.length === 7) next = [];
      update(id, { jours: next }).catch(() => {});
      break;
    }
    case 'fset': {
      const f = S.sheet && S.sheet.form;
      if (!f) return;
      const k = el.dataset.k;
      const v = el.dataset.v;
      if (k === 'duration' || k === 'case') {
        f[k] = v ? Number(v) : null;
      } else {
        f[k] = k === 'domain' && f.domain === v ? '' : v;
      }
      if (k === 'day' && !v) f.time = '';
      if (k === 'type' && v === 'Agenda' && !f.day) f.day = todayKey(); // un rendez-vous a toujours une date
      const title = document.getElementById('f-title');
      if (title) f.title = title.value;
      renderSheet();
      break;
    }
    default: break;
  }
});

// Ouvrir une carte de la semaine au clavier
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('wcard')) {
    e.preventDefault();
    e.target.click();
  }
  if (e.key === 'Escape' && S.sheet) closeSheet();
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'vx-vol') {
    const v = e.target.value;
    try { localStorage.setItem('qg_vx_vol', v); } catch { /* rien */ }
    const n = document.getElementById('vx-vol-n'); if (n) n.textContent = v + ' %';
    if (window.qgVxVolume) window.qgVxVolume(Number(v));
    return;
  }
  const k = e.target.dataset && e.target.dataset.f;
  if (!k || !S.sheet || !S.sheet.form) return;
  S.sheet.form[k] = e.target.value;
  if (k === 'day') {
    const time = document.querySelector('#sheet-root input[data-f="time"]');
    if (time) time.disabled = !e.target.value;
    document.querySelectorAll('#sheet-root [data-k="day"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === e.target.value)));
  }
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset && e.target.dataset.f;
  if (k && S.sheet && S.sheet.form) S.sheet.form[k] = e.target.value;
});

document.addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();
  if (form.id === 'login-form') {
    const pw = form.querySelector('#pw').value;
    const err = form.querySelector('#login-err');
    const btn = form.querySelector('button');
    btn.disabled = true;
    err.textContent = '';
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }), credentials: 'same-origin' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Erreur');
      S.needLogin = false;
      S.loading = true;
      render();
      load();
    } catch (er) {
      err.textContent = er.message;
      btn.disabled = false;
    }
    return;
  }
  if (form.id === 'inbox-form') {
    const input = form.querySelector('input');
    const title = input.value.trim();
    if (!title) return;
    input.value = '';
    try { await create({ title, type: 'À trier' }); toast('Note rapide ajoutée'); } catch (er) { input.value = title; if (er.message !== 'login') toast('Pas enregistré : ' + er.message, { err: true }); }
    return;
  }
  if (form.id === 'proj-add-form') {
    const input = form.querySelector('input');
    const title = input.value.trim();
    if (!title) return;
    const p = byId(form.dataset.id);
    input.value = '';
    try { await create({ title, type: 'Tâche', parent: p.id, domain: p.domain || undefined }); toast('Tâche ajoutée au projet'); } catch (er) { input.value = title; if (er.message !== 'login') toast('Pas enregistré : ' + er.message, { err: true }); }
    return;
  }
  if (form.id === 'write-form') {
    const text = form.querySelector('textarea').value;
    if (!text.trim()) { toast('Dis ou écris d’abord ta demande', { err: true }); return; }
    sendToClaude(text);
    closeSheet();
    return;
  }
  if (form.id === 'sheet-form') submitForm();
});

/* =========================================================
   10. Démarrage
   ========================================================= */
// Retour de la connexion Outlook (les codes d'accès restent sur le serveur, jamais dans l'adresse)
const urlParams = new URLSearchParams(window.location.search);
try { localStorage.removeItem('ms_token'); localStorage.removeItem('ms_refresh'); } catch { /* anciens codes : plus utilisés */ }
if (urlParams.get('outlook') === 'ok') toast('✓ Outlook connecté sur cet appareil');
const msError = urlParams.get('outlook_error');
if (msError) toast('Connexion Outlook ratée (' + msError + '). Réessaie dans Réglages.', { err: true });
if (urlParams.has('outlook') || msError || urlParams.has('ms_token') || urlParams.has('error')) window.history.replaceState({}, document.title, window.location.pathname);

try { applyTheme(localStorage.getItem(THEME_KEY) || 'light'); } catch { applyTheme('light'); }
render();
load(true);
// Se met à jour quand on revient sur l'appli, et toutes les 2 minutes.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (!S.syncedAt || Date.now() - S.syncedAt > 20000)) load(true);
});
setInterval(() => {
  if (document.visibilityState === 'visible' && !S.sheet && !S.dragging) load(true);
}, 120000);
// Le jour change à minuit : on redessine.
// À 21 h, les tâches faites s'effacent de « Ta journée » : on redessine aussi.
let lastDay = todayKey();
let lastEvening = isEvening();
let lastPass = nextPassage();
setInterval(() => {
  if (todayKey() !== lastDay || isEvening() !== lastEvening || nextPassage() !== lastPass) {
    lastDay = todayKey(); lastEvening = isEvening(); lastPass = nextPassage();
    render();
  }
}, 60000);

// Mise à jour automatique : quand une nouvelle version est en ligne, l'appli la prend toute seule
// (en revenant sur l'appli, ou toutes les 30 min), sans avoir à la fermer.
// Rechargement une seule fois, jamais pendant une saisie, un glisser-déposer ou une feuille ouverte.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  let waitingReload = false;
  const busy = () => !!(S.sheet || S.dragging || S.dropping || S.pending
    || (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)));
  const doReload = () => {
    if (reloading) return;
    if (busy()) { waitingReload = true; return; }
    reloading = true;
    try { sessionStorage.setItem('qg_reloaded', String(Date.now())); } catch { /* rien */ }
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // première installation : rien à recharger
    let last = 0;
    try { last = Number(sessionStorage.getItem('qg_reloaded')) || 0; } catch { /* rien */ }
    if (Date.now() - last < 5000) return; // garde-fou contre une boucle
    doReload();
  });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const check = () => { reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (waitingReload) doReload(); else check();
    });
    window.addEventListener('focus', check);
    setInterval(() => {
      if (waitingReload) doReload(); else if (document.visibilityState === 'visible') check();
    }, 30 * 60000);
  }).catch(() => {});
}
