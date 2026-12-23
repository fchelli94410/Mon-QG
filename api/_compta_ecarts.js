// /api/home?op=ecarts-constates, pour l'écran « Valider malgré l'écart » (règles : compta/preuves/ecarts-constates.js, lot EC-1).
// GET : la liste des écarts des comptes déclarés et les choix, rien d'écrit ; lecture ratée = 503, jamais « aucun écart ». POST : enregistre
// ou annule UN choix de l'utilisateur connecté dans ecarts-choix, historique jamais raccourci. Aucun robot n'écrit ces choix, aucun calcul
// ne les lit. Journal du serveur : action, code et nombre d'essais seulement.
import { depotSupabase } from './_pieces.js';
import { enFile, porteEcriture } from './_porte.js';
import { readBody } from './_lib.js';
import { tauxFiscal } from './_fiscalite.js';
import { appliquer, demandeLue, trie, vueEcarts } from '../compta/preuves/ecarts-constates.js';

export const CLE_LISTE = 'ecarts-constates', CLE_CHOIX = 'ecarts-choix';
const ESSAIS = 5;
/** messages de l'écran, en mots fixes */
const MESSAGES = /** @type {Record<string, string>} */ ({ 400: 'Choix refusé, rien n’est enregistré.', 409: 'La liste a changé depuis l’affichage, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les choix rangés sont illisibles, rien n’est enregistré.', 503: 'Le choix n’a pas pu être enregistré, réessayez.', erreur: 'Le choix n’a pas pu être préparé, rien n’est enregistré.', 'liste-absente': 'La liste des écarts n’est pas encore chargée, rien n’est enregistré.', 'liste-illisible': 'La liste des écarts est illisible, rien n’est enregistré.', 'choix-change': 'Un choix plus récent existe déjà pour cet écart, rien n’est enregistré.' });

/** taux cités à l'écran, lus dans config/fiscalite.json ; illisibles = null, la phrase se dit alors sans chiffre */
function majorations() { try { return { bonne_foi: tauxFiscal('majorationsRappel', 'bonneFoi'), deliberee: tauxFiscal('majorationsRappel', 'deliberee') }; } catch { return null; } }

/** une lecture de la base en échec se distingue d'une erreur du programme @template T @param {Promise<T>} p @returns {Promise<T>} */
const lecture = (p) => p.catch(() => { throw Object.assign(new Error('lecture'), { lecture: true }); });
const valeurDe = (/** @type {any} */ lu) => (lu ? lu.valeur : null);

/** tout est relu et recontrôlé à chaque essai @param {any} q @param {any} o
 * @returns {Promise<{ statut: number, code: string | null, deja?: boolean, essais: number }>} */
async function ranger(q, o) {
  const depot = o.depot || depotSupabase();
  for (let essais = 1; essais <= ESSAIS; essais++) {
    const [lu, liste] = await lecture(Promise.all([depot.etatLireMaj(CLE_CHOIX), q.annuler ? null : depot.etatLireMaj(CLE_LISTE)]));
    /** @type {any} */ const r = appliquer({ q, liste: valeurDe(liste), choix: valeurDe(lu), le: (o.maintenant || (() => new Date().toISOString()))() });
    if (r.code) return { statut: r.statut, code: r.code, essais };
    if (r.deja) return { statut: 200, code: null, deja: true, essais };
    let ecrit;
    try { ecrit = await depot.etatEcrireSi(CLE_CHOIX, r.valeur, lu ? lu.maj : null); } catch { // réponse perdue ? notre changement est dans l'historique, ou rien n'est dit enregistré
      const relu = valeurDe(await lecture(depot.etatLireMaj(CLE_CHOIX)));
      ecrit = !!relu && Array.isArray(relu.historique) && relu.historique.some((/** @type {any} */ x) => trie(x) === trie(r.entree));
      if (!ecrit) return { statut: 503, code: 'ecriture-ratee', essais };
    }
    if (ecrit) return { statut: 200, code: null, deja: false, essais };
  }
  return { statut: 503, code: 'occupe', essais: ESSAIS };
}

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, isLoggedIn, ...o }) {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn(requete)) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut choisir.' });
  /** @type {any} */ let b = null;
  try { b = await readBody(requete); } catch { b = null; }
  const q = demandeLue(b);
  if (!q) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  /** @type {any} */ let r;
  try { await (o.porte || porteEcriture)(); } catch { r = { statut: 423, code: 'sauvegarde', essais: 0 }; }
  if (!r) try { r = await enFile(CLE_CHOIX, () => ranger(q, o)); } catch (e) { r = /** @type {any} */ (e)?.lecture ? { statut: 503, code: 'lecture-ratee', essais: 0 } : { statut: 500, code: 'erreur', essais: 0 }; }
  console.log('ecarts-constates', q.annuler ? 'annuler' : 'enregistrer', r.code || (r.deja ? 'deja' : 'ok'), r.essais);
  return send(res, r.statut, r.statut === 200 ? { ok: true, code: null, deja: r.deja } : { ok: false, code: r.code, message: MESSAGES[r.code] || MESSAGES[r.statut] });
}

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} d depot, porte et date : remplacés par les tests seulement
 */
export async function opEcarts(requete, res, { send, guard, isLoggedIn, ...o }) {
  if (requete.method === 'POST') return enregistrer(requete, res, { send, isLoggedIn, ...o });
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const depot = o.depot || depotSupabase();
  /** @type {any[]} */ let lus;
  try { lus = await Promise.all([CLE_LISTE, CLE_CHOIX].map((c) => depot.etatLireMaj(c))); } catch { console.warn('ecarts-constates lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  const r = vueEcarts(valeurDe(lus[0]), valeurDe(lus[1]));
  console.log('ecarts-constates', r.code || 'a-jour', r.lignes ? r.lignes.length : '-', r.partis.length);
  return send(res, 200, { ...r, majorations: majorations() });
}
