// Qui peut lancer le tri des mails (D7, audit du 22/12/2026). Avant, /api/tri tournait sans connexion, et la nuit et l'entretien
// s'ouvraient à qui se nommait « vercel-cron » (un nom de navigateur s'imite).
//  - opTri : la route /api/tri. Session connectée (écran du jour) ou robot GitHub (jeton signé) ; sinon 401. Tri ordinaire
//    seulement : ?nuit et ?entretien n'y font plus rien.
//  - lancerHoraire : les 3 horaires de vercel.json, lancés par la fonction privée api/tri-horloge.js (sans adresse publique).
import { isLoggedIn, send } from './_lib.js';
import { vientDeGithub } from './_direct.js';

const vraiTri = async (/** @type {any} */ o) => (await import('./_tri.js')).trierMails(o);
const vraiPassage = async (/** @type {any} */ fn, /** @type {any} */ o) => (await import('./_orga_robots.js')).passageTri(fn, o);
const vraiEntretien = async () => (await import('./_tri.js')).entretienListe();

/** @param {any} req @param {any} res @param {any} [d] remplaçants pour les tests */
export async function opTri(req, res, d = {}) {
  const o = { send, isLoggedIn, vientDeGithub, trierMails: vraiTri, passageTri: vraiPassage, ...d };
  // isLoggedIn et non guard : la session « lecture seule » du robot d'écran ne doit jamais ranger de mails
  const connecte = o.isLoggedIn(req);
  if (!connecte && !(await o.vientDeGithub(req))) return o.send(res, 401, { error: 'login' });
  try {
    // 08/12 (DON1, MES4) : tri:dernier noté ; robots lus au passage du robot, jamais à l'ouverture de l'écran
    const r = await o.passageTri(() => o.trierMails({ nuit: false }), { nuit: false, robots: !connecte });
    return o.send(res, 200, { ok: true, fait: r.fait, statut: r.statut || null, resume: r.resume || r.raison });
  } catch (e) {
    console.warn('tri :', /** @type {any} */ (e).message);
    return o.send(res, 500, { ok: false, message: 'Tri impossible pour le moment.' });
  }
}

/** Nom de l'horaire (clé de « schedules » dans vercel.json) → travail. */
export const HORAIRES = Object.freeze({ 'tri-matin': 'matin', 'tri-nuit': 'nuit', 'tri-entretien': 'entretien' });

/** Une erreur du tri est notée « Raté » par passageTri puis relancée : Vercel garde l'échec dans son historique.
 * @param {string | null} nom @param {any} [d] @returns {Promise<{ code: number, corps: any }>} */
export async function lancerHoraire(nom, d = {}) {
  const o = { env: process.env.VERCEL_ENV || '', trierMails: vraiTri, passageTri: vraiPassage, entretienListe: vraiEntretien, ...d };
  const travail = Object.entries(HORAIRES).find(([n]) => n === nom)?.[1];
  if (!travail) return { code: 400, corps: { ok: false, raison: 'horaire inconnu' } };
  // une version d'essai a déjà pris le verrou de la nuit (13/12) ; Vercel y coupe les horaires par défaut, mais un réglage peut les rallumer
  if (o.env !== 'production') { console.warn('horaire ignoré hors production :', nom); return { code: 200, corps: { ok: true, fait: false, raison: 'hors production' } }; }
  if (travail === 'entretien') { // doublons, petits dossiers, rattachement, sites : son propre passage (ensemble, trop long)
    console.log('entretien de nuit :', JSON.stringify(await o.entretienListe()));
    return { code: 200, corps: { ok: true, fait: true } };
  }
  const nuit = travail === 'nuit';
  const r = await o.passageTri(() => o.trierMails({ nuit }), { nuit, robots: true });
  return { code: 200, corps: { ok: true, fait: r.fait, statut: r.statut || null } };
}
