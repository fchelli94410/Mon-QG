// GET    /api/login -> suis-je connecté ?
// POST   /api/login -> vérifie le mot de passe et ouvre la session (cookie sécurisé, 1 an)
// DELETE /api/login -> se déconnecter
import { config, isLoggedIn, checkPassword, setSessionCookie, clearSessionCookie, send, readBody, lectureSeule, checkRobot, setLectureCookie } from './_lib.js';
import { cookieEcran, vientDuRobotEcran } from './_session_ecran.js';
import { cleEssais, lireEssais, noterEchec, effacerEssais, bloque } from './_essais.js';

export default async function handler(req, res) {
  const { password, token } = config();
  if (req.method === 'GET') {
    const lecture = !isLoggedIn(req) && lectureSeule(req);
    return send(res, 200, { loggedIn: isLoggedIn(req) || lecture, lectureSeule: lecture, configured: !!(password && token) });
  }
  if (req.method === 'POST') {
    if (!password) return send(res, 500, { error: 'config', message: 'APP_PASSWORD manquant sur Vercel.' });
    const body = await readBody(req);
    // 23/12 (étape 49) : robot d'écran, reconnu par le jeton signé de GitHub ; avant le compteur d'essais, qui ne concerne que le mot de passe
    if (body.ecran === true) {
      if (!token || !(await (await import('./_direct.js')).vientDeGithub(req)) || !vientDuRobotEcran(req)) return send(res, 401, { error: 'refuse', message: 'Refusé.' });
      res.setHeader('Set-Cookie', cookieEcran({ token, password }));
      return send(res, 200, { loggedIn: true, lectureSeule: true });
    }
    // 04/12 : 10 essais faux en 15 min depuis la même adresse → bloqué 15 min (api/_essais.js)
    const cle = cleEssais(req);
    const e = await lireEssais(cle);
    if (bloque(e)) return send(res, 429, { error: 'trop', message: 'Trop d’essais : réessaie dans 15 minutes.' });
    // 04/12 : robot de test d'écran (lecture seule, accord de Franck) ; un faux secret compte comme un essai raté
    if (body.robot !== undefined) {
      if (!checkRobot(body.robot)) { await noterEchec(cle, e); return send(res, 401, { error: 'password', message: 'Refusé.' }); }
      setLectureCookie(res);
      return send(res, 200, { loggedIn: true, lectureSeule: true });
    }
    if (!checkPassword(body.password)) {
      await new Promise((r) => setTimeout(r, 800)); // freine les essais au hasard
      await noterEchec(cle, e);
      return send(res, 401, { error: 'password', message: 'Mot de passe incorrect.' });
    }
    if (e) await effacerEssais(cle);
    setSessionCookie(res);
    return send(res, 200, { loggedIn: true });
  }
  if (req.method === 'DELETE') {
    clearSessionCookie(res);
    return send(res, 200, { loggedIn: false });
  }
  res.setHeader('Allow', 'GET, POST, DELETE');
  return send(res, 405, { error: 'method' });
}
