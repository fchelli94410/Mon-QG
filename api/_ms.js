// Microsoft Graph - authentification et calendrier

// Droits demandés : lire et écrire dans l'agenda (créer les rendez-vous ajoutés depuis Mon QG).
export const MS_SCOPE = 'Calendars.ReadWrite offline_access';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    let data = await r.json();
    if (!data.access_token) {
      // ancienne connexion (lecture seule) : on garde au moins la lecture de l'agenda
      body.set('scope', 'Calendars.Read offline_access');
      r = await fetch(tokenUrl, { method: 'POST', body });
      data = await r.json();
    }
    if (!data.access_token) return null;
    return { accessToken: data.access_token, refreshToken: data.refresh_token || refreshToken };
  } catch { return null; }
}

// Graph renvoie l'heure en UTC sans « Z » : on l'ajoute pour un affichage à l'heure locale
const utc = (d) => (d.dateTime && d.timeZone === 'UTC' && !/[Z+]/.test(d.dateTime.slice(19)) ? d.dateTime.replace(/\.\d+$/, '') + 'Z' : d.dateTime || d.date);

export async function getMsEvents(accessToken, startDate, endDate) {
  if (!accessToken) return null;

  const start = typeof startDate === 'string' ? startDate : startDate.toISOString();
  const end = typeof endDate === 'string' ? endDate : endDate.toISOString();

  try {
    const r = await fetch(
      `https://graph.microsoft.com/v1.0/me/calendarview?startDateTime=${start}&endDateTime=${end}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (r.status === 401) return null; // jeton expiré
    const data = await r.json();
    return (data.value || []).map(e => ({
      id: `ms_${e.id}`,
      title: e.subject || 'Sans titre',
      type: 'Agenda',
      domain: '',
      date: { start: utc(e.start), end: e.end ? utc(e.end) : null },
      archived: false,
      duration: null, // calculée depuis début/fin
      source: 'outlook'
    }));
  } catch { return []; }
}

// Récupère les rendez-vous, en renouvelant le jeton si besoin
export async function getMsEventsAuto(accessToken, refreshToken, startDate, endDate) {
  let events = accessToken ? await getMsEvents(accessToken, startDate, endDate) : null;
  if (events) return { events };
  if (!refreshToken) return { events: [], expired: true };
  const t = await getMsToken(refreshToken);
  if (!t) return { events: [], expired: true };
  events = await getMsEvents(t.accessToken, startDate, endDate);
  return { events: events || [], tokens: t };
}

export async function getMsAuthUrl() {
  const c = msConfig();
  if (c.error) return { error: c.error };

  const params = new URLSearchParams({
    client_id: c.clientId,
    response_type: 'code',
    redirect_uri: 'https://mon-qg.vercel.app/api/auth/callback',
    scope: MS_SCOPE,
    response_mode: 'query'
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
    redirect_uri: 'https://mon-qg.vercel.app/api/auth/callback',
    grant_type: 'authorization_code',
    scope: MS_SCOPE
  });

  try {
    const r = await fetch(tokenUrl, { method: 'POST', body });
    const data = await r.json();
    return { accessToken: data.access_token, refreshToken: data.refresh_token };
  } catch { return null; }
}

// Crée un rendez-vous dans l'agenda Outlook. start/end : "AAAA-MM-JJ" (journée) ou ISO avec heure.
export async function createMsEvent(accessToken, { title, start, end, invites = [] }) {
  const allDay = String(start).length <= 10;
  const tz = 'Europe/Paris';
  const local = (iso) => {
    // « 2026-11-02T10:00:00+01:00 » -> heure locale de Paris sans décalage, comme l'attend Graph avec timeZone
    const d = new Date(iso);
    const p = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d);
    return p.replace(' ', 'T');
  };
  let body;
  if (allDay) {
    const s = String(start).slice(0, 10);
    const e = new Date(s + 'T00:00:00Z'); e.setUTCDate(e.getUTCDate() + 1);
    body = { subject: title, isAllDay: true, start: { dateTime: s + 'T00:00:00', timeZone: tz }, end: { dateTime: e.toISOString().slice(0, 10) + 'T00:00:00', timeZone: tz } };
  } else {
    const fin = end || new Date(new Date(start).getTime() + 60 * 60000).toISOString();
    body = { subject: title, start: { dateTime: local(start), timeZone: tz }, end: { dateTime: local(fin), timeZone: tz } };
  }
  // Avec des invités, Outlook envoie lui-même l'invitation à chacun.
  if (invites.length) body.attendees = invites.map((address) => ({ emailAddress: { address }, type: 'required' }));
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
