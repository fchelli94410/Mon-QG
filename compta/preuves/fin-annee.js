// Lot 25 (étape « fin d'année » du plan docs/PLAN-RECONSTRUCTION.md, n° 8 de la feuille de route ; demande du coordinateur du
// 21/12/2026). Fonction pure, sans IA, sans réseau. Juge du plan : le tableau des amortissements du cabinet, ligne par ligne.
//  1. dotations : chaque ligne du tableau (config/lmnp.json › immobilisations, lue une à une sur le document du cabinet) recalculée
//     par la seule fonction du plan (api/_compta_plan_amortissement.js › dotationTheorique : annuité arrondie au centime, prorata
//     360 j, plafond = reste ; terrains jamais amortis) = dotation imprimée ; Σ par compte = sous-total imprimé ; Σ = total
//     imprimé ; Σ = débit net des comptes 6811 du FEC de l'exercice et = crédit net des comptes 28 de l'exercice (journaux
//     d'à-nouveaux exclus ; 6812, 687 et reprises ne sont pas des 6811). Chaque différence est nommée, jamais recopiée ;
//  2. acquisitions de l'exercice : RETIRÉES de ce module (lot A-5a-3, correction de la 1re relecture « non », GRAVE : deux calculs,
//     deux réponses). Seule source : compta/preuves/acquisitions.js, rangée dans base-liasse:<an> › fin_lmnp.acquisitions
//     (compta/preuves/fin-lmnp.js) et rendue par chercher_base table « fin » (api/_compta_fin_table.js). Version fin-2 : un
//     base-fin rangé par fin-1 (acquisitions « à prouver »/« prouvée » de l'ancienne règle) n'est plus rendu.
//  3. hors du lot, écrit dans le résultat (relecture de la méthode) : voir HORS_LOT.
import { dotationTheorique } from '../../api/_compta_plan_amortissement.js';

export const VERSION_FIN = 'fin-2';
export const SOURCE_ACQUISITIONS = 'compta/preuves/acquisitions.js, rangé dans base-liasse:<an> › fin_lmnp.acquisitions (lot A-5a-3)';
export const HORS_LOT = [
  'lignes des années d’avant : lues sur le tableau du cabinet, pas encore prouvées par leurs pièces (actes, factures)',
  'seuil d’immobilisation et durées : à écrire une fois avec leur source (PCG, BOFiP), puis appliqués aux années suivantes',
  'inventaire de fin d’année, charges à payer et part perso : pas encore jugés',
  'liasse 2033 et 2031 : à calculer depuis le journal de l’appli (banque classée, sources de l’étape 3, dotations ci-dessus) ; les sources de l’étape 3 ne sont pas toutes en base',
  'état 39 C (amortissements non déductibles) : dépend du résultat calculé depuis le journal',
];
const cts = (/** @type {any} */ x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : null);
const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;

/**
 * @param {{ an: number, immos: any, fec: { cle: string, journal?: string|null, date: string, compte: string, libelle?: string|null, debit: number, credit: number }[],
 *   journauxOuverture?: string[] }} e  (pièces, liens, biens et quote-part ne servent plus : acquisitions retirées, lot A-5a-3)
 */
export function finAnnee({ an, immos, fec, journauxOuverture = [] }) {
  const lignes = (immos && Array.isArray(immos.lignes)) ? immos.lignes : [];
  const ouv = new Set(journauxOuverture);
  // 1. dotations
  const dotations = lignes.map((l) => {
    const imprime = cts(l.dotation), debut = cts(l.amortDebut), v = cts(l.valeur), t = dotationTheorique(l, an);
    const recalcule = t == null || v == null || debut == null ? null : Math.max(0, Math.min(t, v - debut));
    const egal = recalcule != null && imprime === recalcule;
    return { numero: l.numero, compte: l.compte, bien: l.bien, designation: l.designation, imprime, recalcule, egal,
      ...(egal ? {} : { cause: recalcule == null ? 'ligne illisible (valeur, durée, début ou amortissements)' : `imprimé ${euros(/** @type {number} */ (imprime))}, recalcul ${euros(recalcule)} (annuité arrondie au centime × prorata 360 j, plafond = reste)` }) };
  });
  const somme = (/** @type {any[]} */ xs) => xs.reduce((s, x) => s + (x.recalcule || 0), 0);
  /** @type {any[]} */ const sousTotaux = Object.entries((immos && immos.sousTotaux) || {}).map(([compte, st]) => {
    const imprime = cts(/** @type {any} */ (st).dotation), recalcule = somme(dotations.filter((d) => d.compte === compte));
    return { compte, imprime, recalcule, egal: imprime === recalcule };
  });
  for (const c of [...new Set(dotations.map((d) => d.compte))]) if (!sousTotaux.some((x) => x.compte === c)) sousTotaux.push({ compte: c, imprime: null, recalcule: somme(dotations.filter((d) => d.compte === c)), egal: false, cause: 'aucun sous-total imprimé pour ce compte' });
  const recalc = somme(dotations), aDe = (/** @type {any} */ l) => String(l.date || '').startsWith(`${an}-`) && !ouv.has(String(l.journal || ''));
  const ex = (fec || []).filter((l) => l && aDe(l) && Number.isInteger(l.debit) && Number.isInteger(l.credit));
  const f6811 = ex.filter((l) => String(l.compte).startsWith('6811')).reduce((s, l) => s + l.debit - l.credit, 0);
  const f28 = ex.filter((l) => String(l.compte).startsWith('28')).reduce((s, l) => s + l.credit - l.debit, 0);
  const totImp = cts(immos && immos.total && immos.total.dotation);
  const totaux = [
    { nom: 'tableau', imprime: totImp, recalcule: recalc, egal: totImp === recalc },
    { nom: 'fec6811', fec: f6811, recalcule: recalc, egal: f6811 === recalc },
    { nom: 'fec28', fec: f28, recalcule: recalc, egal: f28 === recalc },
  ];
  return {
    version: VERSION_FIN, an,
    compte: { lignes: dotations.length, egales: dotations.filter((d) => d.egal).length, recalcule: recalc,
      totaux_egaux: totaux.filter((t) => t.egal).length, totaux: totaux.length },
    dotations, sousTotaux, totaux, acquisitions_source: SOURCE_ACQUISITIONS, hors_lot: HORS_LOT,
  };
}
