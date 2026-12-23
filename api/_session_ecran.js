// Session du robot d'écran (lot session-ecran-1, 23/12/2026, étape 49, É-E8) : échangée contre le jeton signé de GitHub
// (POST /api/login { ecran: true }, seulement depuis .github/workflows/ecran.yml sur main). 30 minutes, lecture seule, LISTE FERMÉE :
// une opération nouvelle reste refusée tant qu'elle n'est pas écrite ici. Module pur : ni base, ni réseau.
import crypto from 'node:crypto';
import { DEPOT, IDS_SOCIETES } from './_config.js';

export const COOKIE_ECRAN = 'qg_ecran';
export const DUREE_S = 1800;

/** Lectures permises → pour chacune, les paramètres contrôlés et leurs valeurs, à la lettre (undefined = peut manquer). Ce qui n'est
 * pas ici est refusé : coeur&vue=jour écrit (questions triées) ; compta-etat&s=reglages rend des numéros de compte. */
const LECTURES = /** @type {Record<string, Record<string, (string | undefined)[]>>} */ ({
  coeur: { vue: ['huit', 'fiche8'] },
  'a-toi': {}, 'papiers-a-valider': {}, 'pieces-recherche': {},
  'compta-etat': { s: ['liste', 'lmnp', 'perso', ...IDS_SOCIETES], vue: [undefined, 'photo', 'fraicheur'] }
});
/** Adresses que vercel.json réécrit vers /api/home, avec l'opération servie. */
const REECRITES = new Map([['/api/compta-etat', 'compta-etat']]);

// la clé mêle deux secrets du serveur : un cookie volé ne permet pas de deviner le mot de passe hors ligne
const signer = (/** @type {{ token: string, password: string }} */ { token, password }, /** @type {string} */ fin) => crypto.createHmac('sha256', crypto.createHmac('sha256', token).update('mon-qg-ecran-v1|' + password).digest()).update(fin).digest('hex');

/** En-tête Set-Cookie d'une session neuve. @param {{ token: string, password: string }} secrets @param {number} [maintenant] ms */
export function cookieEcran(secrets, maintenant = Date.now()) {
  const fin = String(Math.floor(maintenant / 1000) + DUREE_S);
  return `${COOKIE_ECRAN}=${fin}.${signer(secrets, fin)}; Path=/; Max-Age=${DUREE_S}; HttpOnly; Secure; SameSite=Strict`;
}

/** Ce cookie ouvre-t-il encore une session ? @param {string} valeur @param {{ token: string, password: string }} secrets @param {number} [maintenant] ms */
export function sessionEcran(valeur, secrets, maintenant = Date.now()) {
  const m = /^(\d{10})\.([0-9a-f]{64})$/.exec(valeur);
  if (!m || !secrets.token || !secrets.password) return false;
  const reste = Number(m[1]) - maintenant / 1000;
  return reste > 0 && reste <= DUREE_S && crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(signer(secrets, m[1])));
}

/** Demande permise à cette session ? Chaque paramètre contrôlé doit être unique, et le même dans l'adresse et dans req.query (lu d'abord par home.js). @param {any} req */
export function lecturePermise(req) {
  if (req.method !== 'GET') return false;
  let u; try { u = new URL(req.url, 'http://x'); } catch { return false; }
  const reecrite = REECRITES.get(u.pathname), q = req.query || {};
  if (u.pathname !== '/api/home' && !reecrite) return false;
  const seul = (/** @type {string} */ nom, /** @type {string | undefined} */ defaut, /** @type {(string | undefined)[]} */ permis) => {
    const l = u.searchParams.getAll(nom), v = l.length ? l[0] : defaut;
    return l.length < 2 && permis.includes(v) && (q[nom] === undefined || q[nom] === v) ? { v } : null;
  };
  const op = seul('op', reecrite, reecrite ? [reecrite] : Object.keys(LECTURES));
  return !!op && Object.entries(LECTURES[String(op.v)]).every(([nom, permis]) => !!seul(nom, undefined, permis));
}

/** Le jeton (signature DÉJÀ vérifiée par vientDeGithub) vient-il du robot d'écran sur main ? @param {any} req */
export function vientDuRobotEcran(req) {
  try {
    const p = JSON.parse(Buffer.from(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').split('.')[1], 'base64url').toString('utf8'));
    const chemins = [p.workflow_ref, p.job_workflow_ref].filter((c) => c !== undefined && c !== null);
    const attendu = `${DEPOT}/.github/workflows/ecran.yml@refs/heads/main`.toLowerCase();
    return chemins.length > 0 && chemins.every((c) => String(c).toLowerCase() === attendu);
  } catch { return false; }
}
