// D473 (17/12/2026, lot 3 de l'audit « outil pro », écart A17) : contrôle des deux côtés d'un « virement entre tes comptes ».
// Le débit était admis sans pièce (les deux relevés sont la pièce, PCG compte 58) sans jamais chercher le 2e relevé. Ici, chaque
// débit jugé « virement entre tes comptes » cherche son arrivée : crédit du même montant au centime, sur un AUTRE compte lu,
// du jour d'avant à 5 jours après, dont le libellé est celui d'un virement de Franck à lui-même (`estInterne` : règles « entre tes
// comptes » des réglages ; jamais un détail de carte, un loyer ou un versement de plateforme du même montant) ; le plus proche en
// date ; un crédit sert une seule fois. Comptes des sociétés (FCI, Chelsy) : pas concernés ici (« compte d'une société », 455 à
// contrôler au FEC des deux côtés : pas encore codé). Trouvée : `arrivee` { compte, date } ;
// pas trouvée : `sansArrivee` (compte d'arrivée pas lu, ou argent sorti vers un tiers) : compté et montré, jamais deviné.
// Étape 1 = mesure : aucun total ne change.
const REGLE = /entre tes comptes/i;
const JOUR = 864e5;

/** @param {any[]} lignes débits jugés (modifiés en place) @param {any[]} ops toutes les opérations lues (crédits compris)
 * @param {(libelle: string) => boolean} [estInterne] libellé d'un virement de Franck à lui-même
 * @returns {{ relies: number, sansArrivee: any[] }} */
export function relierVirementsInternes(lignes, ops, estInterne = () => true) {
  const credits = ops.filter((o) => o.sens === 'credit' && !o.detailCarte && estInterne(String(o.libelle || ''))).map((o) => ({ o, t: Date.parse(o.date), c: Math.round(Number(o.montant) * 100) }));
  const pris = new Set();
  let relies = 0;
  const sansArrivee = [];
  const internes = lignes.filter((l) => l && l.sens !== 'credit' && REGLE.test(String(l.raison || ''))).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  for (const l of internes) {
    const t = Date.parse(l.date), c = Math.round(Number(l.montant) * 100);
    const cands = credits.filter((x) => !pris.has(x) && x.c === c && x.o.compte !== l.compte && x.t >= t - JOUR && x.t <= t + 5 * JOUR)
      .sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    if (cands.length) { pris.add(cands[0]); l.arrivee = { compte: cands[0].o.compte, date: cands[0].o.date }; relies++; }
    else { l.sansArrivee = true; sansArrivee.push(l); }
  }
  return { relies, sansArrivee };
}

/** Côté serveur : lignes « sans arrivée » des comptes de la location (`estLmnp(compte)`), pour la preuve. @param {any[]} lignes @param {(c: string) => boolean} estLmnp */
export const sansArriveeLmnp = (lignes, estLmnp) => (lignes || []).filter((l) => l && l.sansArrivee && estLmnp(String(l.compte || '')));

/** Libellé d'un virement « entre tes comptes » (règles des réglages + mots de config/lmnp.json › cashflow.banqueAttendue.entreComptes),
 * sans accents et en minuscules comme le pointage. @param {any[]} sansFacture @param {RegExp|{ re: string }|null} [entreComptes] */
export const libelleInterne = (sansFacture, entreComptes = null) => {
  if (entreComptes && !(entreComptes instanceof RegExp)) entreComptes = /** @type {any} */ (entreComptes).re ? new RegExp(/** @type {any} */ (entreComptes).re, 'i') : null;
  const res = (sansFacture || []).filter(([, raison]) => /entre tes comptes/i.test(String(raison))).map(([re]) => re);
  return (/** @type {string} */ lib) => { const l = lib.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return res.some((re) => re.test(l)) || !!(entreComptes && entreComptes.test(l)); };
};
