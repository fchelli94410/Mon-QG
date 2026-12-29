// Lot C1, sous-lot 4 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro », feuille de route 37 et 79 (c′)) :
// règles d'OD de fin d'exercice, COMMUNES à toutes les entités, sur des valeurs LUES (relevé, facture, reçu, PV) passées avec leur
// source ; aucune valeur déduite. Une règle sans sa valeur lue n'écrit rien et rend « à prouver » avec la raison.
// Sortie : écritures au format de construireJournal (compta/faits/journal.js, entrée « od ») + statuts. Fonctions pures.

import { faitEnregistre, cleFaitEnregistre } from './fait-enregistre.js';
import { rapprocherCc, segmentReleveCc, lireSegmentReleveCc, PLUSIEURS_CC } from './cc-sci.js';

/** lot chelsy-notaire-ordre-2 : papier attendu pour la contrepartie d'une quote-part au compte courant décidé (segment propre de la raison,
 * papier P-QP-CONTREPARTIE de config/liasse-attente.json, règle 2 des 8 règles) ; statut inchangé */
export const PAPIER_QP_CONTREPARTIE = 'à fournir : relevé du compte courant de la société chez la SCI (ou extrait de son grand livre) montrant l\'inscription de la quote-part, ou paiement en banque de la quote-part';
/** lot grand-livre-entite-1 : raison de la ligne de compte courant (et de l'écriture) d'une quote-part au compte courant décidé : ce qui manque d'abord ;
 * lot chelsy-notaire-ordre-2 : puis le papier attendu (segments : contrepartie ; papier ; règle ; produit seul prouvé) */
export const RAISON_QP_CONTREPARTIE = `à prouver : contrepartie du produit au compte courant, sans paiement en banque ; ${PAPIER_QP_CONTREPARTIE} ; l'écriture reste « à prouver » tant que sa contrepartie l'est (règle chelsy-qp-sci-decision-ag) ; produit seul prouvé`;

/** lot chelsy-qp-prouve-1 (règle chelsy-qp-sci-cc-releve) : segment de la raison d'une contrepartie de quote-part prouvée par le relevé du
 * compte courant chez la SCI ; SEULE construction de ce texte. @param {string} date @param {string} piece */
export function segmentQpProuvee(date, piece) {
  return `${segmentReleveCc(date, piece)}, égal à la quote-part imprimée du PV : contrepartie prouvée (règle chelsy-qp-sci-cc-releve)`;
}
/** lot chelsy-qp-prouve-1 : SEULE décision de la règle chelsy-qp-sci-cc-releve. Vraie seulement si le rapprochement est « lu » (identité, date
 * de l'AG, sens opposé, même montant : cc-sci.js › rapprocherCc), avec une pièce imprimée, à la date de l'AG, et si le montant LU de l'écriture
 * du relevé est égal au centime à la quote-part IMPRIMÉE du PV (deux valeurs lues, aucune recalculée).
 * @param {any} z résultat de rapprocherCc pour la quote-part @param {{ date: string, quotePart: unknown }} pv date de l'AG et quote-part imprimée */
export function contrepartieQpProuvee(z, pv) {
  if (!z || z.etat !== 'lu' || typeof z.piece !== 'string' || !z.piece || z.date !== pv.date) return false;
  if (!lireSegmentReleveCc(segmentReleveCc(z.date, z.piece))) return false;
  return Number.isInteger(z.montant) && Number.isInteger(pv.quotePart) && z.montant === pv.quotePart;
}

/** lot chelsy-qp-preuve-pv-1 : segment « preuve du PV » de la raison d'une quote-part prouvée par le PV de l'AG de la SCI ; SEULE
 * construction de ce texte (preuvePvSci l'utilise, lirePreuvePv le reconnaît en le reconstruisant). @param {string} date @param {string} signature
 * @param {string} statuts */
export function segmentPreuvePv(date, signature, statuts) {
  return `PV de l'AG du ${date} lu (fait enregistré, deux lectures, texte du PDF vérifié), signature vue (${signature}), statuts lus (${statuts}) : exercice et montant prouvés (rattachement à la décision d'AG)`;
}
/** lot chelsy-qp-preuve-pv-1 (avis M2) : date AAAA-MM-JJ réelle, par aller-retour (refuse 2025-02-30 et 2025-04-31, que Date.parse accepte)
 * @param {unknown} d */
export function dateIsoStricte(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}
const SOURCE_PV_MAX = 300;
/** source citée dans la preuve du PV : non vide, sans blanc autour, bornée, parenthèses et guillemets équilibrés (profondeur jamais
 * négative, finie à 0) @param {string} s */
function sourcePvOk(s) {
  if (!s || s !== s.trim() || s.length > SOURCE_PV_MAX) return false;
  let p = 0, g = 0;
  for (const ch of s) {
    if (ch === '(') p++; else if (ch === ')') p--; else if (ch === '«') g++; else if (ch === '»') g--;
    if (p < 0 || g < 0) return false;
  }
  return p === 0 && g === 0;
}
/**
 * lot chelsy-qp-preuve-pv-1 (avis M3) : reconnaît un segment rendu par segmentPreuvePv : préfixe et fin exacts, une SEULE décomposition en
 * date + deux sources (sinon null), date stricte, sources bornées et équilibrées, et texte reconstruit par segmentPreuvePv égal au segment.
 * @param {unknown} seg @returns {{ date: string, signature: string, statuts: string } | null}
 */
export function lirePreuvePv(seg) {
  if (typeof seg !== 'string') return null;
  const M = '\u0000';
  const [a, b, c, d] = segmentPreuvePv(M, M, M).split(M);
  if (seg.length < a.length + d.length || !seg.startsWith(a) || !seg.endsWith(d)) return null;
  const milieu = seg.slice(a.length, seg.length - d.length);
  /** @type {{ date: string, signature: string, statuts: string }[]} */ const decs = [];
  for (let i = milieu.indexOf(b); i >= 0; i = milieu.indexOf(b, i + 1)) {
    for (let j = milieu.indexOf(c, i + b.length); j >= 0; j = milieu.indexOf(c, j + 1)) decs.push({ date: milieu.slice(0, i), signature: milieu.slice(i + b.length, j), statuts: milieu.slice(j + c.length) });
  }
  if (decs.length !== 1) return null;
  const x = decs[0];
  if (!dateIsoStricte(x.date) || !sourcePvOk(x.signature) || !sourcePvOk(x.statuts)) return null;
  return segmentPreuvePv(x.date, x.signature, x.statuts) === seg ? x : null;
}

const jour = (/** @type {string} */ d) => Date.parse(`${d}T12:00:00Z`) / 864e5;
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(jour(d));

/**
 * Taux imprimé (« 2,15 % », « 2.15 ») → fraction exacte { num, den } (jamais un nombre à virgule).
 * @param {string} t
 */
export function tauxLu(t) {
  const m = /^\s*(\d+)(?:[.,](\d{1,6}))?\s*%?\s*$/.exec(String(t || ''));
  if (!m) return null;
  const dec = m[2] || '';
  return { num: Number(m[1] + dec), den: 100 * 10 ** dec.length };
}

/**
 * Intérêts courus non échus au jour d'arrêté : capital imprimé × taux imprimé × jours (du, au] / base imprimée, arrondi au centime
 * (PCG art. 513-4 ; indépendance des exercices). null si une valeur manque (« à prouver »).
 * @param {{ capital: number, taux: string, base: number, du: string, au: string }} v capital en centimes ; du = dernière date de calcul imprimée
 */
export function interetsCourus(v) {
  const t = tauxLu(v && v.taux);
  if (!v || !Number.isInteger(v.capital) || !t || !Number.isInteger(v.base) || v.base <= 0 || !dateOk(v.du) || !dateOk(v.au)) return null;
  const j = jour(v.au) - jour(v.du);
  if (j < 0) return null;
  return Math.round((v.capital * t.num * j) / (t.den * v.base));
}

/**
 * Part de l'exercice d'un montant payé pour une période imprimée [debut, fin] (bornes comprises) : montant × jours dans l'exercice
 * / jours de la période, arrondi au centime. null si la période n'est pas imprimée.
 * @param {{ montant: number, debut: string, fin: string }} v @param {number} an
 */
export function partExercice(v, an) {
  if (!v || !Number.isInteger(v.montant) || !dateOk(v.debut) || !dateOk(v.fin) || v.fin < v.debut) return null;
  const d = Math.max(jour(v.debut), jour(`${an}-01-01`)), f = Math.min(jour(v.fin), jour(`${an}-12-31`));
  const total = jour(v.fin) - jour(v.debut) + 1, dedans = Math.max(0, f - d + 1);
  return Math.round((v.montant * dedans) / total);
}

/**
 * Règles du 408 (feuille de route 37 ; PCG art. 512-1, 121-3, 511-3, 122-6). Clé = (fournisseur, exercice cité lu sur la pièce).
 * @param {{ an: number,
 *   factures: { id: string, fournisseur: string | null, date: string, exercice: number | null, montant: number }[],
 *   ouverture: { id: string, fournisseur: string | null, exercice: number, montant: number }[],
 *   comptes: { charge: string, fnp: string, fournisseur: string } }} e
 *   factures : montant TTC lu ; exercice = exercice cité dans le texte imprimé (null si aucun) ;
 *   ouverture : lignes de 408 du FEC de N-1 (montant crédit), fournisseur reconnu (auxiliaire ou alias en config) ou null
 * @returns {{ od: any[], statuts: { cle: string, cas: string, statut: string, raison: string | null, factures: string[], fnp: string[], ecart: number }[] }}
 */
export function regles408({ an, factures, ouverture, comptes }) {
  /** @type {any[]} */ const od = [];
  /** @type {{ cle: string, cas: string, statut: string, raison: string | null, factures: string[], fnp: string[], ecart: number }[]} */ const statuts = [];
  const D = (/** @type {string} */ c, /** @type {number} */ m, /** @type {any} */ x = {}) => ({ compte: c, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, ...x });
  // ouverture sans fournisseur reconnu : « à prouver », hors clé
  for (const o of ouverture.filter((x) => !x.fournisseur)) statuts.push({ cle: `?|${o.exercice}`, cas: '408 sans fournisseur', statut: 'a-prouver', raison: '408 d\'ouverture sans fournisseur reconnu', factures: [], fnp: [o.id], ecart: 0 });
  /** @type {Map<string, { f: any[], o: any[] }>} */ const cles = new Map();
  const prendre = (/** @type {string} */ k) => cles.get(k) || (cles.set(k, { f: [], o: [] }), /** @type {any} */ (cles.get(k)));
  for (const o of ouverture.filter((x) => x.fournisseur)) prendre(`${o.fournisseur}|${o.exercice}`).o.push(o);
  for (const f of factures) {
    const fAn = Number(String(f.date).slice(0, 4));
    if (!f.fournisseur || !f.exercice || !dateOk(f.date)) { statuts.push({ cle: `?|${f.id}`, cas: 'aucun', statut: 'a-prouver', raison: 'facture sans fournisseur ou sans exercice cité lu', factures: [f.id], fnp: [], ecart: 0 }); continue; }
    if (fAn === an + 1 && f.exercice === an) {
      // (1) facture de N+1 pour l'exercice N : charge de N en 408 (facture non parvenue)
      od.push({ journal: 'OD', date: `${an}-12-31`, piece: f.id, lib: 'Facture non parvenue', source: `fnp-${f.id}`, statut: 'prouve', lignes: [D(comptes.charge, f.montant), D(comptes.fnp, -f.montant, { aux: f.fournisseur })] });
      statuts.push({ cle: `${f.fournisseur}|${an}`, cas: '1', statut: 'prouve', raison: null, factures: [f.id], fnp: [], ecart: 0 });
    } else if (fAn === an && f.exercice === an - 1) prendre(`${f.fournisseur}|${f.exercice}`).f.push(f);
    else statuts.push({ cle: `${f.fournisseur}|${f.exercice}`, cas: 'aucun', statut: 'a-prouver', raison: 'facture hors des règles du 408', factures: [f.id], fnp: [], ecart: 0 });
  }
  for (const [cle, { f, o }] of [...cles.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sf = f.reduce((s, x) => s + x.montant, 0), so = o.reduce((s, x) => s + x.montant, 0);
    const ids = f.map((x) => x.id), fnp = o.map((x) => x.id);
    if (!f.length) { statuts.push({ cle, cas: '4', statut: 'a-prouver', raison: '408 d\'ouverture non soldé par une facture au 31/12', factures: [], fnp, ecart: 0 }); continue; }
    const date = f.map((x) => x.date).sort().slice(-1)[0], fournisseur = f[0].fournisseur;
    const lignes = [];
    if (so) lignes.push(D(comptes.fnp, so, { aux: fournisseur }));
    if (sf - so) lignes.push(D(comptes.charge, sf - so));
    lignes.push(D(comptes.fournisseur, -sf, { aux: fournisseur, lettrage: ids.join('+') }));
    od.push({ journal: 'AC', date, piece: ids.join('+'), lib: o.length ? 'Factures soldant le 408' : 'Charge non provisionnée en N-1', source: `408-${cle}`, statut: 'prouve', lignes });
    statuts.push({ cle, cas: o.length ? '2' : '2-sans-408', statut: 'prouve', raison: null, factures: ids, fnp, ecart: sf - so });
  }
  return { od, statuts };
}

/**
 * Don à un organisme : charge de l'exercice du versement attesté par le reçu (BOI-BIC-RICI-20-30-20 § 10), dette au compte fixé
 * en config tant que la banque ne l'a pas débité. null sans reçu lu.
 * @param {{ an: number, recu: { id: string, date: string, montant: number } | null, comptes: { charge: string, dette: string, aux?: string | null }, debite?: string | null }} e
 *   debite : date de la ligne de banque du paiement si elle est dans l'exercice (alors le 512 est déjà la contrepartie : aucune OD)
 */
export function don({ an, recu, comptes, debite = null }) {
  if (!recu || !dateOk(recu.date) || !Number.isInteger(recu.montant)) return { od: [], statut: 'a-prouver', raison: 'reçu fiscal non lu' };
  if (!recu.date.startsWith(`${an}-`)) return { od: [], statut: 'a-prouver', raison: 'reçu daté d\'un autre exercice' };
  if (debite && debite.startsWith(`${an}-`)) return { od: [], statut: 'prouve', raison: null };
  return { od: [{ journal: 'OD', date: recu.date, piece: recu.id, lib: 'Don (reçu fiscal)', source: `don-${recu.id}`, statut: 'prouve',
    lignes: [{ compte: comptes.charge, debit: recu.montant, credit: 0 }, { compte: comptes.dette, ...(comptes.aux ? { aux: comptes.aux } : {}), debit: 0, credit: recu.montant, lettrage: recu.id }] }], statut: 'prouve', raison: null };
}

/**
 * Quotes-parts des SCI (feuille de route 37 et 79 (c′)) : une OD seulement avec le PV d'AG de la SCI ET ses comptes rangés
 * (résultat lu, % de parts lu) ; sinon aucune OD et « à prouver » par SCI.
 * @param {{ an: number, sci: { id: string, pv: string | null, comptes: string | null, resultat: number | null, parts: { num: number, den: number } | null,
 *   compte_courant: string, date: string | null }[], comptes: { produit: string, charge: string } }} e
 */
export function quotesParts({ an, sci, comptes }) {
  const od = [], statuts = [];
  for (const s of sci) {
    const manque = [!s.pv && 'PV d\'AG', !s.comptes && 'comptes', !Number.isInteger(s.resultat) && 'résultat lu', !(s.parts && s.parts.den > 0) && '% de parts', !(s.date && dateOk(s.date) && s.date.startsWith(`${an}-`)) && 'date d\'approbation dans l\'exercice'].filter(Boolean);
    if (manque.length) { statuts.push({ sci: s.id, statut: 'a-prouver', raison: `à prouver : ${manque.join(', ')} de la SCI` }); continue; }
    const p = /** @type {{ num: number, den: number }} */ (s.parts), qp = Math.round((/** @type {number} */ (s.resultat) * p.num) / p.den);
    if (qp) od.push({ journal: 'OD', date: s.date, piece: s.pv, lib: 'Quote-part de résultat de SCI', source: `qp-${s.id}`, statut: 'prouve',
      lignes: qp > 0 ? [{ compte: s.compte_courant, debit: qp, credit: 0 }, { compte: comptes.produit, debit: 0, credit: qp }] : [{ compte: comptes.charge, debit: -qp, credit: 0 }, { compte: s.compte_courant, debit: 0, credit: -qp }] });
    statuts.push({ sci: s.id, statut: 'prouve', raison: null });
  }
  return { od, statuts };
}

/** arrondi au centime, demi-centime éloigné de zéro des deux côtés (perte et bénéfice traités pareil) */
const arrondiSym = (/** @type {number} */ x) => Math.sign(x) * Math.round(Math.abs(x));

/**
 * Lot C2-2b3a : ligne d'une SCI dans le jeu « sci-<e> » (gardes communes au journal et aux corrections fiscales) : jeu présent, une
 * seule ligne de la SCI (sinon la raison du jeu), exercice clos le 31/12/N, régime IR (2072 imprimée).
 * @param {{ sci: any[], a_prouver: string[] } | null} jeu @param {string} id @param {number} an @returns {{ x?: any, raison?: string }}
 */
export function ligneSci(jeu, id, an) {
  if (!jeu) return { raison: 'comptes annuels des SCI non rangés (jeu sci)' };
  const r = jeu.sci.filter((x) => x.id === id), ap = jeu.a_prouver.filter((x) => String(x).startsWith(`SCI ${id} :`));
  if (r.length !== 1) return { raison: ap.length ? ap.join(' ; ') : 'comptes annuels de la SCI non lus' };
  const x = r[0];
  if (x.exercice !== `${an}-12-31`) return { raison: 'comptes de la SCI d\'un autre exercice' };
  if (x.ir !== true) return { raison: 'SCI sans déclaration 2072 imprimée (régime IR non prouvé)' };
  return { x };
}

/**
 * Lot C2-2b3a : quote-part de l'entité dans un résultat de la SCI (champ « resultat_n » ou « resultat_n1 » d'une ligne du jeu) :
 * résultat × parts / total, demi-centime éloigné de zéro ; montant ou raison (seul calcul de la quote-part, journal et liasse).
 * @param {any} x @param {'resultat_n' | 'resultat_n1'} champ @returns {{ centimes?: number, raison?: string }}
 */
export function quotePartSci(x, champ) {
  const r = x[champ];
  if (!Number.isInteger(r) || !Number.isInteger(x.parts) || !Number.isInteger(x.parts_total) || x.parts <= 0 || x.parts > x.parts_total) return { raison: `résultat ${champ === 'resultat_n' ? 'N' : 'N-1'} ou parts de la SCI illisibles` };
  return { centimes: arrondiSym((r * x.parts) / x.parts_total) };
}

/**
 * Lot C2-SCI-C (22/12/2026) : quotes-parts des SCI à l'IR depuis leurs comptes annuels lus par programme (jeu « sci-<e> »,
 * compta/faits/comptes-sci.js). Résultat de N-1 de la SCI × parts de l'entité / parts totales, passé dans l'exercice N où il est
 * attribué ; écriture seulement si les comptes de N sont lus (exercice clos le 31/12/N), régime IR (2072), parts sans mouvement
 * dans N, et affectation du résultat N-1 lue dans les capitaux propres de N (aucun report ni réserve) ; sinon aucune écriture et
 * « à prouver » avec la raison. Lot chelsy-qp-ag2 (règle chelsy-qp-sci-sans-pv) : plus d'écriture au 31/12/N ; écriture seulement par
 * le PV d'attribution lu et prouvé (ci-dessous), sinon statut « a-prouver » sur les comptes du sens (bénéfice : compte courant et
 * produit ; perte : compte courant et charge) avec la raison et les pièces à fournir.
 * Lot chelsy-qp-ag (23/12/2026, docs/lancements/LOT-chelsy-qp-ag.json) : option rattachement
 * « decision-ag » : la quote-part N-1 est un produit de l'exercice où l'AG de la SCI l'attribue aux associés, à la date de l'AG, pour
 * le montant du PV (Cass. com. 13/09/2017 n° 16-13.674 ; PCG art. 621-3 et 621-4 par analogie). Preuve seulement si TOUT est lu :
 * PV listé en config (une seule empreinte), signature vue à l'image, statuts lus sans clause d'attribution à la clôture, fait
 * « pv-sci » revalidé (deux lectures, texte du PDF vérifié), SIREN, exercice N-1, AG dans N, comptes approuvés, attribution adoptée,
 * résultat, parts et quote-part égaux au centime aux comptes lus, bénéfice (une perte n'est jamais prouvée ici), et aucune
 * quote-part du même montant (± 1 €) au FEC N-1. Alors : OD datée du jour de l'AG, ligne de produit « prouve », ligne du compte
 * courant « a-prouver » (nature du compte : raison de comptes_a_prouver). Sinon : aucune écriture (lot chelsy-qp-ag2).
 * LIMITES ÉCRITES : l'empreinte actuelle du PV n'est pas relue (fichier remplacé = changer la config) ; un PV rectificatif non listé
 * n'est pas vu ; une quote-part passée en N-1 pour un autre montant (estimation) n'est pas vue par l'anti-doublon.
 * @param {{ an: number, comptes: { produit: string, charge: string }, sci: { id: string, compte_courant: string, siren?: string, statuts?: any, pv?: any, decide?: boolean, compte_cabinet?: string, alternatives_cabinet?: string[] }[],
 *   jeu: { sci: any[], a_prouver: string[] } | null, rattachement?: string | null, pvSci?: { cle: string, valeur: any }[], entite?: string,
 *   fecN1?: { compte_fec: string, champs: { debit: number, credit: number } }[] | null, alternatives?: Record<string, string[]>,
 *   raisonCompte?: Record<string, string>, maintenant?: Date, fecEcarte?: string | null, cc?: { releves: any, reglage: any } | null }} e fecEcarte : raison dite quand un FEC N-1 existe mais n'est pas celui de l'ouverture (lot ouverture-societes-1) ;
 *   cc (lot chelsy-cc-sci-3) : jeu « cc-<e> » et réglage od.sci.cc : raison de la jambe de compte courant d'une quote-part au compte courant décidé dont l'inscription est lue au relevé
 */
export function quotesPartsLues({ an, comptes, sci, jeu, rattachement = null, pvSci = [], entite = '', fecN1 = null, alternatives = {}, raisonCompte = {}, maintenant = new Date(), fecEcarte = null, cc = null }) {
  const od = [], statuts = /** @type {{ sci: string, statut: string, raison: string | null, comptes: string[], perte_lue?: { quote_part: number, date: string, fait: string | null } }[]} */ ([]);
  /** @type {{ s: any, o: any, st: any, quotePart: unknown, preuve: string }[]} */ const auCc = []; // lot chelsy-cc-sci-3 : quotes-parts au compte courant décidé, cherchées au relevé
  for (const s of sci) {
    const tous = [s.compte_courant, comptes.produit, comptes.charge];
    const pas = (/** @type {string} */ raison) => statuts.push({ sci: s.id, statut: 'a-prouver', raison, comptes: tous });
    const g = ligneSci(jeu, s.id, an);
    if (!g.x) { pas(/** @type {string} */ (g.raison)); continue; }
    const x = g.x, q = quotePartSci(x, 'resultat_n1');
    if (q.centimes === undefined) { pas(/** @type {string} */ (q.raison)); continue; }
    if (x.affectation_lue !== true) { pas(`affectation du résultat N-1 non lue : ${x.raison_affectation || 'raison absente'}`); continue; }
    const qp = q.centimes;
    const raison = 'montant lu dans les comptes de la SCI ; exercice de rattachement (N ou N-1) à prouver : statuts et décision d\'affectation non lus';
    if (!qp) { statuts.push({ sci: s.id, statut: 'a-prouver', raison, comptes: tous }); continue; }
    const sens = qp > 0 ? [s.compte_courant, comptes.produit] : [s.compte_courant, comptes.charge];
    // lot chelsy-qp-ag2 (règle chelsy-qp-sci-sans-pv, GRAVE de l'expert du lot chelsy-qp-ag) : écriture SEULEMENT si le PV d'attribution
    // est lu et prouvé ; sinon aucune écriture (perte comprise : jamais tenue pour nulle), « a-prouver » avec la vraie raison et ce qui manque
    /** @type {any} */ let lu = null;
    let echec = 'exercice de rattachement à prouver : décision d\'attribution non lue (option de rattachement par PV absente en config)';
    if (rattachement === 'decision-ag') {
      const p = preuvePvSci({ an, s, x, qp, pvSci, entite, fecN1, alternatives, comptes, maintenant, fecEcarte });
      if (p.ok) {
        // lot chelsy-sci-compte-2 : compte courant décidé (classement « prouve ») : son numéro seul est prouvé ; lot grand-livre-entite-1 : la
        // raison dit d'abord ce qui manque (contrepartie à prouver, règle chelsy-qp-sci-decision-ag), puis la preuve du produit ; statut inchangé
        const rc = s.decide ? RAISON_QP_CONTREPARTIE : raisonCompte[s.compte_courant] || 'nature du compte courant à prouver', rr = `${rc} ; ${p.raison}`;
        od.push({ journal: 'OD', date: p.date, piece: `QP-${s.id}`, lib: 'Quote-part du résultat N-1 de SCI (PV de l\'AG lu)', source: `qp-${s.id}`, statut: 'a-prouver', raison: rr,
          // l'écriture reste « à prouver » tant que sa contrepartie l'est (aucun flux de banque) ; seule la ligne de produit est prouvée
          lignes: [{ compte: s.compte_courant, debit: qp, credit: 0, preuve: x.fait || null, statut: 'a-prouver', raison: rr }, { compte: comptes.produit, debit: 0, credit: qp, statut: 'prouve', raison: p.raison }] });
        statuts.push({ sci: s.id, statut: 'prouve', raison: p.raison, comptes: [comptes.produit] });
        if (s.decide) auCc.push({ s, o: od[od.length - 1], st: statuts[statuts.length - 1], quotePart: p.quote_part, preuve: p.raison });
        continue;
      }
      echec = p.raison;
      // lot chelsy-pv-sci3-4 (règle unique) : lecture rendue par preuvePvSci réutilisée (jamais relue, son échec est déjà la raison) ; sinon,
      // perte et UN SEUL PV listé (unPvListe) : le PV listé est lu même quand les statuts arrêtent preuvePvSci ; aucun PV listé ou plus d'un :
      // aucune lecture, raison d'avant à l'octet
      const deP = /** @type {any} */ (p).lu || null;
      if (deP) lu = deP;
      else if (qp < 0 && !unPvListe(s, an).raison) lu = lirePvSci({ an, s, x, qp, pvSci, entite, maintenant });
      if (lu && !deP) echec = `${echec} ; ${lu.ok ? segmentPerteLue(lu.valeurs.date_decision, String(lu.cle)) : lu.raison}`;
      else if (lu && lu.ok && qp < 0) echec = `${echec} ; ${segmentPerteLue(lu.valeurs.date_decision, String(lu.cle))}`;
    }
    const perteLue = lu && lu.ok && qp < 0 ? { perte_lue: { quote_part: lu.valeurs.quote_part, date: lu.valeurs.date_decision, fait: lu.cle } } : {};
    statuts.push({ sci: s.id, statut: 'a-prouver', raison: `aucune écriture (sans PV d'attribution lu et prouvé) : ${echec} ; ${aFournirSci(s, an, echec, lu, qp)}`, comptes: sens, ...perteLue });
  }
  if (!cc) return { od, statuts };
  // lot chelsy-cc-sci-3 : inscription de la quote-part cherchée au relevé du compte courant chez la SCI ; lot chelsy-qp-prouve-1 (règle
  // chelsy-qp-sci-cc-releve) : lue et égale à la quote-part imprimée du PV (contrepartieQpProuvee) : jambe du compte courant, écriture et statut
  // de la SCI « prouve » ; ambigu : raison actuelle + « plusieurs » ; sinon statut et raison d'avant. Montants et dates inchangés
  /** @type {string[]} */ const prises = [];
  const m = auCc.length ? rapprocherCc({ an, releves: cc.releves || null, sci, pvSci, entite, maintenant, reglage: cc.reglage || null, exclues: [],
    candidats: auCc.map((y) => ({ cle: `qp-${y.s.id}`, sorte: /** @type {'qp'} */ ('qp'), compte: String(y.s.compte_courant), date: y.o.date, debit: y.o.lignes[0].debit, credit: 0 })) }) : null;
  for (const y of auCc) {
    const z = m ? m.resultats[`qp-${y.s.id}`] : null;
    if (contrepartieQpProuvee(z, { date: y.o.date, quotePart: y.quotePart })) {
      const seg = segmentQpProuvee(/** @type {any} */ (z).date, /** @type {any} */ (z).piece), rr = `${y.preuve} ; ${seg}`;
      y.o.statut = 'prouve'; y.o.raison = rr; y.o.lignes[0].statut = 'prouve'; y.o.lignes[0].raison = seg;
      y.st.raison = rr; y.st.comptes = [...y.st.comptes, String(y.s.compte_courant)];
      prises.push(/** @type {any} */ (z).ecriture);
    } else if (z && z.etat === 'ambigu') { const rr = `${RAISON_QP_CONTREPARTIE} ; ${PLUSIEURS_CC} ; ${y.preuve}`; y.o.raison = rr; y.o.lignes[0].raison = rr; }
  }
  return { od, statuts, cc: { prises, releves: m ? m.releves : {} } };
}

/** lot chelsy-pv-sci3-4 : ce qui manque pour une quote-part de PERTE dont le PV est lu : une décision de l'utilisateur, pas un papier
 * (segment bloquant de la liasse) ; remplace « décision mettant la perte à la charge des associés » */
export const DECISION_PERTE = 'décision de l\'utilisateur sur une règle de quote-part de perte (aucune règle validée : chelsy-qp-sci-decision-ag ne couvre que le bénéfice)';
/** lot chelsy-pv-sci3-4 : segment de la raison quand le PV listé d'une SCI en perte est lu (lirePvSci) @param {string} date @param {string} cle */
export function segmentPerteLue(date, cle) {
  return `PV de l'AG du ${date} lu (fait ${cle}, deux lectures, texte du PDF vérifié, signature vue) : perte attribuée aux associés lue, quote-part imprimée égale au centime à celle des comptes lus de la SCI`;
}
/** lot chelsy-pv-sci3-4 : motif d'une ligne de comparaison « a-prouver » dont l'écart vaut au centime la quote-part de perte lue (SEULE
 * construction de ce texte) @param {{ date: string, fait: string, statuts?: string }} p statuts : « lus », « introuvables » ou « non lus » */
export function motifPerteLue(p) {
  const st = p.statuts === 'lus' ? '' : ` ; statuts ${p.statuts === 'introuvables' ? 'introuvables' : 'non lus'}`;
  return `écart égal au centime à la quote-part de perte lue au PV de l'AG du ${p.date} (fait ${p.fait}), non passée : règle de quote-part de perte non validée (décision de l'utilisateur)${st}`;
}

/** Lot chelsy-qp-ag2 : pièces qui manquent vraiment pour prouver une quote-part (PV listé en config et rangé lu à deux, statuts lus,
 * preuve d'une perte). Lot chelsy-pv-sci3-4 (règle unique) : TOUT texte nouveau n'existe que si le PV listé a été lu (lu de lirePvSci, appelée
 * seulement quand unPvListe passe) : « lecture à deux » testée sur la raison de cette lecture, statuts cherchés en vain (statuts.recherche
 * en config) nommés, perte : décision de l'utilisateur (DECISION_PERTE) ; sans lecture (aucun PV listé ou plus d'un) : texte d'avant à l'octet.
 * @param {any} s @param {number} an @param {string} echec raison du contrôle en échec @param {any} [lu] @param {number} [qp] */
function aFournirSci(s, an, echec, lu = null, qp = 0) {
  const m = [];
  if (!(s.pv && Array.isArray(s.pv[String(an - 1)]) && s.pv[String(an - 1)].length)) m.push(`PV d'attribution de l'AG ${an} sur les comptes ${an - 1}`);
  else if (/fait enregistré absent|fichier changé/.test(lu ? (lu.ok ? '' : lu.raison) : echec)) m.push('lecture à deux du PV listé (fait pv-sci rangé)');
  if (!(s.statuts && s.statuts.lus === true)) {
    const rech = lu && s.statuts && typeof s.statuts.recherche === 'string' ? s.statuts.recherche.trim() : '';
    if (rech) m.push(`statuts de la SCI (introuvables : ${rech})`);
    else m.push('statuts de la SCI');
  }
  if (lu && qp < 0) m.push(DECISION_PERTE);
  return m.length ? `à fournir : ${m.join(', ')}` : 'pièces fournies : lever le contrôle nommé ci-dessus';
}

const ISO_J = /^\d{4}-\d\d-\d\d$/;
const PREFIXE_PV = 'PV de l\'AG de la SCI : ';
/** lot chelsy-pv-sci3-4 (avis M1) : SEUL contrôle « un seul PV listé en config pour les comptes N-1 » (preuvePvSci et lirePvSci)
 * @param {any} s @param {number} an @returns {{ c: any, raison?: undefined } | { raison: string, c?: undefined }} */
export function unPvListe(s, an) {
  const liste = s.pv && Array.isArray(s.pv[String(an - 1)]) ? s.pv[String(an - 1)] : [];
  if (!liste.length) return { raison: `aucun PV sur les comptes ${an - 1} listé en config` };
  if (liste.length > 1) return { raison: 'plusieurs PV listés pour le même exercice : lequel fait foi n\'est pas sourcé' };
  return { c: liste[0] || {} };
}
/**
 * Lot chelsy-pv-sci3-4 : lecture du PV listé de la SCI (fait « pv-sci » revalidé, texte vérifié, AG dans N, signature vue, SIREN, exercice
 * N-1, approbation et attribution, résultat, parts et quote-part IMPRIMÉE égaux au centime aux comptes lus) : contrôles sortis de
 * preuvePvSci, même code et même ordre ; ne juge ni les statuts, ni le sens (perte), ni le FEC N-1. Aucune valeur calculée.
 * @param {{ an: number, s: any, x: any, qp: number, pvSci: { cle: string, valeur: any }[], entite: string, maintenant: Date }} e
 * @returns {{ ok: true, c: any, f: any, valeurs: any, cle: string | null } | { ok: false, raison: string }}
 */
export function lirePvSci({ an, s, x, qp, pvSci, entite, maintenant }) {
  const non = (/** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `${PREFIXE_PV}${r}` });
  const u = unPvListe(s, an);
  if (u.raison) return non(u.raison);
  const c = u.c;
  const f = faitEnregistre(pvSci, entite, an - 1, 'pv-sci', c.sha256, maintenant);
  if (f.raison) return non(f.raison);
  if (f.texte_verifie !== true) return non('texte du PDF non vérifié (scan ou OCR) : fait à recouper');
  const v = f.valeurs;
  if (!ISO_J.test(String(v.date_decision)) || !String(v.date_decision).startsWith(`${an}-`)) return non(`AG hors de l'exercice ${an}`);
  if (!Number.isInteger(c.page) || c.page < 1 || typeof c.source !== 'string' || !c.source.trim() || !ISO_J.test(String(c.date_vue)) || String(c.date_vue) < String(v.date_decision) || Date.parse(`${c.date_vue}T00:00:00Z`) > maintenant.getTime()) return non('signature non vue à l\'image (page, source, date vue après l\'AG et non future)');
  if (!s.siren || String(v.siren).replace(/\s/g, '') !== String(s.siren)) return non('SIREN du PV différent de celui de la SCI');
  if (v.exercice_au !== `${an - 1}-12-31`) return non(`exercice approuvé ≠ ${an - 1}`);
  if (v.decision !== 'approuve' || v.attribution !== 'associes') return non('comptes non approuvés ou attribution aux associés non adoptée');
  if (v.resultat_net !== x.resultat_n1) return non('résultat du PV ≠ résultat N-1 des comptes lus de la SCI');
  if (v.parts !== x.parts) return non('parts imprimées sur la ligne de l\'entité ≠ parts lues dans les comptes de la SCI');
  if (v.quote_part !== qp) return non('quote-part du PV ≠ quote-part calculée sur les comptes lus (au centime)');
  return { ok: true, c, f, valeurs: v, cle: cleFaitEnregistre({ entite, exercice: an - 1, sorte: 'pv-sci', empreinte: c.sha256 }) };
}
const PREFIXES_QP = ['761', '755', '655', '661'];
/**
 * Lot chelsy-qp-ag : preuve du rattachement d'une quote-part N-1 par le PV de l'AG de la SCI (voir quotesPartsLues).
 * @param {{ an: number, s: any, x: any, qp: number, pvSci: { cle: string, valeur: any }[], entite: string, fecN1: any[] | null,
 *   alternatives: Record<string, string[]>, comptes: { produit: string, charge: string }, maintenant: Date, fecEcarte?: string | null }} e
 * @returns {{ ok: true, date: string, quote_part: unknown, raison: string } | { ok: false, raison: string, lu?: any }} quote_part (lot chelsy-qp-prouve-1) : quote-part IMPRIMÉE du PV, lue ; lu (lot chelsy-pv-sci3-4) : résultat de lirePvSci quand il a été appelé
 */
export function preuvePvSci({ an, s, x, qp, pvSci, entite, fecN1, alternatives, comptes, maintenant, fecEcarte = null }) {
  const non = (/** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `${PREFIXE_PV}${r}` });
  const u = unPvListe(s, an);
  if (u.raison) return non(u.raison);
  const st = s.statuts;
  if (!st || st.lus !== true || st.clause_cloture !== false || typeof st.source !== 'string' || !st.source.trim() || !/^\d{4}(-\d\d-\d\d)?$/.test(String(st.date || '')) || String(st.date) > `${an - 1}-12-31`) return non('statuts de la SCI non lus, datés après la clôture, ou clause d\'attribution à la clôture non exclue');
  // lot chelsy-pv-sci3-4 : contrôle du fait (même code, même ordre) dans lirePvSci ; son résultat est rendu (lu une fois par SCI, avis M2)
  const lu = lirePvSci({ an, s, x, qp, pvSci, entite, maintenant });
  if (!lu.ok) return { ...lu, lu };
  const { c, f, valeurs: v } = lu;
  if (qp <= 0) return { ...non('perte : mise à la charge définitive des associés non lue (jamais prouvée ici)'), lu };
  if (!Array.isArray(fecN1) || !fecN1.length) return non(fecEcarte || 'FEC N-1 absent : doublon non exclu');
  // lot chelsy-sci-compte-2 : compte courant renvoyé au compte choisi : l'anti-doublon voit aussi le compte du cabinet du FEC N-1 et ses
  // alternatives (retirées du réglage dérivé, gardées dans alternatives_cabinet ; 3e relecture, MOYEN 1)
  const surveilles = [s.compte_courant, ...(s.compte_cabinet ? [s.compte_cabinet, ...((alternatives || {})[s.compte_cabinet] || [])] : []), ...(Array.isArray(s.alternatives_cabinet) ? s.alternatives_cabinet : []), ...((alternatives || {})[s.compte_courant] || [])].map(String);
  const prefixes = [...PREFIXES_QP, String(comptes.produit).slice(0, 3), String(comptes.charge).slice(0, 3)];
  const doublon = fecN1.some((l) => {
    const n = String(l.compte_fec || ''), m = Math.abs((l.champs && l.champs.debit || 0) - (l.champs && l.champs.credit || 0));
    return (surveilles.includes(n) || prefixes.some((p) => n.startsWith(p))) && Math.abs(m - qp) <= 100;
  });
  if (doublon) return non('montant égal (± 1 €) déjà passé au FEC N-1 : doublon possible');
  const reserve = typeof c.reserve === 'string' && c.reserve.trim() ? ` ; réserve : ${c.reserve.trim()}` : '';
  const limite = f.limite ? ` ; limite de la lecture : ${f.limite}` : '';
  return { ok: true, date: v.date_decision, quote_part: v.quote_part, raison: `${segmentPreuvePv(v.date_decision, c.source.trim(), st.source.trim())}${reserve}${limite}` };
}
