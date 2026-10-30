// POST /api/event { ms_token, ms_refresh, title, start, end, invites }
// -> crée le rendez-vous directement dans l'agenda Outlook de Franck (rien dans Notion).
import { guard, send, readBody } from './_lib.js';
import { getMsToken, createMsEvent } from './_ms.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'method' });
  }
  const b = await readBody(req);
  const title = String(b.title || '').trim().slice(0, 300);
  const start = String(b.start || '');
  if (!title) return send(res, 400, { error: 'input', message: 'Donne un titre.' });
  if (!/^\d{4}-\d{2}-\d{2}/.test(start)) return send(res, 400, { error: 'input', message: 'Choisis une date.' });
  const invites = (Array.isArray(b.invites) ? b.invites : []).map((x) => String(x).trim()).filter(Boolean);
  if (invites.length > 20) return send(res, 400, { error: 'input', message: '20 invités maximum.' });
  const bad = invites.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (bad) return send(res, 400, { error: 'input', message: `Adresse e-mail incorrecte : ${bad}` });
  const ev = { title, start, end: b.end ? String(b.end) : null, invites };

  let tokens = null;
  let r = b.ms_token ? await createMsEvent(String(b.ms_token), ev) : { expired: true };
  if (r.expired && b.ms_refresh) {
    tokens = await getMsToken(String(b.ms_refresh));
    if (tokens) r = await createMsEvent(tokens.accessToken, ev);
  }
  if (r.expired) return send(res, 401, { error: 'outlook', message: 'Outlook n’est pas connecté.' });
  if (r.forbidden) return send(res, 403, { error: 'outlook', message: 'Outlook n’autorise pas encore l’écriture : reconnecte Outlook dans Réglages.' });
  if (r.error) return send(res, 502, { error: 'outlook', message: r.error });
  return send(res, 201, { id: r.id, ...(tokens ? { ms_tokens: tokens } : {}) });
}
