// D66 (09/12/2026) : pièces comptables de la location meublée produites par l'appli (écritures, FEC, grand livre, balance,
// liasse, 39 C, amortissements, 2042 C PRO) et comparaison avec les documents finaux du cabinet. Squelette : à remplir (lot D66).
/** @param {string} s @param {URLSearchParams} q @param {any} res @param {Function} send */
export async function opPiece(s, q, res, send) {
  return send(res, 501, { erreur: 'pièces pas encore produites' });
}
