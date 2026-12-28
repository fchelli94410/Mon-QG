// Outils partagés du serveur « Mon QG ».
// Règle d'or : on LIT, on CRÉE et on MODIFIE des fiches Notion. On ne SUPPRIME jamais rien.

import crypto from 'node:crypto';
import { COOKIE_ECRAN, sessionEcran, lecturePermise } from './_session_ecran.js';

const NOTION_VERSION = '2026-03-11';
const DEFAULT_DATA_SOURCE = '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f'; // base « Planning par date »
export const DEFAULT_JOURNAL = 'ba478c2b-63da-4a70-a112-1507bc910e8a'; // tableau « Journal Mon QG » (écran d'accueil)

// Noms exacts des colonnes Notion (ne pas renommer dans Notion, ou les changer ici).
export const P = {
  title: 'Élément',
  type: 'Type',
  domain: 'Domaine',
  date: 'Date',
  archived: 'Archivé',
  projState: 'État projet',
  parent: 'Projet parent',
  linked: 'Éléments liés',
  order: 'Ordre', // position dans les listes de l'appli (nombre)
  duration: 'Durée (min)', // durée estimée en minutes
  case: 'Case', // case du jour (1 à 4) dans le bloc « Ta journée »
  faitLe: 'Fait le', // habitudes : dernier jour où elle a été faite
  frequence: 'Fréquence', // habitudes : Chaque jour / Chaque semaine
  jours: 'Jours', // habitudes : jours prévus (Lun … Dim), vide = tous les jours
  reporte: 'Reporté au', // « Plus tard » : la fiche revient à cette date (tri des tâches sans date)
  detail: 'Détail', // 05/11 : de quoi parle la tâche, en une phrase (affiché sur la carte)
  noublie: 'N’oublie pas' // 05/11 : un seul rappel utile donné par Franck (ex. « les photos d'identité »), affiché sous la carte
};

export const TYPES = ['Tâche', 'À trier', 'Agenda', 'Projet', 'Idée business', 'Idée', 'Objectif', 'Habitude'];
export const FREQUENCES = ['Chaque jour', 'Chaque semaine'];
export const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
export const DOMAINS = ['Personnel', 'Immobilier', 'Professionnel', 'Formation'];
export const PROJ_STATES = ['À lancer', 'En cours', 'En attente'];
// Cases du jour : le chiffre en tête sert de numéro (1 à 4).
export const CASES = ['1 Tout de suite', '2 Important pas pressé', '3 Vite fait', '4 Peut attendre'];

export function config() {
  return {
    token: process.env.NOTION_TOKEN || '',
    dataSource: (process.env.NOTION_DATA_SOURCE_ID || DEFAULT_DATA_SOURCE).trim(),
    password: process.env.APP_PASSWORD || ''
  };
}

// ---------- Accès protégé par mot de passe ----------
const COOKIE = 'qg_session';

function sessionValue(password) {
  return crypto.createHmac('sha256', password).update('mon-qg-session-v1').digest('hex');
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

/** valeur telle quelle, sans décodage : un cookie abîmé ne lève pas d'exception */
const cookieBrut = (/** @type {any} */ req, /** @type {string} */ nom) => { const m = String(req.headers.cookie || '').split(';').map((/** @type {string} */ x) => x.trim()).find((/** @type {string} */ x) => x.startsWith(nom + '=')); return m ? m.slice(nom.length + 1) : ''; };

export function isLoggedIn(req) {
  const { password } = config();
  if (!password) return false;
  const got = Buffer.from(readCookie(req, COOKIE));
  const want = Buffer.from(sessionValue(password));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// 04/12 (accord de Franck) : session « lecture seule » du robot de test d'écran. Secret ROBOT_LECTURE sur Vercel (jamais affiché) ;
// elle ne donne que les lectures (GET) : toute écriture est refusée (403), même avec un cookie valide.
const COOKIE_LECTURE = 'qg_lecture';
// clés, coffre des accès, robots et tâches qui écrivent même en GET : jamais pour la session lecture seule
const OPS_INTERDITES_LECTURE = new Set(['siri-cle', 'lmnp-coffre', 'lmnp-identifiants', 'sites', 'lmnp-collecte', 'lmnp-robot-bilan', 'garde', 'maint', 'tri', 'entretien', 'regrouper', 'drapeaux', 'secours-mails', 'secours-brief', 'coeur-transfert', 'memoire', 'amails', 'reponses', 'papier-image', 'sans-justificatif', 'ecarts-constates', 'attestation-hors-suivis', 'fec-causes', 'grand-livre-lmnp', 'grand-livre-entite', 'valider-annee']);
const valeurLecture = (secret) => crypto.createHmac('sha256', secret).update('mon-qg-lecture-v1').digest('hex');
const egal = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export function lectureSeule(req) {
  const secret = process.env.ROBOT_LECTURE || '';
  return secret.length >= 32 && egal(readCookie(req, COOKIE_LECTURE), valeurLecture(secret));
}
export function checkRobot(candidate) {
  const secret = process.env.ROBOT_LECTURE || '';
  if (secret.length < 32 || typeof candidate !== 'string') return false;
  return egal(crypto.createHash('sha256').update(candidate).digest('hex'), crypto.createHash('sha256').update(secret).digest('hex'));
}
export function setLectureCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_LECTURE}=${valeurLecture(process.env.ROBOT_LECTURE)}; Path=/; Max-Age=${60 * 60 * 24 * 7}; HttpOnly; Secure; SameSite=Lax`);
}

export function checkPassword(candidate) {
  const { password } = config();
  if (!password || typeof candidate !== 'string') return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(password).digest();
  return crypto.timingSafeEqual(a, b);
}

export function setSessionCookie(res) {
  const { password } = config();
  const oneYear = 60 * 60 * 24 * 365;
  res.setHeader('Set-Cookie', `${COOKIE}=${sessionValue(password)}; Path=/; Max-Age=${oneYear}; HttpOnly; Secure; SameSite=Lax`);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
}

// ---------- Réponses ----------
export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function guard(req, res) {
  const { token, password } = config();
  if (!password || !token) {
    send(res, 500, { error: 'config', message: 'Réglages manquants sur Vercel : NOTION_TOKEN et APP_PASSWORD.' });
    return false;
  }
  if (!isLoggedIn(req)) {
    if (lectureSeule(req)) {
      const op = new URL(req.url || '/', 'http://x').searchParams.get('op') || '';
      if (req.method === 'GET' && !OPS_INTERDITES_LECTURE.has(op)) return true;
      send(res, 403, { error: 'lecture_seule', message: 'Session robot en lecture seule : aucune modification.' });
      return false;
    }
    if (sessionEcran(cookieBrut(req, COOKIE_ECRAN), [token, password])) { // 23/12 : robot d'écran, liste fermée (api/_session_ecran.js)
      if (lecturePermise(req)) return true;
      send(res, 403, { error: 'lecture_seule', message: 'Session du robot d’écran : lecture non permise.' });
      return false;
    }
    send(res, 401, { error: 'login' });
    return false;
  }
  return true;
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

// ---------- Appels à l'API Notion ----------
export async function notion(path, method = 'GET', body) {
  const { token } = config();
  const r = await fetch('https://api.notion.com/v1/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = Object.assign(new Error(data.message || ('Notion ' + r.status)), { status: r.status, code: data.code, ...(r.status === 429 ? { retryAfter: r.headers && typeof r.headers.get === 'function' ? r.headers.get('retry-after') : null } : {}) });
    throw err;
  }
  // 17/11 : chaque page écrite par Mon QG part tout de suite dans l'index (mémoire), sans relecture ni attente
  if (method !== 'GET' && data && data.object === 'page') for (const fn of ECOUTEURS) { try { fn(data); } catch { /* jamais bloquant */ } }
  return data;
}
const ECOUTEURS = [];
export function surPageEcrite(fn) { ECOUTEURS.push(fn); }

export function notionErrorMessage(e) {
  if (e.status === 401) return 'La clé Notion (NOTION_TOKEN) est refusée. Vérifie-la sur Vercel.';
  if (e.status === 404 || e.code === 'object_not_found') return 'Notion ne trouve pas cet élément (identifiant faux ou élément supprimé).';
  if (e.status === 429) return 'Notion demande de ralentir. Réessaie dans quelques secondes.';
  return 'Erreur Notion : ' + e.message;
}

// ---------- Traduction fiche Notion <-> objet simple ----------
const plain = (rich) => (rich || []).map((t) => t.plain_text || '').join('');

const caseNum = (name) => { const n = parseInt(String(name || ''), 10); return n >= 1 && n <= 4 ? n : null; };

export function toItem(page) {
  const p = page.properties || {};
  const date = p[P.date] && p[P.date].date;
  const rel = (prop) => ((p[prop] && p[prop].relation) || []).map((r) => r.id);
  return {
    id: page.id,
    url: page.url,
    title: plain(p[P.title] && p[P.title].title) || 'Sans titre',
    type: (p[P.type] && p[P.type].select && p[P.type].select.name) || '',
    domain: (p[P.domain] && p[P.domain].select && p[P.domain].select.name) || '',
    date: date ? { start: date.start, end: date.end || null } : null,
    archived: !!(p[P.archived] && p[P.archived].checkbox),
    projState: (p[P.projState] && p[P.projState].select && p[P.projState].select.name) || '',
    parent: rel(P.parent)[0] || null,
    linked: rel(P.linked),
    order: (p[P.order] && typeof p[P.order].number === 'number') ? p[P.order].number : null,
    duration: (p[P.duration] && typeof p[P.duration].number === 'number') ? p[P.duration].number : null,
    case: caseNum(p[P.case] && p[P.case].select && p[P.case].select.name),
    faitLe: (p[P.faitLe] && p[P.faitLe].date && p[P.faitLe].date.start) || null,
    frequence: (p[P.frequence] && p[P.frequence].select && p[P.frequence].select.name) || '',
    jours: ((p[P.jours] && p[P.jours].multi_select) || []).map((o) => o.name),
    reporte: (p[P.reporte] && p[P.reporte].date && p[P.reporte].date.start) || null,
    noublie: plain(p[P.noublie] && p[P.noublie].rich_text).trim(),
    detail: plain(p[P.detail] && p[P.detail].rich_text).trim(),
    // 16/11 23 h : tâche venue d'un mail (le mail est la tâche) -> id Outlook du mail, pour « Ouvrir le mail » et la coche automatique
    mailId: plain(p['Id Outlook'] && p['Id Outlook'].rich_text).trim().split(/\s+/)[0] || null, // 1re ligne = mail principal (tâche groupée : un id par ligne)
    created: page.created_time,
    edited: page.last_edited_time
  };
}

// Transforme une demande de l'appli en propriétés Notion.
// Seules les clés présentes sont modifiées ; le reste de la fiche ne bouge pas.
export function toProperties(input) {
  const props = {};
  if ('title' in input) {
    const t = String(input.title || '').trim().slice(0, 1900);
    if (!t) throw Object.assign(new Error('Le titre est vide.'), { status: 400 });
    props[P.title] = { title: [{ type: 'text', text: { content: t } }] };
  }
  if ('type' in input) {
    if (!TYPES.includes(input.type)) throw Object.assign(new Error('Type inconnu.'), { status: 400 });
    props[P.type] = { select: { name: input.type } }; // « Idée » est ajouté automatiquement à la liste Notion la 1re fois
  }
  if ('domain' in input) {
    if (input.domain && !DOMAINS.includes(input.domain)) throw Object.assign(new Error('Domaine inconnu.'), { status: 400 });
    props[P.domain] = { select: input.domain ? { name: input.domain } : null };
  }
  if ('date' in input) {
    const d = input.date;
    if (d && !/^\d{4}-\d{2}-\d{2}/.test(String(d.start || ''))) throw Object.assign(new Error('Date invalide.'), { status: 400 });
    props[P.date] = { date: d ? { start: d.start, end: d.end || null } : null };
  }
  if ('archived' in input) props[P.archived] = { checkbox: !!input.archived };
  if ('projState' in input) {
    if (input.projState && !PROJ_STATES.includes(input.projState)) throw Object.assign(new Error('État inconnu.'), { status: 400 });
    props[P.projState] = { select: input.projState ? { name: input.projState } : null };
  }
  if ('order' in input) {
    const n = input.order;
    if (n !== null && !Number.isFinite(n)) throw Object.assign(new Error('Ordre invalide.'), { status: 400 });
    props[P.order] = { number: n === null ? null : Math.round(n * 1000) / 1000 };
  }
  if ('parent' in input) {
    const id = input.parent;
    if (id && !/^[0-9a-f-]{32,36}$/i.test(id)) throw Object.assign(new Error('Projet invalide.'), { status: 400 });
    props[P.parent] = { relation: id ? [{ id }] : [] };
  }
  if ('duration' in input) {
    const n = input.duration;
    if (n !== null && (!Number.isFinite(n) || n < 0)) throw Object.assign(new Error('Durée invalide.'), { status: 400 });
    props[P.duration] = { number: n === null ? null : n };
  }
  if ('faitLe' in input) {
    const d = input.faitLe;
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) throw Object.assign(new Error('Date invalide.'), { status: 400 });
    props[P.faitLe] = { date: d ? { start: d } : null };
  }
  if ('frequence' in input) {
    if (input.frequence && !FREQUENCES.includes(input.frequence)) throw Object.assign(new Error('Fréquence inconnue.'), { status: 400 });
    props[P.frequence] = { select: input.frequence ? { name: input.frequence } : null };
  }
  if ('jours' in input) {
    const j = Array.isArray(input.jours) ? input.jours : [];
    if (j.some((x) => !JOURS.includes(x))) throw Object.assign(new Error('Jour inconnu.'), { status: 400 });
    props[P.jours] = { multi_select: j.map((name) => ({ name })) };
  }
  if ('reporte' in input) {
    const d = input.reporte; // jour seul ou jour + heure (« Plus tard » = dans 1 h)
    if (d && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(String(d))) throw Object.assign(new Error('Date invalide.'), { status: 400 });
    props[P.reporte] = { date: d ? { start: d } : null };
  }
  if ('detail' in input) {
    const t = String(input.detail || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    props[P.detail] = { rich_text: t ? [{ type: 'text', text: { content: t } }] : [] };
  }
  if ('noublie' in input) {
    const t = String(input.noublie || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    props[P.noublie] = { rich_text: t ? [{ type: 'text', text: { content: t } }] : [] };
  }
  if ('case' in input) {
    const n = input.case;
    if (n !== null && !CASES[n - 1]) throw Object.assign(new Error('Case inconnue.'), { status: 400 });
    props[P.case] = { select: n === null ? null : { name: CASES[n - 1] } };
  }
  return props;
}

// ---------- Modifier une fiche (avec contrôle : uniquement la base du QG) ----------
export const EDITABLE = ['title', 'type', 'domain', 'date', 'archived', 'projState', 'parent', 'order', 'duration', 'case', 'faitLe', 'frequence', 'jours', 'reporte', 'noublie', 'detail'];

// La colonne « N’oublie pas » est créée dans la base Notion la première fois qu'on en a besoin (rien d'autre ne change)
let noublieOk = false;
export async function assurerNoublie() {
  if (noublieOk) return;
  const { dataSource } = config();
  const ds = await notion('data_sources/' + dataSource);
  const manque = {};
  if (!(ds.properties && ds.properties[P.noublie])) manque[P.noublie] = { rich_text: {} };
  if (!(ds.properties && ds.properties[P.detail])) manque[P.detail] = { rich_text: {} }; // 05/11 : colonne « Détail »
  if (Object.keys(manque).length) await notion('data_sources/' + dataSource, 'PATCH', { properties: manque });
  noublieOk = true;
}
const cleanId = (id) => String(id || '').replace(/-/g, '').toLowerCase();

export async function patchItem(id, body, out) {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(id))) throw Object.assign(new Error('Identifiant invalide.'), { status: 400 });
  const input = {};
  for (const k of EDITABLE) if (body && k in body) input[k] = body[k];
  if (!Object.keys(input).length) throw Object.assign(new Error('Rien à modifier.'), { status: 400 });
  const properties = toProperties(input);
  if ('noublie' in input || 'detail' in input) await assurerNoublie();
  const { dataSource } = config();
  const current = await notion('pages/' + id);
  const parentDs = current.parent && (current.parent.data_source_id || '');
  if (cleanId(parentDs) !== cleanId(dataSource)) throw Object.assign(new Error('Cette fiche n’appartient pas à la base du QG.'), { status: 403, scope: true });
  if (out && !out.avant) out.avant = toItem(current); // 1er essai seulement : un nouvel essai lirait la fiche déjà modifiée // état d'avant : sert aux dominos (api/_cascade.js)
  const updated = await notion('pages/' + id, 'PATCH', { properties });
  return toItem(updated);
}

// Réessaie quand Notion demande de ralentir (429).
export async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (e.status !== 429 || i >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
}

// 04/12 : Vercel coupe toute fonction à 60 s (17 coupures en un mois sur /api/home, écran figé puis erreur illisible).
// Filet : à 55 s, réponse propre en français (503) et une ligne de journal qui nomme l'opération lente ;
// la suite du traitement ne peut plus écrire (réponse déjà partie).
export const AVANT_COUPURE_MS = 55000;
export function avantCoupure(handler, { ms = AVANT_COUPURE_MS } = {}) {
  return async (req, res) => {
    const t = setTimeout(() => {
      if (res.writableEnded || res.headersSent) return;
      const op = new URL(req.url || '/', 'http://x').searchParams.get('op') || '';
      console.warn(`coupure évitée (${Math.round(ms / 1000)} s) :`, op);
      send(res, 503, { error: 'lent', message: 'Mon QG a mis trop de temps à répondre. Réessaie dans un instant.' });
      const rien = () => res; res.end = rien; res.write = () => true; res.setHeader = rien; res.writeHead = rien;
    }, ms);
    t.unref?.();
    try { return await handler(req, res); } finally { clearTimeout(t); }
  };
}
