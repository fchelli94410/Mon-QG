// /api/home?op=papiers-manquants (règles : compta/preuves/papiers-manquants.js, lot papiers-manquants-1).
// GET : les papiers introuvables et ce que l'utilisateur a dit de chacun ; lecture ratée = 503, jamais « aucun papier manquant ». POST :
// enregistre ou annule son choix, personne connectée seulement, historique jamais raccourci. Un chiffre provisoire n'est lu que par cette
// route : aucun calcul, aucune déclaration, aucun robot ne lit ces deux clés ; aucun programme ne pose un choix (essai bloquant :
// tests/papiers-manquants-etanche.test.js). Journal du serveur : action, code et nombre d'essais seulement, jamais un montant.
import { depotSupabase } from './_pieces.js';
import { enregistrerChoix, valeurDe } from './_compta_ecriture_personne.js';
import { readBody } from './_lib.js';
import { appliquer, demandeLue, vuePapiers } from '../compta/preuves/papiers-manquants.js';

export const CLE_LISTE = 'provisoire-papiers', CLE_CHOIX = 'provisoire-papiers-choix';
/** messages de l'écran, en mots fixes */
const MESSAGES = /** @type {Record<string, string>} */ ({ 400: 'Choix refusé, rien n’est enregistré.', 409: 'La liste a changé depuis l’affichage, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les choix rangés sont illisibles, rien n’est enregistré.', 503: 'Le choix n’a pas pu être enregistré, réessayez.', erreur: 'Le choix n’a pas pu être préparé, rien n’est enregistré.', 'liste-absente': 'La liste des papiers manquants n’est pas encore chargée, rien n’est enregistré.', 'liste-illisible': 'La liste des papiers manquants est illisible, rien n’est enregistré.', 'choix-change': 'Un choix plus récent existe déjà pour ce papier, rien n’est enregistré.', 'papier-trouve': 'Le vrai papier a été trouvé, il n’y a plus rien à décider.', 'montant-manquant': 'Pour avancer, indiquez le montant provisoire.', 'montant-en-trop': 'Ce papier ne porte aucun montant, rien n’est enregistré.' });

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, isLoggedIn, ...o }) {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn(requete)) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut choisir.' });
  /** @type {any} */ let q = null;
  try { q = demandeLue(await readBody(requete)); } catch { q = null; }
  if (!q) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  const r = await enregistrerChoix({ cle: CLE_CHOIX, source: q.annuler ? null : CLE_LISTE, preparer: (choix, liste, le) => appliquer({ q, liste, choix, le }) }, o);
  const deja = !r.code && !(r.ecrits || []).length;
  console.log('papiers-manquants', q.annuler ? 'annuler' : 'enregistrer', r.code || (deja ? 'deja' : 'ok'), r.essais);
  if (r.code) return send(res, r.statut, { ok: false, code: r.code, message: MESSAGES[r.code] || MESSAGES[r.statut] });
  return send(res, 200, { ok: true, code: null, deja });
}

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} d depot, porte et date : remplacés par les tests seulement
 */
export async function opPapiersManquants(requete, res, { send, guard, isLoggedIn, ...o }) {
  if (requete.method === 'POST') return enregistrer(requete, res, { send, isLoggedIn, ...o });
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const depot = o.depot || depotSupabase();
  /** @type {any[]} */ let lus;
  try { lus = await Promise.all([CLE_LISTE, CLE_CHOIX].map((c) => depot.etatLireMaj(c))); } catch { console.warn('papiers-manquants lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  const r = vuePapiers(valeurDe(lus[0]), valeurDe(lus[1]));
  console.log('papiers-manquants', r.code || 'a-jour', r.lignes ? r.lignes.length : '-', r.partis.length);
  return send(res, 200, r);
}
