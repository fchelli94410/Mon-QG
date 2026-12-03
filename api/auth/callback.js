// Retour de Microsoft après la connexion Outlook : les codes d'accès sont rangés dans des cookies protégés,
// puis on revient sur l'appli (aucun code dans l'adresse).
import { isLoggedIn } from '../_lib.js';
import { exchangeCodeForToken, checkMsState, saveMsCookies } from '../_ms.js';

export default async function handler(req, res) {
  const back = (q) => res.redirect(302, '/?' + q);
  if (!isLoggedIn(req)) return back('outlook_error=login');
  const { code, error, state } = req.query;

  if (!checkMsState(req, res, state)) return back('outlook_error=state');
  if (error) return back('outlook_error=' + encodeURIComponent(error));
  if (!code) return back('outlook_error=no_code');

  const tokens = await exchangeCodeForToken(code);
  if (!tokens) return back('outlook_error=token_failed');

  saveMsCookies(res, tokens);
  // 03/12 : la nouvelle connexion (avec ses nouveaux droits) sert tout de suite au tri des mails
  if (tokens.refreshToken) await import('../_tri.js').then((t) => t.garderConnexion(tokens.refreshToken, { force: true })).catch((e) => console.warn('tri connexion', e.message));
  return back('outlook=ok');
}
