// POST /api/event { title, start, end, invites } (connexion Outlook lue dans les cookies de l'appareil)
// -> crée le rendez-vous directement dans l'agenda Outlook de Franck (rien dans Notion).
import { guard, send, readBody } from './_lib.js';
import './_souvenirs.js'; // 17/11 : toute page écrite part tout de suite dans l'index (mémoire)
import { getMsToken, createMsEvent, readMsCookies, saveMsCookies, clearMsCookies } from './_ms.js';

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

  const ck = readMsCookies(req);
  let r = ck.access ? await createMsEvent(ck.access, ev) : { expired: true };
  if (r.expired && ck.refresh) {
    const t = await getMsToken(ck.refresh);
    if (!t) return send(res, 502, { error: 'outlook', message: 'Outlook injoignable pour le moment.' });
    if (t.invalid) clearMsCookies(res);
    else { saveMsCookies(res, t); r = await createMsEvent(t.accessToken, ev); }
  }
  if (r.expired) return send(res, 401, { error: 'outlook', message: 'Outlook n’est pas connecté.' });
  if (r.forbidden) return send(res, 403, { error: 'outlook', message: 'Outlook n’autorise pas encore l’écriture : reconnecte Outlook dans Réglages.' });
  if (r.error) return send(res, 502, { error: 'outlook', message: r.error });
  return send(res, 201, { id: r.id });
}
