// Lot 52d : le journal de la recette est public. Un écart entre deux jeux de vraies valeurs se dit par son chemin seulement,
// jamais par la valeur attendue ni trouvée (assert.deepEqual imprime les deux). Même sévérité que deepEqual strict.
import { isDeepStrictEqual } from 'node:util';

const objet = (/** @type {any} */ x) => x !== null && typeof x === 'object';

/** Chemin du premier écart, null si tout est égal. @param {any} attendu @param {any} trouve @param {string} [chemin] @returns {string|null} */
export function premierEcart(attendu, trouve, chemin = '') {
  if (isDeepStrictEqual(attendu, trouve)) return null;
  if (objet(attendu) && objet(trouve) && Array.isArray(attendu) === Array.isArray(trouve)) {
    for (const k of new Set([...Object.keys(attendu), ...Object.keys(trouve)])) {
      const ici = chemin ? `${chemin}.${k}` : k;
      if (Object.hasOwn(attendu, k) !== Object.hasOwn(trouve, k)) return ici + (Object.hasOwn(attendu, k) ? ' (absent)' : ' (en trop)');
      const e = premierEcart(attendu[k], trouve[k], ici);
      if (e) return e;
    }
  }
  return chemin || '(tout)';
}

/** Vraies données lues en JSON : illisible = message fixe, jamais un extrait. @param {string} texte @param {string} nom */
export function lireJson(texte, nom) {
  try { return JSON.parse(texte); } catch { throw new Error(`${nom} : texte illisible (pas du JSON)`); }
}
