// Lots A-5a-2b1 et A-5a-2b2, action 24 (feuille de route LMNP 2025 : clôture ; docs/PLAN-RECONSTRUCTION.md, étape 6). Fonction pure, sans
// réseau ni IA ; branchée pour le 1648 (lot A24a1, compta/preuves/interets-courus.js) et le 418 (lot A24b, sejours-a-recevoir.js) ;
// les autres comptes attendent leurs adaptateurs. Règles et LISTE FERMÉE des raisons : config/fin-lmnp.json › regularisation ; toute raison passe par R('…') (test
// config ↔ code dans les deux sens, sans filtre). Rien n'est deviné : tout séjour ou échéance fourni qui n'entre dans aucun cas
// prévu produit une cause, jamais « egal » 0 en silence.
//  - 401 : pièce de dépense (cfg.types_pieces) datée au plus tard le 31/12 (reçue) dont le paiement lu n'est pas entier au 31/12 ;
//  - 408 : pièce de dépense datée après le 31/12 (non parvenue) pour un service dont la période imprimée commence au plus tard le
//    31/12 (à cheval : prorata), même payée par un gérant ; sans période : periode-absente, jamais la date de la pièce ;
//  - 486 : pièce de dépense reçue dont la période imprimée court après le 31/12 ; sans période : periode-absente (486 possible) ;
//    aussi (relecture 1 du lot A-5a-2b2) pièce datée après le 31/12 payée dans l'exercice (avance) et part après le 31/12 d'une
//    pièce à cheval payée dans l'exercice : toujours à prouver (paiement-avant-facture) ;
//  Paiement : lignes de banque reliées (débits seulement, somme signée, une ligne ne paie qu'une pièce) ou lignes du gérant,
//  datées par leur date LUE et au montant LU du fait (entier > 0) ; même ligne ou même fait répété : paiement-repete ; un fait ne
//  paie qu'une pièce, sauf règle gerant-1:fichier (ligne = somme exacte des pièces) ; paiement illisible, non daté, ligne
//  introuvable, lien du gérant sans faits, pièce datée après le 31/12 sans paiement lu = cause, jamais « rien payé au 31/12 ».
//  - 418 : séjour dont des nuits sont passées au 31/12, net lu > 0, non annulé, dont le versement lu tombe après le 31/12 ; à cheval
//    (lot A24b) : net × nuits passées / nuits du séjour ; `fin` = jour du départ, un départ le 01/01 a toutes ses nuits dans l'exercice ;
//  - 1648 : intérêts lus de l'échéance qui couvre le 31/12 (du ≤ 31/12 < au), courus du début de l'échéance au 31/12 (prorata) ;
//    tout prêt fourni (liste prets ou prêt d'une échéance) sans échéance qui couvre le 31/12 = cause par prêt, sauf capital
//    restant dû LU à 0 sur la DERNIÈRE échéance connue du prêt, finie au plus tard le 31/12 (prêt remboursé).
// Complétude (relecture 1) : une source n'est jamais prise pour complète sans drapeau à true (fecComplet, sejoursComplets,
// echeancesCompletes ; false par défaut, comme banqueComplete/fecComplet des cessions) : sinon cause fermée, jamais « egal ».
// Entrées (relecture 1, principe c) : chaque champ lu une seule fois par copie de ses propriétés propres de données ; Proxy,
// accesseur (getter) ou élément illisible = entrée illisible avec sa cause, jamais une exception.
// Lot A-5a-2b2b : lien sans ligne ni gérant (forme de joindre.js pour une pièce non reliée) = aucun paiement ; immobilisation jamais
// au 486 ; domaine hors DOMAINES, bien inconnu de la liste des biens, quote-part sans bien, ligne/lignes divergentes, tableau de
// prêt contradictoire = causes ; lignes et faits de tout lien comptés pour le partage ; 418 apparié sans mot non distinctif.
// Comptes calculés : cfg.comptes_traites ; les autres sont marqués non-traite-ce-lot (jamais égaux).
// Comparaison : solde au 31/12 du même compte dans le FEC du cabinet (toutes lignes de l'exercice, à-nouveaux compris ; ligne hors
// exercice = raison, jamais filtrée en silence) ; écriture de clôture du cabinet (datée du 31/12, d'un journal de journaux_cloture
// si la liste n'est pas vide, hors ouverture) ↔ élément de l'appli : même montant ET un mot distinctif du libellé (4 lettres au
// moins, hors mots génériques cfg.mots_generiques et mots de métier), un seul candidat dans les deux sens (sinon
// appariement-ambigu), jamais le montant seul. À-nouveau sur un compte extourné à l'ouverture : extourne non émise par ce module
// (extourne-non-branchee). Les éléments deviennent des écritures « od » pour le moteur commun compta/faits/journal.js (aucun 2e
// moteur) ; une ligne « à prouver » porte toujours sa raison. controlerRegularisation recalcule tout depuis les entrées.
import { createRequire } from 'node:module';
import { types } from 'node:util';
import { lireLigneFec, codeJournal, dateOk } from './ligne-fec.js';
import { motsDuVendeur, net } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';
import { DOMAINES } from '../../api/_pieces_taux.js';
import { refusPart } from './quote-part.js';
import { pieceVerifiee } from './piece-verifiee.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_REGULARISATION = 'regularisation-10';
const PROPRE = Object.prototype.hasOwnProperty;
const own = (/** @type {any} */ o, /** @type {string} */ k) => !!o && PROPRE.call(o, k);
/** raison de la liste fermée (jette si absente : jamais une raison hors config ; erreur de code, jamais d'entrée) @param {string} k */
const R = (k) => { if (!own(CFG.raisons, k)) throw new Error(`raison hors liste fermée : ${k}`); return k; };
/** lot A24a1 : seules raisons qu'une source peut joindre à une échéance (compta/preuves/interets-courus.js) */
export const RAISONS_ECHEANCE = [R('paiement-echeance-non-controle'), R('interets-differes-dus'), R('frais-differes-possibles')];
/** lot A24b : seules raisons qu'une source peut joindre à un séjour (compta/preuves/sejours-a-recevoir.js) */
export const RAISONS_SEJOUR = [R('versement-suivant-non-controle')];
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
/** part d'un montant pour les nuits passées, arrondie une fois ; même calcul à la clôture (418) et à l'ouverture (journal-autre-profil.js)
 * @param {number} m centimes @param {number} passees @param {number} total nuits du séjour */
export const partNuits = (m, passees, total) => Math.floor((2 * m * passees + total) / (2 * total));
const nom = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const cleOk = (/** @type {any} */ k) => typeof k === 'string' && k.trim() !== '';
const ILLISIBLE = Symbol('illisible');

/** objet d'entrée recopié : propriétés propres de données, lues une fois ; Proxy, accesseur, tableau ou non-objet = null @param {any} o */
function copie(o) {
  try {
    if (!o || typeof o !== 'object' || types.isProxy(o) || Array.isArray(o)) return null;
    /** @type {Record<string, any>} */ const c = Object.create(null);
    for (const k of Object.keys(o)) {
      const d = Object.getOwnPropertyDescriptor(o, k);
      if (!d || !PROPRE.call(d, 'value')) return null;
      c[k] = d.value;
    }
    return c;
  } catch { return null; }
}

/** champs de premier niveau de l'entrée, lus une fois (accesseur = ILLISIBLE) ; entrée illisible = null @param {any} e */
function champsDe(e) {
  try {
    if (!e || typeof e !== 'object' || types.isProxy(e) || Array.isArray(e)) return null;
    /** @type {Record<string, any>} */ const c = Object.create(null);
    for (const k of Object.keys(e)) {
      const d = Object.getOwnPropertyDescriptor(e, k);
      c[k] = d && PROPRE.call(d, 'value') ? d.value : ILLISIBLE;
    }
    return c;
  } catch { return null; }
}

/** liste d'entrée : absente (undefined, null), illisible (non tableau, Proxy, accesseur, trou) ou lue (éléments lus une fois)
 * @param {any} x @returns {{ etat: 'absent' | 'illisible' | 'ok', v: any[] }} */
function liste(x) {
  if (x === undefined || x === null) return { etat: 'absent', v: [] };
  try {
    if (x === ILLISIBLE || types.isProxy(x) || !Array.isArray(x)) return { etat: 'illisible', v: [] };
    const n = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(x, 'length')).value;
    /** @type {any[]} */ const v = [];
    for (let i = 0; i < n; i += 1) {
      const d = Object.getOwnPropertyDescriptor(x, String(i));
      if (!d || !PROPRE.call(d, 'value')) return { etat: 'illisible', v: [] };
      v.push(d.value);
    }
    return { etat: 'ok', v };
  } catch { return { etat: 'illisible', v: [] }; }
}

/** clés présentes plus d'une fois dans une liste d'objets recopiés @param {any[]} xs @param {string} k */
const doublons = (xs, k = 'cle') => {
  /** @type {Map<string, number>} */ const n = new Map();
  for (const x of xs) if (x && cleOk(x[k])) n.set(x[k], (n.get(x[k]) || 0) + 1);
  return new Set([...n].filter(([, v]) => v > 1).map(([c]) => c));
};

/** lien pièce ↔ paiement recopié (relecture 1 du lot A-5a-2b2, principe c) : { piece, ids, faits, gerant, part, regle, illisible }
 * @param {any} brut */
function lienLu(brut) {
  const x = copie(brut);
  if (!x || !cleOk(x.piece)) return null;
  const n = { piece: x.piece, ids: /** @type {any[]} */ ([]), faits: /** @type {any[]} */ ([]), gerant: false, part: null, regle: typeof x.regle === 'string' ? x.regle : null, illisible: false,
    vusIds: /** @type {string[]} */ ([]), vusFaits: /** @type {string[]} */ ([]) };
  if (x.lignes != null) { const l = liste(x.lignes); n.vusIds = l.v.filter(cleOk); if (l.etat !== 'ok' || !l.v.every(cleOk)) n.illisible = true; else n.ids = l.v; }
  // lot A-5a-2b2b : `ligne` et `lignes` qui divergent (ligne hors de la liste) : lien illisible, jamais une des deux prise au hasard
  if (x.ligne != null && n.ids.length && !n.ids.includes(x.ligne)) n.illisible = true;
  if (x.ligne != null && cleOk(x.ligne)) n.vusIds.push(x.ligne);
  if (!n.ids.length && x.ligne != null) { if (cleOk(x.ligne)) n.ids = [x.ligne]; else n.illisible = true; }
  if (x.gerant != null) {
    n.gerant = true;
    const g = copie(x.gerant), f = g ? liste(g.faits) : { etat: 'illisible', v: [] };
    n.vusFaits = f.v.filter(cleOk);
    // gérant sans faits lus : paiement illisible, jamais « aucun paiement »
    if (!g || f.etat !== 'ok' || !f.v.length || !f.v.every(cleOk)) n.illisible = true; else { n.faits = f.v; n.part = g.part === undefined ? null : g.part; }
  }
  return n;
}

/** paiement lu d'une pièce : { etat: aucun | paye | bloque, pb[], avant, apres, avantExercice } ; bloque : pb[0] = sa raison
 * @param {any} p @param {any} n lien lu @param {any} c contexte */
function paiementDe(p, n, { ligneDe, usage, gDe, liensDuFait, montantDe, fin, debut }) {
  const non = (/** @type {string} */ r) => ({ etat: 'bloque', pb: [r], avant: 0, apres: 0, avantExercice: false });
  // lot A-5a-2b2b (GRAVE) : lien sans ligne ni gérant (forme de compta/preuves/joindre.js pour une pièce non reliée : ligne null,
  // regle null, raison texte) = aucun paiement, jamais « payé » à 0
  if (!n || (!n.illisible && !n.ids.length && !n.gerant)) return { etat: 'aucun', pb: [], avant: 0, apres: 0, avantExercice: false };
  if (n.illisible) return non(R('paiement-illisible'));
  if (new Set(n.ids).size !== n.ids.length || new Set(n.faits).size !== n.faits.length) return non(R('paiement-repete')); // jamais compté deux fois
  if (n.ids.length && n.gerant) return non(R('paiement-different'));
  /** @type {string[]} */ const pb = [];
  /** @type {{ date: string, montant: number }[]} */ let pay = [];
  if (n.ids.length) {
    const ls = n.ids.map((/** @type {string} */ i) => ligneDe.get(i));
    if (!ls.every((/** @type {any} */ l) => l && dateOk(l.date) && Number.isSafeInteger(l.montant))) return non(R('paiement-illisible'));
    if (n.ids.some((/** @type {string} */ i) => (usage.get(i) || 0) > 1)) pb.push(R('ligne-partagee'));
    if (ls.some((/** @type {any} */ l) => l.montant >= 0)) pb.push(R('paiement-non-debit'));
    pay = ls.map((/** @type {any} */ l) => ({ date: l.date, montant: -l.montant }));
  } else if (n.gerant) {
    if (n.part != null) return non(R('paiement-gerant-partiel'));
    const fs = n.faits.map((/** @type {string} */ f) => gDe.get(f));
    // date LUE sur la ligne du compte rendu (jamais le mois seul) ; montant LU, entier de centimes > 0
    if (!fs.every((/** @type {any} */ f) => f && dateOk(f.date))) return non(R('paiement-gerant-non-date'));
    if (!fs.every((/** @type {any} */ f) => Number.isSafeInteger(f.montant) && f.montant > 0)) return non(R('paiement-illisible'));
    for (const f of fs) {
      const us = liensDuFait.get(f.fait) || [];
      if (us.length === 1) { pay.push({ date: f.date, montant: f.montant }); continue; }
      // un fait ne paie qu'une pièce, sauf règle gerant-1:fichier : un seul fait par lien, ligne = somme exacte des pièces
      const ms = us.map((/** @type {any} */ u) => montantDe.get(u.piece));
      const fichier = fs.length === 1 && us.every((/** @type {any} */ u) => !u.illisible && /^gerant-1:fichier(\+ocr)?$/.test(String(u.regle)) && u.faits.length === 1)
        && ms.every((/** @type {any} */ m) => Number.isSafeInteger(m) && m > 0) && ms.reduce((s, /** @type {number} */ m) => s + m, 0) === f.montant;
      if (!fichier) return non(R('fait-partage'));
      pay.push({ date: f.date, montant: p.montant });
    }
  }
  const avant = pay.filter((l) => l.date <= fin).reduce((t, l) => t + l.montant, 0), apres = pay.filter((l) => l.date > fin).reduce((t, l) => t + l.montant, 0);
  if (!pb.length && avant + apres > p.montant) pb.push(R('paiement-different'));
  return { etat: pb.length ? 'bloque' : 'paye', pb, avant, apres, avantExercice: pay.some((l) => l.date < debut) };
}

/** 401, 408, 486 depuis les pièces rangées ; rend les clés des pièces sans effet (devis, attestation…) non reliées à un paiement
 * @param {any} e */
function piecesRegul({ val, source, fin, debut, cfg, cause, elem, el, rsQp, prorataLu, motsDe }) {
  const TOUS = ['401', '408', '486'];
  /** @type {string[]} */ const sansEffet = [];
  const lp = source(TOUS, 'pieces'), ll = source(TOUS, 'lignes'), lk = source(TOUS, 'liens'), lg = source(TOUS, 'faitsGerant'), li = source(TOUS, 'immobilisations');
  if (lp.etat === 'ok' && val('piecesCompletes') !== true) for (const c of TOUS) cause(c, R('pieces-non-completes'));
  if ([ll, lk, lg].every((l) => l.etat === 'ok') && val('paiementsComplets') !== true) for (const c of TOUS) cause(c, R('paiements-non-complets'));
  if (lp.etat !== 'ok' || ll.etat !== 'ok' || lk.etat !== 'ok') return sansEffet;
  const immoLue = li.etat === 'ok' && li.v.every(cleOk), immo = new Set(immoLue ? li.v : []);
  if (li.etat === 'ok' && !immoLue) for (const c of TOUS) cause(c, R('entree-illisible'), { champ: 'immobilisations' });
  /** table par clé : entrée illisible ou clé en double = cause, jamais une valeur prise au hasard @param {any[]} xs @param {string} k @param {string} champ */
  const table = (xs, k, champ) => {
    /** @type {Map<string, any>} */ const m = new Map(); const dbl = new Set();
    for (const x of xs) {
      if (!x || !cleOk(x[k])) { for (const c of TOUS) cause(c, R('entree-illisible'), { champ }); continue; }
      if (m.has(x[k])) dbl.add(x[k]); m.set(x[k], x);
    }
    for (const d of dbl) { m.delete(d); for (const c of TOUS) cause(c, R('ligne-en-double'), { [k]: d }); }
    return m;
  };
  const ligneDe = table(ll.v.map(copie), 'id', 'lignes'), gDe = table(lg.v.map(copie), 'fait', 'faitsGerant');
  /** @type {Map<string, any>} */ const lienDe = new Map(); const liensDbl = new Set(); /** @type {any[]} */ const tousLiens = [];
  for (const b of lk.v) {
    const n = lienLu(b);
    if (!n) { for (const c of TOUS) cause(c, R('entree-illisible'), { champ: 'liens' }); continue; }
    if (lienDe.has(n.piece)) liensDbl.add(n.piece);
    lienDe.set(n.piece, n); tousLiens.push(n);
  }
  /** @type {Map<string, number>} */ const usage = new Map();
  /** @type {Map<string, any[]>} */ const liensDuFait = new Map();
  // lot A-5a-2b2b : lignes et faits cités par TOUT lien (illisible ou en double compris) comptent pour ligne-partagee et fait-partage
  for (const n of tousLiens) {
    for (const i of new Set(n.vusIds)) usage.set(i, (usage.get(i) || 0) + 1);
    for (const f of new Set(n.vusFaits)) liensDuFait.set(f, [...(liensDuFait.get(f) || []), n]);
  }
  const ps = lp.v.map(copie);
  /** @type {Map<string, any>} */ const montantDe = new Map(ps.filter((p) => p && cleOk(p.cle)).map((p) => [p.cle, p.montant]));
  const dbl = doublons(ps);
  const jours = (/** @type {string} */ a, /** @type {string} */ b) => jour(b) - jour(a) + 1;
  const part = (/** @type {number} */ m, /** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ du, /** @type {string} */ au) => Math.round(m * jours(a, b) / jours(du, au));
  const lendemain = new Date(Date.parse(`${fin}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  for (const p of ps) {
    if (!p || !cleOk(p.cle) || typeof p.domaine !== 'string' || !p.domaine) { for (const c of TOUS) cause(c, R('piece-illisible'), { cle: p ? p.cle : undefined }); continue; }
    if (!DOMAINES.includes(p.domaine)) { for (const c of TOUS) cause(c, R('domaine-inconnu'), { cle: p.cle }); continue; } // jamais écartée en silence
    if (p.domaine !== 'lmnp') continue; // autre entité connue (api/_pieces_taux.js › DOMAINES) : hors champ prévu
    const dOk = dateOk(p.date), ou = !dOk ? TOUS : p.date <= fin ? ['401', '486'] : ['408', '486'];
    if (dbl.has(p.cle)) { for (const c of ou) cause(c, R('cle-en-double'), { cle: p.cle }); continue; }
    if (liensDbl.has(p.cle)) { for (const c of ou) cause(c, R('lien-en-double'), { cle: p.cle }); continue; }
    const n = lienDe.get(p.cle), relie = !!n && (n.ids.length > 0 || n.gerant || n.illisible);
    const effet = own(cfg.types_pieces, p.type) ? cfg.types_pieces[p.type] : null;
    if (effet === 'sans-effet' && !relie) { sansEffet.push(p.cle); continue; }
    if (effet !== 'depense') { for (const c of ou) cause(c, R('type-non-traite'), { cle: p.cle, type: p.type }); continue; }
    if (!dOk) { for (const c of ou) cause(c, R('date-illisible'), { cle: p.cle }); continue; }
    if (!Number.isSafeInteger(p.montant) || p.montant <= 0) { for (const c of ou) cause(c, R('montant-illisible'), { cle: p.cle }); continue; }
    const aPer = p.periode_du != null || p.periode_au != null;
    const perOk = aPer && dateOk(p.periode_du) && dateOk(p.periode_au) && p.periode_du <= p.periode_au;
    const pa = paiementDe(p, n, { ligneDe, usage, gDe, liensDuFait, montantDe, fin, debut });
    const paye = pa.etat === 'paye';
    /** @type {string[]} */ const commun = [...rsQp(p.bien || p.bien_du_dossier)];
    if (!pieceVerifiee(p)) commun.push(R('montant-non-verifie'));
    if (!immoLue) commun.push(R('source-non-fournie'));
    const base = { cle: p.cle, piece: p.cle, mots: motsDe([p.vendeur]), contrepartie: null };
    // lot A-5a-2b2b (MOYEN) : une immobilisation n'est jamais une charge constatée d'avance : cause sur le 486, jamais un élément
    const im = immo.has(p.cle);
    const c486 = (/** @type {string} */ r, /** @type {any} */ x) => cause('486', im ? R('immobilisation-hors-486') : r, im ? { cle: p.cle, montant: p.montant } : x);
    const e486 = (/** @type {any} */ x, /** @type {string[]} */ r) => (im ? c486('', {}) : elem('486', x, r));
    if (p.date <= fin) {
      // 401 : dette au 31/12 d'une pièce reçue
      if (paye && pa.avant >= p.montant) { /* payée en entier au 31/12 */ }
      else if (immo.has(p.cle)) cause('401', R('facture-immobilisation'), { cle: p.cle, montant: p.montant });
      else if (pa.etat === 'bloque') elem('401', { ...base, montant: p.montant }, [...commun, ...pa.pb]);
      else if (pa.etat === 'aucun') elem('401', { ...base, montant: p.montant }, [...commun, R('pieces-sans-paiement')]);
      else if (!pa.avant && pa.apres === p.montant) elem('401', { ...base, montant: p.montant }, commun);
      else elem('401', { ...base, montant: p.montant - pa.avant }, [...commun, R('paiement-partiel')]);
      // 486 : charge de l'exercice pour une période qui court après le 31/12
      if (!aPer) c486(R('periode-absente'), { cle: p.cle, montant: p.montant });
      else if (!perOk) c486(R('periode-illisible'), { cle: p.cle });
      else if (p.periode_au > fin) {
        const entier = p.periode_du > fin;
        const rs = [...commun, ...pa.pb];
        if (!entier && !prorataLu) rs.push(R('prorata-source-non-lue'));
        if (pa.etat === 'aucun') rs.push(R('pieces-sans-paiement'));
        else if (paye && pa.avant !== p.montant) rs.push(R('paiement-partiel'));
        if (pa.avantExercice) rs.push(R('paiement-avant-exercice'));
        e486({ ...base, montant: entier ? p.montant : part(p.montant, lendemain, p.periode_au, p.periode_du, p.periode_au) }, rs);
      }
    } else if (!paye) {
      // pièce non parvenue au 31/12, paiement non lu (aucun lien, illisible, bloqué) : 408 et 486 concernés, jamais écartée
      const pb = pa.etat === 'aucun' ? [R('paiement-illisible')] : pa.pb;
      if (!aPer || !perOk) { const r = aPer ? R('periode-illisible') : R('periode-absente'); cause('408', r, { cle: p.cle, montant: p.montant }); c486(r, { cle: p.cle, montant: p.montant }); }
      else {
        if (p.periode_du <= fin) {
          if (immo.has(p.cle)) cause('408', R('facture-immobilisation'), { cle: p.cle, montant: p.montant });
          else elem('408', { ...base, montant: p.periode_au <= fin ? p.montant : part(p.montant, p.periode_du, fin, p.periode_du, p.periode_au) }, [...commun, ...pb, ...(p.periode_au > fin && !prorataLu ? [R('prorata-source-non-lue')] : [])]);
        } else cause('408', pb[0], { cle: p.cle });
        if (p.periode_au > fin) c486(pb[0], { cle: p.cle });
      }
    } else {
      // pièce non parvenue au 31/12, paiement LU : écartée sans cause seulement si rien n'est payé au 31/12 et la période est après
      if (!aPer || !perOk) {
        const r = aPer ? R('periode-illisible') : R('periode-absente');
        cause('408', r, { cle: p.cle, montant: p.montant });
        if (pa.avant) c486(r, { cle: p.cle, montant: p.montant }); // payée dans l'exercice : avance possible
      } else {
        if (p.periode_du <= fin) {
          const rs = [...commun];
          if (p.periode_au > fin && !prorataLu) rs.push(R('prorata-source-non-lue'));
          if (pa.avant) rs.push(R('paiement-avant-facture'));
          else if (pa.apres !== p.montant) rs.push(R('paiement-partiel'));
          if (immo.has(p.cle)) cause('408', R('facture-immobilisation'), { cle: p.cle, montant: p.montant });
          else elem('408', { ...base, montant: p.periode_au <= fin ? p.montant : part(p.montant, p.periode_du, fin, p.periode_du, p.periode_au) }, rs);
        }
        // 486 : part après le 31/12 d'une pièce payée dans l'exercice (avance), toujours à prouver
        if (pa.avant && p.periode_au > fin) {
          const entier = p.periode_du > fin;
          const rs = [...commun, R('paiement-avant-facture')];
          if (!entier && !prorataLu) rs.push(R('prorata-source-non-lue'));
          if (pa.avant !== p.montant) rs.push(R('paiement-partiel'));
          e486({ ...base, montant: entier ? p.montant : part(p.montant, lendemain, p.periode_au, p.periode_du, p.periode_au) }, rs);
        }
      }
    }
    // montant non vérifié sur le texte : cause même sans élément (jamais « egal » sur une pièce au montant non vérifié)
    const ici = p.date <= fin ? '401' : '408';
    if (!pieceVerifiee(p) && !el[ici].some((/** @type {any} */ x) => x.cle === p.cle)) cause(ici, R('montant-non-verifie'), { cle: p.cle });
  }
  return sansEffet;
}

/** résultat sans calcul possible (exercice illisible) @param {any} cfg @param {string} r */
const sansCalcul = (cfg, r) => ({ version: VERSION_REGULARISATION, an: null, raisons: [r],
  comptes: Object.entries(cfg.comptes).map(([c, d]) => ({ compte: c, nom: /** @type {any} */ (d).nom, fec: null, appli: 0, statut: 'ecart', causes: [{ raison: r }], elements: [] })),
  od: [], pieces_sans_effet: [], compte: { egaux: 0, comptes: Object.keys(cfg.comptes).length, a_prouver: 0 } });

/**
 * @param {{ an: number, fec: any[] | null, fecComplet?: boolean, journauxOuverture: string[] | null, pieces?: any[] | null, lignes?: any[] | null,
 *   liens?: any[] | null, faitsGerant?: any[] | null, immobilisations?: string[] | null, sejours: any[] | null,
 *   sejoursComplets?: boolean, echeances: any[] | null, prets: string[] | null, echeancesCompletes?: boolean, biens: any[] | null,
 *   quotePart: string[] | null, cfg?: any }} e
 *   pieces : pièces rangées (exercice et suivant) ; lignes : lignes de banque (id, date, montant signé en centimes) ; liens :
 *   base-liens (piece, ligne | lignes, gerant { faits, part }) ; faitsGerant : lignes des comptes rendus des gérants { fait, date,
 *   montant } ; immobilisations : clés des pièces d'immobilisation ;
 *   sejours : { cle, bien, plateforme, debut, fin, net, brut, verse_le, lu, annule, raisons } (debut : arrivée, fin : départ ; brut lu = produit et commission) ; echeances : { cle, pret, ref, bien, du, au, interets, crd }
 *   (crd : capital restant dû lu après l'échéance ; lot A24a1 : part { num, den } du bien, raisons de la liste fermée) ; prets : prêts connus (tableaux d'amortissement rangés, identifiants texte) ;
 *   quotePart : biens dont la quote-part n'est pas prouvée ; *Complet(e)s : true seulement si la source est PROUVÉE complète.
 *   Aucune source n'a de valeur par défaut : absente (undefined ou null) = source-non-fournie ; illisible = entree-illisible.
 */
export function regularisationLmnp(e) {
  const E = champsDe(e);
  const cfg = E && E.cfg !== undefined && E.cfg !== ILLISIBLE ? E.cfg : CFG;
  const an = E ? E.an : undefined;
  if (!Number.isSafeInteger(an) || an < 1900 || an > 2099) return sansCalcul(cfg, R('exercice-illisible'));
  const val = (/** @type {string} */ k) => /** @type {Record<string, any>} */ (E)[k];
  const fin = `${an}-12-31`, debut = `${an}-01-01`;
  const dansAn = (/** @type {any} */ d) => dateOk(d) && d >= debut && d <= fin;
  /** @type {string[]} */ const raisons = [];
  const ajoute = (/** @type {string} */ r) => { if (!raisons.includes(r)) raisons.push(r); };
  const COMPTES = Object.keys(cfg.comptes);
  /** @type {Record<string, any[]>} */ const el = Object.fromEntries(COMPTES.map((c) => [c, []]));
  /** @type {Record<string, any[]>} */ const causes = Object.fromEntries(COMPTES.map((c) => [c, []]));
  const cause = (/** @type {string} */ c, /** @type {string} */ r, /** @type {any} */ x = {}) => causes[c].push({ raison: r, ...x });
  /** source d'un compte : absente = source-non-fournie, illisible = entree-illisible @param {string[]} cs @param {string} k */
  const source = (cs, k) => {
    const l = liste(val(k));
    if (l.etat === 'absent') for (const c of cs) cause(c, R('source-non-fournie'), { champ: k });
    if (l.etat === 'illisible') for (const c of cs) cause(c, R('entree-illisible'), { champ: k });
    return l;
  };

  // FEC : règle de compta/preuves/cessions.js (aucune ligne filtrée en silence)
  const lf = liste(val('fec'));
  if (lf.etat === 'absent') ajoute(R('fec-absent'));
  if (lf.etat === 'illisible') ajoute(R('fec-illisible'));
  if (lf.etat === 'ok' && val('fecComplet') !== true) ajoute(R('fec-non-complet'));
  const lues = lf.v.map(lireLigneFec);
  if (lues.some((x) => x.raisons.length)) ajoute(R('fec-illisible'));
  const ok = lues.filter((x) => !x.raisons.length).map((x, i) => ({ .../** @type {any} */ (x.ligne), rang: i }));
  if (ok.some((l) => !dansAn(l.date))) ajoute(R('ligne-hors-exercice'));
  if (lf.etat === 'ok' && !ok.some((l) => dansAn(l.date))) ajoute(R('fec-vide'));
  const lj = liste(val('journauxOuverture'));
  const jo = lj.v.map(codeJournal);
  if (lj.etat !== 'ok' || !jo.length || jo.some((j) => !j)) ajoute(R('journaux-ouverture-absents'));
  const ouv = new Set(jo.filter(Boolean));
  const jc = new Set((Array.isArray(cfg.journaux_cloture) ? cfg.journaux_cloture : []).map(codeJournal).filter(Boolean));

  // quote-part : liste des biens dont la quote-part n'est pas prouvée (absente ou illisible : tout élément à prouver)
  const lq = liste(val('quotePart')), lb = liste(val('biens'));
  const qpLue = lq.etat === 'ok' && lq.v.every(cleOk) && lb.etat === 'ok';
  if (lq.etat === 'absent' || lb.etat === 'absent') ajoute(R('source-non-fournie'));
  if (lq.etat === 'illisible' || lb.etat === 'illisible' || (lq.etat === 'ok' && !lq.v.every(cleOk))) ajoute(R('entree-illisible'));
  const qp = new Set(qpLue ? lq.v.map(nom) : []);
  // lot A-5a-2b2b : noms connus des biens (id, nom, nomCourt) ; mots présents dans les noms de deux biens ou plus (ville, type de
  // logement) : jamais distinctifs pour apparier le 418
  /** @type {Set<string>} */ const connus = new Set(); /** @type {Map<string, number>} */ const nbMot = new Map();
  for (const b0 of lb.v) {
    const b = copie(b0);
    if (!b) { ajoute(R('entree-illisible')); continue; }
    const ns = [b.id, b.nom, b.nomCourt].filter(cleOk);
    for (const n of ns) connus.add(nom(n));
    for (const m of new Set(ns.flatMap((n) => motsDuVendeur(String(n))))) nbMot.set(m, (nbMot.get(m) || 0) + 1);
    if (ns.some((n) => qp.has(nom(n)))) for (const n of ns) qp.add(nom(n));
  }
  // entrée de quotePart sans bien correspondant dans la liste des biens : cause, jamais ignorée
  if (qpLue && lq.v.some((q) => !connus.has(nom(q)))) ajoute(R('quote-part-bien-inconnu'));
  /** raisons de quote-part d'un élément rattaché au bien b (bien non vide absent de la liste des biens lue : bien-inconnu) @param {any} b */
  const rsQp = (b) => (!cleOk(b) ? [R('bien-non-lu')] : [...(lb.etat === 'ok' && !connus.has(nom(b)) ? [R('bien-inconnu')] : []),
    ...(!qpLue || qp.has(nom(b)) ? [R('quote-part-a-prouver')] : [])]);
  const genre = new Set([...(Array.isArray(cfg.mots_generiques) ? cfg.mots_generiques : []), ...MOTS_METIER]);
  const motsDe = (/** @type {any[]} */ xs) => [...new Set(xs.filter(cleOk).flatMap((x) => motsDuVendeur(String(x).split('(')[0])).filter((m) => m.length >= 4 && !genre.has(m)))];
  const prorataLu = !!(cfg.prorata && cfg.prorata.lue === true), defLue = cfg.comptes_source_lue === true;
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  const elem = (/** @type {string} */ c, /** @type {any} */ x, /** @type {string[]} */ rs0) => {
    if (!Number.isSafeInteger(x.montant) || x.montant <= 0) { cause(c, R('part-nulle'), { cle: x.cle }); return; } // jamais jeté en silence
    const rs = [...new Set([...rs0, ...(defLue || cfg.comptes[c].source_lue === true ? [] : [R('definition-source-non-lue')])])];
    el[c].push({ ...x, statut: rs.length ? 'a-prouver' : 'prouve', raisons: rs });
  };

  const sansEffet = piecesRegul({ val, source, fin, debut, cfg, cause, elem, el, rsQp, prorataLu, motsDe });

  // 418 : séjours dont des nuits sont passées au 31/12, versés après
  const ls = source(['418'], 'sejours');
  if (ls.etat === 'ok' && val('sejoursComplets') !== true) cause('418', R('sejours-non-complets'));
  const sj = ls.v.map(copie);
  const dblS = doublons(sj), lendemain = `${an + 1}-01-01`, d418 = cfg.comptes['418'];
  // lot A-5a-2b2b : mots de plateforme (de tout séjour) et mots communs à deux biens exclus de l'appariement du 418
  const motsPf = new Set(sj.filter((s) => s && cleOk(s.plateforme)).flatMap((/** @type {any} */ s) => motsDuVendeur(String(s.plateforme))));
  const mots418 = (/** @type {any} */ b) => motsDe([b]).filter((m) => !motsPf.has(m) && (nbMot.get(m) || 0) < 2);
  for (const s of sj) {
    if (!s) { cause('418', R('sejour-non-lu')); continue; }
    if (dblS.has(s.cle)) { cause('418', R('cle-en-double'), { cle: s.cle }); continue; }
    if (s.lu !== true || !cleOk(s.cle) || !dateOk(s.fin) || !Number.isSafeInteger(s.net)) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    const v = s.verse_le, vOk = dateOk(v);
    if (v != null && !vOk) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    const rx = liste(s.raisons), brutLu = s.brut != null;
    if ((s.debut != null && (!dateOk(s.debut) || s.debut >= s.fin)) || (brutLu && (!Number.isSafeInteger(s.brut) || s.brut < s.net)) || rx.etat === 'illisible' || !rx.v.every((k) => RAISONS_SEJOUR.includes(k))) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    const nonVerse = v == null || v > fin, suivant = s.debut != null && s.debut > fin;
    // cas prévus hors exercice, sans cause : séjour commencé après le 31/12 et non versé au 31/12 ; séjour d'avant soldé au 31/12
    if (suivant && nonVerse) continue;
    if (s.fin <= debut && vOk && v <= fin) continue;
    if ((s.annule != null && s.annule !== false) || s.net <= 0) { cause('418', R('sejour-annule'), { cle: s.cle }); continue; }
    if (v == null) { cause('418', R('versement-absent'), { cle: s.cle, montant: s.net }); continue; }
    // départ après le 01/01 sans jour d'arrivée : nuits de l'exercice inconnues, jamais ignoré en silence
    if (s.fin > lendemain && nonVerse && s.debut == null) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    if (s.fin <= debut || (s.fin > lendemain && !nonVerse)) { cause('418', R('sejour-hors-cas'), { cle: s.cle, montant: s.net }); continue; }
    if (!nonVerse) continue; // versé au plus tard le 31/12 : pas de produit à recevoir
    const total = s.debut == null ? 1 : jour(s.fin) - jour(s.debut), passees = s.fin <= lendemain ? total : jour(lendemain) - jour(s.debut);
    const partDe = (/** @type {number} */ m) => partNuits(m, passees, total), montant = partDe(s.net), produit = brutLu ? partDe(s.brut) : null;
    elem('418', { cle: s.cle, piece: s.cle, montant, mots: mots418(s.bien), contrepartie: brutLu ? d418.compte_produit : null,
      ...(s.debut == null ? {} : { nuits_passees: passees, nuits_total: total }), ...(produit === null ? {} : { produit, commission: produit - montant }) },
    [...rsQp(s.bien), ...(passees === total || prorataLu || d418.prorata_lu === true ? [] : [R('prorata-source-non-lue')]), ...rx.v]);
  }

  // 1648 : intérêts courus de l'échéance qui couvre le 31/12, prêt par prêt
  const le = source(['1648'], 'echeances'), lp = source(['1648'], 'prets');
  if (le.etat === 'ok' && lp.etat === 'ok' && val('echeancesCompletes') !== true) cause('1648', R('echeances-non-completes'));
  /** @type {Map<string, any[]>} */ const parPret = new Map();
  lp.v.forEach((p, rang) => {
    if (!cleOk(p)) { cause('1648', R('pret-illisible'), { rang }); return; }
    if (parPret.has(p)) cause('1648', R('cle-en-double'), { pret: p });
    parPret.set(p, []);
  });
  const ec = le.v.map(copie);
  const dblE = doublons(ec);
  for (const x of ec) {
    if (x && cleOk(x.pret) && !parPret.has(x.pret)) parPret.set(x.pret, []);
    if (x && dblE.has(x.cle)) { cause('1648', R('cle-en-double'), { cle: x.cle }); continue; }
    if (!x || !cleOk(x.cle) || !cleOk(x.pret) || !dateOk(x.du) || !dateOk(x.au) || x.du >= x.au || !Number.isSafeInteger(x.interets) || x.interets < 0) {
      cause('1648', R('echeance-illisible'), { cle: x ? x.cle : undefined }); continue;
    }
    /** @type {any[]} */ (parPret.get(x.pret)).push(x);
  }
  for (const [pret, es] of parPret) {
    const couvre = es.filter((x) => x.du <= fin && x.au > fin);
    if (couvre.length > 1) { cause('1648', R('echeance-chevauchement'), { pret }); continue; }
    if (!couvre.length) {
      // remboursé : la DERNIÈRE échéance connue (seule à sa date de fin), finie au plus tard le 31/12, a un capital restant dû lu à 0
      const der = es.length ? es.reduce((m, x) => (x.au > m ? x.au : m), es[0].au) : null;
      const derniers = es.filter((x) => x.au === der);
      if (!(der !== null && der <= fin && derniers.length === 1 && derniers[0].crd === 0)) cause('1648', R('echeance-31-12-absente'), { pret });
      continue;
    }
    const x = couvre[0];
    // lot A-5a-2b2b : capital restant dû lu à 0 sur une échéance antérieure, puis une échéance qui couvre le 31/12 : tableau contradictoire
    if (es.some((y) => y !== x && y.crd === 0 && y.au <= x.du)) { cause('1648', R('tableau-pret-contradictoire'), { pret }); continue; }
    // lot A24a1 : aucun intérêt ou aucun jour couru (échéance du 31/12) = rien à passer, sans cause ; part du bien (fraction exacte) et
    // prorata en un seul arrondi ; raisons de la source (liste fermée) gardées avec l'élément
    const jc0 = jour(fin) - jour(x.du), sur = jour(x.au) - jour(x.du), q = x.part == null ? { num: 1, den: 1 } : copie(x.part), rx = liste(x.raisons);
    const haut = q && !refusPart(q) && Number.isSafeInteger(q.num) ? 2 * x.interets * q.num * jc0 : NaN, bas = q ? q.den * sur : NaN;
    if (!Number.isSafeInteger(haut + bas) || rx.etat === 'illisible' || !rx.v.every((k) => RAISONS_ECHEANCE.includes(k))) { cause('1648', R('echeance-illisible'), { cle: x.cle }); continue; }
    if (haut === 0) continue;
    const d1648 = cfg.comptes['1648'];
    elem('1648', { cle: x.cle, piece: x.cle, montant: Math.floor((haut + bas) / (2 * bas)), mots: motsDe([x.ref]), contrepartie: cfg.compte_interets },
      [...rsQp(x.bien), ...(prorataLu || d1648.prorata_lu === true ? [] : [R('prorata-source-non-lue')]), ...rx.v]);
  }

  // comparaison au FEC : solde au 31/12 ; écritures de clôture appariées par montant ET mot distinctif, un seul candidat
  const comptes = Object.entries(cfg.comptes).map(([c, d]) => {
    const du = ok.filter((l) => d.prefixes.some((/** @type {string} */ p) => l.compte.startsWith(p)) && dansAn(l.date));
    const signe = d.sens === 'credit' ? -1 : 1, v = (/** @type {any} */ l) => signe * (l.debit - l.credit);
    const fecSolde = lf.etat === 'ok' ? du.reduce((s, l) => s + v(l), 0) : null;
    /** @type {any[]} */ const cs = [...raisons.map((r) => ({ raison: r }))];
    if (!traites.has(c)) {
      cs.push({ raison: R('non-traite-ce-lot') });
      return { compte: c, nom: d.nom, fec: fecSolde, appli: 0, statut: 'ecart', causes: cs, elements: [] };
    }
    cs.push(...causes[c]);
    const parSolde = d.comparaison === 'solde';
    const clotures = parSolde ? [] : du.filter((l) => l.date === fin && !ouv.has(l.journal) && (!jc.size || jc.has(l.journal)) && v(l) > 0);
    if (d.extourne === true && du.some((l) => ouv.has(l.journal) && l.debit - l.credit !== 0)) cs.push({ raison: R('extourne-non-branchee') });
    const cand = (/** @type {any} */ x) => clotures.filter((l) => v(l) === x.montant && x.mots.some((/** @type {string} */ m) => ` ${net(l.libelle)} `.includes(` ${m} `)));
    /** @type {Map<number, number>} */ const nbParLigne = new Map();
    for (const x of el[c]) for (const l of cand(x)) nbParLigne.set(l.rang, (nbParLigne.get(l.rang) || 0) + 1);
    const prises = new Set();
    for (const x of el[c]) {
      const cx = cand(x), f = cx.length === 1 && nbParLigne.get(cx[0].rang) === 1 ? cx[0] : null;
      if (f) prises.add(f.rang);
      x.ecriture = f ? (cleOk(f.cle) ? f.cle : `rang-${f.rang}`) : null;
      if (x.statut !== 'prouve') for (const r of x.raisons) cs.push({ raison: r, cle: x.cle, montant: x.montant });
      else if (!f && !parSolde) cs.push({ raison: cx.length ? R('appariement-ambigu') : R('piece-sans-ecriture-cabinet'), cle: x.cle, montant: x.montant });
    }
    for (const l of clotures) if (!prises.has(l.rang)) cs.push({ raison: nbParLigne.get(l.rang) ? R('appariement-ambigu') : R('ecriture-cabinet-sans-piece'), cle: l.cle, montant: v(l) });
    const appli = el[c].filter((x) => x.statut === 'prouve').reduce((s, x) => s + x.montant, 0);
    if (!cs.length && fecSolde !== appli) cs.push({ raison: R('ecart-montant') });
    return { compte: c, nom: d.nom, fec: fecSolde, appli, statut: !cs.length && fecSolde === appli ? 'egal' : 'ecart', causes: cs,
      elements: el[c].map(({ mots: _m, ...x }) => x) };
  });
  // écritures de clôture pour le moteur commun (date de clôture ; contrepartie lue, sinon compte d'attente) ; « à prouver » = raison
  const od = Object.entries(cfg.comptes).flatMap(([c, d]) => el[c].map((x) => {
    const contre = x.contrepartie || cfg.compte_attente, m = x.montant, st = x.statut === 'prouve' ? 'prouve' : 'a-prouver';
    const rx = st === 'prouve' ? null : x.raisons[0];
    const avant = d.compte_od_avant, reg = { compte: avant && an < avant.exercice ? avant.compte : d.compte_od, debit: d.sens === 'debit' ? m : 0, credit: d.sens === 'credit' ? m : 0, statut: st, raison: rx };
    const cpOk = st === 'prouve' && !!x.contrepartie;
    const cp = { compte: contre, debit: d.sens === 'credit' ? m : 0, credit: d.sens === 'debit' ? m : 0, statut: cpOk ? 'prouve' : 'a-prouver',
      raison: cpOk ? null : rx || R('contrepartie-non-lue') };
    // lot A24b : produit au brut, commission retenue par la plateforme en charge
    if (x.produit != null) cp.credit = x.produit;
    const com = x.commission > 0 ? [{ ...cp, compte: d.compte_commission, debit: x.commission, credit: 0 }] : [];
    return { journal: cfg.journal_od, date: fin, piece: x.piece, lib: `${d.nom}`, source: `regul-${c}-${x.cle}`, lignes: [reg, ...com, cp] };
  }));
  return { version: VERSION_REGULARISATION, an, raisons, comptes, od, pieces_sans_effet: sansEffet,
    compte: { egaux: comptes.filter((x) => x.statut === 'egal').length, comptes: comptes.length, a_prouver: comptes.reduce((s, x) => s + x.elements.filter((/** @type {any} */ y) => y.statut !== 'prouve').length, 0) } };
}

/**
 * Test bloquant (action 24) : RECALCULE le résultat complet depuis les entrées et exige l'égalité stricte (statuts, raisons, causes,
 * éléments, écritures, totaux) ; puis contrôle la forme : chaque compte de la config présent une fois ; « egal » seulement au
 * centime, sans cause, pour un compte traité ; sinon « ecart » avec au moins une cause de la liste fermée ; appli = somme des
 * éléments prouvés ; élément prouvé = pièce et montant > 0. Rend la liste des manquements (vide = conforme), jamais une exception.
 * @param {any} r résultat à contrôler @param {any} e entrées de regularisationLmnp (les mêmes)
 */
export function controlerRegularisation(r, e) {
  /** @type {string[]} */ const err = [];
  const E = champsDe(e);
  if (!E) return ['entrées absentes ou illisibles : rien n\'est contrôlé'];
  const cfg = E.cfg !== undefined && E.cfg !== ILLISIBLE ? E.cfg : CFG;
  try {
    if (JSON.stringify(r) !== JSON.stringify(regularisationLmnp(e))) err.push('résultat différent du recalcul depuis les entrées (statuts, raisons, causes, éléments, écritures, totaux)');
  } catch { return ['résultat illisible ou recalcul impossible']; }
  // lot A-5a-2b2b : résultat absent ou de forme illisible (null, compte null…) = manquement, jamais une exception
  if (!r || typeof r !== 'object') return [...err, 'résultat absent ou illisible'];
  try { formeDe(r, cfg, err); } catch { err.push('résultat de forme illisible'); }
  return err;
}

/** contrôle de forme du résultat (manquements ajoutés à err) @param {any} r @param {any} cfg @param {string[]} err */
function formeDe(r, cfg, err) {
  const dans = (/** @type {any} */ k) => typeof k === 'string' && own(cfg.raisons, k);
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  for (const k of Array.isArray(r.raisons) ? r.raisons : []) if (!dans(k)) err.push(`raison hors liste fermée : ${k}`);
  const vus = (Array.isArray(r.comptes) ? r.comptes : []).map((/** @type {any} */ c) => c && c.compte);
  for (const c of Object.keys(cfg.comptes)) if (vus.filter((/** @type {any} */ x) => x === c).length !== 1) err.push(`${c} : compte absent ou en double`);
  for (const c of Array.isArray(r.comptes) ? r.comptes : []) {
    if (!c || typeof c !== 'object') { err.push('compte illisible'); continue; }
    const els = Array.isArray(c.elements) ? c.elements : [], cs = Array.isArray(c.causes) ? c.causes : [];
    const somme = els.filter((/** @type {any} */ x) => x && x.statut === 'prouve').reduce((s, /** @type {any} */ x) => s + x.montant, 0);
    if (c.appli !== somme) err.push(`${c.compte} : total de l'appli différent de la somme des éléments prouvés`);
    if (c.statut === 'egal') {
      if (!traites.has(c.compte)) err.push(`${c.compte} : compte non traité à ce lot dit égal`);
      if (!Number.isSafeInteger(c.fec) || c.fec !== c.appli || cs.length) err.push(`${c.compte} : égal sans égalité au centime`);
    } else if (c.statut !== 'ecart') err.push(`${c.compte} : statut inconnu`);
    else if (!cs.length) err.push(`${c.compte} : écart sans cause`);
    for (const x of cs) if (!x || !dans(x.raison)) err.push(`${c.compte} : cause hors liste fermée (${x && x.raison})`);
    for (const x of els) {
      if (!x || typeof x !== 'object') { err.push(`${c.compte} : élément illisible`); continue; }
      const ers = Array.isArray(x.raisons) ? x.raisons : [];
      if (!Number.isSafeInteger(x.montant) || x.montant <= 0) err.push(`${c.compte} ${x.cle} : montant illisible ou négatif`);
      if (x.statut === 'prouve' && (!x.piece || ers.length)) err.push(`${c.compte} ${x.cle} : prouvé sans pièce`);
      if (x.statut !== 'prouve' && !ers.length) err.push(`${c.compte} ${x.cle} : à prouver sans raison`);
      for (const y of ers) if (!dans(y)) err.push(`${c.compte} ${x.cle} : raison hors liste fermée (${y})`);
    }
  }
  for (const o of Array.isArray(r.od) ? r.od : []) for (const y of o && Array.isArray(o.lignes) ? o.lignes : [null]) if (!y || y.statut !== 'prouve' && !dans(y.raison)) err.push(`${o && o.source} : ligne à prouver sans raison de la liste fermée`);
}
