// Lot papiers-lus-1 (29/12/2026) : lignes restées au compte d'attente dont un papier a été lu et montre une opération hors location, ou
// n'écrit aucun usage locatif : compte de l'exploitant, à prouver, rien déduit (règle config/decisions-compta.json › lmnp-papier-lu-non-deduit).
// Liste en base (clé papiers-lus:<an>), jamais écrite par l'appli. Un crédit n'y entre qu'avec la sortie du même montant qu'il annule, les deux
// ou aucune : jamais une recette ni une charge en trop cachée. Le jugement d'une ligne se fait avant l'écriture, ici, une seule fois.
// Pas vus : remboursement partiel, plus tardif que le délai réglé, sur un compte non suivi, ou rangé par une règle (loyer, prêt, virement) ; la nature écrite dans la liste est lue à la main.
// Fonctions pures ; montants en centimes. Cas : docs/lancements/LOT-papiers-lus-1.json.

export const VERSION_PAPIERS_LUS = 'papiers-lus-1';
/** raison portée par la ligne, selon la nature lue ; un crédit porte la nature de sa sortie */
export const NATURES = Object.freeze({
  'hors-location': 'papier lu : hors location, rien déduit',
  'usage-non-ecrit': 'papier lu : aucun usage locatif écrit, rien déduit',
  'virement-propre': 'papier lu : virement entre comptes suivis du loueur'
});
export const ANNULE = 'annule une sortie de la même liste';
/** délai de remboursement qui dépasse l'exercice, sans crédit trouvé dans la banque fournie */
export const NON_VERIFIE = 'remboursement après le 31/12 non vérifié';

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const achatDe = (/** @type {any} */ x) => (dateOk(x.date_achat) ? x.date_achat : x.date);

/** liste rangée en base : absente = null ; une seule ligne mal formée, en double, d'une autre année, sans papier, de nature inconnue, ou un
 * crédit sans sa propre sortie du même montant = illisible en entier @param {any} v @param {number} an
 * @returns {null | { ok: false } | { ok: true, lu_le: string, lignes: Map<string, any> }} */
export function lirePapiersLus(v, an) {
  if (v === null || v === undefined) return null;
  const ls = objet(v) && Array.isArray(v.lignes) ? v.lignes : [];
  if (!objet(v) || v.version !== VERSION_PAPIERS_LUS || !dateOk(v.lu_le) || !ls.length) return { ok: false };
  const ligneOk = (/** @type {any} */ l) => objet(l) && typeof l.ligne === 'string' && /#\d+$/.test(l.ligne) && texte(l.compte) && dateOk(l.date) && l.date.startsWith(`${an}-`) && (l.date_achat === null || dateOk(l.date_achat))
    && Number.isSafeInteger(l.montant) && l.montant !== 0 && typeof l.libelle === 'string' && Object.hasOwn(NATURES, l.nature) && texte(l.papier) && Array.isArray(l.pieces) && l.pieces.every(texte);
  if (!ls.every(ligneOk)) return { ok: false };
  /** @type {Map<string, any>} */ const lignes = new Map(ls.map((/** @type {any} */ l) => [l.ligne, l])), sorties = new Set();
  if (lignes.size !== ls.length) return { ok: false };
  for (const l of ls) {
    if (l.montant < 0) { if (l.annule !== undefined) return { ok: false }; continue; }
    const s = lignes.get(l.annule);
    if (!s || s.montant !== -l.montant || s.nature !== l.nature || jours(achatDe(s), l.date) < 0 || sorties.has(l.annule)) return { ok: false };
    sorties.add(l.annule);
  }
  // un virement entre comptes du loueur a toujours ses deux jambes, sur deux comptes
  const seul = (/** @type {any} */ l) => l.nature === 'virement-propre' && (l.montant < 0 ? !sorties.has(l.ligne) : lignes.get(l.annule).compte === l.compte);
  return ls.some(seul) ? { ok: false } : { ok: true, lu_le: v.lu_le, lignes };
}

/**
 * Juge chaque ligne de la liste contre le classement du jour.
 * @param {{ an: number, liste: ReturnType<typeof lirePapiersLus>, unites: Map<string, any>, libelles: Record<string, any>, verdicts: any,
 *   credits: { date: string, montant: number }[], suivants?: { date: string, montant: number }[], delai: number, doubles: Set<string>, choisies: Set<string>, reglees: Map<string, any> | null }} e
 *   credits : crédits de l'exercice qui peuvent rembourser un achat ; suivants : crédits de la banque datés de l'exercice suivant
 *   unites : unités écrites au journal, par identifiant ; choisies : lignes tranchées par l'utilisateur ; reglees : dettes de l'exercice précédent réglées
 * @returns {{ admises: Map<string, { raison: string }>, refusees: { ligne: string, code: string }[] }}
 */
export function jugerPapiersLus({ an, liste, unites, libelles, verdicts, credits, suivants = [], delai, doubles, choisies, reglees }) {
  /** @type {Map<string, any>} */ const lignes = liste && liste.ok ? liste.lignes : new Map(), codes = new Map(), admises = new Map();
  /** l'autre jambe de la paire listée, ou rien */
  const autre = new Map([...lignes.values()].filter((l) => l.montant > 0).flatMap((l) => [[l.ligne, l.annule], [l.annule, l.ligne]]));
  const codeDe = (/** @type {any} */ l) => {
    const u = unites.get(l.ligne);
    if (!u || doubles.has(l.ligne.replace(/#\d+$/, ''))) return 'ligne-inconnue';
    if (reglees && reglees.has(l.ligne)) return 'deja-en-charge-possible';
    if (choisies.has(l.ligne)) return 'choix-de-l-utilisateur';
    if (u.statut === 'piece-reliee' || u.statut === 'hors-lmnp') return 'papier-retrouve';
    // « annulée » (paire réciproque du juge) : admise seulement si le juge désigne l'autre jambe de la liste, contrôlé plus bas
    if (u.statut !== 'piece-attendue' && !(u.statut === 'annulee' && autre.has(l.ligne))) return 'sans-objet';
    if (!Object.hasOwn(libelles, l.ligne) || libelles[l.ligne] !== l.libelle || l.compte !== u.compte || l.date !== u.date || l.montant !== u.montant || l.date_achat !== (u.date_achat ?? null)) return 'ligne-changee';
    if (!/#0$/.test(l.ligne) && (!dateOk(u.date_achat) || u.date_achat > u.date)) return 'date-achat-illisible';
    if (achatDe(u) < `${an}-01-01`) return 'autre-annee';
    const vs = verdicts && verdicts.ok ? verdicts.parLigne.get(l.ligne) || [] : [];
    if (vs.length !== 1) return 'recherche-a-refaire';
    if (vs[0].verdict === 'annule') { if (!autre.has(l.ligne) || String(vs[0].contrepartie) !== autre.get(l.ligne)) return 'remboursement-possible'; } else if (vs[0].verdict !== 'a-prouver') return 'papier-possible';
    // pièce citée par le juge : seulement celles déjà examinées à la lecture
    if (!Array.isArray(vs[0].pieces) || vs[0].pieces.some((/** @type {any} */ p) => !l.pieces.includes(p))) return 'papier-possible';
    return !autre.has(l.ligne) && [...credits, ...suivants].some((c) => c.montant === -l.montant && jours(achatDe(u), c.date) >= 0 && jours(achatDe(u), c.date) <= delai) ? 'remboursement-possible' : null;
  };
  for (const l of lignes.values()) codes.set(l.ligne, codeDe(l));
  for (const l of lignes.values()) if (l.montant > 0) {
    if (codes.get(l.ligne) && !codes.get(l.annule)) codes.set(l.annule, 'paire-refusee');
    else if (!codes.get(l.ligne) && codes.get(l.annule)) codes.set(l.ligne, 'paire-refusee');
  }
  for (const l of lignes.values()) if (!codes.get(l.ligne)) {
    const fin = l.montant > 0 && l.nature !== 'virement-propre' ? ANNULE : !autre.has(l.ligne) && jours(l.date, `${an}-12-31`) < delai ? NON_VERIFIE : null;
    admises.set(l.ligne, { raison: [NATURES[/** @type {keyof typeof NATURES} */ (l.nature)], fin].filter(Boolean).join(' ; ') });
  }
  return { admises, refusees: [...codes].filter(([, c]) => c).map(([ligne, code]) => ({ ligne, code })) };
}
