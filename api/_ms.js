// Microsoft Graph - authentification et calendrier
// Les codes d'accès Outlook restent sur le serveur, dans des cookies protégés (jamais dans une adresse web
// ni lisibles par la page). Chaque appareil (PC, iPhone) a sa propre connexion.

import crypto from 'node:crypto';
import { PRENOM } from './_config.js';

// Droits demandés : lire et écrire dans l'agenda (créer les rendez-vous ajoutés depuis Mon QG).
export const MS_SCOPE = 'Calendars.ReadWrite offline_access';
// À la connexion, on demande aussi la lecture des mails et des documents OneDrive (pour la voix).
// Mail.ReadWrite : pour les brouillons préparés par Claude (jamais d'envoi).
// Mail.Send : seulement pour le bouton « Envoyer » de l'appli, appuyé par Franck (Claude ne peut pas l'utiliser).
// Files.ReadWrite : ranger les pièces jointes dans OneDrive, sans limite de taille (décision du 05/11).
// 03/12 : MailboxSettings.ReadWrite : pour que le tri tienne à jour la règle Outlook « Sans intérêt » (pubs rangées dès l'arrivée)
export const MS_LOGIN_SCOPE = 'Calendars.ReadWrite Mail.ReadWrite Mail.Send Files.Read.All Files.ReadWrite MailboxSettings.ReadWrite offline_access';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REDIRECT = 'https://mon-qg.vercel.app/api/auth/callback';

// Lit et nettoie la config ; renvoie { error } si une valeur est mal saisie
export function msConfig() {
  const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
  const secret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
  const tenant = (process.env.MICROSOFT_TENANT_ID || 'common').trim();
  if (!clientId) return { error: 'MICROSOFT_CLIENT_ID manquant' };
  if (!GUID.test(clientId)) return { error: `MICROSOFT_CLIENT_ID invalide (${clientId.length} caractères au lieu de 36)` };
  if (!['common', 'organizations', 'consumers'].includes(tenant) && !GUID.test(tenant)) return { error: 'MICROSOFT_TENANT_ID invalide' };
  return { clientId, secret, tenant };
}

// ---------- Cookies Outlook ----------
const C_ACCESS = 'qg_ms_a';
const C_REFRESH = 'qg_ms_r';
const C_STATE = 'qg_ms_state';

export function readCookie(req, name) {
  const raw = (req.headers && req.headers.cookie) || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function cookie(name, value, maxAge, path = '/api') {
  return `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function addCookies(res, list) {
  const prev = res.getHeader && res.getHeader('Set-Cookie');
  const old = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
  res.setHeader('Set-Cookie', [...old, ...list]);
}

export function readMsCookies(req) {
  return { access: readCookie(req, C_ACCESS) || null, refresh: readCookie(req, C_REFRESH) || null };
}

export function saveMsCookies(res, t) {
  const list = [cookie(C_ACCESS, t.accessToken, 3000)];
  if (t.refreshToken) list.push(cookie(C_REFRESH, t.refreshToken, 60 * 60 * 24 * 90));
  addCookies(res, list);
}

export function clearMsCookies(res) {
  addCookies(res, [cookie(C_ACCESS, '', 0), cookie(C_REFRESH, '', 0)]);
}

// Jeton anti-usurpation pour la connexion (vérifié au retour de Microsoft)
export function newMsState(res) {
  const state = crypto.randomBytes(16).toString('hex');
  addCookies(res, [cookie(C_STATE, state, 600, '/api/auth')]);
  return state;
}

export function checkMsState(req, res, state) {
  const want = readCookie(req, C_STATE);
  addCookies(res, [cookie(C_STATE, '', 0, '/api/auth')]);
  return !!state && !!want && state.length === want.length && crypto.timingSafeEqual(Buffer.from(state), Buffer.from(want));
}

// ---------- Jetons ----------
// Renvoie { accessToken, refreshToken } ; { invalid: true } si Microsoft refuse la connexion (à refaire) ;
// null en cas de souci passager (réseau, Microsoft indisponible) : on garde la connexion.
export async function getMsToken(refreshToken) {
  const c = msConfig();
  if (c.error || !c.secret) return null;

  const tokenUrl = `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: c.clientId,
    client_secret: c.secret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
    scope: MS_SCOPE
  });

  try {
    let r = await fetch(tokenUrl, { method: 'POST', body });
    let data = await r.json().catch(() => ({}));
    if (!data.access_token && data.error === 'invalid_scope') {
      // ancienne connexion (lecture seule) : on garde au moins la lecture de l'agenda
      body.set('scope', 'Calendars.Read offline_access');
      r = await fetch(tokenUrl, { method: 'POST', body });
      data = await r.json().catch(() => ({}));
    }
    if (data.access_token) return { accessToken: data.access_token, refreshToken: data.refresh_token || refreshToken };
    if (['invalid_grant', 'invalid_scope', 'interaction_required'].includes(data.error)) return { invalid: true };
    return null;
  } catch { return null; }
}

// Graph renvoie l'heure en UTC sans « Z » : on l'ajoute pour un affichage à l'heure locale
const utc = (d) => (d.dateTime && d.timeZone === 'UTC' && !/[Z+]/.test(d.dateTime.slice(19)) ? d.dateTime.replace(/\.\d+$/, '') + 'Z' : d.dateTime || d.date);
const dayBefore = (ymd) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

// 18/11 (bug « Signature vente Suffren ») : un rendez-vous Outlook ne pouvait pas être marqué fait (ni dans l'appli, ni par Claude)
// et restait affiché. « Fait » = catégorie Outlook « Fait (Mon QG) » : le rendez-vous reste dans l'agenda (RIEN n'est supprimé,
// aucun invité n'est prévenu) mais sort de Mon QG. Décocher retire la catégorie.
export const CAT_FAIT = 'Fait (Mon QG)';
export async function finirRdv(accessToken, id, fait = true) {
  const brut = String(id || '').replace(/^ms_/, '');
  if (!accessToken) return { erreur: `Outlook non connecté côté serveur : ${PRENOM} doit faire Réglages > Reconnecter Outlook dans Mon QG.` };
  if (!brut) return { erreur: 'Rendez-vous sans identifiant.' };
  const url = 'https://graph.microsoft.com/v1.0/me/events/' + encodeURIComponent(brut);
  const h = { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="UTC"' };
  const r = await fetch(url + '?$select=id,subject,start,end,isAllDay,categories', { headers: h });
  if (r.status === 404) return { erreur: 'Rendez-vous introuvable dans Outlook (déjà supprimé ?).' };
  if (!r.ok) return { erreur: 'Outlook ne répond pas (' + r.status + ')' };
  const e = await r.json();
  const avant = e.categories || [];
  const categories = fait ? [...new Set([...avant, CAT_FAIT])] : avant.filter((c) => c !== CAT_FAIT);
  if (categories.length !== avant.length) {
    const w = await fetch(url, { method: 'PATCH', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ categories }) });
    if (w.status === 403) return { erreur: 'Outlook n’autorise pas encore l’écriture : reconnecte Outlook dans Réglages.' };
    if (!w.ok) return { erreur: 'Outlook a refusé (' + w.status + ')' };
  }
  return { ok: true, item: { ...toEvent({ ...e, categories }), archived: !!fait } };
}

export function toEvent(e) {
  let date;
  if (e.isAllDay) {
    // journée entière : on garde le jour (sans heure) ; Outlook met la fin au lendemain minuit
    const s = String(e.start.dateTime).slice(0, 10);
    const f = e.end ? dayBefore(String(e.end.dateTime).slice(0, 10)) : s;
    date = { start: s, end: f > s ? f : null };
  } else {
    date = { start: utc(e.start), end: e.end ? utc(e.end) : null };
  }
  return { id: `ms_${e.id}`, title: e.subject || 'Sans titre', type: 'Agenda', domain: '', date, archived: false, duration: null, source: 'outlook', lieu: (e.location && e.location.displayName) || null }; // lot 4 : le lieu, lu seulement (écran Agenda)
}

// Renvoie { events } ; { expired: true } si le jeton d'accès est périmé ; { error } si Outlook répond mal.
export async function getMsEvents(accessToken, startDate, endDate) {
  if (!accessToken) return { expired: true };
  const start = typeof startDate === 'string' ? startDate : startDate.toISOString();
  const end = typeof endDate === 'string' ? endDate : endDate.toISOString();
  let url = `https://graph.microsoft.com/v1.0/me/calendarview?startDateTime=${encodeURIComponent(start)}&endDateTime=${encodeURIComponent(end)}`
    + '&$top=100&$orderby=start/dateTime&$select=id,subject,start,end,isAllDay,isCancelled,categories,location';
  const events = [];
  try {
    for (let page = 0; url && page < 10; page++) {
      const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="UTC"' } });
      if (r.status === 401) return { expired: true };
      if (!r.ok) return { error: `Outlook ne répond pas (${r.status})` };
      const data = await r.json();
      for (const e of data.value || []) if (!e.isCancelled && !(e.categories || []).includes('Mon QG') && !(e.categories || []).includes(CAT_FAIT)) events.push(toEvent(e)); // les rappels de tâches Mon QG ne sont pas des rendez-vous ; un rendez-vous fait sort de Mon QG
      url = data['@odata.nextLink'] || null;
    }
    return { events };
  } catch { return { error: 'Outlook injoignable' }; }
}

// Récupère les rendez-vous, en renouvelant le jeton si besoin.
// Renvoie { events, tokens?, expired?, error? } : expired = connexion à refaire ; error = souci passager.
export async function getMsEventsAuto(accessToken, refreshToken, startDate, endDate) {
  let r = accessToken ? await getMsEvents(accessToken, startDate, endDate) : { expired: true };
  if (!r.expired) return r.error ? { events: [], error: r.error } : { events: r.events };
  if (!refreshToken) return { events: [], expired: true };
  const t = await getMsToken(refreshToken);
  if (!t) return { events: [], error: 'Outlook injoignable' };
  if (t.invalid) return { events: [], expired: true };
  r = await getMsEvents(t.accessToken, startDate, endDate);
  if (r.events) return { events: r.events, tokens: t };
  return { events: [], tokens: t, error: r.error || 'Outlook injoignable' };
}

export async function getMsAuthUrl(state) {
  const c = msConfig();
  if (c.error) return { error: c.error };

  const params = new URLSearchParams({
    client_id: /** @type {string} */ (c.clientId), // présent : sinon c.error
    response_type: 'code',
    redirect_uri: REDIRECT,
    scope: MS_LOGIN_SCOPE,
    response_mode: 'query',
    state
  });

  return { url: `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/authorize?${params}` };
}

export async function exchangeCodeForToken(code) {
  const c = msConfig();
  if (c.error || !c.secret) return null;

  const tokenUrl = `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: c.clientId,
    client_secret: c.secret,
    code,
    redirect_uri: REDIRECT,
    grant_type: 'authorization_code',
    scope: MS_LOGIN_SCOPE
  });

  try {
    const r = await fetch(tokenUrl, { method: 'POST', body });
    const data = await r.json();
    if (!data.access_token) return null;
    return { accessToken: data.access_token, refreshToken: data.refresh_token };
  } catch { return null; }
}

// Crée un rendez-vous dans l'agenda Outlook. start/end : "AAAA-MM-JJ" (journée) ou ISO avec heure.
// Jamais d'invités : Outlook leur enverrait lui-même une invitation (un envoi sans appui de l'utilisateur, SEC1 ; G63).
export async function createMsEvent(accessToken, { title, start, end }) {
  const allDay = String(start).length <= 10;
  const tz = 'Europe/Paris';
  const local = (iso) => {
    // « 2026-11-02T10:00:00+01:00 » -> heure locale de Paris sans décalage, comme l'attend Graph avec timeZone
    const d = new Date(iso);
    const p = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d);
    return p.replace(' ', 'T');
  };
  /** @type {Record<string, any>} */
  let body;
  if (allDay) {
    const s = String(start).slice(0, 10);
    const e = new Date(s + 'T00:00:00Z'); e.setUTCDate(e.getUTCDate() + 1);
    body = { subject: title, isAllDay: true, start: { dateTime: s + 'T00:00:00', timeZone: tz }, end: { dateTime: e.toISOString().slice(0, 10) + 'T00:00:00', timeZone: tz } };
  } else {
    const fin = end || new Date(new Date(start).getTime() + 60 * 60000).toISOString();
    body = { subject: title, start: { dateTime: local(start), timeZone: tz }, end: { dateTime: local(fin), timeZone: tz } };
  }
  const r = await fetch('https://graph.microsoft.com/v1.0/me/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (r.status === 401) return { expired: true };
  if (r.status === 403) return { forbidden: true };
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.id) return { error: (data.error && data.error.message) || 'Outlook a refusé le rendez-vous.' };
  return { id: data.id };
}


// ---------- Mails (lecture seule) ----------
// Jeton de lecture des mails à partir de la connexion Outlook de l'appareil. Ne touche pas aux cookies :
// si le droit « lire les mails » manque (ancienne connexion), on renvoie { reconnect: true }.
export async function getMailToken(refreshToken) {
  const c = msConfig();
  if (c.error || !c.secret || !refreshToken) return { reconnect: true };
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: refreshToken, grant_type: 'refresh_token', scope: 'Mail.Read offline_access' });
  try {
    const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, { method: 'POST', body });
    const data = await r.json().catch(() => ({}));
    if (data.access_token) return { accessToken: data.access_token };
    return data.error ? { reconnect: true } : null;
  } catch { return null; }
}

// Derniers mails de la boîte de réception (expéditeur, sujet, heure, lu ou non, début du texte).
export async function getInboxMails(accessToken, { top = 10, nonLus = false, recherche = '' } = {}) {
  const sel = '$select=subject,from,receivedDateTime,isRead,bodyPreview,hasAttachments';
  let url = `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?${sel}&$top=${Math.min(25, Math.max(1, top))}`;
  if (recherche) url = `https://graph.microsoft.com/v1.0/me/messages?${sel}&$top=${Math.min(25, Math.max(1, top))}&$search=${encodeURIComponent('"' + recherche.replace(/"/g, '') + '"')}`;
  else url += (nonLus ? '&$filter=isRead eq false' : '') + '&$orderby=receivedDateTime desc';
  const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="Europe/Paris"' } });
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status);
  const d = await r.json();
  const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (d.value || []).map((m) => ({
    de: (m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address)) || 'Inconnu',
    sujet: m.subject || '(sans objet)',
    recu: m.receivedDateTime ? fmt.format(new Date(m.receivedDateTime)) : '',
    lu: !!m.isRead,
    piece_jointe: !!m.hasAttachments,
    apercu: String(m.bodyPreview || '').replace(/\s+/g, ' ').slice(0, 300)
  }));
}


// Recherche dans toute la boîte (reçus ET envoyés) : mot, personne, période. Pour Claude derrière la voix.
const nomAdr = (e) => (e && e.emailAddress ? (e.emailAddress.name ? `${e.emailAddress.name} <${e.emailAddress.address}>` : e.emailAddress.address) : '');
export async function searchMails(accessToken, { recherche = '', du = '', au = '', top = 15 } = {}) {
  // Recherche dans TOUTE la boîte (tous dossiers). Les dates sont filtrées ici (plus fiable que dans la recherche Outlook).
  // Si rien n'est trouvé, on réessaie mot par mot, sans accents : la voix écrit parfois mal un nom (« Stéphie Gambie »).
  const mots = String(recherche || '').replace(/"/g, ' ').trim();
  if (!mots) return [];
  du = /^\d{4}-\d{2}-\d{2}$/.test(du) ? du : '';
  au = /^\d{4}-\d{2}-\d{2}$/.test(au) ? au : '';
  const sel = '$select=id,subject,from,toRecipients,ccRecipients,receivedDateTime,bodyPreview,hasAttachments';
  const n = du || au ? 100 : Math.min(25, Math.max(1, top));
  const chercher = async (q) => {
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages?${sel}&$top=${n}&$search=${encodeURIComponent('"' + q + '"')}`, { headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="Europe/Paris"' } });
    if (!r.ok) throw new Error('Outlook a répondu ' + r.status);
    const d = await r.json();
    return (d.value || []).filter((m) => { const k = String(m.receivedDateTime || '').slice(0, 10); return (!du || k >= du) && (!au || k <= au); });
  };
  let found = await chercher(mots);
  if (!found.length) {
    const sansAccents = mots.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const longs = sansAccents.split(/\s+/).filter((w) => w.length >= 4).sort((a, b) => b.length - a.length);
    // puis le début des mots (« Gambi » → « Gamb* ») : retrouve « Gamby » même si la fin a été mal entendue
    const debuts = longs.map((w) => w.slice(0, Math.max(4, w.length - 2)) + '*');
    const essais = [...new Set([sansAccents, ...longs, ...debuts])].filter((q) => q !== mots).slice(0, 6);
    for (const q of essais) { found = await chercher(q); if (found.length) break; }
  }
  const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' });
  const seen = new Set();
  return found
    .sort((a, b) => String(b.receivedDateTime).localeCompare(String(a.receivedDateTime)))
    .filter((m) => { const k = (m.subject || '') + '|' + String(m.receivedDateTime).slice(0, 16); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, Math.min(25, Math.max(1, top)))
    .map((m) => ({
      id: m.id,
      date: m.receivedDateTime ? fmt.format(new Date(m.receivedDateTime)) : '',
      de: nomAdr(m.from),
      a: (m.toRecipients || []).map(nomAdr).join(', '),
      copie: (m.ccRecipients || []).map(nomAdr).join(', '),
      sujet: m.subject || '(sans objet)',
      piece_jointe: !!m.hasAttachments,
      apercu: String(m.bodyPreview || '').replace(/\s+/g, ' ').slice(0, 250)
    }));
}

// Texte complet d'un mail (sans mise en forme), pour que Claude le lise ou y réponde.
export async function readMail(accessToken, id) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(id)}?$select=subject,from,toRecipients,ccRecipients,receivedDateTime,body`, { headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.body-content-type="text"' } });
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status);
  const m = await r.json();
  return { sujet: m.subject, de: nomAdr(m.from), a: (m.toRecipients || []).map(nomAdr).join(', '), copie: (m.ccRecipients || []).map(nomAdr).join(', '), date: m.receivedDateTime, texte: String((m.body && m.body.content) || '').replace(/\n{3,}/g, '\n\n').slice(0, 6000) };
}

// Jeton d'envoi, pris sur la connexion Outlook de l'appareil de Franck (cookie), jamais côté serveur.
export async function getSendToken(refreshToken) {
  const c = msConfig();
  if (c.error || !c.secret || !refreshToken) return { reconnect: true };
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: refreshToken, grant_type: 'refresh_token', scope: 'Mail.Send Mail.ReadWrite offline_access' });
  try {
    const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, { method: 'POST', body });
    const data = await r.json().catch(() => ({}));
    if (data.access_token) return { accessToken: data.access_token };
    return { reconnect: true };
  } catch { return null; }
}

// Brouillon dans Outlook (jamais envoyé) : réponse à un mail (id) ou nouveau mail. Droit Mail.ReadWrite.
export async function getDraftToken(refreshToken) {
  const c = msConfig();
  if (c.error || !c.secret || !refreshToken) return { reconnect: true };
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: refreshToken, grant_type: 'refresh_token', scope: 'Mail.ReadWrite offline_access' });
  try {
    const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, { method: 'POST', body });
    const data = await r.json().catch(() => ({}));
    if (data.access_token) return { accessToken: data.access_token };
    return data.error ? { reconnect: true } : null;
  } catch { return null; }
}
export async function createDraft(accessToken, { repondreA = '', a = '', sujet = '', texte = '', copie = '' }) {
  const h = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  // police de Franck dans chaque brouillon : Century Gothic 12 (son réglage Outlook ne s'applique pas aux brouillons créés ici)
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const corps = `<div style="font-family:'Century Gothic',sans-serif;font-size:12pt">${esc(texte).replace(/\n/g, '<br>')}</div><br>`;
  // chaque destinataire porte son nom (« Vanessa SOUBRIER »), pas seulement l'adresse :
  // sans nom, la recherche par contact de Mail sur iPhone ne retrouve pas le mail envoyé
  const nomDe = async (address) => {
    try {
      const p = await fetch(`https://graph.microsoft.com/v1.0/me/people?$search=${encodeURIComponent('"' + address + '"')}&$top=3&$select=displayName,scoredEmailAddresses`, { headers: h });
      if (!p.ok) return '';
      const v = ((await p.json()).value || []).find((x) => (x.scoredEmailAddresses || []).some((e) => String(e.address || '').toLowerCase() === address.toLowerCase()));
      const n = String((v && v.displayName) || '').trim();
      return n && n.toLowerCase() !== address.toLowerCase() ? n : '';
    } catch { return ''; }
  };
  const adr = async (x) => Promise.all(String(x || '').split(/[;,]/).map((y) => y.trim()).filter((y) => /@/.test(y)).map(async (y) => {
    const m = y.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    const address = (m ? m[2] : y).trim();
    const name = (m && m[1].trim()) || await nomDe(address);
    return { emailAddress: name ? { name, address } : { address } };
  }));
  const cc = await adr(copie);
  let r;
  if (repondreA) {
    r = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(repondreA)}/createReply`, { method: 'POST', headers: h, body: '{}' });
    if (r.ok) {
      const d = await r.json();
      const html = String((d.body && d.body.content) || '');
      const tout = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (b) => b + corps) : corps + html;
      const maj = { body: { contentType: 'HTML', content: tout } };
      if (cc.length) maj.ccRecipients = [...(d.ccRecipients || []), ...cc];
      r = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${d.id}`, { method: 'PATCH', headers: h, body: JSON.stringify(maj) });
    }
  } else {
    const to = await adr(a);
    r = await fetch('https://graph.microsoft.com/v1.0/me/messages', { method: 'POST', headers: h, body: JSON.stringify({ subject: sujet, body: { contentType: 'HTML', content: corps }, toRecipients: to, ccRecipients: cc }) });
  }
  if (r.status === 401 || r.status === 403) return { reconnect: true };
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status);
  const m = await r.json();
  return { brouillon_cree: true, brouillonId: m.id, sujet: m.subject, lien: m.webLink };
}

// ---------- Documents OneDrive (lecture seule, pour la voix) ----------
// Même principe que les mails : si le droit manque (connexion d'avant le 01/11 après-midi), { reconnect: true }.
export async function getFilesToken(refreshToken) {
  const c = msConfig();
  if (c.error || !c.secret || !refreshToken) return { reconnect: true };
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: refreshToken, grant_type: 'refresh_token', scope: 'Files.Read.All offline_access' });
  try {
    const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, { method: 'POST', body });
    const data = await r.json().catch(() => ({}));
    if (data.access_token) return { accessToken: data.access_token };
    return data.error ? { reconnect: true } : null;
  } catch { return null; }
}

const TEXT_EXT = /\.(md|txt|csv|tsv|json|html?|xml|log)$/i;
const fmtDay = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric' });

// Cherche dans OneDrive (nom ET contenu des fichiers) : nom, dossier, date, extrait du passage trouvé.
export async function searchDocs(accessToken, recherche, top = 8) {
  const r = await fetch('https://graph.microsoft.com/v1.0/search/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ entityTypes: ['driveItem'], query: { queryString: String(recherche).slice(0, 200) }, from: 0, size: Math.min(15, Math.max(1, top)) }] })
  });
  if (r.status === 401 || r.status === 403) return { reconnect: true };
  if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
  const d = await r.json();
  const hits = (((d.value || [])[0] || {}).hitsContainers || []).flatMap((h) => h.hits || []);
  return {
    documents: hits.map((h) => {
      const it = h.resource || {};
      const path = decodeURIComponent(((it.parentReference || {}).path || '').replace(/^.*root:/, '')) || '/';
      return {
        id: it.id && (it.parentReference || {}).driveId ? `${it.parentReference.driveId}!${it.id}` : it.id,
        nom: it.name, dossier: path,
        modifie: it.lastModifiedDateTime ? fmtDay.format(new Date(it.lastModifiedDateTime)) : '',
        extrait: String(h.summary || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').slice(0, 400),
        lisible_en_entier: TEXT_EXT.test(it.name || '')
      };
    })
  };
}

// Lit un document texte (md, txt, csv…) en entier (début seulement si très long).
export async function readDoc(accessToken, id) {
  const [driveId, itemId] = String(id).includes('!') && String(id).split('!').length >= 2 ? [String(id).split('!')[0], String(id).split('!').slice(1).join('!')] : [null, String(id)];
  const base = driveId ? `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}` : `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(itemId)}`;
  const meta = await fetch(base + '?$select=name,size,webUrl', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (meta.status === 401 || meta.status === 403) return { reconnect: true };
  if (!meta.ok) throw new Error('Document introuvable (' + meta.status + ')');
  const m = await meta.json();
  if (!TEXT_EXT.test(m.name || '')) return { nom: m.name, texte: null, note: `Ce type de document (Word, PDF, Excel…) ne se lit pas en entier par la voix : utilise l'extrait de la recherche, ou dis à ${PRENOM} que Claude peut le lire en détail.` };
  const r = await fetch(base + '/content', { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!r.ok) throw new Error('Lecture impossible (' + r.status + ')');
  const t = await r.text();
  return { nom: m.name, texte: t.slice(0, 12000), coupe: t.length > 12000 };
}
