// Lot dette-reglee-2 (28/12/2026) : une ligne de banque et son classement, jugés d'une seule façon par le journal (journal-lmnp.js) et par le
// paiement des dettes d'avant (dettes-reglees.js) ; sortis du journal sans changement. Fonctions pures.

/** ligne imprimée : compte, relevé et rang */
export const cleDe = (/** @type {any} */ l) => `${l.compte}|${l.releve}|${l.rang}`;

/** classement d'une ligne : { entiere } (une seule unité #0), { parts } (carte détaillée) ou { raison } (à justifier) */
export function unitesDe(/** @type {any} */ l, /** @type {any[] | undefined} */ g) {
  if (!g || !g.length) return { raison: 'ligne absente du classement' };
  const ids = g.map((x) => String(x.id));
  if (new Set(ids).size !== ids.length) return { raison: 'identifiant en double au classement' };
  if (!g.every((x) => x.compte === l.compte && x.date === l.date && x.journal_ok === true && Number.isInteger(x.montant)) || g.reduce((s, x) => s + x.montant, 0) !== l.montant) return { raison: 'classement différent de la ligne imprimée (montant, date ou parts)' };
  if (g.length === 1 && ids[0].endsWith('#0')) return { entiere: g[0] };
  if (!ids.every((i) => /#[1-9]\d*$/.test(i))) return { raison: 'classement différent de la ligne imprimée (numéros de parts)' };
  return { parts: g.filter((x) => x.montant !== 0) };
}

/** la règle et son compte sont bien ceux que porte l'unité classée */
export const coherent = (/** @type {any} */ u, /** @type {any} */ r) => !!r && !!r.categorie && u.statut === 'classee' && r.categorie.type === u.type && (r.categorie.compte || null) === (u.pcg || null);
