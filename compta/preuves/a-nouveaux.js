// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 57) : à-nouveaux de l'exercice = clôture du bilan de l'an dernier déposé
// (PCG art. 112-2). Fonction pure, aucune lecture réseau. Règles et liste FERMÉE des raisons : config/fin-lmnp.json › ouverture.
//  - ouverture = lignes des journaux d'ouverture du FEC de l'exercice (faits « fec »), solde débit − crédit par compte ;
//  - juge 1 (au centime) : FEC de l'an dernier rangé en faits → clôture par compte avec compta/faits/journal.js › aNouveauxDuFec
//    (moteur commun du journal, jamais un 2e calcul) ; le résultat de l'an dernier (comptes 12, 120 ou 129) est comparé en un bloc ;
//  - juge 2 (à l'euro) : page 2033-A de la plaquette de l'an dernier, colonne N (lecteurs de compta/preuves/liasse-pages.js) ;
//    comptes d'ouverture rangés dans les cases par api/_liasse_is.js › classer (règles config/liasse_is.json › bilan), arrondis comme
//    la liasse ; un compte n'est alors égal qu'à l'euro, par sa case (« centime-non-prouvable ») ;
//  - relecture 1 du lot A-5a-1a : juge 1 par compte ET tiers (n° auxiliaire) quand le FEC de l'exercice porte ses tiers (champ
//    aux_num), sinon périmètre « compte » écrit et tout compte à tiers de l'an dernier « à prouver » (tiers-non-compares) ; FEC de
//    l'an dernier illisible par le moteur commun = raison, jamais une exception ; juge 2 : plusieurs comptes dans une même case =
//    « jugé par la case » (juge-par-case), jamais égal au compte ;
//  - aucun juge lu = « à prouver » ; jamais une valeur supposée. Piège connu (ancienne liasseIS) : les à-nouveaux ne sont jamais
//    des acquisitions de l'exercice (case 182) : ce module ne touche qu'au bilan d'ouverture.
import { createRequire } from 'node:module';
import { aNouveauxDuFec } from '../faits/journal.js';
import { classer } from '../../api/_liasse_is.js';
import { lireLignesCodes, lireColonnes, RANGEES_ACTIF, CODES_PASSIF } from './liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').ouverture;
export const VERSION_OUVERTURE = CFG.version;
// cases de détail du bilan : totaux (config/fin-lmnp.json › ouverture.cases_hors_ouverture, avec leur source) et « dont »
// (config/liasse_is.json › dont) exclus : ils se recalculent, ils ne s'ouvrent pas
const TOTAUX = new Set([...CFG.cases_hors_ouverture.totaux, ...(req('../../config/liasse_is.json').dont || []).map((/** @type {any} */ d) => String(d.case))]);
const CASES_ACTIF = RANGEES_ACTIF.flat().filter((k) => !TOTAUX.has(k));
const CASES_PASSIF = CODES_PASSIF.filter((k) => !TOTAUX.has(k));
const euros = (/** @type {number} */ c) => Math.round(c / 100); // même arrondi que api/_liasse_is.js
const cleCompte = (/** @type {string} */ c) => (/^12/.test(c) ? '12' : c); // résultat de l'an dernier : 120 / 129 en un bloc

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], reglesBilan: any[], fecPrec?: any[] | null, pagePrec?: string | null }} e
 *   fec : lignes du FEC de l'exercice { cle, journal, date, compte, debit, credit } (centimes) ; fecPrec : faits « fec » de l'an dernier
 *   { compte_fec, champs: { debit, credit } } ; pagePrec : texte « -layout » de la page 2033-A de la plaquette de l'an dernier
 */
export function aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec = null, pagePrec = null }) {
  const vide = (/** @type {string} */ r) => ({ version: VERSION_OUVERTURE, an, source: null, perimetre: null, statut: 'a-prouver', raisons: [r], comptes: [], cases: [], ecarts: [], compteurs: compter([], []) });
  if (!Array.isArray(fec)) return vide('fec-exercice-absent');
  const ouv = new Set(journauxOuverture), jour1 = `${an}-01-01`;
  const lignes = fec.filter((l) => l && ouv.has(String(l.journal)) && String(l.date || '').startsWith(`${an}-`));
  if (!lignes.length) return vide('aucun-a-nouveau');
  /** @type {Set<string>} */ const raisons = new Set();
  /** @type {Map<string, { comptes: Set<string>, solde: number }>} */ const ouverts = new Map();
  for (const l of lignes) {
    const c = String(l.compte);
    if (l.date !== jour1) raisons.add('a-nouveau-date');
    if (/^[67]/.test(c)) { raisons.add('a-nouveau-classe-6-7'); continue; }
    const k = cleCompte(c), x = ouverts.get(k) || { comptes: new Set(), solde: 0 };
    x.comptes.add(c); x.solde += (l.debit || 0) - (l.credit || 0); ouverts.set(k, x);
  }
  /** @type {any[]} */ let comptes = [], cases = [];
  /** @type {string | null} */ let source = null, perimetre = null;
  /** @type {any[] | null} */ let clotPrec = null;
  if (Array.isArray(fecPrec) && fecPrec.length) {
    try { clotPrec = aNouveauxDuFec(fecPrec); } catch { raisons.add('fec-precedent-illisible'); }
  }
  if (clotPrec) {
    source = 'fec-precedent';
    // tiers : comparés seulement si chaque ligne d'ouverture de l'exercice porte le champ aux_num (lu du FEC)
    const tiersLus = lignes.every((l) => Object.prototype.hasOwnProperty.call(l, 'aux_num'));
    perimetre = tiersLus ? 'tiers' : 'compte';
    const cle = (/** @type {string} */ k, /** @type {any} */ aux) => `${k}|${tiersLus && k !== '12' ? String(aux || '') : ''}`;
    /** @type {Map<string, { compte: string, tiers: string | null, comptes: Set<string>, solde: number }>} */ const ouvT = new Map();
    for (const l of lignes) {
      const c = String(l.compte); if (/^[67]/.test(c)) continue;
      const k = cleCompte(c), q = cle(k, l.aux_num), x = ouvT.get(q) || { compte: k, tiers: tiersLus && k !== '12' ? l.aux_num || null : null, comptes: new Set(), solde: 0 };
      x.comptes.add(c); x.solde += (l.debit || 0) - (l.credit || 0); ouvT.set(q, x);
    }
    /** @type {Map<string, { compte: string, tiers: string | null, solde: number }>} */ const clot = new Map();
    /** @type {Set<string>} */ const aTiers = new Set(); // comptes à tiers dans le FEC de l'an dernier
    for (const o of clotPrec) {
      const k = cleCompte(o.compte), q = cle(k, o.aux), x = clot.get(q) || { compte: k, tiers: tiersLus && k !== '12' ? o.aux || null : null, solde: 0 };
      if (o.aux) aTiers.add(k);
      x.solde += o.debit - o.credit; clot.set(q, x);
    }
    for (const q of [...new Set([...ouvT.keys(), ...clot.keys()])].sort()) {
      const o = ouvT.get(q), p = clot.get(q), a = o ? o.solde : 0, b = p ? p.solde : 0, k = /** @type {any} */ (o || p).compte;
      const sansTiers = !tiersLus && aTiers.has(k);
      if (a === 0 && b === 0 && !sansTiers) continue;
      const raison = a !== b ? (!o || a === 0 ? 'absent-ouverture' : !p || b === 0 ? 'absent-cloture' : 'ecart-montant') : sansTiers ? 'tiers-non-compares' : null;
      const tiers = /** @type {any} */ (o || p).tiers;
      comptes.push({ compte: k, ...(tiers ? { tiers } : {}), comptes: o ? [...o.comptes].sort() : [], ouverture: a, cloture_precedente: b,
        statut: a !== b ? 'ecart' : raison ? 'a-prouver' : 'egal-centime', raison, ...(a !== b ? { ecart: a - b } : {}) });
    }
  } else if (typeof pagePrec === 'string' && /2033-A-SD/.test(pagePrec)) {
    source = 'liasse-precedente'; perimetre = 'case';
    const jA = lireLignesCodes(pagePrec, RANGEES_ACTIF), jP = lireColonnes(pagePrec, CODES_PASSIF);
    /** @type {Record<string, { debit: number, credit: number, lib: string }>} */ const pourClasser = {};
    // un compte par clé (le bloc du résultat prend son 1er numéro : même case 136 pour 120 et 129)
    for (const [k, o] of ouverts) pourClasser[k === '12' ? [...o.comptes].sort()[0] : k] = { debit: o.solde > 0 ? o.solde : 0, credit: o.solde < 0 ? -o.solde : 0, lib: '' };
    const cl = classer(pourClasser, reglesBilan, (n) => /^[1-5]/.test(n));
    /** @type {Map<string, string>} */ const caseDe = new Map();
    for (const [cs, d] of Object.entries(cl.details)) for (const x of /** @type {any[]} */ (d)) caseDe.set(cleCompte(x.num), cs);
    const lu = (/** @type {string} */ k) => (CASES_PASSIF.includes(k) ? jP : jA);
    for (const k of [...CASES_ACTIF, ...CASES_PASSIF]) {
      const calc = k in cl.centimes ? euros(cl.centimes[k]) : null, j = lu(k);
      const illisible = j.illisibles.includes(k) || !(k in j.cases), juge = illisible ? null : j.cases[k];
      if (calc === null && !illisible && juge === 0) continue; // case illisible : toujours « à prouver » (relecture 1)
      const raison = illisible ? 'case-illisible' : calc === juge ? null : calc === null || calc === 0 ? 'absent-ouverture' : 'ecart-montant';
      cases.push({ case: k, ouverture_euros: calc ?? 0, juge_euros: juge, statut: illisible ? 'a-prouver' : raison ? 'ecart' : 'egal-euro', raison,
        ...(raison && !illisible ? { ecart_euros: (calc ?? 0) - /** @type {number} */ (juge) } : {}) });
    }
    const etatCase = new Map(cases.map((c) => [c.case, c]));
    /** @type {Map<string, number>} */ const nbParCase = new Map(); // comptes d'ouverture non nuls par case
    for (const [k, o] of ouverts) { const cs = caseDe.get(k); if (o.solde !== 0 && cs) nbParCase.set(cs, (nbParCase.get(cs) || 0) + 1); }
    for (const [k, o] of [...ouverts].sort(([a], [b]) => a.localeCompare(b))) {
      if (o.solde === 0) continue;
      const cs = caseDe.get(k), c = cs ? etatCase.get(cs) : null;
      const plusieurs = !!cs && (nbParCase.get(cs) || 0) > 1; // des comptes d'une même case peuvent se compenser
      const statut = !c ? 'a-prouver' : c.statut === 'egal-euro' ? (plusieurs ? 'juge-par-case' : 'egal-euro') : c.statut;
      const raison = !cs ? 'compte-sans-case' : !c ? 'case-illisible' : c.statut === 'egal-euro' ? (plusieurs ? 'plusieurs-comptes-par-case' : 'centime-non-prouvable') : c.raison;
      comptes.push({ compte: k, comptes: [...o.comptes].sort(), ouverture: o.solde, case: cs || null, statut, raison });
    }
  } else {
    raisons.add('bilan-precedent-non-lu');
    comptes = [...ouverts].filter(([, o]) => o.solde !== 0).sort(([a], [b]) => a.localeCompare(b))
      .map(([k, o]) => ({ compte: k, comptes: [...o.comptes].sort(), ouverture: o.solde, statut: 'a-prouver', raison: 'bilan-precedent-non-lu' }));
  }
  const ecarts = [...comptes.filter((c) => c.statut === 'ecart').map((c) => ({ compte: c.compte, raison: c.raison, cause: `compte ${c.compte}${c.tiers ? ` (tiers ${c.tiers})` : ''} : ${CFG.raisons[String(c.raison)]}` })),
    ...cases.filter((c) => c.statut === 'ecart').map((c) => ({ case: c.case, raison: c.raison, cause: `case ${c.case} : ${CFG.raisons[String(c.raison)]}` }))];
  const tous = [...comptes, ...cases];
  if (!tous.length) raisons.add('aucun-solde-juge'); // relecture 1 : rien de jugé = rien de prouvé
  const statut = tous.some((x) => x.statut === 'ecart') ? 'ecart' : raisons.size || tous.some((x) => x.statut === 'a-prouver') ? 'a-prouver'
    : tous.some((x) => x.statut === 'egal-euro' || x.statut === 'juge-par-case') ? 'egal-euro' : 'prouve';
  return { version: VERSION_OUVERTURE, an, source, perimetre, regle: CFG.regle, statut, raisons: [...raisons], comptes, cases, ecarts, compteurs: compter(comptes, cases) };
}

/** compteurs N/N @param {any[]} comptes @param {any[]} cases */
function compter(comptes, cases) {
  const n = (/** @type {any[]} */ l, /** @type {string} */ s) => l.filter((x) => x.statut === s).length;
  return { comptes: comptes.length, egaux_centime: n(comptes, 'egal-centime'), egaux_euro: n(comptes, 'egal-euro'), juges_par_case: n(comptes, 'juge-par-case'), ecarts: n(comptes, 'ecart'), a_prouver: n(comptes, 'a-prouver'),
    cases: cases.length, cases_egales: n(cases, 'egal-euro'), cases_ecarts: n(cases, 'ecart'), cases_a_prouver: n(cases, 'a-prouver') };
}
