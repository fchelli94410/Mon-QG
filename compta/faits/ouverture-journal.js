// Lot ouverture-societes-1 (étape 66c, morceau 1, 24/12/2026) : ce qui change dans le journal d'une société quand ses à-nouveaux
// viennent de l'ouverture rangée en base (compta/preuves/ouverture-lue.js) et non du FEC de N-1.
//  - l'ouverture est reprise du cabinet : rien de ce qu'elle décide n'est « prouvé » ;
//  - le FEC de N-1 n'aide encore (détail du 408, doublon d'une quote-part) que s'il est celui de l'ouverture, au centime.
// Fonctions pures. Cas : docs/lancements/LOT-ouverture-societes-1.json. Un 408 sans fournisseur : detailGl et compta/faits/rattacher-408.js.
import { aNouveauxDuFec } from './journal.js';
import { groupe } from './rattacher-408.js';

/** @typedef {{ compte: string, aux?: string | null, debit: number, credit: number, raison?: string }} LigneOuverture */

export const RAISON_408 = '408 repris de l\'ouverture du cabinet sans fournisseur : la charge de cette facture y est peut-être déjà';
export const RAISON_CHARGE_N1 = 'charge de N-1 comparée à une ouverture reprise du cabinet, non prouvée';
export const RAISON_REGLEMENT = 'autre dette possible : facture connue mais non écrite, ou dette de l\'ouverture reprise du cabinet';
export const RAISON_419 = 'avoirs à établir d\'ouverture (419) : avoir de N-1 peut-être émis en N, non vérifié';

/** solde (débit - crédit) par compte, sans les comptes soldés @param {LigneOuverture[]} lignes */
function soldes(lignes) {
  /** @type {Record<string, number>} */ const s = {};
  for (const l of lignes) s[l.compte] = (s[l.compte] || 0) + l.debit - l.credit;
  return Object.fromEntries(Object.entries(s).filter(([, m]) => m !== 0));
}

/**
 * Le FEC de N-1 est-il celui de l'ouverture : mêmes comptes, mêmes soldes au centime, résultat compris ?
 * @param {LigneOuverture[]} lignes @param {any[]} fec @param {Record<string, string>} reprise
 */
export function fecEgalOuverture(lignes, fec, reprise) {
  /** @type {Record<string, number>} */ let f;
  try { f = soldes(aNouveauxDuFec(fec).map((x) => ({ ...x, compte: reprise[x.compte] || x.compte }))); } catch { return false; } // compte illisible au FEC
  const o = soldes(lignes);
  return Object.keys(o).length === Object.keys(f).length && Object.entries(o).every(([c, m]) => f[c] === m);
}

/**
 * 408 de l'ouverture : { comptes, aux, detail }. aux = tiers de l'à-nouveau (celui à débiter). detail = lignes à solder par facture, seulement si chaque ligne a un fournisseur reconnu,
 * sur le compte de config, et si leur somme est le solde de l'ouverture ; sinon null (rien n'est soldé).
 * @param {LigneOuverture[]} lignes @param {{ id: string, fournisseur: string | null, exercice: number, montant: number }[]} detailFec crédits du 408 au 31/12/N-1
 * @param {{ compte: string, exercice: number, fournisseurDe: (t: any) => string | null }} o
 * @param {{ id: string, fournisseur: string | null, exercice: number, montant: number }[]} [detailGl] à défaut, crédits lus au grand livre dont vient l'ouverture (lot detail-408-ouverture-1)
 */
export function quatreCentHuit(lignes, detailFec, { compte, exercice, fournisseurDe }, detailGl = []) {
  const ls = lignes.filter((l) => l.compte.startsWith('408')), comptes = [...new Set(ls.map((l) => l.compte))];
  if (!ls.length) return { comptes, aux: null, detail: [] };
  const solde = ls.reduce((s, l) => s + l.credit - l.debit, 0);
  const propres = ls.map((l, i) => ({ id: `ouverture-408-${i + 1}`, fournisseur: fournisseurDe(l.aux), exercice, montant: l.credit }));
  const bon = (/** @type {typeof propres} */ d) => d.length > 0 && d.every((x) => x.fournisseur && x.montant > 0) && d.reduce((s, x) => s + x.montant, 0) === solde;
  const unTiers = new Set(ls.map((l) => l.aux || null)).size === 1; // plusieurs tiers à l'ouverture : solder l'un par l'autre serait faux
  const detail = unTiers && comptes.every((c) => c === compte) ? [propres, detailFec, detailGl].find(bon) || null : null;
  return { comptes, aux: ls[0].aux || null, detail };
}

/**
 * Écriture d'affectation contrôlée contre l'ouverture lue : reste prouvée si le PV imprime tous ses montants au centime et n'utilise pas
 * le report à nouveau ; sinon « à prouver » (centimes ou ventilation pris à l'ouverture).
 * @param {{ od: any[], statut: any }} r résultat d'affectationN1 @param {any} pv
 */
export function affectationSurOuverture(r, pv) {
  if (r.statut.statut !== 'prouve') return r;
  const causes = [pv.arrondi === 'euro' && 'PV en euros entiers, centimes pris à l\'ouverture reprise du cabinet',
    pv.affectations.some((/** @type {any} */ a) => a.libelle === 'report a nouveau') && 'report à nouveau ventilé selon l\'ouverture reprise du cabinet'].filter(Boolean);
  if (!causes.length) return r;
  const non = { statut: 'a-prouver', raison: causes.join(' ; ') };
  return { od: r.od.map((x) => ({ ...x, ...non, lignes: x.lignes.map((/** @type {any} */ y) => ({ ...y, ...non })) })), statut: { ...r.statut, ...non } };
}

/** une facture peut couvrir plusieurs lignes du 408 ; au-delà de 10 lignes, leur total suffit au doute @param {{ montant: number }[]} l @param {number} montant */
const plusieurs = (l, montant) => (l.length > 10 ? l.reduce((s, x) => s + x.montant, 0) >= montant : groupe(l, montant, 1) !== null);

/**
 * Un paiement (compte, tiers, montant) peut-il régler une autre dette que la facture écrite ? Oui si une facture connue mais non écrite a
 * ce montant, ou si l'ouverture reprise du cabinet garde une dette d'au moins ce montant (une ligne sans tiers vaut pour tous).
 * @param {LigneOuverture[]} lignes @param {{ compte: string, aux: string | null, montant: number }[]} horsJournal
 * @param {string} compte @param {string | null} aux @param {number} montant
 * @param {{ compte: string, aux: string | null, montant: number }[]} [attendues] lignes du 408 pas encore soldées : une facture pas encore lue peut être celle payée
 */
export function reglementAmbigu(lignes, horsJournal, compte, aux, montant, attendues = []) {
  const tiers = (/** @type {any} */ x) => x.compte === compte && (!x.aux || !aux || x.aux === aux);
  return horsJournal.some((f) => tiers(f) && f.montant === montant) || lignes.some((l) => tiers(l) && l.credit >= montant) || attendues.some((r) => tiers(r) && r.montant >= montant)
    || plusieurs(attendues.filter(tiers), montant);
}
