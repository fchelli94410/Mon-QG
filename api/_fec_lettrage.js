// Lot FCI-71g (étape 71, 24/12/2026) : date de lettrage (DateLet du FEC, LPF art. A47 A-1, BOI-CF-IOR-60-40-20 : code et date vont
// ensemble). Les textes ne fixent pas cette date : convention de calcul écrite (docs/PLAN-RECONSTRUCTION.md), sur des dates lues du
// journal : la date d'écriture la plus tardive d'un groupe compte|tiers|code SOLDÉ (Σ débit − Σ crédit = 0, au moins 2 lignes non
// nulles : même règle que compta/preuves/forme-fec.js), premier jour où le lettrage est possible ; jamais la date d'export.
// Module sans dépendance (api/_fec.js l'importe, compta/faits/journal.js le réexporte : pas de boucle d'import ; dans api/ pour que api/_fec.js reste autonome).

/**
 * @param {{ compte: string | number, aux?: string | null, lettrage?: string | null, debit?: number, credit?: number, date: string }[]} lignes
 *   lignes réellement écrites, chacune avec la date de son écriture (AAAA-MM-JJ)
 * @returns {Map<string, string>} clé `compte|tiers|code` → date de lettrage (groupes soldés seulement)
 */
export function datesLettrage(lignes) {
  /** @type {Map<string, { s: number, n: number, date: string }>} */ const g = new Map();
  for (const l of lignes) {
    if (!l.lettrage) continue;
    const k = `${l.compte}|${l.aux || ''}|${l.lettrage}`, x = g.get(k) || { s: 0, n: 0, date: '' };
    const d = l.debit || 0, c = l.credit || 0;
    x.s += d - c; if (d || c) x.n++;
    if (String(l.date) > x.date) x.date = String(l.date);
    g.set(k, x);
  }
  return new Map([...g].filter(([, x]) => x.s === 0 && x.n >= 2).map(([k, x]) => [k, x.date]));
}
