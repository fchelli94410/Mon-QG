// Lot A-5a-1d1 (21/12/2026) : lecture stricte d'une ligne du FEC, commune à compta/preuves/cessions.js et compta/preuves/a-nouveaux.js
// (cause commune des relectures « non » des lots A-5a-1c2 et A-5a-1c3 : compta/faits/fec.js range journal et compte sans trim ni
// contrôle, les modules les lisaient bruts ; un journal absent était pris pour « pas d'ouverture »). Fonction pure, une seule règle :
//  - élément null ou non objet : { ligne: null, raisons: [« ligne-fec-illisible »] } ;
//  - journal (champ journal, ou journal_fec d'un fait rangé) : texte trimé, puis liste blanche ASCII (lettres et chiffres, séparés
//    par un seul espace, « _ », « . » ou « - ») AVANT les majuscules (« an », « AN  » = « AN » ; caractère invisible, homoglyphe,
//    signe seul, « ﬁ » ou « ſ » que toUpperCase changerait en FI ou S : refusés) ; sinon null, raison « journal-illisible »
//    (jamais « pas d'ouverture ») ;
//  - compte (champ compte, ou compte_fec d'un fait rangé, lus de la même façon) : texte seul (un nombre est refusé), trimé, de
//    3 chiffres ASCII au moins, classe 1 à 7 ; sinon null, raison « compte-illisible » ;
//  - date : AAAA-MM-JJ réelle, année 1900 à 2099, sinon null, raison « fec-ligne-non-datee » ;
//  - débit, crédit (d'un fait rangé : champs.debit, champs.credit) : entiers sûrs de centimes (Number.isSafeInteger), sinon raison
//    « montant-illisible » (valeur gardée telle quelle) ;
//  - champs contradictoires (relecture 1, MOYEN) : compte et compte_fec, ou journal et journal_fec, tous deux présents et différents
//    une fois lus ; ou champs présent avec un débit, un crédit ou un aux_num de premier niveau différent : la ligne n'est pas lisible,
//    { ligne: null, raisons: [« ligne-fec-illisible »] } (raison existante : pas de nouvelle raison à reprendre) ;
//  - sortie : journal, compte, date, débit, crédit et aux_num (pris dans champs pour un fait rangé, seulement s'il existe) au
//    premier niveau ; journal_fec et compte_fec bruts non recopiés.
// Une ligne illisible n'est jamais ignorée : l'appelant reprend ces raisons dans sa propre liste fermée.
// Lot A-5a-1e (22/12/2026, MOYEN et FAIBLE de la relecture du lot A-5a-1d1) : entrée hostile (getter ou Proxy qui lève, Proxy révoqué,
// accesseur, Proxy) = « ligne-fec-illisible », jamais une exception ; seules les propriétés PROPRES sont lues (Object.prototype pollué,
// Object.create(ligne) ne fournissent rien) ; seuls les espaces ASCII de bord sont retirés (BOM U+FEFF, espace insécable et autres
// invisibles = valeur illisible) ; compte, journal ou date de champs différents de ceux de la ligne = « ligne-fec-illisible » ;
// aux_num : null (sans tiers) ou texte ASCII imprimable (espaces de bord retirés), sinon « ligne-fec-illisible ».
import { types } from 'node:util';

/** date AAAA-MM-JJ réelle (mois 01-12, jour du mois) @param {any} d */
export const dateOk = (d) => {
  if (typeof d !== 'string') return false;
  const m = /^(19\d\d|20\d\d)-(\d\d)-(\d\d)$/.exec(d); if (!m) return false;
  const x = new Date(`${m[0]}T00:00:00Z`); return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === m[0];
};

const JOURNAL_ASCII = /^[A-Za-z0-9]+([ _.\-][A-Za-z0-9]+)*$/;
// lot A-5a-1e (FAIBLE de la relecture du lot A-5a-1d1) : seuls les espaces ASCII (U+0020) de bord sont retirés ; String.prototype.trim
// retirait aussi le BOM U+FEFF, l'espace insécable, U+2028… : ces invisibles rendent la valeur illisible (jamais retirés en silence)
const bords = (/** @type {string} */ t) => t.replace(/^ +| +$/g, '');
// n° auxiliaire (tiers) : texte ASCII imprimable, mots séparés par un seul espace ; null = sans tiers
const AUX_ASCII = /^[\x21-\x7E]+( [\x21-\x7E]+)*$/;

/** code de journal comparable : texte sans espaces de bord, de la liste blanche ASCII, en majuscules ; sinon null @param {any} j @returns {string | null} */
export const codeJournal = (j) => {
  if (typeof j !== 'string') return null;
  const t = bords(j);
  return JOURNAL_ASCII.test(t) ? t.toUpperCase() : null;
};

/** @param {any} c @returns {string | null} */
const compteLu = (c) => {
  if (typeof c !== 'string') return null;
  const t = bords(c);
  return /^[1-7][0-9]{2,}$/.test(t) ? t : null;
};

const OWN = Object.prototype.hasOwnProperty;
/** copie des propriétés PROPRES et énumérables, lues une seule fois par leur descripteur ; Proxy (révoqué ou non) ou accesseur
 * (getter, setter) = refusé (une valeur relue de jsonb n'en a jamais) ; peut lever : l'appelant attrape @param {any} o */
function copiePropre(o) {
  if (types.isProxy(o)) throw new Error('proxy');
  /** @type {Record<string, any>} */ const c = Object.create(null);
  for (const k of Object.keys(o)) {
    const d = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(o, k));
    if (!d || !OWN.call(d, 'value')) throw new Error('accesseur');
    c[k] = d.value;
  }
  return c;
}

/**
 * @param {any} l ligne { cle, journal, date, compte, debit, credit, ... } ou fait rangé { journal_fec, date, compte_fec, champs: { debit, credit } }
 * @returns {{ ligne: null | { journal: string | null, compte: string | null, date: string | null, debit: any, credit: any, [k: string]: any }, raisons: string[] }}
 */
export function lireLigneFec(l) {
  try { return lire(l); } catch { return { ligne: null, raisons: ['ligne-fec-illisible'] }; } // entrée hostile : jamais une exception
}

/** @param {any} brut */
function lire(brut) {
  const illisible = { ligne: null, raisons: ['ligne-fec-illisible'] };
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return illisible;
  const l = copiePropre(brut);
  const a = (/** @type {any} */ o, /** @type {string} */ k) => OWN.call(o, k);
  const fait = a(l, 'compte_fec') || a(l, 'champs');
  const ch = fait && l.champs && typeof l.champs === 'object' && !Array.isArray(l.champs) ? copiePropre(l.champs) : Object.create(null);
  // champs contradictoires : deux sources de la même valeur qui diffèrent une fois lues = ligne illisible
  if (a(l, 'compte') && a(l, 'compte_fec') && compteLu(l.compte) !== compteLu(l.compte_fec)) return illisible;
  if (a(l, 'journal') && a(l, 'journal_fec') && codeJournal(l.journal) !== codeJournal(l.journal_fec)) return illisible;
  if (a(l, 'champs')) for (const k of ['debit', 'credit', 'aux_num']) if (a(l, k) && !Object.is(l[k], ch[k])) return illisible;
  const journal = codeJournal(fait && !a(l, 'journal') ? l.journal_fec : l.journal);
  const compte = compteLu(fait && !a(l, 'compte') ? l.compte_fec : l.compte);
  const date = dateOk(l.date) ? l.date : null;
  // lot A-5a-1e (FAIBLE) : contradictions internes à champs (compte, journal, date lus aussi dans champs) = ligne illisible
  for (const k of ['compte', 'compte_fec']) if (a(ch, k) && compteLu(ch[k]) !== compte) return illisible;
  for (const k of ['journal', 'journal_fec']) if (a(ch, k) && codeJournal(ch[k]) !== journal) return illisible;
  if (a(ch, 'date') && (dateOk(ch.date) ? ch.date : null) !== date) return illisible;
  // lot A-5a-1e (FAIBLE) : n° auxiliaire absent ou null = sans tiers ; sinon texte ASCII lisible, sinon ligne illisible
  const auxSrc = fait ? ch : l, auxLu = a(auxSrc, 'aux_num');
  /** @type {string | null} */ let aux = null;
  if (auxLu && auxSrc.aux_num !== null) {
    if (typeof auxSrc.aux_num !== 'string' || !AUX_ASCII.test(bords(auxSrc.aux_num))) return illisible;
    aux = bords(auxSrc.aux_num);
  }
  const debit = fait ? ch.debit : l.debit, credit = fait ? ch.credit : l.credit;
  /** @type {string[]} */ const raisons = [];
  if (journal === null) raisons.push('journal-illisible');
  if (compte === null) raisons.push('compte-illisible');
  if (date === null) raisons.push('fec-ligne-non-datee');
  if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit)) raisons.push('montant-illisible');
  const { journal_fec: _j, compte_fec: _c, aux_num: _x, ...reste } = l;
  /** @type {any} */ const ligne = { ...reste, journal, compte, date, debit, credit };
  if (auxLu) ligne.aux_num = aux;
  return { ligne, raisons };
}
