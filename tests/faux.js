// Faux Notion + faux Outlook en mémoire, pour tester sans toucher aux vraies données.
// Remplace global.fetch : chaque test part d'une base vide qu'il remplit lui-même.

export const LISTE = '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f';
export const RELANCES = '6ec5c175-87f2-42dd-bfdb-7a022f097dec';
export const JOURNAL = 'ba478c2b-63da-4a70-a112-1507bc910e8a';

const clean = (id) => String(id || '').replace(/-/g, '').toLowerCase();
let seq = 0;
const nouvelId = () => { seq++; const h = seq.toString(16).padStart(12, '0'); return `00000000-0000-4000-8000-${h}`; };

export function creerMonde() {
  const M = {
    pages: new Map(), // id -> page Notion
    schemas: { [LISTE]: {}, [RELANCES]: {}, [JOURNAL]: {} },
    events: new Map(), // id -> évènement Outlook
    mails: new Map(),
    appels: [], // journal des appels (pour vérifier)
    horloge: (() => { let n = 0; const t0 = Date.now(); return () => new Date(t0 + (++n) * 1000).toISOString(); })(), // chaque écriture a une heure différente
    fige: null, // copie des fiches : les listes de Notion renvoient cette copie (Notion « en retard »)
    retard: 0 // ms : simule un Notion lent
  };
  return M;
}

// ---------- fabrication de propriétés au format Notion ----------
const titre = (t) => ({ title: [{ plain_text: t, text: { content: t } }] });
const texte = (t) => ({ rich_text: t ? [{ plain_text: t, text: { content: t } }] : [] });
const choix = (n) => ({ select: n ? { name: n } : null });
const date = (d) => ({ date: d ? (typeof d === 'string' ? { start: d, end: null } : { start: d.start, end: d.end || null }) : null });

export function ajouterItem(M, o) {
  const id = o.id || nouvelId();
  const props = {
    'Élément': titre(o.title || 'Sans titre'),
    Type: choix(o.type || 'Tâche'),
    Domaine: choix(o.domain || null),
    Date: date(o.date || null),
    'Archivé': { checkbox: !!o.archived },
    'État projet': choix(o.projState || null),
    'Projet parent': { relation: o.parent ? [{ id: o.parent }] : [] },
    'Éléments liés': { relation: [] },
    Ordre: { number: o.order ?? null },
    'Durée (min)': { number: o.duration ?? null },
    Case: choix(o.case ? ['1 Tout de suite', '2 Important pas pressé', '3 Vite fait', '4 Peut attendre'][o.case - 1] : null),
    'Fait le': date(o.faitLe || null),
    'Fréquence': choix(o.frequence || null),
    Jours: { multi_select: (o.jours || []).map((name) => ({ name })) },
    'Reporté au': date(o.reporte || null),
    'Détail': texte(o.detail || ''),
    'N’oublie pas': texte(o.noublie || '')
  };
  const now = M.horloge();
  M.pages.set(clean(id), { object: 'page', id, url: 'https://www.notion.so/' + clean(id), parent: { type: 'data_source_id', data_source_id: LISTE }, properties: props, created_time: o.created || now, last_edited_time: now, in_trash: false });
  return id;
}

export function ajouterRelance(M, o) {
  const id = o.id || nouvelId();
  const props = {
    Dossier: titre(o.dossier || 'Réponse attendue'),
    Contact: texte(o.contact || ''),
    Statut: choix(o.statut || 'En attente'),
    Canal: choix(o.canal || null),
    'Envoyé le': date(o.envoye_le || null),
    'Prochaine relance': date(o.prochaine_relance || null),
    'Nombre de relances': { number: o.nombre_relances ?? 0 },
    Projet: texte(o.projet || ''),
    Notes: texte(o.notes || ''),
    ...(o.lien ? { 'Lien QG': texte(o.lien) } : {})
  };
  const now = M.horloge();
  M.pages.set(clean(id), { object: 'page', id, url: 'https://www.notion.so/' + clean(id), parent: { type: 'data_source_id', data_source_id: RELANCES }, properties: props, created_time: now, last_edited_time: now, in_trash: false });
  return id;
}

export function ajouterRappel(M, o) {
  const id = o.id || ('ev' + (++seq));
  M.events.set(id, { id, subject: o.subject, start: { dateTime: o.start, timeZone: 'UTC' }, end: { dateTime: o.end || o.start, timeZone: 'UTC' }, isReminderOn: o.isReminderOn !== false, categories: ['Mon QG'], singleValueExtendedProperties: o.tache ? [{ id: 'x', value: o.tache }] : [] });
  return id;
}

// vrai rendez-vous Outlook (pas un rappel Mon QG), ex. « Signature vente Suffren »
export function ajouterRdv(M, o) {
  const id = o.id || ('rdv' + (++seq));
  M.events.set(id, { id, subject: o.subject, isAllDay: !!o.isAllDay, isCancelled: false, start: { dateTime: o.start, timeZone: 'UTC' }, end: { dateTime: o.end || o.start, timeZone: 'UTC' }, categories: o.categories || [] });
  return id;
}

export const page = (M, id) => M.pages.get(clean(id));
// Notion en retard : ses listes renvoient l'état d'avant tant que degeler() n'est pas appelé (les lectures d'une fiche restent à jour)
export const figer = (M) => { M.fige = new Map([...M.pages].map(([k, v]) => [k, structuredClone(v)])); };
export const degeler = (M) => { M.fige = null; };

// ---------- lecture d'une propriété (pour les filtres) ----------
function valeur(prop) {
  if (!prop) return undefined;
  if ('title' in prop) return (prop.title || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('');
  if ('rich_text' in prop) return (prop.rich_text || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('');
  if ('select' in prop) return prop.select ? prop.select.name : null;
  if ('checkbox' in prop) return !!prop.checkbox;
  if ('date' in prop) return prop.date ? prop.date.start : null;
  if ('number' in prop) return prop.number;
  if ('relation' in prop) return (prop.relation || []).map((r) => r.id);
  return undefined;
}

function filtre(p, f) {
  if (!f) return true;
  if (f.and) return f.and.every((x) => filtre(p, x));
  if (f.or) return f.or.some((x) => filtre(p, x));
  const v = valeur(p.properties[f.property]);
  if (f.select) { if ('equals' in f.select) return v === f.select.equals; if ('does_not_equal' in f.select) return v !== f.select.does_not_equal; if (f.select.is_empty) return !v; if (f.select.is_not_empty) return !!v; }
  if (f.checkbox) return v === f.checkbox.equals;
  if (f.date) {
    if (f.date.is_empty) return !v; if (f.date.is_not_empty) return !!v;
    if (!v) return false; const d = String(v).slice(0, 10);
    if (f.date.on_or_after) return d >= String(f.date.on_or_after).slice(0, 10);
    if (f.date.on_or_before) return d <= String(f.date.on_or_before).slice(0, 10);
    if (f.date.equals) return d === String(f.date.equals).slice(0, 10);
    if (f.date.before) return d < String(f.date.before).slice(0, 10);
    if (f.date.after) return d > String(f.date.after).slice(0, 10);
  }
  if (f.rich_text || f.title) { const c = f.rich_text || f.title; const s = String(v || ''); if ('contains' in c) return s.toLowerCase().includes(String(c.contains).toLowerCase()); if ('starts_with' in c) return s.startsWith(c.starts_with); if ('equals' in c) return s === c.equals; if (c.is_empty) return !s; if (c.is_not_empty) return !!s; }
  if (f.relation) { if ('contains' in f.relation) return (v || []).map(clean).includes(clean(f.relation.contains)); if (f.relation.is_empty) return !(v || []).length; }
  if (f.timestamp === 'last_edited_time' && f.last_edited_time) return p.last_edited_time >= f.last_edited_time.on_or_after;
  throw new Error('faux Notion : filtre non géré ' + JSON.stringify(f));
}

function ecrireProps(M, p, props) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v && v.title) v.title = v.title.map((t) => ({ plain_text: (t.text && t.text.content) || t.plain_text || '', text: t.text }));
    if (v && v.rich_text) v.rich_text = v.rich_text.map((t) => ({ plain_text: (t.text && t.text.content) || t.plain_text || '', text: t.text }));
    if (v && v.date && v.date.start === undefined) v.date = null;
    if (v && v.date) v.date = { start: v.date.start, end: v.date.end || null };
    p.properties[k] = v;
  }
}

const rep = (status, corps) => ({ ok: status >= 200 && status < 300, status, json: async () => corps, text: async () => JSON.stringify(corps), headers: { get: () => null } });

export function installer(M) {
  global.fetch = async (url, opts = {}) => {
    url = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    const corps = typeof opts.body === 'string' && /^\s*[[{]/.test(opts.body) ? JSON.parse(opts.body) : null; // demande de jeton Microsoft : formulaire, pas du JSON
    M.appels.push({ method, url, corps });
    if (M.retard) await new Promise((r) => setTimeout(r, M.retard));
    if (url.startsWith('https://api.notion.com/v1/')) return notion(M, method, url.slice('https://api.notion.com/v1/'.length), corps);
    if (url.startsWith('https://graph.microsoft.com/')) return graph(M, method, url, corps);
    if (url.startsWith('https://login.microsoftonline.com/')) return rep(200, { access_token: 'faux', refresh_token: 'faux', expires_in: 3600 });
    if (url.includes('generativelanguage.googleapis.com')) return rep(500, {});
    throw new Error('faux réseau : appel inattendu ' + method + ' ' + url);
  };
}

function notion(M, method, path, corps) {
  let m;
  if ((m = path.match(/^blocks\/([0-9a-f-]+)\/children/i))) { // contenu d'une page (blocs)
    const k = clean(m[1]); M.blocs = M.blocs || new Map();
    if (method === 'PATCH') { const l = M.blocs.get(k) || []; for (const b of corps.children || []) l.push({ ...b, id: nouvelId(), paragraph: b.paragraph && { rich_text: (b.paragraph.rich_text || []).map((t) => ({ plain_text: (t.text && t.text.content) || '', text: t.text })) } }); M.blocs.set(k, l); return rep(200, { results: l }); }
    return rep(200, { results: structuredClone(M.blocs.get(k) || []), has_more: false });
  }
  if (method === 'PATCH' && (m = path.match(/^blocks\/([0-9a-f-]+)$/i))) { // modifier un bloc (ex. état chiffré du tri)
    for (const l of (M.blocs || new Map()).values()) { const b = l.find((x) => clean(x.id) === clean(m[1])); if (b) { Object.assign(b, corps); return rep(200, b); } }
    return rep(404, { code: 'object_not_found', message: 'bloc introuvable' });
  }
  if (method === 'GET' && (m = path.match(/^pages\/([0-9a-f-]+)$/i))) {
    const p = M.pages.get(clean(m[1])); return p ? rep(200, structuredClone(p)) : rep(404, { code: 'object_not_found', message: 'introuvable' });
  }
  if (method === 'PATCH' && (m = path.match(/^pages\/([0-9a-f-]+)$/i))) {
    const p = M.pages.get(clean(m[1])); if (!p) return rep(404, { code: 'object_not_found', message: 'introuvable' });
    for (const k of Object.keys(corps.properties || {})) {
      const ds = p.parent.data_source_id; if (ds === RELANCES && !(k in p.properties) && !(k in (M.schemas[ds] || {}))) return rep(400, { code: 'validation_error', message: k + ' is not a property that exists.' });
    }
    ecrireProps(M, p, corps.properties); p.last_edited_time = M.horloge();
    if (corps.in_trash) p.in_trash = true;
    return rep(200, structuredClone(p));
  }
  if (method === 'POST' && path === 'pages') {
    const ds = corps.parent.data_source_id;
    const id = nouvelId();
    const p = { object: 'page', id, url: 'https://www.notion.so/' + clean(id), parent: { type: 'data_source_id', data_source_id: ds }, properties: {}, created_time: M.horloge(), last_edited_time: M.horloge(), in_trash: false };
    if (ds === LISTE) { const base = ajouterItem(M, { id, title: 'x' }); Object.assign(p.properties, M.pages.get(clean(base)).properties); }
    ecrireProps(M, p, corps.properties);
    M.pages.set(clean(id), p);
    return rep(200, structuredClone(p));
  }
  if ((m = path.match(/^data_sources\/([0-9a-f-]+)\/query$/i))) {
    const ds = m[1];
    let l = [...(M.fige || M.pages).values()].filter((p) => clean(p.parent.data_source_id) === clean(ds) && !p.in_trash && filtre(p, corps && corps.filter));
    const s = corps && corps.sorts && corps.sorts[0];
    if (s) {
      const k = (p) => (s.timestamp ? p[s.timestamp] : String(valeur(p.properties[s.property]) ?? '￿'));
      l.sort((a, b) => (s.direction === 'descending' ? -1 : 1) * String(k(a)).localeCompare(String(k(b))));
    }
    const n = (corps && corps.page_size) || 100;
    return rep(200, { results: structuredClone(l.slice(0, n)), has_more: false, next_cursor: null });
  }
  if ((m = path.match(/^data_sources\/([0-9a-f-]+)$/i))) {
    const ds = m[1];
    if (method === 'PATCH') { Object.assign(M.schemas[ds] = M.schemas[ds] || {}, corps.properties || {}); }
    const exemple = [...M.pages.values()].find((p) => clean(p.parent.data_source_id) === clean(ds));
    return rep(200, { properties: { ...(exemple ? exemple.properties : {}), ...(M.schemas[ds] || {}) } });
  }
  if (method === 'POST' && path === 'search') { // recherche : pages dont le titre contient la demande (toutes bases)
    const q = String((corps && corps.query) || '').toLowerCase();
    const l = [...M.pages.values()].filter((p) => !p.in_trash && Object.values(p.properties).some((v) => v && v.title && v.title.map((t) => t.plain_text || '').join('').toLowerCase().includes(q)));
    return rep(200, { results: structuredClone(l.slice(0, (corps && corps.page_size) || 100)), has_more: false });
  }
  return rep(400, { message: 'faux Notion : chemin non géré ' + method + ' ' + path });
}

function graph(M, method, url, corps) {
  const u = new URL(url);
  let m;
  if (/\/me\/calendarview$/i.test(u.pathname)) return rep(200, { value: structuredClone([...M.events.values()]) });
  if (method === 'DELETE') { M.suppressions = (M.suppressions || 0) + 1; return rep(204, {}); } // ne doit jamais arriver sans l'accord de Franck
  if (method === 'GET' && (m = u.pathname.match(/\/me\/events\/(.+)$/))) {
    const e = M.events.get(decodeURIComponent(m[1])); return e ? rep(200, structuredClone(e)) : rep(404, {});
  }
  if (method === 'POST' && /\/me\/events$/i.test(u.pathname)) {
    const id = 'ev' + (++seq);
    M.events.set(id, { id, ...corps, categories: corps.categories || [] });
    return rep(201, { id });
  }
  if (method === 'PATCH' && (m = u.pathname.match(/\/me\/events\/(.+)$/))) {
    const e = M.events.get(decodeURIComponent(m[1])); if (!e) return rep(404, {});
    Object.assign(e, corps); return rep(200, e);
  }
  if (method === 'PATCH' && (m = u.pathname.match(/\/me\/messages\/(.+)$/))) {
    const id = decodeURIComponent(m[1]); const e = M.mails.get(id) || { id }; Object.assign(e, corps); M.mails.set(id, e); return rep(200, e);
  }
  return rep(200, { value: [] });
}
