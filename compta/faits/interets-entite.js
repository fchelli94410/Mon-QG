// Lot FCI-B2-3-5b (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-5b.md v2.1, relu « pro ») : intérêts de comptes courants
// d'associés à recevoir au 31/12 prouvés par les rapports spéciaux des conventions CONTRÔLÉS des sociétés liées (lecteur
// rapport-conventions v3 : intérêts imprimés pour l'entité, rattachés à sa phrase de solde datée d'associé rémunéré). PCG art. 112-3
// (produit de l'exercice sans tenir compte de la date d'encaissement) ; pièce de la société liée sans banque : toute écriture de banque
// sur ces comptes bloque la preuve (R4/S3). Rien de déduit : montants lus des deux côtés, comparés au centime ; écart = « à vérifier ».

/** raisons (libellés fixes, plan v2/v2.1) ; pièce : 1re qui échoue dans l'ordre R1, R2, R4, R5, R8, R6, R7 */
export const RAISONS_INTERETS_CC = {
  R1: 'intérêts de comptes courants : rapports des conventions de l\'exercice non contrôlés ou absents',
  R2: 'intérêts de comptes courants : pièce hors forme (31/12, seulement débits du compte d\'intérêts et crédits du produit, équilibrée)',
  R4: 'intérêts de comptes courants : écriture du compte d\'intérêts ou du produit hors de la pièce d\'inventaire',
  R5: 'intérêts de comptes courants : libellé non lié à un seul rapport',
  R8: 'intérêts de comptes courants : rapport désigné par plusieurs lignes du compte d\'intérêts',
  R6: 'intérêts de comptes courants : intérêts de l\'entité non lus, à prouver ou au sens débiteur dans le rapport lié',
  R7: 'intérêts de comptes courants : montant ≠ intérêts imprimés pour l\'entité',
  S2: 'intérêts de comptes courants : à-nouveau ou écriture du 1er jour sur le compte d\'intérêts',
  S3: 'intérêts de comptes courants : écriture du compte hors d\'une pièce prouvée par les rapports',
  S4: 'intérêts imprimés par une société liée (entité créancière) sans ligne au compte d\'intérêts : à vérifier',
  S5: 'intérêts dus par l\'entité imprimés par une société liée : écriture non contrôlée par cette preuve, à vérifier',
  S6: 'intérêts de l\'entité à prouver dans un rapport (phrase non lue, rémunéré sans montant, ou titulaire proche du nom de l\'entité non retenu)',
  S7: 'intérêts de comptes courants : solde ≠ somme des intérêts imprimés pour l\'entité',
};
export const NOTES_INTERETS_CC = {
  N1: 'intérêts sans date imprimée : exercice de la phrase de solde rattachée',
  N4: 'complet sur les rapports rangés de l\'exercice (un rapport absent du dossier n\'est pas détectable)',
};

/** mots d'un nom imprimé (même règle que le lien des comptes courants) */
const STOP = new Set(['SCI', 'SC', 'SAS', 'SASU', 'SARL', 'SARLU', 'EURL', 'SA']);
const mots = (/** @type {string | null | undefined} */ l) => String(l || '').replace(/\bC\s*\/\s*C\b/gi, ' ').replace(/\./g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter((m) => m && !STOP.has(m));

/**
 * Contexte de l'exercice, calculé une fois : candidates, double produit, désignation des rapports par les lignes du compte d'intérêts.
 * @param {{ an: number, ecritures: any[], journaux: string[], journalAn: string | null, preuve: { compte: string, produit: string, prefixe: string }, titulaire: string, conventions: any }} d
 */
export function contexteInterets({ an, ecritures, journaux, journalAn, preuve, titulaire, conventions }) {
  const fin = `${an}-12-31`;
  const docs = Array.isArray(conventions) && conventions.length ? conventions : null;
  const nu = titulaire.replace(/^\^/, '').replace(/\$$/, '');
  const erreur = /[\\.*+?()[\]{}|^$]/.test(nu) ? 'réglage : motif du titulaire de l\'entité non littéral (intérêts de comptes courants)' : null;
  const re = new RegExp(titulaire), motsEntite = mots(nu);
  const proche = (/** @type {string | null} */ t) => t !== null && !re.test(t) && motsEntite.length > 0 && motsEntite.every((m) => mots(t).includes(m));
  const pref = new RegExp(preuve.prefixe);
  // groupes de toutes les écritures (tous journaux)
  /** @type {Map<string, any[]>} */ const groupes = new Map();
  for (const e of ecritures) { const k = `${e.journal}|${e.piece}|${e.date}`; groupes.set(k, [...(groupes.get(k) || []), e]); }
  const forme = (/** @type {any[]} */ l) => l.length > 0 && l[0].date === fin && l.every((x) => (x.compte === preuve.compte && x.debit > 0 && !x.credit) || (x.compte === preuve.produit && x.credit > 0 && !x.debit))
    && l.some((x) => x.compte === preuve.compte) && l.reduce((s, x) => s + x.debit - x.credit, 0) === 0;
  const candidates = new Set([...groupes].filter(([k, l]) => journaux.includes(String(l[0].journal)) && forme(l)).map(([k]) => k));
  const cle = (/** @type {any} */ e) => `${e.journal}|${e.piece}|${e.date}`;
  const estAn = (/** @type {any} */ e) => (journalAn && e.journal === journalAn) || e.date === `${an}-01-01`;
  const lignesInt = ecritures.filter((e) => e.compte === preuve.compte && !estAn(e));
  const montants = new Set([...lignesInt.map((e) => e.debit), lignesInt.reduce((s, e) => s + e.debit, 0)].filter((x) => x > 0));
  const r4 = ecritures.some((e) => !candidates.has(cle(e)) && ((e.compte === preuve.compte && !estAn(e)) || e.compte === preuve.produit
    || (String(e.compte).startsWith('76') && e.credit > 0 && montants.has(e.credit))));
  /** rapports désignés par une ligne (index dans docs) */
  const designe = (/** @type {any} */ e) => {
    if (!docs) return [];
    const m = pref.exec(String(e.libelle || ''));
    if (!m || m.index !== 0) return [];
    const w = mots(String(e.libelle).slice(m[0].length));
    if (!w.length) return [];
    return docs.map((d, i) => [d, i]).filter(([d]) => { const dn = new Set(mots(d.denomination)); return w.every((x) => dn.has(x)); }).map(([, i]) => i);
  };
  /** @type {Map<number, number>} */ const visites = new Map();
  for (const e of lignesInt) { const ds = designe(e); if (ds.length === 1) visites.set(ds[0], (visites.get(ds[0]) || 0) + 1); }
  const pour = (/** @type {any} */ d) => (d.interets || []).filter((/** @type {any} */ x) => re.test(x.titulaire));
  const bloque = (/** @type {any} */ d) => (d.interetsAProuver || []).some((/** @type {any} */ x) => x.titulaire === null || re.test(x.titulaire) || proche(x.titulaire))
    || (d.interets || []).some((/** @type {any} */ x) => proche(x.titulaire));
  return { docs, erreur, candidates, r4, designe, visites, pour, bloque, cle, estAn, preuve };
}

/**
 * Preuve d'une pièce de la rubrique (plan v2.1). @param {{ lignes: any[], raisons: string[], permises: string[], ctx: any }} d
 * @returns {{ ok: boolean, raisons: string[], docs: string[], notes?: string[], faits?: { cle: string, montant: number }[] }}
 */
export function preuveInterets({ lignes, raisons, permises, ctx }) {
  const R = RAISONS_INTERETS_CC, non = (/** @type {string[]} */ x) => ({ ok: false, raisons: x, docs: [] });
  if (raisons.some((x) => !permises.includes(x))) return non([]);
  if (!ctx.docs || ctx.erreur) return non([R.R1]);
  if (!ctx.candidates.has(ctx.cle(lignes[0]))) return non([R.R2]);
  if (ctx.r4) return non([R.R4]);
  const debits = lignes.filter((l) => l.compte === ctx.preuve.compte);
  const des = debits.map((l) => ctx.designe(l));
  if (des.some((x) => x.length !== 1)) return non([R.R5]);
  if (des.some((x) => ctx.visites.get(x[0]) !== 1)) return non([R.R8]);
  const faits = des.map(([i]) => ctx.pour(ctx.docs[i]));
  if (des.some(([i], k) => faits[k].length !== 1 || faits[k][0].sens !== 'crediteur' || ctx.bloque(ctx.docs[i]))) return non([R.R6]);
  if (debits.some((l, k) => faits[k][0].montant !== l.debit)) return non([R.R7]);
  const notes = [NOTES_INTERETS_CC.N1];
  if (ctx.docs.some((/** @type {any} */ d, /** @type {number} */ i) => !ctx.visites.get(i) && ctx.pour(d).some((/** @type {any} */ x) => x.sens === 'crediteur'))) notes.push(R.S4);
  if (ctx.docs.some((/** @type {any} */ d) => ctx.pour(d).some((/** @type {any} */ x) => x.sens !== 'crediteur'))) notes.push(R.S5);
  // lot FCI-B3-78a-2a-2 : faits retenus par CETTE pièce (un fait créditeur désigné par ligne), pour l'écriture de l'appli
  return { ok: true, raisons: [], docs: [...new Set(des.map(([i]) => ctx.docs[i].doc)), ...faits.map((f) => f[0].cle)], notes, faits: faits.map((f) => ({ cle: String(f[0].cle), montant: f[0].montant })) };
}

/**
 * Solde du compte d'intérêts (plan v2.1, S1-S7). @param {{ ecritures: any[], solde: number | null, sortie: any[], rubriqueId: string, ctx: any }} d
 * @returns {{ ok: true, preuves: string[], notes: string[] } | { ok: false, raisons: string[] }}
 */
export function soldeInterets({ ecritures, solde, sortie, rubriqueId, ctx }) {
  const R = RAISONS_INTERETS_CC;
  if (!ctx.docs || ctx.erreur) return { ok: false, raisons: [R.R1] };
  const sur = ecritures.filter((e) => e.compte === ctx.preuve.compte);
  if (sur.some((e) => ctx.estAn(e))) return { ok: false, raisons: [R.S2] };
  const prouvees = new Set(sortie.filter((p) => p.statut === 'prouvee' && p.rubriques.includes(rubriqueId)).map((p) => `${p.journal}|${p.piece}|${p.date}`));
  if (sur.some((e) => !prouvees.has(ctx.cle(e)))) return { ok: false, raisons: [R.S3] };
  if (ctx.docs.some((/** @type {any} */ d, /** @type {number} */ i) => !ctx.visites.get(i) && ctx.pour(d).some((/** @type {any} */ x) => x.sens === 'crediteur'))) return { ok: false, raisons: [R.S4] };
  if (ctx.docs.some((/** @type {any} */ d) => ctx.pour(d).some((/** @type {any} */ x) => x.sens !== 'crediteur'))) return { ok: false, raisons: [R.S5] };
  if (ctx.docs.some((/** @type {any} */ d) => ctx.bloque(d))) return { ok: false, raisons: [R.S6] };
  const tous = ctx.docs.flatMap((/** @type {any} */ d) => ctx.pour(d));
  if (solde === null || solde !== tous.reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.montant, 0)) return { ok: false, raisons: [R.S7] };
  return { ok: true, preuves: [...new Set(ctx.docs.filter((/** @type {any} */ d) => ctx.pour(d).length).map((/** @type {any} */ d) => d.doc)), ...tous.map((/** @type {any} */ x) => x.cle)], notes: [NOTES_INTERETS_CC.N4] };
}

/** le compte d'intérêts doit-il figurer dans les soldes même absent du grand livre (intérêts de l'entité imprimés ou à prouver) */
export const interetsImprimes = (/** @type {any} */ ctx) => !!ctx.docs && ctx.docs.some((/** @type {any} */ d) => ctx.pour(d).length || ctx.bloque(d));
