// Lot C2-2d1 (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2d1.md v2 relu « pro ») : cadre « Valeur ajoutée »
// du tableau 2033-E calculé depuis la balance du journal d'une entité. Règles de comptes : config/liasse_is.json › valeur_ajoutee
// (notice 2033-NOT-SD millésime 2026). Fonctions pures, en centimes ; les statuts sont donnés par compta/faits/liasse-entite.js.

const commence = (/** @type {string} */ num, /** @type {string[]} */ p) => p.some((x) => num.startsWith(x));

/**
 * cases du cadre qu'un compte peut toucher : lignes de règle (colonne 2 du plan) et lignes de nature à prouver (colonne 3)
 * @param {string} num @param {any} va @returns {string[]}
 */
export function casesValeurAjoutee(num, va) {
  if (!va) return [];
  const s = new Set();
  for (const l of va.lignes) if (commence(num, l.p)) s.add(l.case);
  for (const n of va.nature) if (commence(num, n.p)) for (const k of n.cases) s.add(k);
  return [...s];
}

/** compte de classe 60-65 / 70-75 sans ligne ni exclusion écrite (jamais lu pour 0) @param {string} num @param {any} va */
export function horsRegleValeurAjoutee(num, va) {
  return !!va && commence(num, va.couverts) && !va.lignes.some((/** @type {any} */ l) => commence(num, l.p)) && !commence(num, va.exclus);
}

/**
 * centimes des lignes du cadre et de ses totaux (106, 144, 137 ; 152 sans 128, qui n'est jamais calculée), comptes contributeurs
 * @param {Record<string, { debit: number, credit: number }>} comptes @param {any} va
 * @returns {{ cases: Record<string, number>, contributeurs: Record<string, number> }}
 */
export function centimesValeurAjoutee(comptes, va) {
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Record<string, number>} */ const contributeurs = {};
  if (!va) return { cases, contributeurs };
  for (const l of va.lignes) {
    let v = 0;
    for (const [num, c] of Object.entries(comptes)) {
      if (!commence(num, l.p)) continue;
      const solde = c.debit - c.credit;
      if (solde === 0 && !c.debit) continue;
      v += l.sens === 'P' ? -solde : solde;
      contributeurs[l.case] = (contributeurs[l.case] || 0) + 1;
    }
    cases[l.case] = (cases[l.case] || 0) + (l.positif && v < 0 ? 0 : v);
  }
  for (const k of ['119', '150']) if (!(k in cases)) cases[k] = 0; // lignes sans règle de montant : seulement la nature (plan v2)
  const s = (/** @type {string[]} */ l) => l.reduce((t, k) => t + (cases[k] || 0), 0);
  cases['106'] = s(['108', '118', '119']);
  cases['144'] = s(['115', '143', '113', '111', '153']);
  cases['152'] = s(['121', '145', '125', '146', '133', '148', '135', '150']);
  cases['137'] = cases['106'] + cases['144'] - cases['152'];
  return { cases, contributeurs };
}
