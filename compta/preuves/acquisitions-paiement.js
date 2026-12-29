// Lot A23b (22/12/2026, action 23) : PAIEMENT de chaque achat du FEC, dit à part de l'immobilisation. Fonctions pures, sans réseau.
// Un achat reste « à prouver » pour des raisons étrangères à son paiement (bien, durée, crédits sans lien) ; ce module dit si le
// paiement, lui, est prouvé au centime. Appelé par acquisitions.js › acquisitionsLmnp, donc recalculé par controlerAcquisitions.
// Rien n'est rapproché ici : facture retenue, lien, lignes et raisons viennent d'acquisitions.js ; config acquisitions.paiement_prouve :
//  - familles : raisons de l'achat qui empêchent de prouver le paiement, chacune dans une famille (facture, paiement, remboursement,
//    completude, entrees) ; une raison absente de cette liste (bien, composant, crédit sans lien) ne bloque pas le paiement ;
//  - remboursement lié (remboursement-lie), du plus tôt entre remboursement_avant_jours avant la facture et le premier paiement, à fenetre_jours après le 31/12, ou non daté :
//    crédit de banque, fait de gérant ou crédit du FEC (20/21, charge ou comptes_credit_vendeur : 758, 775) au montant exact de l'achat, de la facture ou d'une ligne de
//    paiement, ou au nom complet du vendeur ou de son dirigeant (entre parenthèses), ou à un mot distinctif du vendeur sans dépasser
//    l'achat (ou au montant illisible) ; avoir au nom du vendeur ;
//  - réserves : ce que la preuve ne dit pas (liste fermée, paiement_prouve.reserves), toujours rendu avec le verdict ;
//  - seul durcissement de l'achat : toute raison du paiement est aussi une raison de l'achat (hors terrain) ; ce module n'en retire aucune.
// Ligne de source banque ou crédit du FEC : aucun verdict (null), jamais compté. Terrain : toujours « a-prouver ».

import { banqueDuJeu } from './completude.js';

/** raison ou réserve des listes fermées de la config @param {string} x */
const R = (x) => x;
/** @param {(number | null)[]} ms somme de centimes ; null dès qu'un montant manque ou sort des entiers sûrs (seule définition, lue aussi par acquisitions.js) */
export const sommeSure = (ms) => ms.reduce((/** @type {number | null} */ s, m) => (s == null || m == null || !Number.isSafeInteger(m) || !Number.isSafeInteger(s + m) ? null : s + m), 0);

/**
 * Remboursements liés à l'achat et crédits de banque sans lien (réserves).
 * @param {any} a acquisition @param {any} facture facture retenue @param {any[]} payees lignes ou faits du paiement (montant) @param {any} c contexte
 */
function remboursements(a, facture, payees, c) {
  const { an, cfg, F, lignes, lignesGerant, pieces, B, o } = c, MI = cfg.mouvements_inverses, achat = a.montant;
  const exacts = new Set([achat, Math.abs(facture.montant), ...payees.map((y) => Math.abs(y.montant))]);
  // début : le plus tôt des deux, délai avant la facture ou premier paiement (un rejet suit un acompte payé avant la facture)
  const dates = payees.map((y) => y.date).filter(o.dateOk).sort();
  const porte = (/** @type {any} */ d) => !o.dateOk(d) || ((o.ecartJ(facture.date, d) >= -cfg.paiement_prouve.remboursement_avant_jours || (dates.length > 0 && d >= dates[0])) && o.ecartJ(`${an}-12-31`, d) <= cfg.fenetre_jours);
  // nom du vendeur, et nom écrit entre parenthèses (dirigeant) : même lecture des mots que la facture
  // (parenthèse non fermée comprise), chacun aussi avec ses abréviations développées
  const ecrits = String(facture.vendeur ?? '').split('('), noms = ecrits.map((x) => x.split(')')[0]).flatMap((x) => [x, B.developpe(x)]);
  const complet = (/** @type {any} */ t) => [o.net(t), B.developpe(t)].some((x) => noms.some((n) => { const ms = o.motsVendeur(n, cfg);
    return ms.some((/** @type {string} */ m) => /[a-z]{2}/.test(m)) && ms.every((/** @type {string} */ m) => ` ${x} `.includes(` ${m} `)); }));
  const unMot = (/** @type {any} */ t) => noms.some((n) => o.vendeurColleDans(t, { vendeur: n }, B, cfg));
  const lie = (/** @type {any} */ t, /** @type {number | null} */ m) => (m != null && exacts.has(Math.abs(m))) || complet(t) || (unMot(t) && (m == null || Math.abs(m) <= achat));
  /** @type {Set<string>} */ const raisons = new Set();
  /** @type {any[]} */ const superieurs = [], libres = [];
  let illisibles = 0;
  for (const b of lignes) {
    if (!b || !(porte(b.date) || (b.date_achat != null && porte(b.date_achat)))) continue;
    const m = o.montantLu(b.montant);
    if (m != null && m <= 0) continue;
    if (lie(b.libelle, m)) raisons.add(R('remboursement-lie'));
    else if (m == null) illisibles += 1;
    else if (unMot(b.libelle)) superieurs.push(b.id);
    else if (b.type === 'piece' && m <= achat && (!o.dateOk(b.date) || !dates.length || b.date >= dates[0])) libres.push(m);
  }
  for (const g of lignesGerant) {
    if (!g || !porte(g.date) || MI.classes_totaux_gerant.includes(g.classe)) continue;
    const m = o.montantLu(g.montant);
    if (!(m == null || m < 0 || (m > 0 && g.sens !== 'debit'))) continue;
    if (lie(g.libelle, m)) raisons.add(R('remboursement-lie'));
    else if (m == null) illisibles += 1;
  }
  for (const l of F.exercice) {
    if (l.credit - l.debit > 0 && o.commence(l.compte, [...cfg.comptes_immobilisation, ...cfg.comptes_charge, ...MI.comptes_credit_vendeur]) && porte(l.date)
      && lie(l.libelle, l.credit - l.debit)) raisons.add(R('remboursement-lie'));
  }
  // avoir : mots du nom, sigles compris (motsDoublePassage) ; aucun mot = vendeur illisible, un autre nom lisible ne bloque pas
  const miens = new Set(o.motsDoublePassage(facture.vendeur, B, cfg));
  for (const p of pieces) {
    if (!p || !(cfg.types_avoir.includes(p.type) || (typeof p.montant === 'number' && p.montant < 0)) || !porte(p.date)) continue;
    const siens = o.motsDoublePassage(p.vendeur, B, cfg);
    if (siens.some((/** @type {string} */ m) => miens.has(m)) || complet(p.vendeur) || unMot(p.vendeur)) raisons.add(R('remboursement-lie'));
    else if (!siens.length) raisons.add(R('avoir-vendeur-inconnu'));
  }
  return { raisons, superieurs, libres, illisibles };
}

/** compte suivi de l'entité d'une ligne de banque : son id, ou le nom de banque imprimé quand le jeu « releves » le donne à UN seul
 * compte et que les lignes reçues sont bien celles du jeu (banqueDuJeu : somme des lignes = écart des soldes) ; jamais le nom seul,
 * partagé par plusieurs entités @param {any} c @returns {(y: any) => boolean} */
export function lecteurCompte(c) {
  const cs = c.releves && Array.isArray(c.releves.comptes) ? c.releves.comptes : [], duJeu = cs.length > 0 && banqueDuJeu(c.releves, c.lignes);
  return (y) => { if (typeof y.compte !== 'string') return false; if (c.BANQUES.has(y.compte)) return true;
    const xs = duJeu ? cs.filter((/** @type {any} */ x) => x.banque === y.compte) : [];
    return xs.length === 1 && c.BANQUES.has(xs[0].compte); };
}

/**
 * Verdict de paiement d'un achat ; complète a.raisons (seul durcissement) et rend { statut, raisons, familles, reserves }.
 * @param {any} a acquisition évaluée, filet « ligne réutilisée » passé
 * @param {any} c contexte : an, cfg, F, B, BANQUES, pieceDe, ligneDe, lignes, lignesGerant, pieces, illisible, relevesJusquau, crJusquau,
 *   sansGerant, releves (jeu), o (outils d'acquisitions.js) ; a.fenetre : résultat de fenetreAchat (acquisitions-fenetre.js), absente = bloquée
 */
export function paiementAchat(a, c) {
  if (a.source !== 'fec' || !(a.montant > 0)) return null;
  const pp = c.cfg.paiement_prouve, fam = pp.familles;
  const rendre = (/** @type {string} */ statut, /** @type {string[]} */ raisons, /** @type {any[]} */ reserves) => ({ statut, raisons, familles: [...new Set(raisons.map((r) => fam[r]))].sort(), reserves });
  if (a.terrain) return rendre('a-prouver', [R('paiement-terrain-non-juge')], []);
  /** @type {Set<string>} */ const rs = new Set(a.raisons.filter((/** @type {string} */ r) => r in fam));
  /** @type {any[]} */ const reserves = [];
  const facture = a.piece ? c.pieceDe.get(a.piece) : null, ids = (a.paiement && a.paiement.lignes) || [], gerant = a.paiement ? a.paiement.gerant : null;
  const ys = ids.map((/** @type {string} */ i) => c.ligneDe.get(i)).filter(Boolean);
  if (c.illisible) rs.add(R('entree-illisible'));
  // raisons de l'achat jugées ici autrement : complétude visée au 31/12 + délai (ici le 31/12, la suite dite en réserve), et avoir d'un
  // vendeur au nom sans mot distinctif (ici : au nom illisible)
  for (const r of [R('releves-incomplets'), R('comptes-rendus-incomplets'), R('avoir-vendeur-inconnu')]) rs.delete(r);
  const jusquau = c.relevesJusquau, apres = `${c.an}-12-31`;
  if (!(typeof jusquau === 'string' && c.o.dateOk(jusquau) && jusquau >= apres)) rs.add(R('releves-incomplets'));
  // lot A23c : fenêtre de l'achat (même fonction que les raisons de l'achat) ; comptes rendus : la date GLOBALE de tous les gérants
  // de l'entité au 31/12 (ou aucun gérant), jamais lue par bien ni par payeur
  if (!a.fenetre || a.fenetre.raison !== null) rs.add(R('releves-incomplets'));
  const cr = c.crJusquau;
  if (c.sansGerant !== true && !(typeof cr === 'string' && c.o.dateOk(cr) && cr >= apres)) rs.add(R('comptes-rendus-incomplets'));
  if (ids.length) {
    // ligne de banque sans bien écrit : acceptée si la facture nomme le bien de l'achat ; un autre bien, ou un bien non reconnu, bloque
    const vide = (/** @type {any} */ y) => y.bien == null || y.bien === '';
    if (a.bien && facture && c.B.idDe(c.o.bienPiece(facture)) === a.bien && ys.some(vide) && ys.every((/** @type {any} */ y) => vide(y) || c.B.idDe(y.bien) === a.bien)) {
      rs.delete(R('paiement-autre-bien')); reserves.push({ code: R('bien-non-ecrit-en-banque') });
    }
    if (!ys.every(lecteurCompte(c))) rs.add(R('paiement-compte-non-suivi'));
  } else if (gerant) {
    // un fait d'un autre gérant que celui du lien ne paie pas cet achat
    if (c.lignesGerant.some((/** @type {any} */ g) => g && a.paiement.faits.includes(g.fait) && typeof g.source === 'string' && g.source !== gerant)) rs.add(R('paiement-gerant-different'));
    reserves.push({ code: R('avance-ou-retenue-non-tranchee') });
  }
  if (facture) {
    const faits = new Set((a.paiement && a.paiement.faits) || []);
    const payees = [...ys, ...c.lignesGerant.filter((/** @type {any} */ g) => g && faits.has(g.fait))].filter((y) => Number.isSafeInteger(y.montant));
    const x = remboursements(a, facture, payees, c);
    for (const r of x.raisons) rs.add(r);
    if (x.superieurs.length) reserves.push({ code: R('credit-superieur-mot-du-vendeur'), lignes: x.superieurs });
    if (x.libres.length) reserves.push({ code: R('credits-non-justifies'), nombre: x.libres.length, total: sommeSure(x.libres) });
    if (x.illisibles) reserves.push({ code: R('credits-montant-illisible'), nombre: x.illisibles });
  }
  if ((c.F.raisons || []).length) reserves.push({ code: R('ecritures-non-prouvees-completes') });
  reserves.push({ code: R('apres-le-31-12-non-prouve') });
  const raisons = [...rs];
  for (const r of raisons) if (!a.raisons.includes(r)) a.raisons.push(r);
  // garde : sans paiement relié, jamais prouvé, même si une raison manquait
  if (!raisons.length && !ids.length && !gerant) { a.raisons.push(R('paiement-absent')); raisons.push(R('paiement-absent')); }
  return raisons.length ? rendre('a-prouver', raisons, []) : rendre(ids.length ? 'prouve-banque' : 'prouve-gerant', [], reserves);
}

/** nombre et total par statut ; le payé par un gérant n'est jamais ajouté au payé en banque @param {any[]} acquisitions */
export function totauxPaiements(acquisitions) {
  const de = (/** @type {string} */ s) => { const xs = acquisitions.filter((a) => a.verdict_paiement && a.verdict_paiement.statut === s); return { nombre: xs.length, total: sommeSure(xs.map((a) => a.montant)) }; };
  return { prouve_banque: de('prouve-banque'), prouve_gerant: de('prouve-gerant'), a_prouver: de('a-prouver') };
}

/** invariants entre l'achat et son paiement (contrôle bloquant) @param {any} a @param {any} cfg @returns {string[]} */
export function ecartsPaiement(a, cfg) {
  const p = a.verdict_paiement, pp = cfg.paiement_prouve;
  if (!p) return a.statut === 'prouvee' ? [`${a.cle} : prouvée sans verdict de paiement`] : [];
  /** @type {string[]} */ const err = [];
  const rs = Array.isArray(p.raisons) ? p.raisons : [], prouve = p.statut === 'prouve-banque' || p.statut === 'prouve-gerant';
  if (!prouve && p.statut !== 'a-prouver') err.push(`${a.cle} : statut de paiement inconnu ${p.statut}`);
  if (prouve === rs.length > 0) err.push(`${a.cle} : paiement ${prouve ? 'prouvé avec des raisons' : 'à prouver sans raison'}`);
  if (a.statut === 'prouvee' && !a.terrain && !prouve) err.push(`${a.cle} : achat prouvé, paiement à prouver`);
  for (const r of rs) if (!(r in pp.familles) || !(r in cfg.raisons) || (!a.terrain && !(a.raisons || []).includes(r))) err.push(`${a.cle} : raison de paiement hors liste ou absente de l'achat (${r})`);
  for (const r of Array.isArray(p.reserves) ? p.reserves : []) if (!r || !(r.code in pp.reserves)) err.push(`${a.cle} : réserve hors liste fermée`);
  return err;
}

/** lot acquisitions-banque-prise-1 : la ligne de banque est déjà un achat listé, comme paiement d'un achat « prouvee » (tout compte, comme avant)
 * ou d'un achat au verdict de paiement « prouve-banque », sans réutilisation, au même compte ; toute forme illisible = non prise
 * @param {any} achats @param {any} b ligne de banque (id, pcg) @returns {boolean} */
export function lignePrise(achats, b) {
  if (!Array.isArray(achats) || !b || typeof b !== 'object') return false;
  return achats.some((a) => {
    const ids = a && a.paiement && Array.isArray(a.paiement.lignes) ? a.paiement.lignes : [];
    if (!ids.includes(b.id)) return false;
    if (a.statut === 'prouvee') return true;
    const v = a.verdict_paiement;
    return !!v && typeof v === 'object' && v.statut === 'prouve-banque' && Array.isArray(a.raisons) && !a.raisons.includes(R('paiement-ligne-reutilisee')) && typeof a.compte === 'string' && a.compte === b.pcg;
  });
}
