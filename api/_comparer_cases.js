// Contrôle des cases d'une année sur l'autre (05/12, faille A08) : toute case de la déclaration N-1 absente en N est signalée,
// sauf si sa cause est écrite (config/perso.json › anneeAAAA.cases2042.expliquees). C'est ce contrôle qui aurait trouvé
// l'oubli de la réduction Pinel (case 7JW) en 2025, vu à la main par Claude.

/** @typedef {{ case: string, avant: number|boolean|null, apres: number|boolean|null, explication: string|null }} Ecart */

/**
 * @param {{ cases: Record<string, number|boolean> }|undefined} n1 cases de l'année d'avant
 * @param {{ cases: Record<string, number|boolean>, expliquees?: Record<string, string> }|undefined} n cases de l'année
 * @param {{ seuilVariation?: number }} [opts] variation relative au-delà de laquelle un montant est montré (0,5 = 50 %)
 */
export function comparerCases(n1, n, { seuilVariation = 0.5 } = {}) {
  if (!n1 || !n) return { absent: true, disparues: [], nouvelles: [], variations: [] };
  const a = n1.cases || {}, b = n.cases || {}, ex = n.expliquees || {};
  const ec = (k) => /** @type {Ecart} */ ({ case: k, avant: a[k] ?? null, apres: b[k] ?? null, explication: ex[k] || null });
  const disparues = Object.keys(a).filter((k) => !(k in b)).map(ec);
  const nouvelles = Object.keys(b).filter((k) => !(k in a)).map(ec);
  const variations = Object.keys(b).filter((k) => k in a && typeof a[k] === 'number' && typeof b[k] === 'number' && a[k] !== b[k]
    && Math.abs(Number(b[k]) - Number(a[k])) > seuilVariation * Math.max(1, Math.abs(Number(a[k])))).map(ec);
  const aVoir = disparues.filter((x) => !x.explication);
  return { disparues, nouvelles, variations, aVoir, ok: aVoir.length === 0 };
}

/**
 * Comparaison de chaque année à la précédente, pour toutes les années de config/perso.json qui ont leurs cases.
 * @param {Record<string, any>} perso
 */
export function comparaisons(perso) {
  const ans = Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k) && perso[k].cases2042).map((k) => Number(k.slice(5))).sort();
  return ans.filter((an) => perso[`annee${an - 1}`]?.cases2042).map((an) => ({ annee: an, ...comparerCases(perso[`annee${an - 1}`].cases2042, perso[`annee${an}`].cases2042) }));
}
