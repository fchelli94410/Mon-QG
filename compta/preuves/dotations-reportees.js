// Lot dotations-report-1 (27/12/2026, point 3 de 2026 : sans fichier du cabinet) : dotation N de chaque ligne du tableau de début N
// repris (compta/preuves/tableau-reporte.js). Fonction pure, sans IA ni réseau, non branchée.
//  - calcul : api/_compta_plan_amortissement.js › dotationTheorique, seule fonction de dotation, en jours réels (choix lmnp-prorata-jours ;
//    bien entré avant N : dotation pleine du linéaire ordinaire), plafonnée au reste à amortir ; un seul arrondi par ligne ;
//  - statut « a-prouver », raison « base-reprise-n-1 » : la base vient du bilan déposé de N-1, pas des pièces (REFERENCE.md règles 14 et 17) ;
//  - durée finie avant le 01/01/N avec un reste : dotation null, raison nommée (jamais une annuité de plus) ; une ligne null = total null ;
//  - dernière année : reste exact (écart d'arrondi borné par la config), sinon null « reste-superieur-derniere-annuite » ;
//  - durée en nombre entier d'années, sinon « ligne-illisible » (relecture : une durée non entière échappait à la durée dépassée) ;
//  - raisons et limites en liste fermée (config/fin-lmnp.json › dotations_reportees) ; terrains jamais amortis, hors du total.
import { createRequire } from 'node:module';
import { dotationTheorique } from '../../api/_compta_plan_amortissement.js';
import { VERSION_TABLEAU_REPORTE } from './tableau-reporte.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').dotations_reportees;
export const VERSION_DOTATIONS_REPORTEES = 'dotations-reportees-1';
/** raison de la liste fermée (test config ↔ code) @param {string} x */
const R = (x) => x;
/** limite de la liste fermée (test config ↔ code) @param {string} x */
const LIM = (x) => x;
const RECOPIEES = [LIM('controle-par-compte'), LIM('sorties-n-1-non-deduites'), LIM('sorties-n-1-non-lues')];
const TOUJOURS = [LIM('sortie-dans-l-exercice-non-traitee'), LIM('achats-n-non-compris'), LIM('part-privee-non-repartie'), LIM('prouvee-n-1-redevenue-a-prouver'), LIM('dotation-comptable-seulement')];

/** fin de la durée d'amortissement (début + durée en années, même jour) au plus tard le 01/01/an, comparée en nombres
 * @param {string} debut @param {number} duree @param {number} an */
const finAuPlusTard = (debut, duree, an) => { const f = Number(debut.slice(0, 4)) + duree; return f < an || (f === an && debut.slice(4) === '-01-01'); };

/** @param {any} l ligne du tableau repris @param {number} an @returns {{ dotation: number | null, raisons: string[] }} */
function dotationLigne(l, an) {
  const v = l && l.valeur_centimes, a = l && l.amort_debut_centimes;
  if (!l || !Number.isSafeInteger(v) || !Number.isSafeInteger(a) || v <= 0 || a < 0 || a > v || !Number.isInteger(l.duree) || l.duree <= 0
    || !dateOk(l.debut) || l.debut >= `${an}-01-01`) return { dotation: null, raisons: [R('ligne-illisible')] };
  const reste = v - a;
  if (reste === 0) return { dotation: 0, raisons: [R('base-reprise-n-1')] };
  if (finAuPlusTard(l.debut, l.duree, an)) return { dotation: null, raisons: [R('duree-depassee-reste-non-nul')] };
  const t = dotationTheorique({ valeur: v / 100, duree: l.duree, debut: l.debut }, an, { joursReels: true });
  if (t == null) return { dotation: null, raisons: [R('ligne-illisible')] };
  // dernière année (fin au plus tard le 01/01/N+1) : la dotation est le reste exact ; un reste plus fort que l'annuité n'est accepté
  // que dans la limite des arrondis annuels (config › ecart_arrondi_centimes_par_annee × durée), sinon null nommé (2e relecture)
  if (finAuPlusTard(l.debut, l.duree, an + 1) && reste > t) {
    return reste - t <= CFG.ecart_arrondi_centimes_par_annee * l.duree ? { dotation: reste, raisons: [R('base-reprise-n-1')] } : { dotation: null, raisons: [R('reste-superieur-derniere-annuite')] };
  }
  return { dotation: Math.min(t, reste), raisons: [R('base-reprise-n-1')] };
}

/**
 * @param {{ an: number, tableau: any }} e tableau : résultat de tableauReporte pour l'exercice an
 * @returns {any}
 */
export function dotationsReportees({ an, tableau }) {
  const base = { version: VERSION_DOTATIONS_REPORTEES, an };
  const vide = (/** @type {string} */ code) => ({ ...base, raisons: [code], lignes: [], terrains: [], sommes: { prouve: 0, a_prouver: null, total: null }, limites: [] });
  if (!Number.isInteger(an)) return vide(R('an-illisible'));
  if (!tableau || typeof tableau !== 'object' || tableau.statut !== 'repris' || tableau.version !== VERSION_TABLEAU_REPORTE || !tableau.sources || !Array.isArray(tableau.lignes) || !tableau.lignes.length) return vide(R('tableau-non-repris'));
  if (tableau.an !== an) return vide(R('tableau-autre-exercice'));
  const lignes = tableau.lignes.map((/** @type {any} */ l) => {
    const { dotation, raisons } = dotationLigne(l, an);
    return { numero: l?.numero ?? null, compte: l?.compte ?? null, bien: l?.bien ?? null, debut: l?.debut ?? null, dotation,
      amort_fin_centimes: dotation == null ? null : l.amort_debut_centimes + dotation, statut: 'a-prouver', raisons };
  });
  const total = lignes.reduce((/** @type {number | null} */ s, /** @type {any} */ x) => (s == null || x.dotation == null ? null : s + x.dotation), 0);
  const limites = Array.isArray(tableau.limites) ? RECOPIEES.filter((c) => tableau.limites.includes(c)) : [];
  return {
    ...base, raisons: [], lignes,
    terrains: (Array.isArray(tableau.terrains) ? tableau.terrains : []).map((/** @type {any} */ t) => ({ compte: t?.compte ?? null, bien: t?.bien ?? null, dotation: 0 })),
    sommes: { prouve: 0, a_prouver: total, total },
    limites: [...limites, ...TOUJOURS],
  };
}
