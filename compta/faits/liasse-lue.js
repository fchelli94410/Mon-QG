// Lot FCI-32-6 (fiche docs/lancements/LOT-FCI-32-6.json, avis avant code « pro ») : règle « liasse lue », écrite une fois pour la TVA
// (api/_compta_faits_tva.js liasseTva). Même condition que les copies lue et lue1 de api/_compta_liasse_entite.js (non touchées dans ce
// lot : voir « limites » de la fiche) ; tests/fci-32-6.test.js M1 la compare à l'effet réel de rangerLiasseEntite.

/**
 * « Liasse lue » = un seul document rangé et au moins une case. Sinon la vraie cause, sans jamais choisir une case.
 * @param {any} v valeur du jeu « liasse-<e> » (ou null) @returns {{ lue: boolean, raison: string | null }}
 */
export function liasseLue(v) {
  if (!v) return { lue: false, raison: 'jeu liasse-<entité> de l\'exercice absent' };
  if (!Array.isArray(v.docs) || v.docs.length !== 1) return { lue: false, raison: Array.isArray(v.docs) && v.docs.length > 1 ? 'plusieurs liasses rangées' : 'aucune liasse rangée' };
  if (!v.cases || !Object.keys(v.cases).length) return { lue: false, raison: 'aucune case lue' };
  return { lue: true, raison: null };
}
