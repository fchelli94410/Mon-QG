// Lot fec-forme-1 (étape 71, 23/12/2026) : forme du FEC (18 colonnes) tiré du journal rangé d'une société. Fonctions pures.
// Textes : LPF art. A47 A-1 (VII : 18 champs, ordre chronologique de validation, premiers numéros = reprise des soldes ; IX : nom) ;
// BOI-CF-IOR-60-40-20 du 07/06/2017, § 100 (numéros sans trou, par journal), 180 et 190 (pièce, date de pièce), 210 (signe), 250 (validation).
// Le journal est un brouillard : ValidDate reste vide, le fichier n'est jamais transmissible et l'ordre de validation n'est pas
// vérifiable. Ce qui manque est COMPTÉ, jamais remplacé. La forme ne dit rien de la justesse d'un montant.
// Écrivain et contrôles : api/_fec.js et api/_fec_conformite.js (les mêmes que l'export) ; ici seulement ce que ces deux-là masquent.
// Lot lmnp-date-piece-1 (étape 77 c6, 24/12/2026) : date de pièce (BOI-CF-IOR-60-40-20 § 190 ; PCG art. 1032-1 et 1032-2). Date rangée sur
// l'écriture (pieceDate, vraie date AAAA-MM-JJ) = prise, dite date-piece-lue ; présente mais illisible = jamais prise, alerte ; null ou
// absente = absente, sans alerte. Sans date : banque = ligne du relevé ; à-nouveaux = date d'écriture, dite ; liste fermée de la config
// (cfg.natures_pieces, facultative ; location meublée, et sociétés depuis le lot FCI-71i) : pièce interne ou échéancier = date d'écriture (date conventionnelle), dite à part ;
// sinon erreur date-piece-non-rangee. Liste mal formée = ignorée en entier, erreur. Fiche : docs/lancements/LOT-lmnp-date-piece-1.json.
import { genererFEC } from '../../api/_fec.js';
import { controleConformiteFEC } from '../../api/_fec_conformite.js';
import { comptesCreesNotaire } from '../faits/journal-entite.js';
import { REPRIS } from './reprise-n1.js';

// Lot FCI-71j : écriture sans date lue ni nature, qui dit ce qui manque (pieceManque { cas, papier }, posé par journal-entite.js) : erreur
// date-piece-<cas> au lieu de date-piece-non-rangee, et une entrée { journal, num, cas, papier } dans pieces_a_relier (ni source, ni compte,
// ni tiers, ni montant) ; un papier rangé n'y est jamais dit manquant. pieceManque mal formé : date-piece-non-rangee + alerte ; avec une date
// lue : la date gagne, alerte ; banque et à-nouveaux : ignoré. Fiche : docs/lancements/LOT-FCI-71j.json.
// Lot fec-forme-2025-1 : paiement non relié (achat non payé, posé par journal-entite.js) = la preuve du paiement manque, pas la facture : la date
// de pièce ne change pas (lue, ou date-piece-non-rangee), aucune alerte de papier, une entrée dans pieces_a_relier, avec ou sans date.
// natures_pieces : « exacts » (égalité) à côté de « debuts ». Fiche : docs/lancements/LOT-fec-forme-2025-1.json.
// Lot fec-libelles-lmnp-1 : cfg.libelles_propres { numéro: libellé } = libellé que Mon QG donne aux comptes qu'il crée lui-même (location meublée),
// lu avant la reprise ; dit libelle-propre ; alerte libelles-differents si le FEC N-1 en lit un autre. Fiche : docs/lancements/LOT-fec-libelles-lmnp-1.json.
// Lot fec-libelles-lmnp-4 : libellesAvant { compte: libellé | null } (jeu fec-libelles du FEC N-1, même contenu) remplace les libellés du FEC
// N-1 (null = ambigu) ; cfg.pcg_d_abord (location meublée seule) : libellé PCG des comptes créés par la config lu avant le FEC N-1 et le
// grand livre. Fiche : docs/lancements/LOT-fec-libelles-lmnp-4.json.
export const VERSION_FORME_FEC = 'forme-fec-11';
const CAS_MANQUE = new Set(['releve-non-relie', 'lecture-ia']);
/** pieceManque lisible : cas connu et papier non vide @param {any} m */
const manqueLisible = (m, cas = CAS_MANQUE) => !!m && typeof m === 'object' && !Array.isArray(m) && cas.has(m.cas) && typeof m.papier === 'string' && m.papier.trim() !== '';
const PAIEMENT_MANQUE = new Set(['paiement-non-relie']);
const PROUVES = new Set(['prouve', 'reliee']);
const NATURES = new Set(['interne', 'echeancier']);
/** vraie date AAAA-MM-JJ du calendrier @param {any} d */
const vraieDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** liste de textes non vides, absente permise @param {any} t */
const textesOuAbsent = (t) => t === undefined || (Array.isArray(t) && t.length > 0 && t.every((/** @type {any} */ d) => typeof d === 'string' && d !== ''));
/** liste fermée des natures de pièces : [{ nature, journal (code ou null), debuts?, exacts? : textes non vides, l'un des deux au moins }] ; mal formée = null @param {any} l */
const naturesLisibles = (l) => (Array.isArray(l) && l.every((/** @type {any} */ x) => x && typeof x === 'object' && NATURES.has(x.nature) && (x.journal === null || (typeof x.journal === 'string' && x.journal.trim() !== ''))
  && textesOuAbsent(x.debuts) && textesOuAbsent(x.exacts) && (x.debuts !== undefined || x.exacts !== undefined)) ? l : null);

/** lot fec-libelles-lmnp-1 : { numéro: libellé non vide } ; mal formé = null @param {any} l @returns {Record<string, string> | null} */
const propresLisibles = (l) => (l && typeof l === 'object' && !Array.isArray(l) && Object.entries(l).every(([k, v]) => /^\d{3,}$/.test(k) && typeof v === 'string' && v.trim() !== '')
  ? Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.trim()])) : null);

/** lot FCI-71b : liste fermée { comptes: { numéro: libellé non vide } } ; mal formée = null @param {any} l @returns {Record<string, string> | null} */
const pcgLisible = (l) => (l && typeof l === 'object' && !Array.isArray(l) && l.comptes && typeof l.comptes === 'object' && !Array.isArray(l.comptes)
  && Object.entries(l.comptes).every(([k, v]) => /^\d{3,}$/.test(k) && typeof v === 'string' && v.trim() !== '') ? l.comptes : null);

/** un seul nom par clé : deux noms différents = null (ambigu) @param {Map<string, string | null>} m @param {string} k @param {any} nom */
const noter = (m, k, nom) => { const n = String(nom || '').trim(); if (n) m.set(k, m.has(k) && m.get(k) !== n ? null : n); };

/**
 * Libellés des comptes et noms des tiers lus dans le FEC d'avant (faits), et présence de soldes de bilan à reprendre.
 * @param {any[]} faits
 */
export function nomsDuFecAvant(faits) {
  /** @type {Map<string, string | null>} */ const comptes = new Map(), /** @type {Map<string, string | null>} */ tiers = new Map();
  /** @type {Map<string, number>} */ const soldes = new Map();
  for (const f of faits) {
    const c = String(f.compte_fec || ''), h = f.champs || {};
    noter(comptes, c, h.compte_lib);
    if (h.aux_num) noter(tiers, String(h.aux_num), h.aux_lib);
    if (/^[1-5]/.test(c)) soldes.set(c, (soldes.get(c) || 0) + (h.debit || 0) - (h.credit || 0));
  }
  return { comptes, tiers, soldes: [...soldes.values()].some((s) => s !== 0) };
}

/**
 * @param {{ an: number, journal: any, cfg: any, communs?: Record<string, string>, fecAvant?: any[], siren?: string | null, cloture?: string, gl?: any, libellesPcg?: any, voir?: (texte: string) => void, libellesAvant?: Record<string, string | null> }} e
 *   journal : contenu rangé (ecritures, auxiliaires) ; cfg : config du journal de la société ; fecAvant : faits du FEC de l'exercice d'avant ;
 *   cloture : MM-JJ (hypothèse des deux sociétés : 31 décembre)
 * @returns {{ statut: 'forme-brouillard' | 'forme-en-erreur', transmissible: false, ordre_validation: 'non-verifiable', ecritures: number, lignes: number,
 *   erreurs: Record<string, number>, alertes: Record<string, number>, dits: Record<string, number> }} nombres et codes seulement
 */
export function formeFec({ an, journal, cfg, communs = {}, fecAvant = [], siren = null, cloture = '12-31', gl = null, libellesPcg = undefined, voir = undefined, libellesAvant = undefined }) {
  /** @type {Record<string, number>} */ const erreurs = {}, /** @type {Record<string, number>} */ alertes = {}, /** @type {Record<string, number>} */ dits = {};
  const plus = (/** @type {Record<string, number>} */ o, /** @type {string} */ k, n = 1) => { if (n) o[k] = (o[k] || 0) + n; };
  const ecritures = /** @type {any[]} */ (journal.ecritures), avant = nomsDuFecAvant(fecAvant);
  if (libellesAvant) for (const [k, v] of Object.entries(libellesAvant)) avant.comptes.set(k, v === null ? null : String(v).trim());
  const ouv = cfg.ouverture || {}, codeAN = ouv.code;
  /** @type {Map<string, string>} */ const libJournal = new Map(Object.entries(communs));
  if (codeAN && ouv.lib) libJournal.set(codeAN, ouv.lib);
  for (const j of /** @type {any[]} */ (Object.values(cfg.journaux || {}))) if (j && j.lib) libJournal.set(j.code, j.lib);
  // compte dont le numéro diffère chez le cabinet : le libellé du même numéro peut désigner autre chose
  const autreNumero = new Set([...Object.keys(cfg.correspondance || {}), ...Object.keys(cfg.alternatives || {}), ...Object.values(cfg.reprise || {}).map(String)]);
  // lot FCI-71b : libellés du grand livre de l'exercice (totaux[compte].lib) et du PCG pour les seuls comptes créés par la config
  const libGl = (/** @type {string} */ c) => { const t = gl && typeof gl === 'object' && gl.totaux && typeof gl.totaux === 'object' && !Array.isArray(gl.totaux) ? gl.totaux[c] : null; return t && typeof t.lib === 'string' ? t.lib.trim() : ''; };
  const glDouble = (/** @type {string} */ c) => !!(gl && typeof gl === 'object' && gl.totaux && typeof gl.totaux === 'object' && !Array.isArray(gl.totaux) && gl.totaux[c] && gl.totaux[c].double === true);
  const pcg = libellesPcg === undefined ? {} : pcgLisible(libellesPcg);
  if (!pcg) plus(erreurs, 'libelles-pcg-illisibles');
  const propres = cfg.libelles_propres === undefined ? {} : propresLisibles(cfg.libelles_propres);
  if (!propres) plus(erreurs, 'libelles-propres-illisibles');
  // lot FCI-71h : comptes créés par la config du notaire (compte associé, natures, correction), donnés par journal-entite.js seul
  const crees = new Set([cfg.attente, cfg.virement_interne, ...comptesCreesNotaire(cfg)].filter((x) => typeof x === 'string' && x).map(String));
  const listeNatures = cfg.natures_pieces === undefined ? [] : naturesLisibles(cfg.natures_pieces);
  if (!listeNatures) plus(erreurs, 'natures-pieces-illisibles');
  /** nature de la pièce d'une écriture sans date rangée : 'interne', 'echeancier' ou null @param {any} x */
  const natureDe = (x) => { const src = String(x.source || ''), r = (listeNatures || []).find((/** @type {any} */ n) => (n.journal === null || n.journal === String(x.journal || '')) && ((n.debuts || []).some((/** @type {string} */ d) => src.startsWith(d)) || (n.exacts || []).includes(src))); return r ? r.nature : null; };
  // lot FCI-71c : nom du tiers = auxiliaires du journal, puis FEC N-1 (deux noms = ambigu), puis compte auxiliaire de même code (ou redirigé
  // par cfg.aux_gl, comme journal-entite.js › comparer) au grand livre de l'exercice, pour un collectif de cfg.comparer_aux seulement et un
  // code porté par un seul collectif dans le journal (le grand livre ne dit pas le collectif) ; rendu { lib } | { ambigu } | { gl, lib } | {}
  const comparerAux = Array.isArray(cfg.comparer_aux) ? cfg.comparer_aux.map(String) : [];
  const auxGl = cfg.aux_gl && typeof cfg.aux_gl === 'object' && !Array.isArray(cfg.aux_gl) ? cfg.aux_gl : {};
  /** @type {Map<string, Set<string>>} */ const collectifs = new Map();
  for (const x of journal.ecritures || []) for (const y of (x && x.lignes) || []) if (y && y.aux) { const k = String(y.aux), m = collectifs.get(k) || new Set(); m.add(String(y.compte)); collectifs.set(k, m); }
  /** @returns {{ lib?: string, ambigu?: true, gl?: true }} */
  const nomTiers = (/** @type {string} */ compte, /** @type {string} */ aux) => {
    const t = ((journal.auxiliaires || {})[compte] || {})[aux], lj = t && typeof t.lib === 'string' ? t.lib.trim() : '';
    if (lj) return { lib: lj };
    if (avant.tiers.has(aux)) { const v = avant.tiers.get(aux); if (v === null) return { ambigu: true }; if (v) return { lib: v }; }
    const code = typeof auxGl[aux] === 'string' && auxGl[aux] ? auxGl[aux] : aux;
    const totaux = gl && typeof gl === 'object' && gl.totaux && typeof gl.totaux === 'object' && !Array.isArray(gl.totaux) ? gl.totaux : null;
    if (!totaux || !comparerAux.includes(compte) || /^\d+$/.test(code) || !Object.hasOwn(totaux, code)) return {};
    if ((collectifs.get(aux) || new Set()).size > 1 || (totaux[code] && totaux[code].double === true)) return { ambigu: true };
    const lg = totaux[code] && typeof totaux[code].lib === 'string' ? totaux[code].lib.trim() : '';
    return lg ? { gl: true, lib: lg } : {};
  };

  // lot FCI-71e : libellé d'un compte renuméroté = compte du FEC N-1 repris sous ce numéro (cfg.reprise), puis compte du grand livre de la
  // correspondance (cfg.correspondance) ; jamais avec des alternatives (équivalence non unique). Rendu { lib, differents?, partage? } | { ambigu } | {}
  const objetCfg = (/** @type {any} */ o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const corr = objetCfg(cfg.correspondance), alt = objetCfg(cfg.alternatives), rep = objetCfg(cfg.reprise);
  const cible = (/** @type {string} */ c) => (Object.hasOwn(corr, c) && typeof corr[c] === 'string' && corr[c] ? corr[c] : null);
  // reprise sous le même numéro (location meublée : « leur libellé chez le cabinet peut désigner autre chose ») : jamais une source de libellé
  const reprisDe = (/** @type {string} */ c) => Object.keys(rep).filter((k) => typeof rep[k] === 'string' && rep[k] === c && k !== c);
  /** @type {Set<string>} */ const comptesJournal = new Set();
  for (const x of ecritures) for (const y of (x && Array.isArray(x.lignes) ? x.lignes : [])) if (y) comptesJournal.add(String(y.compte || ''));
  /** @type {Map<string, Set<string>>} */ const versCabinet = new Map(); // compte du cabinet → comptes de l'appli qui y renvoient
  for (const a of comptesJournal) for (const t of [...reprisDe(a), cible(a)]) if (t) { const m = versCabinet.get(t) || new Set(); m.add(a); versCabinet.set(t, m); }
  const norm = (/** @type {string} */ x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
  const libRenumerote = (/** @type {string} */ c) => {
    if (Object.hasOwn(alt, c)) return {};
    const ks = reprisDe(c), n1 = ks.map((k) => (avant.comptes.has(k) ? avant.comptes.get(k) : ''));
    if (n1.some((v) => v === null) || new Set(n1.filter(Boolean)).size > 1) return { ambigu: true };
    const libN1 = /** @type {string} */ (n1.find(Boolean) || ''), t = cible(c);
    if (!libN1 && t && glDouble(t)) return { ambigu: true };
    const lg = t && !glDouble(t) ? libGl(t) : '', lib = libN1 || lg;
    if (!lib) return {};
    const partage = [...ks, t].some((x) => !!x && (x !== c && comptesJournal.has(x) || (versCabinet.get(x) || new Set()).size > 1));
    return { lib, differents: !!(libN1 && lg && norm(libN1) !== norm(lg)), partage };
  };

  let lignes = 0;
  /** @type {{ journal: string, num: string, cas: string, papier: string }[]} */ const aRelier = [];
  /** @type {Set<string>} */ const numeros = new Set();
  /** @type {Map<string, { n: number, date: string, d: number, c: number }>} */ const suites = new Map();
  /** @type {Map<string, { s: number, n: number, nonNul: boolean }>} */ const lettres = new Map();
  let hors = false; // une écriture qui n'est pas un à-nouveau est déjà passée
  const completes = ecritures.map((x) => {
    const ls = Array.isArray(x.lignes) ? x.lignes : [], jr = String(x.journal || '');
    // lot FCI-71d : écriture que genererFEC écrira (mêmes conditions que api/_fec.js : date lisible de l'exercice, débit = crédit entiers)
    const sd = ls.reduce((t, /** @type {any} */ y) => t + ((y && y.debit) || 0), 0), sc = ls.reduce((t, /** @type {any} */ y) => t + ((y && y.credit) || 0), 0);
    const ecrite = /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '')) && Number(String(x.date).slice(0, 4)) === Number(an) && Number.isInteger(sd) && Number.isInteger(sc) && sd === sc;
    lignes += ls.length;
    if (ls.length < 2) plus(erreurs, 'ecriture-sans-lignes');
    if (!String(x.piece || '').trim()) plus(erreurs, 'reference-de-piece-absente', ls.length);
    if (!String(x.lib || '').trim()) plus(erreurs, 'libelle-ecriture-absent', ls.length);
    // numéros : contrôlés ici, avant l'écrivain (deux écritures du même numéro y seraient fondues en une)
    if (numeros.has(`${jr}|${x.num}`)) plus(erreurs, 'numero-en-double');
    numeros.add(`${jr}|${x.num}`);
    const m = /(\d+)$/.exec(String(x.num || '')), s = suites.get(jr), n = m ? Number(m[1]) : NaN;
    if (!m) plus(erreurs, 'numero-illisible');
    else if (s && n !== s.n + 1) plus(erreurs, 'numero-rupture');
    else if (!s && n !== 1) plus(alertes, 'suite-pas-a-1');
    if (s && String(x.date) < s.date) plus(erreurs, 'date-qui-recule');
    const t = { n, date: String(x.date), d: s ? s.d : 0, c: s ? s.c : 0 }; suites.set(jr, t);
    const an1 = x.origine === 'ouverture';
    if (an1 && hors) plus(erreurs, 'a-nouveaux-pas-en-tete');
    if (!an1) hors = true;
    else if (cloture === '12-31' && x.date !== `${an}-01-01`) plus(erreurs, 'a-nouveaux-mauvaise-date');
    // ce que le journal rangé ne porte pas
    const journalLib = libJournal.get(jr) || '';
    if (!journalLib) plus(erreurs, 'journal-sans-libelle', ls.length);
    let pieceDate = '';
    const manque = x.pieceManque === undefined || x.pieceManque === null ? null : x.pieceManque;
    const rangee = x.pieceDate === undefined || x.pieceDate === null || x.pieceDate === '' ? null : x.pieceDate;
    if (rangee !== null && !vraieDate(rangee)) plus(alertes, 'date-piece-illisible', ls.length);
    const nature = x.origine === 'banque' || an1 ? null : natureDe(x);
    const paiement = manque !== null && x.origine !== 'banque' && !an1 && manqueLisible(manque, PAIEMENT_MANQUE);
    if (x.origine === 'banque') pieceDate = x.date; // la pièce est la ligne du relevé
    else if (an1) { pieceDate = x.date; plus(dits, 'date-piece-enregistrement', ls.length); }
    else if (vraieDate(rangee)) {
      pieceDate = rangee; plus(dits, 'date-piece-lue', ls.length);
      if (rangee > String(x.date)) plus(alertes, 'date-piece-apres-ecriture', ls.length);
      if (rangee < `${an}-01-01`) plus(alertes, 'date-piece-avant-exercice', ls.length);
    } else if (nature) { pieceDate = x.date; plus(dits, nature === 'interne' ? 'date-piece-interne' : 'date-piece-echeancier', ls.length); }
    else if (manque !== null && manqueLisible(manque)) { plus(erreurs, `date-piece-${manque.cas}`, ls.length); aRelier.push({ journal: jr, num: String(x.num || ''), cas: manque.cas, papier: manque.papier.trim() }); }
    else { plus(erreurs, 'date-piece-non-rangee', ls.length); if (manque !== null && !paiement) plus(alertes, 'piece-manque-illisible', ls.length); }
    if (manque !== null && pieceDate && x.origine !== 'banque' && !an1 && !paiement) plus(alertes, 'piece-manque-et-date', ls.length);
    if (paiement) aRelier.push({ journal: jr, num: String(x.num || ''), cas: manque.cas, papier: manque.papier.trim() });
    if (ls.some((/** @type {any} */ y) => y.statut === 'repris-cabinet')) plus(dits, 'reprises-cabinet');
    return { ...x, journalLib, pieceDate, lignes: ls.map((/** @type {any} */ y) => {
      const c = String(y.compte || '');
      if (!/^\d{3,}$/.test(c)) plus(erreurs, 'compte-illisible');
      if (Number.isInteger(y.debit) && Number.isInteger(y.credit)) { t.d += y.debit; t.c += y.credit; } else plus(erreurs, 'montant-non-entier');
      if (y.debit && y.credit) plus(erreurs, 'debit-et-credit');
      if (y.debit < 0 || y.credit < 0) plus(alertes, 'montant-negatif');
      if (!y.debit && !y.credit) plus(alertes, 'ligne-a-zero');
      let compteLib = '';
      if (propres && Object.hasOwn(propres, c)) {
        compteLib = propres[c]; plus(dits, 'libelle-propre');
        const n1 = avant.comptes.get(c); if (n1 && norm(n1) !== norm(compteLib)) plus(alertes, 'libelles-differents');
      } else if (cfg.pcg_d_abord === true && crees.has(c) && pcg && pcg[c]) {
        compteLib = pcg[c]; plus(dits, 'libelle-pcg');
        const n1 = avant.comptes.get(c); if (n1 && norm(n1) !== norm(compteLib)) plus(alertes, 'libelles-differents');
      } else if (autreNumero.has(c)) {
        const r = libRenumerote(c);
        if (r.ambigu) plus(erreurs, 'libelle-ambigu');
        else if (!r.lib) plus(erreurs, 'libelle-a-verifier');
        else { compteLib = r.lib; plus(dits, 'libelle-correspondance'); if (r.differents) plus(alertes, 'libelles-differents'); if (r.partage) plus(alertes, 'libelle-partage'); }
      }
      else if (avant.comptes.get(c)) compteLib = String(avant.comptes.get(c));
      else if (avant.comptes.has(c)) plus(erreurs, 'libelle-ambigu');
      else if (glDouble(c)) plus(erreurs, 'libelle-ambigu');
      else if (libGl(c)) { compteLib = libGl(c); plus(dits, 'libelle-gl-n'); }
      else if (crees.has(c) && pcg && pcg[c]) { compteLib = pcg[c]; plus(dits, 'libelle-pcg'); }
      else plus(erreurs, 'compte-sans-libelle');
      const nt = y.aux ? nomTiers(c, String(y.aux)) : {}, auxLib = nt.lib || '';
      if (y.aux && nt.ambigu) plus(erreurs, 'tiers-ambigu');
      else if (y.aux && !auxLib) plus(erreurs, 'tiers-sans-nom');
      else if (nt.gl) plus(dits, 'tiers-gl-n');
      if (!y.aux && /^4[01]1/.test(c)) plus(alertes, 'compte-de-tiers-sans-tiers');
      // lot FCI-71d : le journal rangé n'a pas de date de lettrage ; le brouillard n'écrit aucun code (jamais de DateLet déduite) : chaque
      // code retiré d'une ligne écrite = alerte ; groupe compte|tiers|code non soldé (somme non nulle, une seule ligne ou tout à zéro) = alerte
      if (y.lettrage) {
        if (ecrite && /^\d{3,}$/.test(c)) plus(alertes, 'lettrage-retire-sans-date');
        const k = `${c}|${y.aux || ''}|${y.lettrage}`, g = lettres.get(k) || { s: 0, n: 0, nonNul: false };
        g.s += (y.debit || 0) - (y.credit || 0); g.n++; if (y.debit || y.credit) g.nonNul = true; lettres.set(k, g);
      }
      if (y.statut === REPRIS) plus(dits, 'reprises-n-1'); // lot reprise-n1-2
      else if (!PROUVES.has(y.statut)) plus(dits, 'lignes-a-prouver');
      return { ...y, compteLib, auxLib, lettrage: '' };
    }) };
  });
  for (const t of suites.values()) if (t.d !== t.c) plus(erreurs, 'journal-desequilibre');
  for (const g of lettres.values()) if (g.s !== 0 || g.n < 2 || !g.nonNul) plus(alertes, 'lettrage-non-solde');
  // sans FEC d'avant, on ne sait pas s'il y avait des soldes à reprendre : dit comme une erreur, jamais « sans objet »
  if (!ecritures.some((x) => x.origine === 'ouverture')) {
    if (!fecAvant.length) plus(erreurs, 'a-nouveaux-non-verifiables');
    else plus(avant.soldes ? erreurs : dits, avant.soldes ? 'a-nouveaux-absents' : 'a-nouveaux-sans-objet');
  }

  const g = genererFEC(completes, { an, brouillard: true });
  if (typeof voir === 'function') voir(g.texte); // lot fec-libelles-lmnp-1 (relecture) : tests seulement, le texte n'est jamais rendu ni rangé
  plus(erreurs, 'ecriture-refusee', g.erreurs.length);
  const c = controleConformiteFEC(g.texte, { an, siren, cloture, brouillard: true });
  if (c.lignes !== lignes) plus(erreurs, 'lignes-manquantes', Math.abs(lignes - c.lignes));
  // contrôles communs : seulement leur nom et leur nombre (leurs détails portent comptes et montants)
  // champs vides, lettrage et numérotation : chaque cause est déjà comptée une par une plus haut ; le contrôle commun ne compte à part
  // que s'il voit une faute sans qu'aucune de ces causes n'ait été vue ici
  const dejaDits = { obligatoires: ['reference-de-piece-absente', 'libelle-ecriture-absent', 'compte-illisible', 'journal-sans-libelle', 'date-piece-non-rangee', 'date-piece-releve-non-relie', 'date-piece-lecture-ia', 'libelle-a-verifier', 'libelle-ambigu', 'compte-sans-libelle', 'tiers-sans-nom', 'tiers-ambigu'], numerotation: ['numero-rupture', 'numero-illisible', 'date-qui-recule', 'numero-en-double'] };
  for (const k of c.controles) if (!k.ok && !(/** @type {any} */ (dejaDits)[k.id] || []).some((/** @type {string} */ x) => erreurs[x])) plus(erreurs, `fec-${k.id}`, k.nombre);
  return { statut: Object.keys(erreurs).length ? 'forme-en-erreur' : 'forme-brouillard', transmissible: false, ordre_validation: 'non-verifiable', ecritures: ecritures.length, lignes, erreurs, alertes, dits, ...(aRelier.length ? { pieces_a_relier: aRelier } : {}) };
}
