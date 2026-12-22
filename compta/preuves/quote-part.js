// Lot A-19b (22/12/2026) : part d'un bien dans un prêt (ou une charge commune), en UN SEUL endroit, réutilisé par la case 156
// (prets-bilan.js › controlePrets), la case 294 (prets-interets.js › controleInterets) et le classement (classement.js › classer).
// La part est une FRACTION d'entiers lue en config (config/classement.json › quotesParts › <clé> : { num, den }, réduite, sans
// montant en euros : rapport exact des prix de la pièce, jamais un pourcentage arrondi). Montants en centimes entiers ; arrondi
// explicite au centime le plus proche, moitié vers le haut en valeur absolue (pas de nombre à virgule).
// Ancienne écriture « taux » décimal : encore lue (entrées pas encore prouvées et anciens jeux de test), même fonction.

const pgcd = (/** @type {number} */ a, /** @type {number} */ b) => { while (b) [a, b] = [b, a % b]; return a; };

/**
 * Raison du refus d'une quote-part écrite en config, ou null si elle est utilisable.
 * @param {any} q @returns {string|null}
 */
export function refusPart(q) {
  if (!q || typeof q !== 'object') return 'absente';
  if (q.num !== undefined || q.den !== undefined) {
    const { num, den } = q;
    if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num <= 0 || den <= 0) return 'fraction sans entiers positifs (num, den)';
    if (num > den) return 'fraction plus grande que 1';
    if (pgcd(num, den) !== 1) return 'fraction non réduite';
    if (den > 1e6) return 'dénominateur trop grand';
    return null;
  }
  if (typeof q.taux !== 'number' || !Number.isFinite(q.taux) || q.taux <= 0 || q.taux > 1) return 'sans fraction ni taux entre 0 et 1';
  return null;
}

/** la quote-part est-elle utilisable ? @param {any} q */
export const partValide = (q) => refusPart(q) === null;

/**
 * Part du bien d'un montant en centimes : fraction = calcul entier exact puis arrondi au centime (moitié vers le haut en valeur
 * absolue) ; ancien taux décimal = arrondi du produit. Quote-part refusée = erreur (l'appelant contrôle d'abord par refusPart).
 * @param {number} centimes entier @param {any} q @returns {number}
 */
export function partCentimes(centimes, q) {
  const refus = refusPart(q);
  if (refus) throw new Error(`quote-part refusée : ${refus}`);
  if (!Number.isSafeInteger(centimes)) throw new Error('montant non entier (centimes attendus)');
  if (q.num === undefined) return Math.round(centimes * q.taux);
  const s = centimes < 0 ? -1 : 1, n = Math.abs(centimes) * q.num;
  if (!Number.isSafeInteger(n * 2 + q.den)) throw new Error('montant trop grand pour un calcul exact');
  return s * Math.floor((2 * n + q.den) / (2 * q.den)) || 0;
}

/**
 * Borne de l'arrondi propre à l'écriture de la part (centimes) pour un montant lu : fraction exacte = 0 ; taux décimal = montant ×
 * demi-unité du dernier chiffre écrit ; null = écriture du taux illisible.
 * @param {number} brut @param {any} q @returns {number|null}
 */
export function borneEcriture(brut, q) {
  if (!q || q.num !== undefined) return 0;
  if (q.taux === 1) return 0;
  const dec = /^0\.(\d+)$/.exec(String(q.taux));
  return dec ? Math.ceil(Math.abs(brut) * 5 / 10 ** (dec[1].length + 1)) : null;
}

/** montant en centimes écrit en euros (espaces de milliers, virgule décimale) (texte d'une cause : montant calculé, jamais écrit dans le code) @param {number} c */
export function euros(c) {
  const s = c < 0 ? '−' : '', a = Math.abs(c), e = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${s}${e},${String(a % 100).padStart(2, '0')}`;
}
