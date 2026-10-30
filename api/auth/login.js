// GET    /api/auth/login -> adresse de connexion Microsoft (avec jeton anti-usurpation)
// DELETE /api/auth/login -> déconnecte Outlook sur cet appareil
import { guard, send } from '../_lib.js';
import { getMsAuthUrl, newMsState, clearMsCookies } from '../_ms.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method === 'DELETE') {
    clearMsCookies(res);
    return send(res, 200, { ok: true });
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });

  const r = await getMsAuthUrl(newMsState(res));
  if (r.error) return send(res, 500, { error: r.error });
  return send(res, 200, { authUrl: r.url });
}
