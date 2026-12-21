// Lot 25 (étape « fin d'année » du plan docs/PLAN-RECONSTRUCTION.md, n° 8 de la feuille de route ; demande du coordinateur du
// 21/12/2026). Fonction pure, sans IA, sans réseau. Juge du plan : le tableau des amortissements du cabinet, ligne par ligne.
//  1. dotations : chaque ligne du tableau (config/lmnp.json › immobilisations, lue une à une sur le document du cabinet) recalculée
//     par la seule fonction du plan (api/_compta_plan_amortissement.js › dotationTheorique : annuité arrondie au centime, prorata
//     360 j, plafond = reste ; terrains jamais amortis) = dotation imprimée ; Σ par compte = sous-total imprimé ; Σ = total
//     imprimé ; Σ = débit net des comptes 6811 du FEC de l'exercice et = crédit net des comptes 28 de l'exercice (journaux
//     d'à-nouveaux exclus ; 6812, 687 et reprises ne sont pas des 6811). Chaque différence est nommée, jamais recopiée ;
//  2. acquisitions de l'exercice (début d'amortissement dans l'année) : « prouvee » = pièce LMNP de l'exercice au même montant,
//     un mot distinctif de son vendeur (4 lettres au moins, ni mot de métier ni nom de bien, mot entier) dans la désignation, du même bien (lu sur la pièce, sinon dossier de rangement), seule
//     candidate, reliée à un paiement (base-liens : ligne de banque, ou lot 26 lignes contrôlées du compte rendu d'un gérant) ; pièce sans paiement relié, aucune pièce ou plusieurs : « a-prouver » avec la
//     raison ; bien dont la quote-part n'est pas prouvée (config/intermediaires.json › piecesBiens.quotePartAProuver) :
//     « a-prouver » ; même montant passé aussi en charge (classe 6) au FEC, sans contre-écriture au même compte, avec un mot
//     distinctif (4 lettres au moins) de la désignation, seule écriture et seule ligne dans les deux sens : « a-prouver » avec la
//     cause « possible double passage » (relecture du lot : « a-corriger » seulement par une décision écrite, lot 24) ;
//     une pièce ou une écriture candidate de plusieurs lignes d'acquisition n'en prouve aucune (seule candidate dans les deux sens).
//  3. hors du lot, écrit dans le résultat (relecture de la méthode) : voir HORS_LOT.
import { dotationTheorique } from '../../api/_compta_plan_amortissement.js';
import { motsDuVendeur, net } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';
import { motDistinctif } from './gerants.js';

export const VERSION_FIN = 'fin-1';
const REGLE_DOUBLON = 'un achat immobilisé ne se déduit que par ses dotations (CGI art. 39, 1, 2° ; PCG, règlement ANC n° 2014-03 : une immobilisation n’est pas une charge de l’exercice)';
export const HORS_LOT = [
  'lignes des années d’avant : lues sur le tableau du cabinet, pas encore prouvées par leurs pièces (actes, factures)',
  'seuil d’immobilisation et durées : à écrire une fois avec leur source (PCG, BOFiP), puis appliqués aux années suivantes',
  'inventaire de fin d’année, charges à payer et part perso : pas encore jugés',
  'liasse 2033 et 2031 : à calculer depuis le journal de l’appli (banque classée, sources de l’étape 3, dotations ci-dessus) ; les sources de l’étape 3 ne sont pas toutes en base',
  'état 39 C (amortissements non déductibles) : dépend du résultat calculé depuis le journal',
];
const cts = (/** @type {any} */ x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : null);
const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/**
 * @param {{ an: number, immos: any, fec: { cle: string, journal?: string|null, date: string, compte: string, libelle?: string|null, debit: number, credit: number }[],
 *   pieces: any[], liens: { piece: string, ligne?: string|null, lignes?: string[] }[], biens?: any[], journauxOuverture?: string[], quotePart?: string[], fenetreJours?: number }} e
 */
export function finAnnee({ an, immos, fec, pieces, liens, biens = [], journauxOuverture = [], quotePart = [], fenetreJours = 60 }) {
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
  // 2. acquisitions de l'exercice
  const nomsBiens = new Set((biens || []).flatMap((b) => [b.id, b.nom, b.nomCourt]).filter(Boolean).flatMap((n) => net(n).split(' ')));
  const distinctif = (/** @type {string} */ m) => !MOTS_METIER.has(m) && !nomsBiens.has(m);
  const qp = new Set((biens || []).filter((b) => quotePart.includes(b.nomCourt) || quotePart.includes(b.nom) || quotePart.includes(b.id)).map((b) => b.id));
  /** @type {Map<string, any>} */ const lienDe = new Map((liens || []).filter((x) => x && x.piece).map((x) => [x.piece, x]));
  const lignesDe = (/** @type {string} */ c) => { const x = lienDe.get(c); return !x ? [] : Array.isArray(x.lignes) && x.lignes.length ? x.lignes : x.ligne ? [x.ligne] : []; };
  const gerantDe = (/** @type {string} */ c) => { const x = lienDe.get(c); return x && x.gerant && Array.isArray(x.gerant.faits) && x.gerant.faits.length && x.gerant.part == null ? x.gerant : null; }; // lot 27 : part d'un appel commun = pas payée en entier
  const lmnp = (pieces || []).filter((p) => p && p.domaine === 'lmnp' && p.type !== 'devis' && Number.isInteger(p.montant) && String(p.date || '').startsWith(`${an}-`));
  const charges = ex.filter((l) => /^6/.test(String(l.compte)));
  const acq = lignes.filter((l) => String(l.debut || '').startsWith(`${an}-`));
  const motsDes = (/** @type {any} */ l) => motsDuVendeur(l.designation).filter((m) => m.length >= 4 && distinctif(m));
  // charge au même montant, mot distinctif de la désignation, sans contre-écriture (crédit du même montant au même compte)
  const nb = (/** @type {string} */ compte, /** @type {(r: any) => boolean} */ f) => charges.filter((r) => r.compte === compte && f(r)).length;
  const dblDe = (/** @type {any} */ l) => { const v = cts(l.valeur), ms = motsDes(l);
    return charges.filter((c) => c.debit - c.credit === v && (!ms.length || ms.some((m) => ` ${net(c.libelle)} `.includes(` ${m} `)))
      && nb(c.compte, (r) => r.debit - r.credit === v) > nb(c.compte, (r) => r.credit - r.debit === v)); }; // contre-écritures appariées une à une
  const candsDe = (/** @type {any} */ l) => { const v = cts(l.valeur), des = ` ${net(l.designation)} `;
    return lmnp.filter((p) => {
      if (p.montant !== v || jours(p.date, l.debut) > fenetreJours) return false;
      // bien lu sur la pièce, sinon bien du dossier où elle est rangée (lu, jamais deviné) ; autre bien ou aucun : non
      const bp = p.bien || p.bien_du_dossier;
      if (!bp || net(bp).replace(/ /g, '') !== net(l.bien).replace(/ /g, '')) return false;
      // lot 26 : un mot distinctif du vendeur (4 lettres au moins, ni nom de métier) dans la désignation suffit (le cabinet écrit
      // « Dupont plaque » pour « Dupont Peinture ») ; même montant, même bien, fenêtre et unicité dans les deux sens restent exigés
      const ms = motsDuVendeur(String(p.vendeur || '').split('(')[0]).filter((m) => motDistinctif(m, nomsBiens));
      return ms.some((m) => des.includes(` ${m} `));
    }); };
  const dbls = new Map(acq.map((l) => [l.numero, dblDe(l)])), cands = new Map(acq.map((l) => [l.numero, candsDe(l)]));
  const usages = (/** @type {Map<string, any[]>} */ m, /** @type {string} */ cle) => [...m.values()].filter((xs) => xs.some((x) => x.cle === cle)).length;
  const acquisitions = acq.map((l) => {
    const v = cts(l.valeur);
    const a = { numero: l.numero, compte: l.compte, bien: l.bien, designation: l.designation, debut: l.debut, valeur: v };
    if (qp.has(l.bien)) return { ...a, statut: 'a-prouver', cause: 'quote-part du bien non prouvée par une pièce (question pour l’exploitant)' };
    const dbl = /** @type {any[]} */ (dbls.get(l.numero));
    if (dbl.length > 1 || (dbl.length === 1 && usages(dbls, dbl[0].cle) > 1)) return { ...a, statut: 'a-prouver', cause: `possible double passage : ${dbl.length} écriture(s) de charge au même montant, partagée(s) entre acquisitions ou plusieurs (aucune choisie) ; ${REGLE_DOUBLON} (à trancher par une décision écrite)` };
    if (dbl.length === 1) return { ...a, statut: 'a-prouver', ecriture: dbl[0].cle, cause: `possible double passage : aussi en charge au compte ${dbl[0].compte} (${dbl[0].date}, ${euros(/** @type {number} */ (v))}) sans contre-écriture ; si c’est le même achat : ${REGLE_DOUBLON} (à trancher par une décision écrite)` };
    const cs = /** @type {any[]} */ (cands.get(l.numero));
    if (cs.length > 1) return { ...a, statut: 'a-prouver', cause: `${cs.length} pièces possibles : aucune choisie` };
    if (!cs.length) return { ...a, statut: 'a-prouver', cause: 'aucune pièce rangée au même montant dont le vendeur est dans la désignation' };
    if (usages(cands, cs[0].cle) > 1) return { ...a, statut: 'a-prouver', cause: 'pièce candidate de plusieurs acquisitions : aucune choisie' };
    if (cs[0].montant_verifie !== true) return { ...a, statut: 'a-prouver', piece: cs[0].cle, cause: 'montant de la pièce non vérifié sur son texte' };
    const ls = lignesDe(cs[0].cle), g = gerantDe(cs[0].cle);
    if (!ls.length && g) return { ...a, statut: 'prouvee', piece: cs[0].cle, gerant: g };
    if (!ls.length) return { ...a, statut: 'a-prouver', piece: cs[0].cle, cause: 'pièce trouvée, sans paiement relié' };
    return { ...a, statut: 'prouvee', piece: cs[0].cle, lignes: ls };
  });
  const n = (/** @type {string} */ s) => acquisitions.filter((x) => x.statut === s).length;
  return {
    version: VERSION_FIN, an,
    compte: { lignes: dotations.length, egales: dotations.filter((d) => d.egal).length, recalcule: recalc,
      totaux_egaux: totaux.filter((t) => t.egal).length, totaux: totaux.length,
      acquisitions: { total: acquisitions.length, prouvees: n('prouvee'), a_prouver: n('a-prouver'), a_corriger: n('a-corriger') } },
    dotations, sousTotaux, totaux, acquisitions, hors_lot: HORS_LOT,
  };
}
