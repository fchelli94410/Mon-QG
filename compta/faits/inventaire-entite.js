// Lots FCI-B2-1a-1 et B2-1a-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-1.md v5, relu « pro ») : écritures d'inventaire du
// cabinet (action 32 bis). Entrée = écritures du grand livre du cabinet déjà rangées en faits (lecteur gl-entite-v2, étiquette
// « ecriture ») ; aucune pièce relue. Chaque PIÈCE du journal d'inventaire du cabinet (code en config) reçoit un statut et ses raisons.
// Ce lot ne prouve rien : « prouvee » est impossible ici (la pièce de chaque rubrique sera lue au lot B2-1b) ; les montants sont ceux
// du grand livre du cabinet (« lu-cabinet »), jamais repris pour construire le journal de l'appli.
export const VERSION_INVENTAIRE = 'inventaire-entite-2';

export const RAISONS_INVENTAIRE = {
  horsRubrique: 'pièce hors rubrique : à classer (action 32 ter à vérifier)',
  ouverture: 'pièce d\'ouverture : extourne non vérifiée (écriture d\'origine de l\'exercice précédent non lue ligne à ligne, action 32 ter)',
  aSourcer: 'règle à sourcer',
  totalRefuse: 'total du compte refusé au grand livre du cabinet',
  pieceNonLue: (/** @type {string} */ p) => `pièce attendue : ${p}, non lue (lot B2-1b)`,
  action: (/** @type {string} */ a) => `traitée aussi en action ${a} de la feuille de route`,
};

/**
 * @typedef {{ compte: string, date: string | null, piece: string | null, journal: string | null, libelle: string, debit: number, credit: number }} Ecriture
 * @typedef {{ id: string, objet: string, comptes: string[], regle: string, source: string | null, piece: string, action?: string }} Rubrique
 * @param {{ an: number, ecritures: Ecriture[], refus: number, comptesTotalLu: string[], ecartsGl: number,
 *   cfg: { journaux: string[], rubriques: Rubrique[] } }} d
 */
export function inventaireEntite({ an, ecritures, refus, comptesTotalLu, ecartsGl, cfg }) {
  /** @type {string[]} */ const erreurs = [];
  if (refus) erreurs.push(`${refus} écriture(s) du grand livre refusée(s) par le lecteur`);
  if (ecartsGl) erreurs.push(`${ecartsGl} compte(s) du grand livre : Σ des écritures ≠ total imprimé`);
  const sansJournal = ecritures.filter((e) => !e.journal).length;
  if (sansJournal) erreurs.push(`${sansJournal} écriture(s) sans journal lu`);
  // lot B2-1a-2 : plusieurs journaux du cabinet (inventaire DK, OD) ; l'ancienne clé « journal » seule est refusée
  const journaux = Array.isArray(cfg.journaux) ? cfg.journaux : [];
  if (!journaux.length) erreurs.push('réglage d\'inventaire sans journaux');
  /** @type {Map<string, Rubrique>} */ const parCompte = new Map();
  for (const r of cfg.rubriques) for (const c of r.comptes) {
    if (parCompte.has(c)) erreurs.push(`compte ${c} dans deux rubriques`);
    parCompte.set(c, r);
  }
  const lu = new Set(comptesTotalLu);
  /** @type {Map<string, Ecriture[]>} */ const pieces = new Map();
  for (const e of ecritures) if (e.journal && journaux.includes(e.journal)) {
    const k = `${e.journal}|${e.piece}|${e.date}`;
    pieces.set(k, [...(pieces.get(k) || []), e]);
  }
  /** @type {Record<string, number>} */ const parJournal = Object.fromEntries(journaux.map((j) => [j, 0]));
  for (const [k] of pieces) parJournal[k.split('|')[0]]++;
  const vides = journaux.filter((j) => !parJournal[j]).length;
  if (vides) erreurs.push(`${vides} journal(aux) du cabinet sans pièce lue`);
  const ouverture = `${an}-01-01`;
  let desequilibrees = 0;
  // relecture code 1 : sortie indépendante de l'ordre des faits relus (1er passage = ordre du texte, ensuite ordre des clés)
  const ordre = (/** @type {Ecriture} */ x) => `${x.compte}|${String(x.debit).padStart(15, '0')}|${String(x.credit).padStart(15, '0')}|${x.libelle}`;
  for (const [k, l] of pieces) pieces.set(k, [...l].sort((a, b) => ordre(a).localeCompare(ordre(b))));
  const sortie = [...pieces.values()].sort((a, b) => `${a[0].date}|${a[0].piece}|${a[0].journal}`.localeCompare(`${b[0].date}|${b[0].piece}|${b[0].journal}`)).map((lignes) => {
    const { journal, piece, date } = lignes[0];
    const deb = lignes.reduce((s, l) => s + l.debit, 0), cre = lignes.reduce((s, l) => s + l.credit, 0);
    if (deb !== cre) desequilibrees++;
    const rubriques = [...new Set(lignes.map((l) => parCompte.get(l.compte)).filter(Boolean))];
    /** @type {string[]} */ const raisons = [];
    if (!rubriques.length) raisons.push(RAISONS_INVENTAIRE.horsRubrique);
    else {
      if (date === ouverture) raisons.push(RAISONS_INVENTAIRE.ouverture);
      for (const r of rubriques) {
        raisons.push(RAISONS_INVENTAIRE.pieceNonLue(/** @type {Rubrique} */ (r).piece));
        if (!/** @type {Rubrique} */ (r).source) raisons.push(RAISONS_INVENTAIRE.aSourcer);
        if (/** @type {Rubrique} */ (r).action) raisons.push(RAISONS_INVENTAIRE.action(/** @type {string} */ (/** @type {Rubrique} */ (r).action)));
      }
      if (lignes.some((l) => parCompte.has(l.compte) && !lu.has(l.compte))) raisons.push(RAISONS_INVENTAIRE.totalRefuse);
    }
    return { journal, piece, date, rubriques: rubriques.map((r) => /** @type {Rubrique} */ (r).id), statut: 'a-prouver', raisons: [...new Set(raisons)],
      lignes: lignes.map((l) => ({ compte: l.compte, libelle: l.libelle, debit: l.debit, credit: l.credit, valeur: 'lu-cabinet' })) };
  });
  if (desequilibrees) erreurs.push(`${desequilibrees} pièce(s) du cabinet déséquilibrée(s)`);
  const compteurs = {
    pieces: sortie.length, ...Object.fromEntries(Object.entries(parJournal).map(([j, n]) => [`journal_${j}`, n])), lignes: sortie.reduce((s, p) => s + p.lignes.length, 0),
    prouvees: 0, aProuver: sortie.filter((p) => p.statut === 'a-prouver').length, sansStatut: sortie.filter((p) => !p.statut).length,
    horsRubrique: sortie.filter((p) => !p.rubriques.length).length, ouverture: sortie.filter((p) => p.rubriques.length && p.date === ouverture).length,
  };
  return { pieces: sortie, compteurs, erreurs };
}
