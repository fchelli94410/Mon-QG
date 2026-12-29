// Lot valider-fraicheur-1 (étape 48, cas : docs/lancements/LOT-valider-fraicheur-1.json) : trace du dernier calcul complet du journal de la
// location meublée, en base sous base-journal-controle:<an> : { an, calcul, le }. Écrite par api/_compta_journal_lmnp.js, annulée au début de
// chaque passage complet ; lue par api/_compta_valider.js. « le » = début du passage : une source changée ensuite n'est pas couverte, l'écran
// montre donc toujours cette heure. Fonctions pures : rien n'est lu ni écrit ici.
export const CLE_CONTROLE = (/** @type {number} */ an) => `base-journal-controle:${an}`;
/** société (lot valider-societe-1) : « calcul » = clé du jeu « journal-<e> » rangé, « reglages » = compta/preuves/reglages-societe.js @param {string} entite @param {number} an */
export const CLE_CONTROLE_SOCIETE = (entite, an) => `base-journal-controle:${String(entite).toLowerCase()}:${an}`;
/** @param {number} an @param {string | null} calcul « calcul » du journal rangé ; null = trace annulée @param {string} le début du passage */
export const traceDe = (an, calcul, le) => ({ an, calcul, le });

const veille = (/** @type {string} */ jour) => new Date(Date.parse(`${jour}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
/**
 * Heure du contrôle si la trace vaut pour ce journal : même année, même « calcul », faite aujourd'hui ou hier ; sinon null, jamais une supposition.
 * @param {any} t trace lue @param {{ an: number, calcul: any, maintenant: Date, jourDe: (d: Date) => string }} e jourDe : jour de Paris
 * @returns {string | null}
 */
export function controleLe(t, { an, calcul, maintenant, jourDe }) {
  if (!t || typeof t !== 'object' || t.an !== an || typeof t.calcul !== 'string' || !t.calcul || t.calcul !== calcul || typeof t.le !== 'string') return null;
  const d = new Date(t.le);
  if (Number.isNaN(d.getTime()) || d.toISOString() !== t.le || d > maintenant) return null;
  return jourDe(d) >= veille(jourDe(maintenant)) ? t.le : null;
}
