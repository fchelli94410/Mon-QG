// Lot PP4 (24/12/2026) : crédits de banque expliqués par un retrait du compte PayPal de l'exploitant (jeu « paypal-banque »). Fonction pure,
// montants en centimes. Choix : config/decisions-compta.json › lmnp-plateforme-recu-exploitant (« Un virement de ce compte vers la banque est
// une opération de l'exploitant ») ; cas : docs/lancements/LOT-PP4.json.
//  - même montant, crédit de 0 à « delai_jours » après le retrait ; un seul candidat de chaque côté, sinon rien : jamais un jumeau choisi ;
//  - sont comptées toutes les lignes de la règle, quel que soit leur statut, celles qu'aucune règle n'a reconnues, et tous les retraits, « à prouver » compris ;
//  - seulement une ligne que le juge des pièces laisse « à prouver » sans aucune pièce : annulation, pièce candidate ou verdict absent = jamais reliée ;
//  - part d'une ligne détaillée ou ligne présente deux fois au classement : jamais reliée ;
//  - relevé en doute (raison sans fait), jeu d'une autre version ou de forme inattendue : rien n'est relié ;
//  - les débits ne sont pas reliés ici : la facture tranche.
// Limites : un crédit de début janvier dont le retrait date de l'exercice d'avant n'est pas relié ; une recette reçue sur PayPal et jamais écrite
// ne se voit pas ici ; un virement d'un second compte PayPal du même montant qu'un retrait parti vers une banque non suivie serait pris pour lui
// (471 vers 108, aucun effet sur le résultat).
import { createRequire } from 'node:module';
import { VERSION_PAYPAL_BANQUE } from '../faits/paypal-banque.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
/** réglages du lien (leur empreinte va dans les sources du journal) */
export const CONFIG_PAYPAL_LIEN = req('../../config/paypal-lien.json');
/** jours du retrait au crédit, négatif si le crédit est avant */
const ecart = (/** @type {string} */ retrait, /** @type {string} */ credit) => (Date.parse(`${credit}T00:00:00Z`) - Date.parse(`${retrait}T00:00:00Z`)) / 864e5;

/** retraits du jeu, ou null s'il ne peut rien prouver @param {any} jeu @param {number} an */
function retraitsDe(jeu, an) {
  const v = jeu && jeu.valeur;
  if (!v || v.version_code !== VERSION_PAYPAL_BANQUE || !Array.isArray(v.mouvements) || !Array.isArray(v.a_prouver) || v.a_prouver.some((/** @type {any} */ x) => !x || !x.fait)) return null;
  const m = v.mouvements;
  if (m.some((/** @type {any} */ x) => !x || !x.fait || !dateOk(x.date) || !x.date.startsWith(`${an}-`) || !Number.isSafeInteger(x.montant)) || new Set(m.map((/** @type {any} */ x) => x.fait)).size !== m.length) return null;
  const douteux = new Set(v.a_prouver.map((/** @type {any} */ x) => x.fait));
  return m.filter((/** @type {any} */ x) => x.sens === 'vers-banque').map((/** @type {any} */ x) => ({ date: x.date, montant: -x.montant, fait: String(x.fait), sain: !x.raison && !douteux.has(x.fait) }));
}

/**
 * Crédits de banque reliés à un seul retrait PayPal sans raison « à prouver ».
 * @param {{ an: number, jeu: { valeur: any } | null | undefined, classement: any[] | null | undefined }} e jeu : jeu actif « paypal-banque » ; classement : toutes les lignes du jeu « classement »
 * @param {{ regle_credit: string, delai_jours: number }} [r] @returns {Map<string, string>} identifiant d'unité → opération PayPal en face ; vide = rien de relié
 */
export function creditsPaypal({ an, jeu, classement }, r = CONFIG_PAYPAL_LIEN) {
  const retraits = retraitsDe(jeu, an), lignes = (classement || []).filter((u) => u && u.regle === r.regle_credit);
  if (!retraits || lignes.some((u) => !u.id || !dateOk(u.date) || !Number.isSafeInteger(u.montant))) return new Map();
  const face = (/** @type {any} */ u, /** @type {any} */ x) => { const j = ecart(x.date, u.date); return u.montant > 0 && x.montant === u.montant && j >= 0 && j <= r.delai_jours; };
  const ligneDe = (/** @type {any} */ u) => String(u.id).split('#')[0], parts = new Map();
  for (const u of classement || []) if (u && u.id) parts.set(ligneDe(u), (parts.get(ligneDe(u)) || 0) + 1);
  const jumelles = (classement || []).filter((u) => u && (u.regle === r.regle_credit || (u.regle ?? null) === null) && dateOk(u.date)), sansPiece = (/** @type {any} */ u) => u.verdict === 'a-prouver' && Array.isArray(u.pieces) && !u.pieces.length;
  return new Map(lignes.flatMap((u) => {
    const siens = retraits.filter((/** @type {any} */ x) => face(u, x));
    const seul = String(u.id).endsWith('#0') && parts.get(ligneDe(u)) === 1 && sansPiece(u) && siens.length === 1 && siens[0].sain && jumelles.filter((y) => face(y, siens[0])).length === 1;
    return seul ? [/** @type {[string, string]} */ ([String(u.id), siens[0].fait])] : [];
  }));
}
