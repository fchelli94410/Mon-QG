// Lot sejours-principal-1 (27/12/2026) : partage par nuits d'un séjour commencé avant le 1er janvier et fini dans l'exercice, une seule règle pour
// l'autre profil (journal-autre-profil.js) et le profil principal (journal-plateformes.js). Règle : config/decisions-compta.json ›
// lmnp-sejours-a-cheval. Même part qu'à la clôture (418, regularisation.js). Fonctions pures, montants en centimes.
import { partNuits } from './regularisation.js';
import { LONG_SEJOUR } from './sejours-a-recevoir.js';

/** raison portée par la ligne du compte de la plateforme : ce qui y reste après le versement entier ; un versement daté
 * d'avant l'exercice peut arriver en banque avant ou après le 1er janvier */
export const PART_AVANT = 'séjour partagé par nuits : la part des nuits d\'avant reste au compte de la plateforme, à prouver';
export const PART_PAYEE_AVANT = 'séjour partagé par nuits, versement daté d\'avant l\'exercice : la part d\'avant ou celle de l\'exercice reste au compte de la plateforme, selon la date du crédit en banque, à prouver';

/** part des nuits d'avant l'exercice d'un séjour à cheval sur l'ouverture ; null = pas de partage : doute sur la ligne, numéro absent ou sur
 * plusieurs lignes de séjour, net nul ou négatif, long séjour Airbnb peut-être payé par mensualités
 * @param {any} l @param {any[]} lignes toutes les lignes du document @param {string} pf @param {string} debutAn */
export function partAvant(l, lignes, pf, debutAn) {
  const jours = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(b) - Date.parse(a)) / 864e5, avant = jours(l.debut, debutAn), nuits = jours(l.debut, l.fin);
  if (avant <= 0 || l.doutes.length || !l.code || l.net <= 0 || lignes.some((x) => x !== l && x.code === l.code && x.sejour !== false) || (pf === 'airbnb' && nuits >= LONG_SEJOUR)) return null;
  return { source: String(l.cle), brut: partNuits(l.brut, avant, nuits), net: partNuits(l.net, avant, nuits), nuits_avant: avant, nuits };
}
