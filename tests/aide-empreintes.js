// Lot 52b-code (étape 52) : empreintes des noms d'autres personnes et de quelques sociétés et lieux (SHA-256 du mot normalisé, 16 signes, sans
// sel). Un prénom se retrouve par essais : elles ne sont donc dans le dépôt public que chiffrées (tests/donnees/empreintes-noms.json.enc).
// Sans la clé : listes vides, et les essais disent que cette part est sautée ; sous GitHub sans la clé : erreur (tests/donnees-lues.js).
// Ajouter un nom : écrire son empreinte dans tests/donnees/empreintes-noms.json (ignoré par git, à demander au fil de l'étape 52), « git add -f »
// sur une branche claude/…, puis workflow chiffrer-donnees-test.yml.
import { octetsDonnee } from './donnees-lues.js';

const octets = octetsDonnee('empreintes-noms.json');
/** Vraies empreintes lues (sinon listes vides). */
export const empreintesVraies = octets !== null;

/** Contenu contrôlé ; le message ne cite jamais le texte. @param {string} texte @returns {{ personnes: string[], societesLieux: string[] }} */
export function lireEmpreintes(texte) {
  let e;
  try { e = JSON.parse(texte); } catch { throw new Error('empreintes des noms : fichier illisible'); }
  for (const l of ['personnes', 'societesLieux']) if (!Array.isArray(e?.[l]) || !e[l].length || !e[l].every((/** @type {any} */ h) => /^[0-9a-f]{16}$/.test(h))) throw new Error(`empreintes des noms : liste « ${l} » vide ou mal formée`);
  return e;
}
export const empreintesNoms = octets ? lireEmpreintes(octets.toString('utf8')) : { personnes: [], societesLieux: [] };
