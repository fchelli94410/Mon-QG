// Lot tableau-report-1 (27/12/2026, point 3 de 2026 : sans fichier du cabinet) : tableau des immobilisations de début N repris ligne à ligne
// du tableau au 31/12/N-1, seulement si chaque compte d'immobilisation, d'amortissement et de terrain est égal au centime à l'ouverture N
// rangée « egal-depose » (compta/preuves/ouverture-suivante.js). Fonction pure, sans IA ni réseau, non branchée.
//  - lignes « repris », jamais « prouvées » : comptées à part ; amortissements de début N = amortissements de fin N-1 ; dotation N = null
//    (calculée par le lot des dotations) ; montants en centimes entiers (champs *_centimes) ;
//  - un seul écart = refus entier (statut « refuse », lignes vides), jamais un tableau partiel ; raisons et limites en liste fermée
//    (config/fin-lmnp.json › tableau_reporte) ;
//  - paires immobilisation → amortissement et comptes de terrain : config/plan-comptable-lmnp.json › immobilisations, en chaîne exacte ;
//  - sorties N-1 (base-liasse:<N-1> › fin_lmnp.sorties.sorties) lues en entrée : aucune ligne retirée ni devinée, limite écrite.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').tableau_reporte, PLAN = req('../../config/plan-comptable-lmnp.json').immobilisations;
export const VERSION_TABLEAU_REPORTE = 'tableau-reporte-1';
/** raison de la liste fermée (test config ↔ code) @param {string} x */
const R = (x) => x;
/** limite de la liste fermée (test config ↔ code) @param {string} x */
const LIM = (x) => x;

/** paires du plan comptable : compte amortissable → compte d'amortissement ; comptes de terrain (sans amortissement) */
const PAIRES = new Map(), TERRAINS = new Set();
for (const [k, cat] of Object.entries(PLAN)) {
  if (k.startsWith('_') || !cat || typeof cat !== 'object') continue;
  for (const b of Object.values(cat)) if (b && typeof b.compte === 'string') { if (typeof b.amort === 'string') PAIRES.set(b.compte, b.amort); else TERRAINS.add(b.compte); }
}
const AMORTS = new Set(PAIRES.values());

/** euros du tableau en centimes entiers ; null si ce n'est pas un nombre entier de centimes @param {any} x */
const cts = (x) => {
  if (typeof x !== 'number' || !Number.isFinite(x)) return null;
  const c = Math.round(x * 100);
  return Number.isSafeInteger(c) && Math.abs(c - x * 100) < 1e-6 ? c : null;
};
const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const sha = (/** @type {any} */ x) => createHash('sha256').update(JSON.stringify(x ?? null)).digest('hex');

/** raison d'une ligne amortissable du tableau, sinon null @param {any} l @param {number} an @param {(n: any) => number} nb */
function ligneFausse(l, an, nb) {
  if (!l || typeof l !== 'object') return R('ligne-illisible');
  if (!texte(l.numero) || nb(l.numero) !== 1) return R('numero-absent-ou-double');
  if (typeof l.compte === 'string' && TERRAINS.has(l.compte)) return R('ligne-illisible');
  if (typeof l.compte !== 'string' || !PAIRES.has(l.compte)) return R('compte-sans-paire');
  const v = cts(l.valeur), a = cts(l.amortDebut), d = cts(l.dotation), f = cts(l.amortFin);
  if (v == null || a == null || d == null || f == null || v <= 0 || a < 0 || d < 0 || a + d !== f || f > v || typeof l.duree !== 'number' || !Number.isFinite(l.duree) || l.duree <= 0) return R('ligne-illisible');
  if (!dateOk(l.debut)) return R('date-impossible');
  if (l.debut > `${an - 1}-12-31`) return R('debut-apres-exercice');
  return l.debut >= `${an - 1}-01-01` && a !== 0 ? R('ligne-illisible') : null;
}

/**
 * @param {{ an: number, immos: any, ouverture: any, sorties?: any[] | null }} e
 *   immos : tableau au 31/12/N-1 (lignes en euros, terrains) ; ouverture : base-ouverture:<N> › ouverture ;
 *   sorties : sorties N-1 lues (tableau, éventuellement vide) ou null si non lues
 * @returns {any}
 */
export function tableauReporte({ an, immos, ouverture, sorties = null }) {
  const base = { version: VERSION_TABLEAU_REPORTE, an, date: `${an}-01-01`, sources: { immos_sha: sha(immos), ouverture_sha: sha(ouverture) } };
  /** @type {{ code: string, compte?: string }[]} */ const raisons = [];
  if (!Number.isInteger(an)) raisons.push({ code: R('an-illisible') }); // lot dotations-report-1 (relecture de tableau-report-1)
  const refus = () => ({ ...base, statut: 'refuse', raisons, lignes: [], terrains: [], controle: [], limites: [], sorties_n_1: [] });
  const brutes = immos && typeof immos === 'object' && Array.isArray(immos.lignes) ? immos.lignes : [];
  if (!brutes.length) raisons.push({ code: R('tableau-absent') });
  else if (immos.au !== `${an - 1}-12-31`) raisons.push({ code: R('tableau-pas-n-1') });
  const ol = ouverture && typeof ouverture === 'object' && Array.isArray(ouverture.lignes) ? ouverture.lignes : [];
  if (!ol.length) raisons.push({ code: R('ouverture-absente') });
  else {
    if (ouverture.exercice_clos !== an - 1 || ouverture.date !== `${an}-01-01`) raisons.push({ code: R('ouverture-pas-n') });
    if (ouverture.statut !== 'egal-depose') raisons.push({ code: R('ouverture-non-egale') });
    // lot dotations-report-1 : compte en chiffres seulement, débit et crédit présents, entiers et positifs (jamais un absent lu comme 0)
    const entier = (/** @type {any} */ n) => Number.isSafeInteger(n) && n >= 0;
    if (ol.some((/** @type {any} */ x) => !x || typeof x.compte !== 'string' || !x.compte || x.compte.trim() !== x.compte || (/^2/.test(x.compte) && !/^\d+$/.test(x.compte)) || !entier(x.debit) || !entier(x.credit))) raisons.push({ code: R('ouverture-illisible') });
  }
  if (raisons.length) return refus();

  // lignes et terrains du tableau
  const nb = (/** @type {any} */ n) => brutes.filter((/** @type {any} */ l) => l && l.numero === n).length;
  for (const l of brutes) { const x = ligneFausse(l, an, nb); if (x) raisons.push({ code: x, ...(x === 'compte-sans-paire' ? { compte: String(l && l.compte) } : {}) }); }
  const terrains = Array.isArray(immos.terrains) ? immos.terrains : [];
  for (const t of terrains) {
    if (!t || typeof t.compte !== 'string' || !TERRAINS.has(t.compte)) raisons.push({ code: R('compte-sans-paire'), compte: String(t && t.compte) });
    else { const v = cts(t.valeur); if (v == null || v <= 0) raisons.push({ code: R('ligne-illisible') }); }
  }
  // ouverture : comptes de classe 2 une seule fois, tous connus
  /** @type {Map<string, number>} */ const solde = new Map();
  for (const x of ol) {
    if (!/^2/.test(x.compte)) continue;
    if (solde.has(x.compte)) { raisons.push({ code: R('compte-double-ouverture'), compte: x.compte }); continue; }
    solde.set(x.compte, x.debit - x.credit);
    if (!PAIRES.has(x.compte) && !AMORTS.has(x.compte) && !TERRAINS.has(x.compte)) raisons.push({ code: R('compte-classe-2-non-traite'), compte: x.compte });
  }
  if (raisons.length) return refus();

  // contrôle par compte : valeur = débit − crédit, cumul = crédit − débit, terrain = débit − crédit ; égalité stricte
  /** @type {Map<string, number>} */ const attendu = new Map();
  const ajouter = (/** @type {string} */ c, /** @type {number} */ v) => attendu.set(c, (attendu.get(c) || 0) + v);
  for (const l of brutes) { ajouter(l.compte, /** @type {number} */ (cts(l.valeur))); ajouter(/** @type {string} */ (PAIRES.get(l.compte)), -(/** @type {number} */ (cts(l.amortFin)))); }
  for (const t of terrains) ajouter(t.compte, /** @type {number} */ (cts(t.valeur)));
  const comptes = [...new Set([...attendu.keys(), ...solde.keys()])].sort();
  const controle = comptes.map((c) => ({ compte: c, tableau_centimes: attendu.get(c) ?? 0, ouverture_centimes: solde.get(c) ?? 0 }));
  for (const c of controle) if (c.tableau_centimes !== c.ouverture_centimes) raisons.push({ code: R('compte-different-ouverture'), compte: c.compte });
  if (raisons.length) return refus();

  // lot dotations-report-1 : un élément illisible = sorties non lues, jamais « aucune sortie »
  const lues = Array.isArray(sorties) && sorties.every((x) => x && typeof x === 'object' && typeof x.date === 'string' && x.date !== '') ? sorties : null;
  return {
    ...base, statut: 'repris', raisons,
    lignes: brutes.map((/** @type {any} */ l) => ({ numero: l.numero, compte: l.compte, bien: l.bien ?? null, designation: l.designation ?? null, debut: l.debut, duree: l.duree,
      valeur_centimes: cts(l.valeur), amort_debut_centimes: cts(l.amortFin), dotation: null, statut: 'repris' })),
    terrains: terrains.map((/** @type {any} */ t) => ({ compte: t.compte, bien: t.bien ?? null, valeur_centimes: cts(t.valeur), dotation: 0, statut: 'repris' })),
    controle,
    limites: [LIM('repris-non-prouve'), LIM('controle-par-compte'), ...(lues == null ? [LIM('sorties-n-1-non-lues')] : lues.length ? [LIM('sorties-n-1-non-deduites')] : [])],
    sorties_n_1: (lues || []).map((x) => ({ bien: x.bien ?? null, date: x.date ?? null, statut: x.statut ?? null })),
  };
}
