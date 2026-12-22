// Lots A-5a-2b1 et A-5a-2b2, action 24 (feuille de route LMNP 2025 : clôture ; docs/PLAN-RECONSTRUCTION.md, étape 6). Fonction pure, sans
// réseau ni IA ; non branchée (branchement à un lot suivant, avec l'adaptateur des séjours lus et des échéances des tableaux de
// prêt). Règles et LISTE FERMÉE des raisons : config/fin-lmnp.json › regularisation ; toute raison passe par R('…') (test
// config ↔ code dans les deux sens, sans filtre). Rien n'est deviné : tout séjour ou échéance fourni qui n'entre dans aucun cas
// prévu produit une cause, jamais « egal » 0 en silence.
//  - 401 : pièce de dépense (cfg.types_pieces) datée au plus tard le 31/12 (reçue) dont le paiement lu n'est pas entier au 31/12 ;
//  - 408 : pièce de dépense datée après le 31/12 (non parvenue) pour un service dont la période imprimée commence au plus tard le
//    31/12 (à cheval : prorata), même payée par un gérant ; sans période : periode-absente, jamais la date de la pièce ;
//  - 486 : pièce de dépense reçue dont la période imprimée court après le 31/12 ; sans période : periode-absente (486 possible) ;
//  Paiement (lot A-5a-2b2) : lignes de banque reliées (débits seulement, somme signée, une ligne ne paie qu'une pièce) ou lignes du
//  gérant, datées seulement par leur date LUE (faitsGerant : { fait, date, montant }) ; paiement illisible, non daté ou ligne
//  introuvable = cause, jamais « rien payé au 31/12 » ; part d'un appel commun = paiement-gerant-partiel.
//  - 418 : séjour fini dans l'exercice (date de fin lue), net lu > 0, non annulé, dont le versement lu tombe après le 31/12 ;
//  - 1688 : intérêts lus de l'échéance qui couvre le 31/12 (du ≤ 31/12 < au), courus du début de l'échéance au 31/12 (prorata) ;
//    tout prêt fourni (liste prets ou prêt d'une échéance) sans échéance qui couvre le 31/12 = cause par prêt, sauf capital
//    restant dû LU à 0 sur la DERNIÈRE échéance connue du prêt, finie au plus tard le 31/12 (prêt remboursé).
// Complétude (relecture 1) : une source n'est jamais prise pour complète sans drapeau à true (fecComplet, sejoursComplets,
// echeancesCompletes ; false par défaut, comme banqueComplete/fecComplet des cessions) : sinon cause fermée, jamais « egal ».
// Entrées (relecture 1, principe c) : chaque champ lu une seule fois par copie de ses propriétés propres de données ; Proxy,
// accesseur (getter) ou élément illisible = entrée illisible avec sa cause, jamais une exception.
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

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_REGULARISATION = 'regularisation-6';
const PROPRE = Object.prototype.hasOwnProperty;
const own = (/** @type {any} */ o, /** @type {string} */ k) => !!o && PROPRE.call(o, k);
/** raison de la liste fermée (jette si absente : jamais une raison hors config ; erreur de code, jamais d'entrée) @param {string} k */
const R = (k) => { if (!own(CFG.raisons, k)) throw new Error(`raison hors liste fermée : ${k}`); return k; };
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const nom = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const cleOk = (/** @type {any} */ k) => typeof k === 'string' && k.trim() !== '';
const ILLISIBLE = Symbol('illisible');
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);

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

/** paiement lu d'une pièce : { etat: aucun | paye | illisible | gerant-partiel | gerant-non-date, pb[], avant, apres, avantExercice }
 * @param {any} p @param {any} x lien @param {{ ligneDe: Map<string, any>, usage: Map<string, number>, gDe: Map<string, any> | null, fin: string, debut: string }} c */
function paiementDe(p, x, { ligneDe, usage, gDe, fin, debut }) {
  const ids = !x ? [] : Array.isArray(x.lignes) && x.lignes.length ? x.lignes : x.ligne ? [x.ligne] : [];
  const gx = x && objet(x.gerant) && Array.isArray(x.gerant.faits) && x.gerant.faits.length ? x.gerant : null;
  /** @type {string[]} */ const pb = [];
  if (gx && ids.length) pb.push(R('paiement-different'));
  if (ids.some((/** @type {string} */ i) => (usage.get(i) || 0) > 1)) pb.push(R('ligne-partagee'));
  /** @type {{ date: string, montant: number }[]} */ let pay = [];
  if (ids.length) {
    const ls = ids.map((/** @type {string} */ i) => ligneDe.get(i));
    if (!ls.every((/** @type {any} */ l) => l && dateOk(l.date) && Number.isSafeInteger(l.montant))) return { etat: 'illisible', pb, avant: 0, apres: 0, avantExercice: false };
    if (ls.some((/** @type {any} */ l) => l.montant >= 0)) pb.push(R('paiement-non-debit'));
    pay = ls.map((/** @type {any} */ l) => ({ date: l.date, montant: -l.montant }));
  } else if (gx) {
    if (gx.part != null) return { etat: 'gerant-partiel', pb, avant: 0, apres: 0, avantExercice: false };
    // date LUE sur la ligne du compte rendu (jamais le mois seul) ; montants lus, sinon tous du même côté du 31/12
    const fs = gx.faits.map((/** @type {any} */ f) => (gDe ? gDe.get(f) : undefined));
    if (!fs.every((/** @type {any} */ f) => objet(f) && dateOk(f.date))) return { etat: 'gerant-non-date', pb, avant: 0, apres: 0, avantExercice: false };
    if (fs.every((/** @type {any} */ f) => Number.isSafeInteger(f.montant) && f.montant > 0)) pay = fs.map((/** @type {any} */ f) => ({ date: f.date, montant: f.montant }));
    else if (fs.every((/** @type {any} */ f) => f.date <= fin) || fs.every((/** @type {any} */ f) => f.date > fin)) pay = [{ date: fs.map((/** @type {any} */ f) => f.date).sort()[0], montant: p.montant }];
    else return { etat: 'gerant-non-date', pb, avant: 0, apres: 0, avantExercice: false };
  } else return { etat: 'aucun', pb, avant: 0, apres: 0, avantExercice: false };
  const avant = pay.filter((l) => l.date <= fin).reduce((t, l) => t + l.montant, 0), apres = pay.filter((l) => l.date > fin).reduce((t, l) => t + l.montant, 0);
  if (!pb.length && Number.isSafeInteger(p.montant) && avant + apres > p.montant) pb.push(R('paiement-different'));
  return { etat: 'paye', pb, avant, apres, avantExercice: pay.some((l) => l.date < debut) };
}

/** 401, 408, 486 depuis les pièces rangées ; rend les clés des pièces sans effet (devis, attestation…) non reliées à un paiement
 * @param {any} e */
function piecesRegul({ pieces, lignes, liens, faitsGerant, immobilisations, fin, debut, cfg, cause, elem, enQp, prorataLu, motsDe }) {
  /** @type {string[]} */ const sansEffet = [];
  if (!Array.isArray(immobilisations)) cause('401', R('source-non-fournie'));
  if (!Array.isArray(pieces) || !Array.isArray(lignes) || !Array.isArray(liens)) { for (const c of ['401', '408', '486']) cause(c, R('source-non-fournie')); return sansEffet; }
  const immo = new Set(Array.isArray(immobilisations) ? immobilisations : []);
  /** @type {Map<string, any>} */ const lienDe = new Map(liens.filter((x) => objet(x) && x.piece).map((x) => [x.piece, x]));
  /** @type {Map<string, any>} */ const ligneDe = new Map(lignes.filter((l) => objet(l) && l.id).map((l) => [l.id, l]));
  const gDe = Array.isArray(faitsGerant) ? new Map(faitsGerant.filter((f) => objet(f) && f.fait).map((f) => [f.fait, f])) : null;
  /** @type {Map<string, number>} */ const usage = new Map();
  for (const x of lienDe.values()) for (const i of new Set(!x ? [] : Array.isArray(x.lignes) && x.lignes.length ? x.lignes : x.ligne ? [x.ligne] : [])) usage.set(i, (usage.get(i) || 0) + 1);
  const dbl = doublons(pieces);
  const commeRaison = (/** @type {string} */ etat) => (etat === 'illisible' ? R('paiement-illisible') : etat === 'gerant-partiel' ? R('paiement-gerant-partiel') : R('paiement-gerant-non-date'));
  for (const p of pieces) {
    if (!objet(p) || !cleOk(p.cle) || typeof p.domaine !== 'string' || !p.domaine) { for (const c of ['401', '408', '486']) cause(c, R('piece-illisible'), { cle: objet(p) ? p.cle : undefined }); continue; }
    if (p.domaine !== 'lmnp') continue; // autre entité : hors champ prévu
    const dOk = dateOk(p.date), ou = !dOk ? ['401', '408', '486'] : p.date <= fin ? ['401', '486'] : ['408'];
    if (dbl.has(p.cle)) { for (const c of ou) cause(c, R('cle-en-double'), { cle: p.cle }); continue; }
    const x = lienDe.get(p.cle), relie = !!x && ((Array.isArray(x.lignes) && x.lignes.length > 0) || !!x.ligne || objet(x.gerant));
    const effet = own(cfg.types_pieces, p.type) ? cfg.types_pieces[p.type] : null;
    if (effet === 'sans-effet' && !relie) { sansEffet.push(p.cle); continue; }
    if (effet !== 'depense') { for (const c of ou) cause(c, R('type-non-traite'), { cle: p.cle, type: p.type }); continue; }
    if (!dOk) { for (const c of ou) cause(c, R('date-illisible'), { cle: p.cle }); continue; }
    if (!Number.isSafeInteger(p.montant) || p.montant <= 0) { for (const c of ou) cause(c, R('montant-illisible'), { cle: p.cle }); continue; }
    const aPer = p.periode_du != null || p.periode_au != null;
    const perOk = aPer && dateOk(p.periode_du) && dateOk(p.periode_au) && p.periode_du <= p.periode_au;
    const pa = paiementDe(p, x, { ligneDe, usage, gDe, fin, debut });
    const bloque = pa.etat !== 'aucun' && pa.etat !== 'paye';
    /** @type {string[]} */ const pb = [...pa.pb, ...(bloque ? [commeRaison(pa.etat)] : [])];
    /** @type {string[]} */ const commun = [];
    if (p.montant_verifie !== true) commun.push(R('montant-non-verifie'));
    if (enQp(p.bien || p.bien_du_dossier)) commun.push(R('quote-part-a-prouver'));
    const base = { cle: p.cle, piece: p.cle, mots: motsDe([p.vendeur]), contrepartie: null };
    const paye = pa.etat === 'paye' && !pb.length;
    const jours = (/** @type {string} */ a, /** @type {string} */ b) => jour(b) - jour(a) + 1;
    if (p.date <= fin) {
      // 401 : dette au 31/12 d'une pièce reçue
      if (paye && pa.avant >= p.montant) { /* payée en entier au 31/12 */ }
      else if (immo.has(p.cle)) cause('401', R('facture-immobilisation'), { cle: p.cle, montant: p.montant });
      else if (pb.length) elem('401', { ...base, montant: p.montant }, [...commun, ...pb]);
      else if (pa.etat === 'aucun') elem('401', { ...base, montant: p.montant }, [...commun, R('pieces-sans-paiement')]);
      else if (!pa.avant && pa.apres === p.montant) elem('401', { ...base, montant: p.montant }, commun);
      else elem('401', { ...base, montant: p.montant - pa.avant }, [...commun, R('paiement-partiel')]);
      // 486 : charge de l'exercice pour une période qui court après le 31/12
      if (!aPer) cause('486', R('periode-absente'), { cle: p.cle, montant: p.montant });
      else if (!perOk) cause('486', R('periode-illisible'), { cle: p.cle });
      else if (p.periode_au > fin) {
        const entier = p.periode_du > fin;
        const m = entier ? p.montant : Math.round(p.montant * (jour(p.periode_au) - jour(fin)) / jours(p.periode_du, p.periode_au));
        const rs = [...commun, ...pb];
        if (!entier && !prorataLu) rs.push(R('prorata-source-non-lue'));
        if (pa.etat === 'aucun') rs.push(R('pieces-sans-paiement'));
        else if (paye && pa.avant !== p.montant) rs.push(R('paiement-partiel'));
        if (pa.avantExercice) rs.push(R('paiement-avant-exercice'));
        elem('486', { ...base, montant: m }, rs);
      }
      continue;
    }
    // 408 : pièce non parvenue au 31/12 ; hors champ sans cause seulement si le paiement est LU et rien n'est payé au 31/12
    if (perOk && p.periode_du > fin && (pa.etat === 'aucun' || (paye && !pa.avant))) continue;
    if (!aPer) { cause('408', R('periode-absente'), { cle: p.cle, montant: p.montant }); continue; }
    if (!perOk) { cause('408', R('periode-illisible'), { cle: p.cle }); continue; }
    if (p.periode_du > fin) { cause('408', pb[0] || R('paiement-avant-facture'), { cle: p.cle }); continue; }
    if (immo.has(p.cle)) { cause('408', R('facture-immobilisation'), { cle: p.cle, montant: p.montant }); continue; }
    const entier = p.periode_au <= fin;
    const m = entier ? p.montant : Math.round(p.montant * jours(p.periode_du, fin) / jours(p.periode_du, p.periode_au));
    const rs = [...commun, ...pb];
    if (!entier && !prorataLu) rs.push(R('prorata-source-non-lue'));
    if (pa.etat === 'aucun') rs.push(R('pieces-sans-paiement'));
    else if (paye && pa.avant) rs.push(R('paiement-avant-facture'));
    else if (paye && pa.apres !== p.montant) rs.push(R('paiement-partiel'));
    elem('408', { ...base, montant: m }, rs);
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
 *   sejours : { cle, bien, plateforme, fin, net, verse_le, lu, annule } ; echeances : { cle, pret, ref, bien, du, au, interets, crd }
 *   (crd : capital restant dû lu après l'échéance) ; prets : prêts connus (tableaux d'amortissement rangés, identifiants texte) ;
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
  for (const b0 of lb.v) {
    const b = copie(b0);
    if (!b) { ajoute(R('entree-illisible')); continue; }
    const ns = [b.id, b.nom, b.nomCourt].filter(cleOk);
    if (ns.some((n) => qp.has(nom(n)))) for (const n of ns) qp.add(nom(n));
  }
  /** raisons de quote-part d'un élément rattaché au bien b @param {any} b */
  const rsQp = (b) => (!cleOk(b) ? [R('bien-non-lu')] : !qpLue || qp.has(nom(b)) ? [R('quote-part-a-prouver')] : []);
  const genre = new Set([...(Array.isArray(cfg.mots_generiques) ? cfg.mots_generiques : []), ...MOTS_METIER]);
  const motsDe = (/** @type {any[]} */ xs) => [...new Set(xs.filter(cleOk).flatMap((x) => motsDuVendeur(String(x).split('(')[0])).filter((m) => m.length >= 4 && !genre.has(m)))];
  const prorataLu = !!(cfg.prorata && cfg.prorata.lue === true), defLue = cfg.comptes_source_lue === true;
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  const elem = (/** @type {string} */ c, /** @type {any} */ x, /** @type {string[]} */ rs0) => {
    if (!Number.isSafeInteger(x.montant) || x.montant <= 0) { cause(c, R('part-nulle'), { cle: x.cle }); return; } // jamais jeté en silence
    const rs = [...new Set([...rs0, ...(defLue ? [] : [R('definition-source-non-lue')])])];
    el[c].push({ ...x, statut: rs.length ? 'a-prouver' : 'prouve', raisons: rs });
  };

  const enQp = (/** @type {any} */ b) => cleOk(b) && (!qpLue || qp.has(nom(b)));
  const sansEffet = piecesRegul({ pieces: val('pieces'), lignes: val('lignes'), liens: val('liens'), faitsGerant: val('faitsGerant'),
    immobilisations: val('immobilisations'), fin, debut, cfg, cause, elem, enQp, prorataLu, motsDe });

  // 418 : séjours finis dans l'exercice, versés après le 31/12
  const ls = source(['418'], 'sejours');
  if (ls.etat === 'ok' && val('sejoursComplets') !== true) cause('418', R('sejours-non-complets'));
  const sj = ls.v.map(copie);
  const dblS = doublons(sj);
  for (const s of sj) {
    if (!s) { cause('418', R('sejour-non-lu')); continue; }
    if (dblS.has(s.cle)) { cause('418', R('cle-en-double'), { cle: s.cle }); continue; }
    if (s.lu !== true || !cleOk(s.cle) || !dateOk(s.fin) || !Number.isSafeInteger(s.net)) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    const v = s.verse_le, vOk = dateOk(v);
    if (v != null && !vOk) { cause('418', R('sejour-non-lu'), { cle: s.cle }); continue; }
    // cas prévus hors exercice, sans cause : séjour de l'exercice suivant non versé au 31/12 ; séjour d'avant soldé au 31/12
    if (s.fin > fin && (v == null || v > fin)) continue;
    if (s.fin < debut && vOk && v <= fin) continue;
    if ((s.annule != null && s.annule !== false) || s.net <= 0) { cause('418', R('sejour-annule'), { cle: s.cle }); continue; }
    if (v == null) { cause('418', R('versement-absent'), { cle: s.cle, montant: s.net }); continue; }
    if (s.fin >= debut && s.fin <= fin) {
      if (v > fin) elem('418', { cle: s.cle, piece: s.cle, montant: s.net, mots: motsDe([s.bien]), contrepartie: null }, rsQp(s.bien));
      continue; // versé au plus tard le 31/12 : pas de produit à recevoir
    }
    cause('418', R('sejour-hors-cas'), { cle: s.cle, montant: s.net });
  }

  // 1688 : intérêts courus de l'échéance qui couvre le 31/12, prêt par prêt
  const le = source(['1688'], 'echeances'), lp = source(['1688'], 'prets');
  if (le.etat === 'ok' && lp.etat === 'ok' && val('echeancesCompletes') !== true) cause('1688', R('echeances-non-completes'));
  /** @type {Map<string, any[]>} */ const parPret = new Map();
  lp.v.forEach((p, rang) => {
    if (!cleOk(p)) { cause('1688', R('pret-illisible'), { rang }); return; }
    if (parPret.has(p)) cause('1688', R('cle-en-double'), { pret: p });
    parPret.set(p, []);
  });
  const ec = le.v.map(copie);
  const dblE = doublons(ec);
  for (const x of ec) {
    if (x && cleOk(x.pret) && !parPret.has(x.pret)) parPret.set(x.pret, []);
    if (x && dblE.has(x.cle)) { cause('1688', R('cle-en-double'), { cle: x.cle }); continue; }
    if (!x || !cleOk(x.cle) || !cleOk(x.pret) || !dateOk(x.du) || !dateOk(x.au) || x.du >= x.au || !Number.isSafeInteger(x.interets) || x.interets < 0) {
      cause('1688', R('echeance-illisible'), { cle: x ? x.cle : undefined }); continue;
    }
    /** @type {any[]} */ (parPret.get(x.pret)).push(x);
  }
  for (const [pret, es] of parPret) {
    const couvre = es.filter((x) => x.du <= fin && x.au > fin);
    if (couvre.length > 1) { cause('1688', R('echeance-chevauchement'), { pret }); continue; }
    if (!couvre.length) {
      // remboursé : la DERNIÈRE échéance connue (seule à sa date de fin), finie au plus tard le 31/12, a un capital restant dû lu à 0
      const der = es.length ? es.reduce((m, x) => (x.au > m ? x.au : m), es[0].au) : null;
      const derniers = es.filter((x) => x.au === der);
      if (!(der !== null && der <= fin && derniers.length === 1 && derniers[0].crd === 0)) cause('1688', R('echeance-31-12-absente'), { pret });
      continue;
    }
    const x = couvre[0];
    const m = Math.round(x.interets * (jour(fin) - jour(x.du)) / (jour(x.au) - jour(x.du)));
    elem('1688', { cle: x.cle, piece: x.cle, montant: m, mots: motsDe([x.ref]), contrepartie: cfg.compte_interets }, [...rsQp(x.bien), ...(prorataLu ? [] : [R('prorata-source-non-lue')])]);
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
    const reg = { compte: d.compte_od, debit: d.sens === 'debit' ? m : 0, credit: d.sens === 'credit' ? m : 0, statut: st, raison: rx };
    const cpOk = st === 'prouve' && !!x.contrepartie;
    const cp = { compte: contre, debit: d.sens === 'credit' ? m : 0, credit: d.sens === 'debit' ? m : 0, statut: cpOk ? 'prouve' : 'a-prouver',
      raison: cpOk ? null : rx || R('contrepartie-non-lue') };
    return { journal: cfg.journal_od, date: fin, piece: x.piece, lib: `${d.nom}`, source: `regul-${c}-${x.cle}`, lignes: [reg, cp] };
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
  const dans = (/** @type {any} */ k) => typeof k === 'string' && own(cfg.raisons, k);
  const traites = new Set(Array.isArray(cfg.comptes_traites) ? cfg.comptes_traites : []);
  for (const k of r.raisons || []) if (!dans(k)) err.push(`raison hors liste fermée : ${k}`);
  const vus = (r.comptes || []).map((/** @type {any} */ c) => c && c.compte);
  for (const c of Object.keys(cfg.comptes)) if (vus.filter((/** @type {any} */ x) => x === c).length !== 1) err.push(`${c} : compte absent ou en double`);
  for (const c of r.comptes || []) {
    const els = Array.isArray(c.elements) ? c.elements : [], cs = Array.isArray(c.causes) ? c.causes : [];
    const somme = els.filter((/** @type {any} */ x) => x.statut === 'prouve').reduce((s, /** @type {any} */ x) => s + x.montant, 0);
    if (c.appli !== somme) err.push(`${c.compte} : total de l'appli différent de la somme des éléments prouvés`);
    if (c.statut === 'egal') {
      if (!traites.has(c.compte)) err.push(`${c.compte} : compte non traité à ce lot dit égal`);
      if (!Number.isSafeInteger(c.fec) || c.fec !== c.appli || cs.length) err.push(`${c.compte} : égal sans égalité au centime`);
    } else if (c.statut !== 'ecart') err.push(`${c.compte} : statut inconnu`);
    else if (!cs.length) err.push(`${c.compte} : écart sans cause`);
    for (const x of cs) if (!x || !dans(x.raison)) err.push(`${c.compte} : cause hors liste fermée (${x && x.raison})`);
    for (const x of els) {
      const ers = Array.isArray(x.raisons) ? x.raisons : [];
      if (!Number.isSafeInteger(x.montant) || x.montant <= 0) err.push(`${c.compte} ${x.cle} : montant illisible ou négatif`);
      if (x.statut === 'prouve' && (!x.piece || ers.length)) err.push(`${c.compte} ${x.cle} : prouvé sans pièce`);
      if (x.statut !== 'prouve' && !ers.length) err.push(`${c.compte} ${x.cle} : à prouver sans raison`);
      for (const y of ers) if (!dans(y)) err.push(`${c.compte} ${x.cle} : raison hors liste fermée (${y})`);
    }
  }
  for (const o of r.od || []) for (const y of o.lignes || []) if (y.statut !== 'prouve' && !dans(y.raison)) err.push(`${o.source} : ligne à prouver sans raison de la liste fermée`);
  return err;
}
