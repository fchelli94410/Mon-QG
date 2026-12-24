// /api/home?op=fec-causes&an=<année> (lot 63h, étape 63 ; règles : compta/preuves/fec-causes-ecrites.js). GET : les causes d'écart avec le
// cabinet proposées par Claude et celles validées, rien d'écrit. POST : la personne connectée valide ou annule des causes, tout ou rien, dans
// fec-causes-ecrites:<an>, historique jamais raccourci. Aucun robot n'écrit cette clé ; aucun calcul ne la lit avant le branchement dans le
// journal de la location meublée. Journal du serveur : action, code et nombres seulement.
import { depotSupabase } from './_pieces.js';
import { readBody } from './_lib.js';
import { enregistrerChoix, valeurDe } from './_compta_ecriture_personne.js';
import { appliquerCauses, demandeCauses, vueCauses } from '../compta/preuves/fec-causes-ecrites.js';

/** clés d'une année : propositions, puis validées */
export const cles = (/** @type {number} */ an) => [`fec-causes-proposees:${an}`, `fec-causes-ecrites:${an}`];
const MESSAGES = /** @type {Record<string, string>} */ ({ 400: 'Demande refusée, rien n’est enregistré.', 409: 'Les causes ont changé depuis l’affichage, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les causes rangées sont illisibles, rien n’est enregistré.', 503: 'La base ne répond pas, réessayez.', erreur: 'Erreur du programme, rien n’est enregistré.', 'ligne-deja-citee': 'Une ligne est déjà expliquée par une autre cause, rien n’est enregistré.' });

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, an, ...o }) {
  /** @type {any} */ let b = null;
  try { b = await readBody(requete); } catch { b = null; }
  const demande = demandeCauses(b), [source, cle] = cles(an);
  if (!demande) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  const r = await enregistrerChoix({ cle, source: demande.annuler ? null : source, preparer: (ecrites, proposees, le) => appliquerCauses({ demande, proposees, ecrites, an, le }) }, o);
  const ecrits = r.ecrits || [], deja = !r.code && !ecrits.length;
  console.log('fec-causes', demande.annuler ? 'annuler' : 'valider', r.code || (deja ? 'deja' : 'ok'), r.essais);
  if (r.code) return send(res, r.statut, { ok: false, code: r.code, id: r.id || null, message: MESSAGES[r.code] || MESSAGES[r.statut] });
  return send(res, 200, { ok: true, code: null, deja, ecrits });
}

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} d depot, porte et date : remplacés par les essais
 */
export async function opFecCauses(requete, res, { send, guard, isLoggedIn, ...o }) {
  const post = requete.method === 'POST';
  if (post && (typeof isLoggedIn !== 'function' || !isLoggedIn(requete))) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut valider.' });
  if (!post && !guard(requete, res)) return undefined;
  if (!post && requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const lu = new URL(requete.url, 'http://x').searchParams.get('an'), an = /^20\d\d$/.test(lu || '') ? Number(lu) : null;
  if (!an) return send(res, 400, { ok: false, code: 'annee-illisible', message: 'Année illisible.' });
  if (post) return enregistrer(requete, res, { send, an, ...o });
  const depot = o.depot || depotSupabase();
  /** @type {any[]} */ let lus;
  try { lus = await Promise.all(cles(an).map((c) => depot.etatLireMaj(c))); } catch { console.warn('fec-causes lecture-ratee'); return send(res, 503, { error: 'base', message: MESSAGES[503] }); }
  const r = vueCauses(valeurDe(lus[0]), valeurDe(lus[1]), an);
  console.log('fec-causes', r.code || 'a-jour', r.proposees ? r.proposees.length : '-', r.partis.length);
  return send(res, 200, r);
}
