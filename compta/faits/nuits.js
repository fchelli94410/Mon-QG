// Lot 31 (21/12/2026, plan v3 « pro » + ajouts M1 à M5) : nuits louées par bien et par mois, depuis la BASE seulement.
// Entrées : faits « abritel » (compta/faits/abritel.js) et « airbnb » (compta/faits/airbnb.js) des documents des jeux actifs
// rangés par le robot « Comptes intermédiaires » ; aucun CSV n'est relu. Sortie : jeu « nuits » (api/_faits.js), calculé par :
// - une règle de comptage : api/_lmnp_nuits.js › compterBien, importée (arrivée incluse, départ exclu, annulée = 0, plus de
//   30 nuits = moyenne durée hors des 120, même nuit deux fois = rouge, mois non couvert = incomplet) ;
// - une couverture MESURÉE dans les faits (moisCouvert, branche « abritel » et marge Airbnb mesurée) ; sinon « incomplet » ;
// - une table propriété ou annonce → bien : config/intermediaires.json (proprietes, annonces), rapprochée de config/lmnp.json
//   par memeBien ; plateformes de chaque bien : config/lmnp.json › biens[].nuits (abritel, airbnb, booking, conciergerie, manque) ;
// - statuts en liste fermée (config intermediaires.json › sources[].nuits.statuts) : hors liste = à vérifier, jamais compté ;
//   une réservation dont les lignes diffèrent (bien, statut, dates, nuitées imprimées) = douteuse.
// Lot A25 (22/12/2026) : séjours Booking lus dans les faits « booking-sejour » ; une plateforme dont les nuits ET le nombre de séjours lus
// égalent le relevé fiscal annuel (faits « releve-annuel ») est complète pour l'année (compta/faits/preuve-nuits.js) ; séjours directs
// déclarés par année en config = nuits à prouver, à la place des contrats.
// Plateforme listée sans fait (conciergerie, « manque ») et contrats (config lmnp.json › nuits.faits.autres) :
// « incomplet » avec la pièce à fournir. Fonctions pures.
import { createRequire } from 'node:module';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { compterBien, ecartJours, finDuMois, jourSuivant } from '../../api/_lmnp_nuits.js';
import { memeBien } from '../../api/_meme_bien.js';
import { valeurFiscale } from '../../api/_fiscalite.js';
import { dateLongue } from '../preuves/pieces.js';
import { lignesUniques } from './abritel.js';
import { bienDeAnnonce, PAYOUT } from './airbnb.js';
import { direAttendus, etatMois, sourceMois } from './booking-mois.js';
import { preuveAnnuelle, nuitsDirectes, piecesDe } from './preuve-nuits.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_NUITS = LECTEURS.nuits;
const ETATS = ['ok', 'annulee'];
const position = (/** @type {string} */ cle) => Number((/:o(\d+):/.exec(cle) || [])[1] ?? -1);
/** faits d'un document dans l'ordre du texte (la base les rend triés par clé) @param {[string, any][]} faits */
export const parPosition = (faits) => [...faits].sort(([a], [b]) => position(a) - position(b));
const dateReelle = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
const plus = (/** @type {string} */ d, /** @type {number} */ n) => { let x = d; for (let i = 0; i < n; i++) x = jourSuivant(x); return x; };

/** statuts en liste fermée : { <libellé imprimé> : ok | annulee } @param {any} s @param {string} quoi */
function statutsDe(s, quoi) {
  const st = s && s.nuits && s.nuits.statuts;
  if (!st || typeof st !== 'object' || Array.isArray(st) || !Object.keys(st).length || Object.values(st).some((v) => !ETATS.includes(String(v)))) throw new Error(`${quoi} : statuts des réservations absents de la configuration (nuits.statuts : { <libellé> : ok | annulee })`);
  return /** @type {Record<string, string>} */ (st);
}

/**
 * Réservations regroupées par n° : une version par (bien, arrivée, départ) ; lignes différentes (bien, statut, dates, nuitées
 * imprimées) = toutes les versions « inconnu » (douteuses : nuits à vérifier, jamais comptées en sûr).
 * @param {Map<string, any[]>} groupes @param {string} plateforme @param {Record<string, string>} statuts @param {number} an
 */
function sejoursDe(groupes, plateforme, statuts, an) {
  const touche = (/** @type {any} */ l) => l.arrivee <= `${an}-12-31` && l.depart > `${an}-01-01`;
  const out = [];
  for (const [code, lignes] of groupes) {
    if (!lignes.some(touche)) continue;
    const valeurs = (/** @type {string} */ k) => [...new Set(lignes.map((l) => String(l[k] ?? '')))];
    const differents = ['bien', 'statut', 'arrivee', 'depart', 'nuitees'].filter((k) => valeurs(k).length > 1);
    const vues = new Map();
    for (const l of lignes) {
      const k = `${l.bien}|${l.arrivee}|${l.depart}`;
      if (vues.has(k)) continue;
      const etat = differents.length ? 'inconnu' : Object.hasOwn(statuts, String(l.statut ?? '')) ? statuts[String(l.statut)] : 'inconnu';
      vues.set(k, { plateforme, code, bien: l.bien, arrivee: l.arrivee, depart: l.depart, nuitsLues: Number(l.nuitees), etat,
        statut: differents.length ? `lignes différentes (${differents.join(', ')}) : ${valeurs('statut').join(' / ')}` : String(l.statut ?? ''), source: l.cle });
    }
    out.push(...vues.values());
  }
  return out;
}

/**
 * Séjours Abritel lus dans les faits (exports dédoublonnés comme le jeu « abritel ») et couverture mesurée.
 * @param {number} an @param {{ doc: string, modifie: string | null, faits: [string, any][] }[]} exports @param {any} source config abritel
 */
export function sejoursAbritelFaits(an, exports, source) {
  const statuts = statutsDe(source, 'Abritel');
  const { uniques } = lignesUniques(exports.map((e) => ({ ...e, faits: parPosition(e.faits) })));
  /** @type {Map<string, any[]>} */ const groupes = new Map();
  /** @type {{ fait: string, bien: string | null, raison: string }[]} */ const aProuver = [];
  /** @type {Record<string, string>} */ const premier = {};
  let ecart = /** @type {number | null} */ (null), paiementMax = /** @type {string | null} */ (null), precedente = false;
  for (const { cle, v } of uniques) {
    const c = v.champs || {};
    const arrivee = c.arrivee ? dateLongue(c.arrivee) : null, depart = c.depart ? dateLongue(c.depart) : null;
    const bien = Object.hasOwn(source.proprietes || {}, String(c.propriete)) ? source.proprietes[String(c.propriete)] : null;
    // couverture : lignes POSITIVES datées seulement (un remboursement tardif n'élargit pas l'écart)
    if (dateReelle(v.date) && Number.isInteger(c.paiement) && c.paiement > 0) {
      if (!paiementMax || v.date > paiementMax) paiementMax = v.date;
      if (dateReelle(arrivee)) { const e = ecartJours(/** @type {string} */ (arrivee), v.date); ecart = ecart === null ? e : Math.max(ecart, e); }
      if (v.date.startsWith(`${an - 1}-`)) precedente = true;
      if (bien && v.date.startsWith(`${an}-`) && (!premier[bien] || v.date < premier[bien])) premier[bien] = v.date;
    }
    if (!dateReelle(arrivee) || !dateReelle(depart)) { aProuver.push({ fait: cle, bien, raison: 'Abritel : dates du séjour illisibles' }); continue; }
    if (!bien) { if (/** @type {string} */ (arrivee) <= `${an}-12-31` && /** @type {string} */ (depart) > `${an}-01-01`) aProuver.push({ fait: cle, bien: null, raison: 'Abritel : propriété inconnue de la configuration' }); continue; }
    if (!v.reference) { aProuver.push({ fait: cle, bien, raison: 'Abritel : n° de réservation absent' }); continue; }
    const g = groupes.get(v.reference) || []; g.push({ cle, bien, arrivee, depart, statut: c.statut, nuitees: c.nuitees }); groupes.set(v.reference, g);
  }
  return { sejours: sejoursDe(groupes, 'abritel', statuts, an), aProuver, couverture: { ecart, paiementMax, precedente, premier } };
}

/**
 * Séjours Airbnb lus dans les faits de l'export retenu par le jeu « airbnb » (le plus récent), date de l'export lue dans son nom,
 * marge MESURÉE (plus grand écart arrivée → date de la ligne, + 1 jour) ; aucune ligne datée = marge null (à prouver).
 * @param {number} an @param {{ doc: string, nom: string, faits: [string, any][] } | null} exp @param {any} source config airbnb
 */
export function sejoursAirbnbFaits(an, exp, source) {
  const statuts = statutsDe(source, 'Airbnb');
  const types = source.types, sejour = source.nuits && source.nuits.sejour;
  if (!types || !Array.isArray(sejour) || !sejour.length || sejour.some((t) => !Object.hasOwn(types, t))) throw new Error('Airbnb : types de ligne « séjour » absents de la configuration (nuits.sejour, pris dans la liste fermée « types »)');
  /** @type {{ fait: string | null, bien: string | null, raison: string }[]} */ const aProuver = [];
  if (!exp) return { sejours: [], aProuver, exportLe: null, marge: null, absent: true };
  const m = source.date_export ? new RegExp(source.date_export).exec(String(exp.nom || '')) : null;
  const exportLe = m && dateReelle(m[1]) ? m[1] : null;
  /** @type {Map<string, any[]>} */ const groupes = new Map();
  let ecart = /** @type {number | null} */ (null);
  for (const [cle, v] of parPosition(exp.faits)) {
    const c = v.champs || {}, type = c.type;
    if (type === PAYOUT) continue;
    const bien = bienDeAnnonce(source.annonces, v.libelle_imprime ?? null);
    // types en liste fermée (lot base 3h) : hors liste = à prouver ; type connu qui n'est pas un séjour = exclu avant le regroupement
    if (!Object.hasOwn(types, String(type ?? ''))) { aProuver.push({ fait: cle, bien, raison: 'Airbnb : type de ligne inconnu de la configuration (liste fermée « types »)' }); continue; }
    if (!sejour.includes(type)) continue;
    const arrivee = c.debut, depart = c.fin;
    if (!dateReelle(arrivee) || !dateReelle(depart)) { aProuver.push({ fait: cle, bien, raison: 'Airbnb : dates du séjour illisibles ou absentes' }); continue; }
    if (dateReelle(v.date)) { const e = ecartJours(arrivee, v.date); ecart = ecart === null ? e : Math.max(ecart, e); }
    if (!bien) { if (arrivee <= `${an}-12-31` && depart > `${an}-01-01`) aProuver.push({ fait: cle, bien: null, raison: 'Airbnb : annonce inconnue de la configuration (ou reconnue par plusieurs motifs)' }); continue; }
    if (!v.reference) { aProuver.push({ fait: cle, bien, raison: 'Airbnb : code de confirmation absent' }); continue; }
    const g = groupes.get(v.reference) || []; g.push({ cle, bien, arrivee, depart, statut: c.statut, nuitees: c.nuits }); groupes.set(v.reference, g);
  }
  return { sejours: sejoursDe(groupes, 'airbnb', statuts, an), aProuver, exportLe, marge: ecart === null ? null : Math.max(0, ecart) + 1, absent: false };
}

/**
 * Séjours Booking lus dans les faits des relevés de réservations ; bien = celui qui porte le n° d'établissement (config nuits.booking).
 * @param {number} an @param {any[]} pieces @param {any} regles config.pieces @param {any[]} biens @param {any[]} [releves] relevés mensuels (depuis 2026)
 */
export function sejoursBookingFaits(an, pieces, regles, biens, releves) {
  const lues = piecesDe(pieces, 'sejours', 'booking'), statuts = statutsDe({ nuits: regles }, 'Booking');
  /** @type {Map<string, any[]>} */ const groupes = new Map();
  /** @type {{ fait: string | null, bien: string | null, raison: string }[]} */ const aProuver = [];
  const mens = releves ? etatMois(an, releves, statuts) : null;
  if (mens) aProuver.push(...mens.raisons.map((raison) => ({ fait: null, bien: null, raison })));
  // une réservation présente dans les deux sortes de relevés = un seul groupe (son n°), comptée une fois
  for (const p of [...lues, ...(mens ? [{ illisible: null, faits: mens.lignes }] : [])]) {
    if (p.illisible) { aProuver.push({ fait: null, bien: null, raison: 'Booking : relevé des réservations illisible, à redéposer' }); continue; }
    for (const [cle, v] of parPosition(p.faits)) {
      // séjour du CSV annuel que le relevé arrêté de son mois de départ n'a pas : à vérifier (statut hors de la liste fermée)
      const absent = mens && p.illisible === null && lues.includes(p) && mens.mois[v.champs.depart.slice(0, 7)]?.etat === 'ok' && !mens.lignes.some(([, w]) => w.reference === v.reference);
      const c = absent ? { ...v.champs, statut: `${v.champs.statut} (absent du relevé mensuel)` } : v.champs, b = biens.find((x) => x.nuits && Array.isArray(x.nuits.booking) && x.nuits.booking.map(String).includes(String(c.etablissement)));
      if (!b) { if (c.arrivee <= `${an}-12-31` && c.depart > `${an}-01-01`) aProuver.push({ fait: cle, bien: null, raison: 'Booking : établissement inconnu de la configuration' }); continue; }
      const g = groupes.get(v.reference) || []; g.push({ cle, bien: b.id, arrivee: c.arrivee, depart: c.depart, statut: c.statut, nuitees: c.nuits }); groupes.set(v.reference, g);
    }
  }
  return { sejours: sejoursDe(groupes, 'booking', statuts, an), aProuver, // des relevés mensuels sont déposés : il n'en faut aucun manquant, même avec un CSV annuel (il peut ne porter qu'un autre bien)
    lus: (releves && releves.length && mens ? !mens.attendus.length : lues.length > 0) && !lues.some((p) => p.illisible), mens };
}
const plateformeDe = (/** @type {string} */ raison) => (raison.startsWith('Abritel') ? 'abritel' : raison.startsWith('Booking') ? 'booking' : 'airbnb');

/** plateformes d'un bien, lues telles quelles dans config/lmnp.json › biens[].nuits @param {any} n */
export const plateformesDe = (/** @type {any} */ n) => [...(n.abritel === true ? ['abritel'] : []), ...['airbnb', 'booking', 'conciergerie'].filter((k) => Array.isArray(n[k]) && n[k].length), ...(Array.isArray(n.manque) ? n.manque.map(String) : [])];

/**
 * Jeu « nuits » de l'exercice.
 * @param {number} an
 * @param {{ abritel: { jeux: string[], comparaison: any, exports: { doc: string, modifie: string | null, faits: [string, any][] }[] } | null,
 *   airbnb: { jeu: string | null, export: { doc: string, nom: string, faits: [string, any][] } | null } | null, pieces?: any[], releves_mois?: any[] }} entrees
 * @param {{ biens: any[], abritel: any, airbnb: any, autres: string[], pieces?: any }} config @param {Date} maintenant
 */
export function jeuNuits(an, entrees, config, maintenant) {
  const ab = entrees.abritel && entrees.abritel.jeux.length ? sejoursAbritelFaits(an, entrees.abritel.exports, config.abritel) : (statutsDe(config.abritel, 'Abritel'), null);
  const ai = entrees.airbnb && entrees.airbnb.jeu ? sejoursAirbnbFaits(an, entrees.airbnb.export, config.airbnb) : (sejoursAirbnbFaits(an, null, config.airbnb), null);
  const proprietes = /** @type {string[]} */ (Object.values(config.abritel.proprietes || {}));
  const comparaison = (entrees.abritel && entrees.abritel.comparaison) || {};
  const regles = config.pieces || null, pieces = (regles && entrees.pieces) || [];
  const bk = regles ? sejoursBookingFaits(an, pieces, regles, config.biens, entrees.releves_mois) : null;
  const aProuver = [...(ab ? ab.aProuver : []), ...(ai ? ai.aProuver : []), ...(bk ? bk.aProuver : [])];
  const biens = [];
  for (const b of config.biens.filter((x) => x.nuits)) {
    const n = b.nuits, plateformes = plateformesDe(n), sejours = [], sources = /** @type {any[]} */ ([]);
    const concerne = (/** @type {any} */ x) => (x.bien ? memeBien(x.bien, b.id) : plateformes.includes(plateformeDe(x.raison)));
    /** @type {any[]} */ const preuves = [];
    const raisons = aProuver.filter(concerne).map((x) => x.raison);
    /** année prouvée par le relevé fiscal annuel : preuve gardée, écart dit ; sinon la couverture mesurée reste la règle
     * @param {any} source @param {string} plateforme @param {string} nom @param {any[]} siens @param {boolean} lus @param {(r: string) => boolean} estDuBien */
    const prouver = (source, plateforme, nom, siens, lus, estDuBien) => {
      if (!regles) return source;
      const p = preuveAnnuelle({ an, plateforme, nom, pieces, estDuBien, sejours: siens, lus, doutes: aProuver.some((x) => concerne(x) && plateformeDe(x.raison) === plateforme) });
      preuves.push(p);
      if (p.raison) raisons.push(p.raison);
      return p.prouvee ? { ...source, anneeProuvee: an } : { ...source, aFournirAnnuel: p.a_fournir };
    };
    // ---- Abritel ----
    const abS = ab ? ab.sejours.filter((s) => memeBien(s.bien, b.id)) : [];
    if (abS.length && !plateformes.includes('abritel')) raisons.push('séjours Abritel lus pour ce bien, plateforme absente de config/lmnp.json › biens[].nuits');
    if (plateformes.includes('abritel') || abS.length) {
      sejours.push(...abS);
      const cleBien = proprietes.find((x) => memeBien(x, b.id)) || null;
      const totaux = cleBien ? Object.entries(comparaison).filter(([k]) => k.split(':')[1] === cleBien) : [];
      const debutProuve = totaux.length > 0 && totaux.every(([, x]) => x && x.ecart === 0);
      const cv = ab ? ab.couverture : null;
      const p = cv && cleBien && cv.premier[cleBien] ? Number(cv.premier[cleBien].slice(5, 7)) : 13;
      const moisDebut = debutProuve ? (cv && cv.precedente ? 1 : 2) : Math.max(2, p);
      const erreur = !ab ? 'export Abritel « Revenus » de l\'exercice rangé en faits (robot « Comptes intermédiaires »)' : !cleBien ? 'n° de propriété Abritel du bien absent de config/intermediaires.json' : cv && cv.ecart === null ? 'écart arrivée → paiement Abritel non mesurable (aucune ligne positive datée) : à prouver' : null;
      const s = prouver({ type: 'abritel', nom: 'export Abritel « Revenus » (faits)', erreur: !!erreur, ecart: cv ? cv.ecart : null, paiementMax: cv ? cv.paiementMax : null, moisDebut,
        aFournir: (/** @type {number} */ mois) => erreur || (mois < moisDebut ? (debutProuve ? 'export Abritel « Revenus » de l\'année précédente (séjours arrivés en décembre)' : 'début de l\'export Abritel non prouvé (totaux différents du FEC ou non comparés) : export Abritel de l\'année précédente, ou totaux égaux au FEC')
          : `export Abritel avec un paiement daté après le ${fr(plus(finDuMois(an, mois), Math.max(0, /** @type {number} */ (cv && cv.ecart))))}`) }, 'abritel', 'Abritel', abS, !!ab, (r) => memeBien(regles.codes_postaux[r], b.id));
      // lot nuits-directes-2026-1 : dès 2026 aucun fichier du cabinet à égaler ; début pas prouvé = le relevé fiscal annuel juge l'année
      sources.push(entrees.releves_mois && !erreur && !debutProuve && s.aFournirAnnuel ? { ...s, aFournir: s.aFournirAnnuel } : s);
    }
    // ---- Airbnb ----
    const aiS = ai ? ai.sejours.filter((s) => memeBien(s.bien, b.id)) : [];
    if (aiS.length && !plateformes.includes('airbnb')) raisons.push('séjours Airbnb lus pour ce bien, plateforme absente de config/lmnp.json › biens[].nuits');
    if (plateformes.includes('airbnb') || aiS.length) {
      sejours.push(...aiS);
      const erreur = !ai || ai.absent ? 'export Airbnb « Montant payé » rangé en faits (robot « Comptes intermédiaires »)' : !ai.exportLe ? 'date de l\'export Airbnb illisible dans son nom (motif date_export) : export daté à fournir' : ai.marge === null ? 'marge de versement Airbnb non mesurable (aucune réservation datée dans l\'export) : à prouver' : null;
      sources.push(prouver({ type: 'airbnb', nom: 'export Airbnb « Montant payé » (faits)', erreur: !!erreur, exportLe: ai ? ai.exportLe : null, marge: ai ? ai.marge : null,
        aFournir: (/** @type {number} */ mois) => erreur || `export Airbnb « Montant payé » fait après le ${fr(plus(finDuMois(an, mois), /** @type {number} */ (/** @type {any} */ (ai).marge) - 1))}` }, 'airbnb', 'Airbnb', aiS, !!ai && !ai.absent, (r) => memeBien(regles.annonces[r], b.id)));
    }
    // relevé annuel d'une plateforme que la config du bien ne liste pas : dit, jamais ignoré
    if (regles) for (const [k, nom, table] of [['abritel', 'Abritel', regles.codes_postaux], ['airbnb', 'Airbnb', regles.annonces]]) {
      if (!preuves.some((p) => p.plateforme === k) && piecesDe(pieces, 'annuel', k).some((p) => p.faits.some((/** @type {[string, any]} */ [, v]) => memeBien(table[v.reference], b.id) && v.champs.nuits > 0))) raisons.push(`relevé fiscal annuel ${nom} lu pour ce bien, plateforme absente de config/lmnp.json › biens[].nuits`);
    }
    // ---- plateformes listées sans fait, contrats : jamais oubliés ----
    if (plateformes.includes('booking')) {
      const bkS = bk ? bk.sejours.filter((s) => memeBien(s.bien, b.id)) : [];
      sejours.push(...bkS);
      const s = prouver({ type: 'sans-fait', nom: 'Booking', aFournir: 'relevé Booking des réservations : pas rangé en faits' }, 'booking', 'Booking', bkS, !!bk && bk.lus, (r) => n.booking.map(String).includes(r));
      // relevé fiscal annuel présent = lui seul juge l'année ; sinon les relevés mensuels, s'il y en a
      const mens = bk && bk.mens && !piecesDe(pieces, 'annuel', 'booking').length ? bk.mens : null;
      sources.push(mens ? sourceMois(mens, n.booking.map(String), an) : { ...s, aFournir: (s.aFournirAnnuel || s.aFournir) + (bk && bk.mens ? direAttendus(bk.mens) : '') });
    }
    if (plateformes.includes('conciergerie')) sources.push({ type: 'sans-fait', nom: 'conciergerie', aFournir: 'rapports de gestion de la conciergerie : séjours pas encore rangés en faits' });
    for (const x of Array.isArray(n.manque) ? n.manque : []) sources.push({ type: 'sans-fait', nom: String(x), aFournir: `${x} : aucune source rangée en faits` });
    // séjours directs déclarés pour l'année : nuits à prouver, jamais dans le total ; année non déclarée = contrats à fournir
    const directes = nuitsDirectes(n.directs, an, sejours);
    if (directes === null) for (const x of config.autres || []) sources.push({ type: 'sans-fait', nom: 'autres', aFournir: String(x) });
    const r = compterBien({ sejours, sources, manque: [], raisons: [...new Set(raisons)], aVerifierBien: [] }, an);
    biens.push({ bien: b.id, nom: b.nom, plateformes, ...r, nuits_louees: r.total + r.mois.reduce((s, m) => s + m.nuitsMoyenneDuree, 0), nuits_a_prouver: directes, preuves_annuelles: preuves });
  }
  const contenu = JSON.parse(JSON.stringify({
    regle: 'nuits par bien et par mois depuis les faits des jeux actifs « abritel » et « airbnb » (aucun CSV relu) ; comptage api/_lmnp_nuits.js › compterBien (arrivée incluse, départ exclu, annulée = 0, plus de 30 nuits = moyenne durée hors des ' + valeurFiscale('nuitsResidencePrincipale', 'maximum') + ', même nuit deux fois = rouge) ; une réservation = un n° (lignes différentes = douteuse) ; statuts en liste fermée (config nuits.statuts) ; Abritel : exports dédoublonnés comme le jeu « abritel », mois couvert si un paiement positif est daté après la fin du mois + le plus grand écart arrivée → paiement mesuré sur les lignes positives, début prouvé par l\'export de l\'an d\'avant (janvier) ou des totaux égaux au FEC (sinon janvier et les mois avant le 1er paiement incomplets) ; Airbnb : export le plus récent, date lue dans son nom, marge mesurée (écart arrivée → date de la ligne + 1), types non séjour exclus ; Booking : relevés des réservations, bien par n° d\'établissement ; plateforme complète pour l\'année si nuits et nombre de séjours lus égalent son relevé fiscal annuel (DAC7), sans séjour douteux ni à cheval sur deux années ; séjours directs déclarés = nuits à prouver hors du total ; plateforme listée sans fait et contrats = incomplet avec la pièce à fournir' + (entrees.releves_mois ? ' ; relevés Booking mensuels (par mois de départ) : mois couvert si les relevés facturés du mois jusqu\'à la fin du mois + le plus long séjour lu portent chacun une ligne du bien, sauf relevé fiscal annuel présent, qui juge seul' : ''),
    version_code: VERSION_NUITS,
    entrees: { abritel: entrees.abritel ? entrees.abritel.jeux : [], airbnb: entrees.airbnb ? entrees.airbnb.jeu : null, ...(regles ? { pieces: pieces.map(({ faits: _f, ...p }) => p) } : {}), ...(entrees.releves_mois ? { releves_mois: entrees.releves_mois.map(({ faits: _f, ...p }) => p) } : {}) },
    config,
    couverture: { abritel: ab ? { ecart: ab.couverture.ecart, paiement_max: ab.couverture.paiementMax, precedente: ab.couverture.precedente } : null, airbnb: ai ? { export_le: ai.exportLe, marge: ai.marge } : null, ...(bk && bk.mens ? { booking: { plus_long: bk.mens.plusLong, mois: bk.mens.mois } } : {}) },
    biens, a_prouver: aProuver
  }));
  const jeu = /** @type {[string, any]} */ ([cleJeu('nuits', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('nuits', an, maintenant), { jeu: jeu[0], version_code: VERSION_NUITS, biens: biens.length }]);
  return { jeu, fin };
}
