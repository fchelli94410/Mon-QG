// /api/home?op=ecarts-constates, pour l'écran « Valider malgré l'écart » (règles : compta/preuves/ecarts-constates.js, lots EC-1 et EC-4).
// GET : la liste des écarts des comptes déclarés et les choix, rien d'écrit ; lecture ratée = 503, jamais « aucun écart ». POST : enregistre
// ou annule un choix de l'utilisateur connecté, ou un groupe entier en une seule écriture (tout ou rien), dans ecarts-choix, historique jamais raccourci. Aucun robot n'écrit ces choix, aucun calcul
// ne les lit. Journal du serveur : action, code et nombre d'essais seulement.
import { depotSupabase } from './_pieces.js';
import { enregistrerChoix, valeurDe } from './_compta_ecriture_personne.js';
import { readBody } from './_lib.js';
import { tauxFiscal } from './_fiscalite.js';
import { appliquer, appliquerLot, demandeLue, lotLu, vueEcarts } from '../compta/preuves/ecarts-constates.js';

export const CLE_LISTE = 'ecarts-constates', CLE_CHOIX = 'ecarts-choix';
/** messages de l'écran, en mots fixes */
const MESSAGES = /** @type {Record<string, string>} */ ({ 400: 'Choix refusé, rien n’est enregistré.', 409: 'La liste a changé depuis l’affichage, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les choix rangés sont illisibles, rien n’est enregistré.', 503: 'Le choix n’a pas pu être enregistré, réessayez.', erreur: 'Le choix n’a pas pu être préparé, rien n’est enregistré.', 'liste-absente': 'La liste des écarts n’est pas encore chargée, rien n’est enregistré.', 'liste-illisible': 'La liste des écarts est illisible, rien n’est enregistré.', 'choix-change': 'Un choix plus récent existe déjà pour cet écart, rien n’est enregistré.' });

/** taux cités à l'écran, lus dans config/fiscalite.json ; illisibles = null, la phrase se dit alors sans chiffre */
function majorations() { try { return { bonne_foi: tauxFiscal('majorationsRappel', 'bonneFoi'), deliberee: tauxFiscal('majorationsRappel', 'deliberee') }; } catch { return null; } }

/** une demande ou un groupe, rendus sous la même forme : ce qui s'écrit, avec une entrée d'historique par fiche @param {any} d @param {any} e @returns {any} */
function preparer(d, e) {
  if (d.lot) return appliquerLot({ lot: d.lot, ...e });
  /** @type {any} */ const r = appliquer({ q: d.q, ...e });
  return r.code ? r : { valeur: r.valeur, entrees: r.deja ? [] : [r.entree] };
}

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, isLoggedIn, ...o }) {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn(requete)) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut choisir.' });
  /** @type {any} */ let b = null;
  try { b = await readBody(requete); } catch { b = null; }
  const lot = lotLu(b), q = lot ? null : demandeLue(b);
  if (!lot && !q) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  const annuler = /** @type {any} */ (lot ? lot[0] : q).annuler, demande = lot ? { lot, annuler } : { q, annuler };
  const r = await enregistrerChoix({ cle: CLE_CHOIX, source: annuler ? null : CLE_LISTE, preparer: (choix, liste, le) => preparer(demande, { liste, choix, le }) }, o), ecrits = r.ecrits || [];
  const deja = !r.code && !ecrits.length;
  console.log('ecarts-constates', (annuler ? 'annuler' : 'enregistrer') + (lot ? '-groupe' : ''), r.code || (deja ? 'deja' : 'ok'), r.essais);
  if (r.code) return send(res, r.statut, { ok: false, code: r.code, ...(lot ? { id: r.id || null } : {}), message: MESSAGES[r.code] || MESSAGES[r.statut] });
  return send(res, 200, { ok: true, code: null, deja, ...(lot ? { ecrits } : {}) });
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
