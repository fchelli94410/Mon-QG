// Lot A26j-11 (étape 26, 24/12/2026) : dépenses d'un gérant dont la nature n'est pas dans le libellé, mais dans un lien déjà rangé en base.
// Règle : config/decisions-compta.json › lmnp-gerant-brut. Listes fermées : config/journal-gerants.json › depenses_pieces.
//  - achat de l'exercice au bilan (base-liasse › fin_lmnp.acquisitions) prouvé payé par ce gérant : toutes ses lignes, ou aucune, au compte 21 de l'achat ;
//  - dépense reliée à sa facture (base-liens) : charge si le libellé et le thème de la pièce sont d'accord ; jamais si un achat au bilan la porte ;
//  - détail de recette égal à une seule charge ainsi écrite : refacturation, produit à part, jamais compensée avec la charge.
// Un doute = rien : la ligne reste listée par journal-gerants.js, avec sa raison d'avant. Fonctions pures, centimes.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { net } from './joindre.js';
import { dateOk } from './ligne-fec.js';
import { pieceVerifiee } from './piece-verifiee.js';

const req = createRequire(import.meta.url);
const P = req('../../config/journal-gerants.json').depenses_pieces, CP = req('../../config/journal-entites.json').lmnp.comptes_pieces, IMMO = req('../../config/plan-comptable-lmnp.json').immobilisations;
const EXCLUS = new RegExp(P.exclus), NATURES = P.natures.map((/** @type {any} */ n) => ({ ...n, motif: new RegExp(n.motif), exclus: n.exclus && new RegExp(n.exclus) })), REFACTURE = new RegExp(P.refacturation.motif), DEPOT = new RegExp(P.refacturation.depot);
export const RESERVE_ACHAT = 'achat repris de la liasse : agencement ou mobilier, charge ou immobilisation à confirmer';
export const RESERVE_CHARGE = 'charge jugée sur la facture reliée : charge ou immobilisation à confirmer';
export const RESERVE_REFACTURE = 'refacturation au locataire égale à une charge écrite : motif à lire sur le décompte du locataire';
export const DOUBLE = 'charge du même montant en banque ou en fin d\'année : double compte non exclu';
const RENDUE = 'charge rendue ou remboursée : origine non lue';

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const vide = (/** @type {any} */ l) => Array.isArray(l) && !l.length;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 864e5;
const compter = (/** @type {any[]} */ cles) => cles.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());

/** achats lus en entier pour cet exercice, ou null @param {any} acq @param {number} an */
const achatsLus = (acq, an) => (objet(acq) && acq.an === an && !acq.erreur && vide(acq.controle) && vide(acq.raisons) && vide(acq.gerants_sans_jeu) && Array.isArray(acq.acquisitions) && acq.acquisitions.every(objet) ? acq.acquisitions : null);
const faitsDe = (/** @type {any} */ x) => (objet(x) && Array.isArray(x.faits) ? x.faits.map(String) : []);
const estCharge = (/** @type {any} */ a) => objet(a.plan) && objet(a.plan.duree_usuelle) && a.plan.duree_usuelle.statut === 'charge';
/** compte 21 du plan pour ce bien, avec son amortissement */
const compteDuBien = (/** @type {any} */ a) => Object.values(IMMO).filter(objet).flatMap((/** @type {any} */ c) => Object.entries(c)).some(([bien, x]) => objet(x) && x.compte === a.compte && x.amort && memeBien(bien, a.bien));

/** pièce reliée utilisable pour cette ligne : { nature } ou null @param {any} p @param {any} l @param {string} t @param {any} e */
function natureSurPiece(p, l, t, e) {
  const dit = ` ${net(p.remarque)} `, nature = NATURES.filter((/** @type {any} */ n) => n.motif.test(t) && n.themes.includes(p.theme));
  if (nature.length !== 1 || EXCLUS.test(t) || (nature[0].exclus && nature[0].exclus.test(`${t} ${net(p.remarque)}`)) || !P.types.includes(p.type) || p.domaine !== 'lmnp') return null;
  if ([...CP.doutes, 'avoir', 'devis', 'remboursement'].some((/** @type {string} */ m) => dit.includes(` ${net(m)} `))) return null;
  if (p.montant !== l.montant || !pieceVerifiee(p) || p.montant > CP.plafond_consommable || (p.devise && p.devise !== 'EUR')) return null;
  if (EXCLUS.test(net(p.remarque))) return null; // équipement ou rénovation nommés sur la facture seulement
  const biens = [p.bien, p.bien_du_dossier].filter(Boolean);
  if (!biens.length || !biens.every((b) => memeBien(b, e.bien))) return null;
  if (!dateOk(p.date) || !p.date.startsWith(`${e.an}-`) || Math.abs(jours(p.date, e.jourDe(l))) > P.delai_facture_jours) return null;
  return nature[0];
}

/**
 * Lignes de dépense à écrire d'après un lien : fait → { compte, quoi, reserve, charge } ou { raison } ; absent = rien de changé.
 * @param {{ an: number, id: string, cle: string, bien: string, lignes: any[], liens: any, pieces: any, acquisitions: any, jourDe: (l: any) => string, libelle: (l: any) => string, ecartee: (l: any) => boolean, double: (montant: number, l: any) => boolean }} e
 *   cle : jeu de comptes rendus actif ; liens : base-liens { gerants, liens } ; pieces : pièces reliées à un gérant ; acquisitions : base-liasse › fin_lmnp.acquisitions ;
 *   ecartee : ligne qu'aucun lien ne peut faire écrire (travaux, non contrôlée, nature déjà lue) ; double : même montant en banque ou en fin d'année
 * @returns {Map<string, any>}
 */
export function depensesReliees(e) {
  /** @type {Map<string, any>} */ const plan = new Map();
  const achats = achatsLus(e.acquisitions, e.an);
  if (!achats) return plan;
  const parFait = new Map(e.lignes.map((l) => [String(l.fait), l])), nb = compter(e.lignes.map((l) => String(l.fait)));
  const rendue = (/** @type {number} */ m) => e.lignes.some((l) => l.classe === 'depense' && l.sens === 'credit' && l.montant === m);
  const bonne = (/** @type {string} */ k) => { const l = parFait.get(k); return !!l && nb.get(k) === 1 && l.classe === 'depense' && l.sens === 'debit' && l.controlee === true && entier(l.montant) && l.montant > 0 && !e.ecartee(l); };

  // 1) achats au bilan : toutes les lignes, ou aucune
  const portees = compter(achats.flatMap((/** @type {any} */ a) => faitsDe(a.paiement)));
  for (const a of achats) {
    const ks = faitsDe(a.paiement), p = a.paiement, v = objet(a.verdict_paiement) ? a.verdict_paiement : {};
    if (!ks.length || p.gerant !== e.id || !vide(p.lignes) || v.statut !== 'prouve-gerant' || !vide(v.raisons) || estCharge(a)) continue;
    if (!compteDuBien(a) || !memeBien(a.bien, e.bien) || !dateOk(a.date) || !a.date.startsWith(`${e.an}-`) || !ks.every((k) => bonne(k) && portees.get(k) === 1)) continue;
    const ls = ks.map((k) => parFait.get(k)), total = ls.reduce((s, l) => s + l.montant, 0);
    if (!entier(a.montant) || total !== a.montant) continue;
    const montants = ls.map((l) => l.montant), raison = [...montants, total].some(rendue) ? RENDUE : ls.some((l) => e.double(l.montant, l) || e.double(total, l)) ? DOUBLE : null;
    for (const k of ks) plan.set(k, raison ? { raison } : { compte: a.compte, quoi: 'achat au bilan', reserve: RESERVE_ACHAT });
  }

  // 2) dépenses reliées à leur facture
  const liens = objet(e.liens) && objet(e.liens.gerants) && e.liens.gerants[e.id] === e.cle && Array.isArray(e.liens.liens) ? e.liens.liens.filter((/** @type {any} */ x) => objet(x) && objet(x.gerant) && x.gerant.source === e.id) : [];
  const faitsLies = compter(liens.flatMap((/** @type {any} */ x) => faitsDe(x.gerant))), piecesLiees = compter(liens.map((/** @type {any} */ x) => String(x.piece)));
  for (const x of liens) {
    const ks = faitsDe(x.gerant), [k] = ks, ps = (Array.isArray(e.pieces) ? e.pieces : []).filter((/** @type {any} */ p) => objet(p) && String(p.cle) === String(x.piece));
    if (x.regle !== P.regle_lien || x.ligne || x.raison || ks.length !== 1 || faitsLies.get(k) !== 1 || piecesLiees.get(String(x.piece)) !== 1 || ps.length !== 1 || plan.has(k) || !bonne(k)) continue;
    const l = parFait.get(k), n = natureSurPiece(ps[0], l, e.libelle(l), e);
    if (!n) continue;
    // un achat au bilan porte cette ligne, cette pièce ou, sans paiement relié, ce montant pour ce bien : charge seulement si la liasse la juge telle
    const siens = achats.filter((/** @type {any} */ a) => faitsDe(a.paiement).includes(k) || String(a.piece) === String(x.piece) || (memeBien(a.bien, e.bien) && a.montant === l.montant && !faitsDe(a.paiement).length));
    if (!siens.every(estCharge) || (n.au_bilan_sauf_charge && !siens.length)) continue;
    plan.set(k, rendue(l.montant) ? { raison: RENDUE } : e.double(l.montant, l) ? { raison: DOUBLE } : { compte: n.compte, quoi: n.id, reserve: RESERVE_CHARGE, charge: true });
  }
  return plan;
}

/**
 * Détails de recette qui refacturent une charge écrite par depensesReliees ; aucun si un dépôt (165) ou une créance (411) peut être en jeu.
 * @param {{ lignes: any[], details: any[], charges: { montant: number, jour: string }[], bien: string, ouvertures: any, comptesBanque: string[], libelle: (l: any) => string, finDe: (periode: string) => any }} e
 *   lignes : tout le jeu ; details : détails laissés de côté d'un total écrit ; charges : écrites, au centime ; comptesBanque : comptes des lignes de banque de ce bien ou de bien non lu
 * @returns {Set<any>}
 */
export function refacturations(e) {
  const ouvert = (/** @type {any} */ o) => !objet(o) || (/^(165|411)/.test(String(o.compte)) && (o.debit || 0) !== (o.credit || 0) && (!o.bien || memeBien(o.bien, e.bien)));
  if (!Array.isArray(e.ouvertures) || e.ouvertures.some(ouvert) || e.comptesBanque.some((c) => /^(165|411)/.test(c)) || e.lignes.some((l) => DEPOT.test(e.libelle(l)))) return new Set();
  const details = compter(e.lignes.filter((l) => l.sens === 'detail').map((l) => l.montant)), charges = compter(e.charges.map((c) => c.montant)), depenses = compter(e.lignes.filter((l) => l.classe === 'depense').map((l) => l.montant));
  return new Set(e.details.filter((d) => {
    if (!REFACTURE.test(e.libelle(d)) || !entier(d.montant) || d.montant <= 0 || details.get(d.montant) !== 1 || charges.get(d.montant) !== 1 || depenses.get(d.montant) !== 1) return false; // une autre dépense du même montant, même listée : laquelle est refacturée ?
    const c = /** @type {any} */ (e.charges.find((x) => x.montant === d.montant)), n = jours(c.jour, e.finDe(d.periode));
    return n >= 0 && n <= P.refacturation.delai_jours;
  }));
}
