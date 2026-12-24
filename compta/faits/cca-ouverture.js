// Lot cca-ouverture-1 (étape 66d, morceau 2a, 24/12/2026) : charges constatées d'avance (486) d'une ouverture rangée en base, reprises au
// 1er janvier. Règle : config/decisions-compta.json › societe-reprise-charges-avance. Les comptes de charge viennent des écritures du dernier
// jour du grand livre que l'ouverture cite ; un compte est repris en entier ou pas du tout. Fonction pure, montants en centimes.
// Cas : docs/lancements/LOT-cca-ouverture-1.json. La location meublée (FEC) garde compta/preuves/extournes-ouverture.js.

/** sujet du statut posé pour chaque compte 486 d'ouverture non repris (compté par le robot) */
export const QUOI_CCA = '486 d\'ouverture';
export const RAISON_CCA = 'charge payée d\'avance du cabinet, reprise en entier : ni la nature ni la période payée ne sont lues sur un papier (une part d\'un exercice suivant resterait au 486, un trop-versé remboursable serait une créance) ; numéros de compte de charge du grand livre du cabinet';
/** lot FCI-72c : même raison quand l'écriture d'origine est lue au FEC de l'exercice précédent (aucune ouverture rangée) */
export const RAISON_CCA_FEC = RAISON_CCA.replace('du grand livre du cabinet', 'du FEC de l\'exercice précédent du cabinet');

/** @typedef {{ compte: string, date: string | null, debit: number | null, credit: number | null, piece: string | null, journal: string | null, refus: boolean }} LigneGl */
/** @typedef {{ compte: string, debit: number, credit: number }} Ligne */

const est486 = (/** @type {string} */ c) => c.startsWith('486');
const positif = (/** @type {any} */ m) => Number.isSafeInteger(m) && m > 0;
const nul = (/** @type {any} */ m) => m === 0 || m === null || m === undefined;

/**
 * @param {LigneGl[] | null | undefined} gl toutes les lignes du grand livre de N-1 cité par l'ouverture ; undefined = pas lu ; null = absent, incomplet, ou plusieurs grands livres différents en base
 * @param {{ compte: string, aux?: string | null, debit: number, credit: number }[]} ouverture lignes d'ouverture, table de reprise déjà appliquée
 * @param {{ comptes: string[], reprise: Record<string, string>, an: number, papier?: string }} o comptes 486 réglés ; an : exercice N ; papier : nom du document lu dans les causes (lot FCI-72c ; défaut « grand livre »)
 * @returns {{ ecritures: { journal: string, piece: string, lignes: Ligne[] }[], causes: { compte: string, cause: string }[] }}
 */
export function reprisesCca(gl, ouverture, { comptes, reprise, an, papier = 'grand livre' }) {
  /** @type {Map<string, string | null>} */ const cause = new Map(); // null : compte à reprendre
  const ouvertes = ouverture.filter((l) => est486(l.compte));
  const solde = (/** @type {string} */ c) => ouvertes.reduce((s, l) => s + (l.compte === c ? l.debit - l.credit : 0), 0);
  const fin = `${an - 1}-12-31`, numero = (/** @type {LigneGl} */ x) => reprise[x.compte] || x.compte;
  const illisible = !!gl && gl.some((x) => x.refus && (!x.compte || !x.date || x.date === fin));
  const jour = (gl || []).filter((x) => !x.refus && x.date === fin);
  /** @type {Map<string, LigneGl[]>} */ const pieces = new Map(); // par journal et numéro : deux journaux ne se mêlent jamais
  for (const x of jour) if (x.piece && x.journal) { const k = JSON.stringify([x.journal, x.piece]); pieces.set(k, [...(pieces.get(k) || []), x]); }
  const du = (/** @type {string} */ c) => [...pieces.values()].filter((p) => p.some((x) => numero(x) === c));
  const juger = (/** @type {string} */ c) => {
    const total = solde(c), miennes = jour.filter((x) => numero(x) === c);
    if (ouvertes.some((l) => l.compte === c && l.aux && (l.debit || l.credit))) return 'tiers imprimé à l\'ouverture';
    if (total === 0) return '';
    if (total < 0) return 'solde créditeur, pas une charge payée d\'avance';
    if (!comptes.includes(c)) return 'compte sans réglage';
    if (gl === undefined) return 'aucun grand livre cité par l\'ouverture';
    if (gl === null) return 'grand livre cité par l\'ouverture absent ou incomplet en base, ou plusieurs grands livres différents';
    if (illisible || gl.some((x) => x.refus && est486(numero(x)))) return `ligne illisible au ${papier}`;
    if (miennes.some((x) => !x.piece || !x.journal)) return `ligne du 486 sans pièce ou sans journal au ${papier}`;
    if (miennes.some((x) => !positif(x.debit) || !nul(x.credit))) return `486 crédité, ou montant illisible, au dernier jour du ${papier}`;
    if (miennes.reduce((s, x) => s + Number(x.debit), 0) !== total) return `débits du dernier jour au ${papier} différents du solde d'ouverture`;
    for (const p of du(c)) {
      if (p.some((x) => !est486(numero(x)) && !(/^6\d{2,}$/.test(x.compte) && positif(x.credit) && nul(x.debit)))) return 'pièce qui touche autre chose que des charges au crédit';
      if (p.reduce((s, x) => s + Number(x.debit || 0) - Number(x.credit || 0), 0) !== 0) return `pièce déséquilibrée au ${papier}`;
    }
    return null;
  };
  for (const c of [...new Set(ouvertes.map((l) => l.compte))].sort()) cause.set(c, juger(c));
  // une pièce qui débite deux 486 n'est reprise que si les deux le sont
  for (let encore = true; encore;) {
    encore = false;
    for (const [c, v] of cause) if (v === null && du(c).some((p) => p.some((x) => est486(numero(x)) && cause.get(numero(x)) !== null))) { cause.set(c, 'pièce commune avec un autre 486 non repris'); encore = true; }
  }
  const pris = [...pieces.values()].filter((p) => p.some((x) => cause.get(numero(x)) === null));
  return {
    ecritures: pris.map((p) => ({ journal: String(p[0].journal), piece: String(p[0].piece), lignes: [...p.filter((x) => !est486(numero(x))), ...p.filter((x) => est486(numero(x)))].map((x) => ({ compte: est486(numero(x)) ? numero(x) : x.compte, debit: Number(x.credit || 0), credit: Number(x.debit || 0) })) }))
      .sort((a, b) => (JSON.stringify([a.journal, a.piece]) < JSON.stringify([b.journal, b.piece]) ? -1 : 1)),
    causes: [...cause].filter(([, v]) => v).map(([compte, v]) => ({ compte, cause: String(v) }))
  };
}
