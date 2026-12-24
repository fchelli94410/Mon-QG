// /api/home?op=attestation-hors-suivis&e=<entité>&an=<exercice> (lot A77g5 ; règles : compta/preuves/attestation-hors-suivis.js).
// GET : comptes que le journal ne lit pas, questions, réponses et jugement, rien d'écrit ; lecture ratée = 503, jamais « sans réponse ».
// POST : réponse de la personne connectée, ou son annulation ; aucun robot ni jeton ne répond ; date et auteur posés ici. Historique jamais
// raccourci. Journal du serveur : entité, exercice, action et code seulement.
import { depotSupabase } from './_pieces.js';
import { enregistrerChoix, valeurDe } from './_compta_ecriture_personne.js';
import { readBody } from './_lib.js';
import { CONFIG_ATTESTATION, appliquerReponse, demandeLue, paypalLu, vueAttestation } from '../compta/preuves/attestation-hors-suivis.js';

export const cleDe = (/** @type {string} */ entite, /** @type {number} */ an) => `attestation-hors-suivis:${entite}:${an}`;
/** messages de l'écran, en mots fixes */
const MESSAGES = /** @type {Record<string, string>} */ ({ 400: 'Réponse refusée, rien n’est enregistré.', 409: 'La liste des comptes a changé depuis l’affichage, rien n’est enregistré.', 423: 'La sauvegarde n’est pas à jour, rien n’est enregistré.', 500: 'Les réponses rangées sont illisibles, rien n’est enregistré.', 503: 'La réponse n’a pas pu être enregistrée, réessayez.', 'exercice-ouvert': 'L’année n’est pas finie, rien n’est enregistré.', 'liste-absente': 'La liste des comptes de cette année n’est pas prête, rien n’est enregistré.', 'entite-hors-lot': 'Aucune réponse n’est possible pour cette société, rien n’est enregistré.', erreur: 'La réponse n’a pas pu être préparée, rien n’est enregistré.' });
const connue = (/** @type {any} */ cfg, /** @type {string} */ e) => [cfg.entites, cfg.hors_lot].some((x) => x && Object.hasOwn(x, e));

/** entité et exercice de l'adresse, un seul de chaque, connus @param {string} url @param {any} cfg */
function adresseLue(url, cfg) {
  const p = new URL(url, 'http://x').searchParams, [es, ans] = [p.getAll('e'), p.getAll('an')];
  return es.length === 1 && ans.length === 1 && /^\d{4}$/.test(ans[0]) && connue(cfg, es[0]) ? { entite: es[0], an: Number(ans[0]) } : null;
}

/** @param {any} requete @param {any} res @param {any} d */
async function enregistrer(requete, res, { send, isLoggedIn, cfg = CONFIG_ATTESTATION, ...o }) {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn(requete)) return send(res, 401, { ok: false, code: 'login', message: 'Seule la personne connectée peut répondre.' });
  /** @type {any} */ let b = null;
  try { b = await readBody(requete); } catch { b = null; }
  const q = demandeLue(b);
  if (!q || !connue(cfg, q.entite)) return send(res, 400, { ok: false, code: 'demande-illisible', message: MESSAGES[400] });
  const r = await enregistrerChoix({ cle: cleDe(q.entite, q.an), source: null, preparer: (valeur, _source, le) => appliquerReponse({ q, valeur, cfg, le }) }, o), deja = !r.code && !(r.ecrits || []).length;
  console.log('attestation-hors-suivis', q.entite, q.an, q.annuler ? 'annuler' : 'enregistrer', r.code || (deja ? 'deja' : 'ok'), r.essais);
  return send(res, r.statut, r.code ? { ok: false, code: r.code, message: MESSAGES[r.code] || MESSAGES[r.statut] } : { ok: true, code: null, deja });
}

/** jeu actif PayPal de l'exercice, sans jeu si la base des faits n'est pas branchée @param {any} o @param {any} depot @param {number} an */
async function lirePaypal(o, depot, an) {
  const faits = o.faits || (await import('./_compta_base.js')).faitsDe(depot);
  return faits ? faits.jeuActif('paypal', an) : null;
}

/**
 * @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, faits?: any, cfg?: any, porte?: () => Promise<any>, maintenant?: () => string }} d depot, faits, réglage, porte et date : remplacés par les tests seulement
 */
export async function opAttestation(requete, res, { send, guard, isLoggedIn, ...o }) {
  if (requete.method === 'POST') return enregistrer(requete, res, { send, isLoggedIn, ...o });
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const cfg = o.cfg || CONFIG_ATTESTATION, a = adresseLue(requete.url, cfg);
  if (!a) return send(res, 400, { error: 'adresse', message: 'Entité ou année illisible' });
  const depot = o.depot || depotSupabase();
  /** @type {any[]} */ let lus;
  try { lus = await Promise.all([depot.etatLireMaj(cleDe(a.entite, a.an)), lirePaypal(o, depot, a.an)]); } catch { console.warn('attestation-hors-suivis', a.entite, a.an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  const r = vueAttestation({ valeur: valeurDe(lus[0]), cfg, ...a, lectures: { paypal: paypalLu(lus[1], a.an) } });
  console.log('attestation-hors-suivis', a.entite, a.an, r.jugement.statut, r.jugement.raisons.length);
  return send(res, 200, r);
}
