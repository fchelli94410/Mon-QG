// Lot detail-408-ouverture-1 (étape 66d, morceau 1, 24/12/2026) : quelle facture de N solde quelle ligne du 408 (factures non
// parvenues) d'une ouverture rangée en base ? Une provision n'est jamais reprise en charge toute seule : tant qu'une facture peut
// manquer, le reste demeure au 408 et est dit. Fonctions pures, montants en centimes. Cas : docs/lancements/LOT-detail-408-ouverture-1.json.
// Les journaux ouverts par le FEC de N-1 gardent compta/faits/od-fin.js › regles408.

export const RAISON_NON_RATTACHEE = 'le montant ne correspond à aucune ligne du 408 d\'ouverture : une autre facture peut encore arriver, facture entière pas écrite';
export const RAISON_AVOIR_ANNULE = 'facture annulée par un avoir du même montant : ni l\'une ni l\'autre n\'est écrite';
export const RAISON_AVOIR_SEUL = 'avoir pas écrit tant qu\'une facture de la clôture d\'avant ne l\'est pas : seul, il diminuerait la charge à tort';
export const RAISON_RESTE_408 = 'facture à venir ou provision à reprendre';
const MAX = 10; // au-delà, la recherche des sommes serait trop longue : seules les égalités simples servent

/** @typedef {{ id: string, montant: number }} Ligne @typedef {{ id: string, date: string, montant: number }} Facture */

const somme = (/** @type {{ montant: number }[]} */ l) => l.reduce((s, x) => s + x.montant, 0);

/** plus petit groupe d'au moins deux éléments dont la somme est la cible, à tol près ; null sinon @template {{ montant: number }} T @param {T[]} l @param {number} cible @param {number} tol @returns {T[] | null} */
function groupe(l, cible, tol) {
  /** @type {T[] | null} */ let bon = null;
  for (let m = 1; m < 1 << l.length; m++) {
    const g = l.filter((_, i) => m & (1 << i));
    if (g.length >= 2 && (!bon || g.length < bon.length) && Math.abs(somme(g) - cible) <= tol) bon = g;
  }
  return bon;
}

/** facture par facture, dans l'ordre des dates : au 408 jusqu'à ce qu'il soit soldé, le surplus en charge ; un centime d'arrondi en moins solde aussi le 408 @param {Facture[]} fs @param {number} du @param {boolean} egal */
function partager(fs, du, egal) {
  let reste = du;
  const parts = fs.map((f) => { const solde = Math.min(f.montant, reste); reste -= solde; return { id: f.id, solde, charge: f.montant - solde }; });
  if (egal && reste > 0) { const d = parts[parts.length - 1]; d.solde += reste; d.charge -= reste; reste = 0; }
  return { parts, reste };
}

/**
 * @param {Ligne[]} lignes 408 d'un fournisseur @param {Facture[]} factures ses factures de l'exercice qui citent la clôture d'avant (montants > 0)
 * @returns {{ parts: { id: string, solde: number, charge: number }[], pasEcrites: string[], restes: Ligne[] }}
 *   parts : une par facture écrite (débit du 408, débit de charge) ; restes : ce qui demeure au 408
 */
export function rattacher408(lignes, factures) {
  let L = [...lignes].sort((a, b) => a.montant - b.montant || a.id.localeCompare(b.id));
  let F = [...factures].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const petit = L.length <= MAX && F.length <= MAX;
  /** @type {{ id: string, solde: number, charge: number }[]} */ const parts = [];
  const solder = (/** @type {Ligne[]} */ l, /** @type {Facture[]} */ f) => { parts.push(...partager(f, somme(l), true).parts); L = L.filter((x) => !l.includes(x)); F = F.filter((x) => !f.includes(x)); return true; };
  const egalite = (/** @type {number} */ tol) => {
    if (!L.length || !F.length) return false;
    if (Math.abs(somme(F) - somme(L)) <= tol) return solder(L, F); // (1) tout contre tout
    for (const f of F) { const l = L.find((x) => Math.abs(x.montant - f.montant) <= tol); if (l) return solder([l], [f]); } // (2) une contre une
    if (!petit) return false;
    for (const f of F) { const g = groupe(L, f.montant, tol); if (g) return solder(g, [f]); } // (3) une facture, plusieurs lignes
    for (const l of L) { const g = groupe(F, l.montant, tol); if (g) return solder([l], g); } // (4) plusieurs factures, une ligne
    return false;
  };
  for (const tol of [0, 1]) while (egalite(tol));
  const tF = somme(F), tL = somme(L);
  if (!F.length || (L.length >= 2 && (F.length < L.length || tF < tL))) return { parts, pasEcrites: F.map((x) => x.id), restes: L };
  // plus aucune ligne : charge non provisionnée ; une seule ligne, ou factures au moins égales aux lignes : 408 débité, jamais de charge négative
  const p = partager(F, tL, false);
  return { parts: [...parts, ...p.parts], pasEcrites: [], restes: p.reste ? [{ id: L[0].id, montant: p.reste }] : [] };
}

/**
 * Avoirs d'un fournisseur : chacun annule une facture du même montant qui cite la clôture d'avant ; les autres avoirs sont rendus.
 * @template {{ ttc: number, date: string }} T @param {T[]} factures ttc > 0 @param {T[]} avoirs ttc < 0
 */
export function annuler(factures, avoirs) {
  const reste = [...factures]; /** @type {T[]} */ const annules = [], /** @type {T[]} */ autres = [];
  for (const a of avoirs) {
    const i = reste.findIndex((f) => f.ttc === -a.ttc);
    if (i < 0) autres.push(a); else annules.push(a, ...reste.splice(i, 1));
  }
  return { factures: reste, annules, avoirs: autres };
}

/**
 * Détail du 408 tiré du grand livre de N-1 dont vient l'ouverture : les crédits du 31/12. null au moindre doute (écriture illisible,
 * débit le 31/12, autre numéro de compte) ; l'appelant exige ensuite fournisseurs reconnus et somme égale au solde.
 * @param {{ compte: string, date: string | null, debit: number | null, credit: number | null, libelle: string | null, refus: boolean }[] | null} ecritures écritures 408 du grand livre
 * @param {{ compte: string, reprise: Record<string, string>, an: number, fournisseurDe: (t: any) => string | null }} o an : exercice N
 */
export function detailGrandLivre(ecritures, { compte, reprise, an, fournisseurDe }) {
  if (!ecritures || !ecritures.length) return null;
  const montant = (/** @type {any} */ m) => Number.isSafeInteger(m) && m >= 0;
  if (ecritures.some((x) => x.refus || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) || !montant(x.debit) || !montant(x.credit) || (reprise[x.compte] || x.compte) !== compte)) return null;
  const fin = ecritures.filter((x) => x.date === `${an - 1}-12-31`);
  if (fin.some((x) => /** @type {number} */ (x.debit) > 0)) return null;
  return fin.map((x, i) => ({ id: `gl-408-${i + 1}`, fournisseur: fournisseurDe(x.libelle), exercice: an - 1, montant: /** @type {number} */ (x.credit) }));
}
