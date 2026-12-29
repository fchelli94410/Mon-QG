// Lot A26j-1 (étape 26) : cases de la 2033-B lues sur le journal de la location meublée (compta/preuves/journal-lmnp.js). Somme des lignes
// du journal, compte → case par config/liasse_is.json › resultat (première règle qui convient, comme api/_liasse_is.js › classer). Prouvé =
// lignes que le journal dit lui-même prouvées ; tout le reste est « à prouver », par raison : aucun statut n'est décidé ici. Contrôle : la
// somme de chaque case est égale au solde de ses comptes au journal, sinon case en erreur, sans montant. Fonction pure, centimes.
export const VERSION_CASES_LMNP = 'cases-lmnp-2';
const PROUVES = ['reliee', 'prouve'], STATUTS = [...PROUVES, 'a-prouver'];
const SANS_RAISON = 'raison non écrite au journal', CASE_INTERETS = '294';
const ECART_ACHATS = 'achats de l\'exercice à prouver : dotations au tableau, absentes du journal', ECART_DOTATIONS = 'dotations au tableau, absentes du journal';
const ACHAT = /^immobilisation absente du journal : (?!à-nouveau)/;
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const centimes = (/** @type {any} */ n) => Number.isSafeInteger(n) && n >= 0;
/** compte → sa règle (première qui convient) et montant de la case selon le sens de la règle ; servent aussi à ouvrir une case (ouverture-cases-lmnp.js) */
export const regleDuCompte = (/** @type {any[]} */ regles, /** @type {string} */ compte) => regles.find((r) => r.p.some((/** @type {string} */ p) => compte.startsWith(p)));
export const montantDeCase = (/** @type {any} */ r, /** @type {number} */ n) => (r.sens === 'P' && n ? -n : n);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** prêts et échéances dont les intérêts sont restés au compte du prêt : absents de la case @param {any[]} prets */
const pretsManquants = (prets) => prets.filter((p) => objet(p) && !p.complet).flatMap((p) => {
  const dates = Array.isArray(p.echeances_non_partagees) ? p.echeances_non_partagees : [];
  return p.raison ? [`prêt ${p.pret} : ${p.raison}`] : dates.length ? dates.map((/** @type {any} */ x) => `prêt ${p.pret}, échéance du ${x.date} : ${x.raison}`) : [`prêt ${p.pret} : échéances incomplètes`];
});

/**
 * @param {{ journal: any, regles: { case: string, p: string[], sens?: string }[], cases: string[], attente: string, dotations?: { case: string, ecartees: any[] | null, controles?: string[], famille?: any } }} e
 *   dotations (lot A77-b11) : case des dotations et dotations écartées du journal (fin d'année : { source, montant, raison }) ; elles restent au tableau,
 *   absentes du journal : la case porte leur écart avec le tableau, sa raison et ses manques ; liste illisible = manque dit ; controles : raisons du
 *   contrôle final du journal (amortissements supérieurs à l'immobilisation), ajoutées aux manques ; famille : famille « dotations » de la fin
 *   d'année ({ etat, raisons }) : absente ou refusée = total inconnu, ses raisons en manques (jamais un 0 quand le tableau n'est pas lu)
 *   journal : résultat de journalLmnp ; regles : config/liasse_is.json › resultat ; cases : cases rendues ; attente : compte d'attente
 * @returns {{ version: string, erreur?: string, cases?: Record<string, any>, non_rendues?: string[], sans_case?: { compte: string, solde: number }[], manques?: string[] }}
 *   manques : ce qui fait de ces totaux ceux du journal, pas encore les cases définitives
 */
export function casesDuJournal({ journal: j, regles, cases, attente, dotations: dot }) {
  const lisible = objet(j) && objet(j.balance) && Array.isArray(j.ecritures) && j.ecritures.every((/** @type {any} */ e) => objet(e) && Array.isArray(e.lignes) && e.lignes.every((/** @type {any} */ l) => objet(l) && /^\d{3,}$/.test(String(l.compte))));
  if (!lisible) return { version: VERSION_CASES_LMNP, erreur: 'journal-illisible' };
  const regleDe = (/** @type {string} */ compte) => regleDuCompte(regles, compte), signe = montantDeCase;
  const comptes = Object.entries(j.balance).filter(([c]) => /^[67]/.test(c)).sort(([a], [b]) => parTexte(a, b));
  const lignes = j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ l) => /^[67]/.test(String(l.compte)));
  const manquesPrets = pretsManquants(Array.isArray(j.prets) ? j.prets : []), refusees = j.listes && Array.isArray(j.listes.refusees) ? j.listes.refusees.length : 0;

  const uneCase = (/** @type {string} */ k) => {
    const siennes = lignes.filter((/** @type {any} */ l) => { const r = regleDe(String(l.compte)); return r && r.case === k; });
    if (!siennes.every((/** @type {any} */ l) => centimes(l.debit) && centimes(l.credit) && STATUTS.includes(l.statut))) return { erreur: 'ligne au montant ou au statut illisible' };
    /** @type {Map<string, { raison: string, nombre: number, montant: number }>} */ const restes = new Map();
    let total = 0, prouve = 0;
    for (const l of siennes) {
      const m = signe(regleDe(String(l.compte)), l.debit - l.credit);
      total += m;
      if (PROUVES.includes(l.statut)) { prouve += m; continue; }
      const raison = l.raison || SANS_RAISON, x = restes.get(raison) || { raison, nombre: 0, montant: 0 };
      x.nombre++; x.montant += m; restes.set(raison, x);
    }
    const solde = comptes.reduce((t, [c, b]) => { const r = regleDe(c); return r && r.case === k ? t + signe(r, b.solde) : t; }, 0);
    if (solde !== total) return { erreur: 'somme des lignes différente du solde des comptes au journal' };
    // lot A77-b11 : dotations écartées (au tableau, absentes du journal) : écart avec le tableau, jamais un 0 muet ; toutes écartées = total inconnu
    const ecartees = dot && dot.case === k ? (Array.isArray(dot.ecartees) ? dot.ecartees.filter(objet) : null) : [];
    let ext = ecartees === null ? { manques: ['dotations écartées du journal non lues'], ecart_tableau: null }
      : ecartees.length ? { manques: ecartees.map((x) => `dotation ${String(x.source)}${centimes(x.montant) ? '' : ' (montant non lu)'} : ${String(x.raison)}`).sort(parTexte),
        ecart_tableau: { montant: ecartees.every((x) => centimes(x.montant)) ? ecartees.reduce((t, x) => t + x.montant, 0) : null, raison: ecartees.every((x) => ACHAT.test(String(x.raison))) ? ECART_ACHATS : ECART_DOTATIONS } } : null;
    const ctl = dot && dot.case === k && Array.isArray(dot.controles) ? dot.controles.map(String) : [];
    if (ctl.length) Object.assign(ext || (ext = { manques: [], ecart_tableau: null }), { manques: [...ext.manques, ...ctl] });
    // famille des dotations non lue (absente, refusée, non fournie) : total inconnu, ses raisons dites
    const fam = dot && dot.case === k ? dot.famille : undefined, fermee = dot && dot.case === k && (!objet(fam) || ['absente', 'refusee'].includes(fam.etat));
    if (fermee) {
      const rs = objet(fam) && Array.isArray(fam.raisons) && fam.raisons.length ? fam.raisons.map((/** @type {any} */ r) => `dotations : ${String(r)}`) : ['dotations de fin d\'année non lues'];
      return { total: null, prouve, a_prouver: [...restes.values()].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant) || parTexte(a.raison, b.raison)), lignes: siennes.length, manques: [...(ext ? ext.manques : []), ...rs], ecart_tableau: ext ? ext.ecart_tableau : null };
    }
    if (ext) return { total: siennes.length ? total : null, prouve, a_prouver: [...restes.values()].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant) || parTexte(a.raison, b.raison)), lignes: siennes.length, ...ext };
    return { total, prouve, a_prouver: [...restes.values()].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant) || parTexte(a.raison, b.raison)), lignes: siennes.length,
      ...(siennes.length ? {} : { note: 'aucune ligne au journal' }), ...(k === CASE_INTERETS && manquesPrets.length ? { manques: manquesPrets } : {}) };
  };

  const autres = comptes.map(([compte, b]) => ({ compte, solde: b.solde, r: regleDe(compte) }));
  return {
    version: VERSION_CASES_LMNP,
    cases: Object.fromEntries(cases.map((k) => [k, uneCase(k)])),
    non_rendues: [...new Set(autres.flatMap((x) => (x.r && !cases.includes(x.r.case) ? [x.r.case] : [])))].sort(parTexte),
    sans_case: autres.filter((x) => !x.r).map(({ compte, solde }) => ({ compte, solde })),
    manques: [...(j.balance[attente] && j.balance[attente].solde ? ['compte d\'attente non soldé : des lignes n\'ont pas encore leur compte'] : []), ...(refusees ? [`écritures refusées par le journal : ${refusees}`] : [])]
  };
}
