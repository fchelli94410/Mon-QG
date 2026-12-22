// Lot A23a (22/12/2026, feuille de route LMNP 2025, actions 23 et 58) : contrôle programmé que le FEC de l'exercice est complet, une
// seule définition pour les acquisitions (acquisitions-preuves.js › entreesDesPreuves) et les cessions (fin-lmnp.js). Fonction pure.
// Texte officiel lu le 22/12/2026 : BOI-CF-IOR-60-40-20 du 07/06/2017, § 40 et 100 (numérotation des écritures croissante, sans rupture
// ni inversion, unique pour le fichier ou propre à chaque journal ; premiers numéros = reprise des soldes) et § 50 (le fichier contient
// toutes les écritures de l'exercice). Cinq contrôles, tous exigés :
//  1. chaque ligne lisible (ligne-fec.js) et datée de l'exercice ;
//  2. numéros entiers de 1 à N sans trou, pour tout le fichier ou pour chaque journal ; un numéro = un seul journal et une seule date ;
//  3. chaque écriture équilibrée au centime ;
//  4. ouverture prouvée égale à la clôture de l'an dernier (acquisitions-preuves.js › ouverturePrise) ;
//  5. chaque case de la liasse lue par le juge (2033-A, 2033-B jusqu'au résultat, 2033-C) égale à l'euro à la même case calculée sur le
//     FEC (api/_liasse_is.js, seul calcul des cases) : c'est elle qui voit les dernières écritures ou un journal entier manquants.
//     Case imprimée vide = 0 (lecteurs du juge) ; case illisible ou page absente = non lue, jamais égale. Une liasse plus récente
//     connue de l'appli (juge plus_recentes) = « liasse-plus-recente » : l'ancienne ne juge plus rien (même règle que liasse.js).
// Une date qui recule dans un journal est comptée, sans bloquer (une saisie tardive ne retire aucune écriture).
// Limite (config completude.fec.limite), rangée avec le résultat : « égal par case » ne dit rien d'un compte seul.
// Jamais d'exception : panne ou entrée hostile = non complet (« controle-en-panne »). Raisons = liste fermée de la config.
import { createRequire } from 'node:module';
import { lireLigneFec } from './ligne-fec.js';
import { comptesDuFec } from './liasse-entiere.js';
import { lireLignesCodes, lireColonnes, RANGEES_ACTIF, RANGEES_2033C, CODES_PASSIF } from './liasse-pages.js';
import { lireCases2033B, arrondiEuro, PRODUITS, CHARGES } from './liasse.js';
import { centimesIS, centimesAnnexes } from '../../api/_liasse_is.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions.completude.fec;
export const VERSION_FEC_COMPLET = /** @type {string} */ (CFG.version);
const NUMERO = /^[1-9]\d*$/;
// 169 = « dont » (ni un solde de classe 1 à 5 à part, ni une case du total) ; 495 à 499 = renvois de la 2033-C sans compte
const CODES_A = RANGEES_ACTIF.flat(), CODES_P = CODES_PASSIF.filter((k) => k !== '169'), CODES_C = RANGEES_2033C.filter((r) => r[0] !== '495').flat();
const CODES_B = [...PRODUITS, '232', ...CHARGES, '264', '270', '280', '290', '294', '300', '306', '310'];

/** numéros d'une suite : de 1 à N sans trou @param {Set<number>} s */
const sansTrou = (s) => s.size > 0 && Math.max(...s) === s.size;

const MAX_MANQUANTS = 50;
/** premiers numéros absents d'une suite de 1 à son plus grand numéro @param {Set<number>} s @param {string} prefixe @returns {string[]} */
function manquants(s, prefixe) {
  /** @type {string[]} */ const out = [];
  let attendu = 1;
  for (const n of [...s].sort((a, b) => a - b)) { for (; attendu < n && out.length < MAX_MANQUANTS; attendu++) out.push(`${prefixe}${attendu}`); attendu = n + 1; }
  return out;
}

/** suite des numéros (contrôle 2), équilibre (3) et dates @param {any[]} lignes lignes lues, dans l'ordre du fichier @param {Set<string>} raisons */
function ecritures(lignes, raisons) {
  /** @type {Map<string, { journal: string, n: number, dates: Set<string>, solde: number }>} */ const parCle = new Map();
  for (const l of lignes) {
    const n = typeof l.ecriture === 'string' && NUMERO.test(l.ecriture) ? Number(l.ecriture) : NaN;
    if (!Number.isSafeInteger(n)) { raisons.add('numero-illisible'); continue; }
    const k = `${l.journal}|${n}`, e = parCle.get(k) || { journal: l.journal, n, dates: new Set(), solde: 0 };
    e.dates.add(l.date); e.solde += l.debit - l.credit; parCle.set(k, e);
  }
  const es = [...parCle.values()];
  if (es.some((e) => e.solde !== 0)) raisons.add('ecriture-desequilibree');
  const tous = new Set(es.map((e) => e.n)), deuxJournaux = tous.size !== es.length;
  /** @type {Map<string, Set<number>>} */ const journaux = new Map();
  for (const e of es) journaux.set(e.journal, (journaux.get(e.journal) || new Set()).add(e.n));
  const parFichier = !deuxJournaux && sansTrou(tous), parJournal = es.length > 0 && [...journaux.values()].every(sansTrou);
  // ni l'une ni l'autre suite : un numéro commun à deux journaux est un doublon de la suite unique ; un numéro absent partout manque
  const suivie = parFichier || parJournal;
  if (!suivie && deuxJournaux) raisons.add('numero-en-double');
  if (!suivie && es.length && !sansTrou(tous)) raisons.add('numero-manquant');
  const absents = suivie ? [] : deuxJournaux ? [...journaux].flatMap(([j, s]) => manquants(s, `${j} `)).slice(0, MAX_MANQUANTS) : manquants(tous, '');
  if (es.some((e) => e.dates.size > 1)) raisons.add('numero-en-double');
  let recule = 0;
  for (const j of journaux.keys()) {
    const ds = es.filter((e) => e.journal === j).sort((a, b) => a.n - b.n).map((e) => [...e.dates].sort()[0]);
    recule += ds.filter((d, i) => i > 0 && d < ds[i - 1]).length;
  }
  return { nombre: es.length, recule, absents, numerotation: parFichier ? 'fichier' : parJournal ? 'journal' : null };
}

/** cases de la liasse lue comparées à l'euro à celles du FEC (contrôle 5) @param {any[]} lignes @param {number} an @param {string[]} jo @param {any} pages @param {any} regles @param {Set<string>} raisons */
function cloture(lignes, an, jo, pages, regles, raisons) {
  const comptes = comptesDuFec(lignes, an, jo), x = centimesIS(comptes, regles), C = centimesAnnexes(comptes, regles).C, p = pages && typeof pages === 'object' ? pages : {};
  if (x.nonClasses.bilan.length || x.nonClasses.resultat.length) raisons.add('compte-sans-case');
  const page = (/** @type {string} */ k) => (typeof p[k] === 'string' ? p[k] : '');
  /** @type {{ formulaire: string, case: string }[]} */ const ecarts = [], nonLues = [];
  let comparees = 0;
  for (const [formulaire, codes, lu, fec] of /** @type {[string, string[], { cases: Record<string, number>, illisibles: string[] }, Record<string, number>][]} */ ([
    ['2033-A', CODES_A, lireLignesCodes(page('2033-A'), RANGEES_ACTIF), x.A], ['2033-A', CODES_P, lireColonnes(page('2033-A'), CODES_PASSIF), x.A],
    ['2033-B', CODES_B, lireCases2033B(page('2033-B')), x.B], ['2033-C', CODES_C, lireLignesCodes(page('2033-C'), RANGEES_2033C), C]])) {
    for (const k of codes) {
      if (lu.illisibles.includes(k) || !Number.isFinite(lu.cases[k])) { nonLues.push({ formulaire, case: k }); continue; }
      comparees++;
      if (lu.cases[k] !== arrondiEuro(fec[k] || 0) + 0) ecarts.push({ formulaire, case: k });
    }
  }
  if (nonLues.length) raisons.add('cloture-non-lue');
  if (ecarts.length) raisons.add('cloture-differente');
  return { comparees, ecarts, nonLues };
}

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], ouvertureProuvee: boolean, pages: Record<string, string> | null, regles: any, plusRecentes?: any[] }} e
 *   lignes du FEC de l'exercice (jeu rangé en entier, contrôlé par api/_compta_base.js › lignesFec) ; pages du juge de l'exercice ;
 *   regles : config/liasse_is.json ; plusRecentes : liasses plus récentes connues (juge plus_recentes)
 * @returns {{ version: string, complet: boolean, raisons: string[], numerotation: string | null, compte: Record<string, number>, numeros_manquants: string[], ecarts: any[], non_lues: any[], limite: string }}
 */
export function fecComplet(e) {
  /** @type {Set<string>} */ const raisons = new Set();
  let ec = { nombre: 0, recule: 0, absents: /** @type {string[]} */ ([]), numerotation: /** @type {string | null} */ (null) }, cl = { comparees: 0, ecarts: /** @type {any[]} */ ([]), nonLues: /** @type {any[]} */ ([]) }, nb = 0;
  try {
    const { an, fec, journauxOuverture, ouvertureProuvee, pages, regles, plusRecentes = [] } = e;
    if (!Number.isSafeInteger(an) || !Array.isArray(fec) || !fec.length) raisons.add('fec-absent');
    else {
      nb = fec.length;
      const lues = fec.map(lireLigneFec), lignes = lues.filter((x) => x.ligne && !x.raisons.length).map((x) => /** @type {any} */ (x.ligne));
      if (lignes.length !== lues.length) raisons.add('ligne-illisible');
      if (lignes.some((l) => !l.date.startsWith(`${an}-`))) raisons.add('ligne-hors-exercice');
      if (ouvertureProuvee !== true) raisons.add('ouverture-non-prouvee');
      if (!Array.isArray(plusRecentes) || plusRecentes.length) raisons.add('liasse-plus-recente');
      ec = ecritures(lignes, raisons);
      cl = cloture(lignes, an, journauxOuverture, pages, regles, raisons);
    }
  } catch { raisons.add('controle-en-panne'); }
  return { version: VERSION_FEC_COMPLET, complet: raisons.size === 0, raisons: [...raisons].sort(), numerotation: ec.numerotation,
    compte: { lignes: nb, ecritures: ec.nombre, dates_en_arriere: ec.recule, cases_comparees: cl.comparees }, numeros_manquants: ec.absents, ecarts: cl.ecarts, non_lues: cl.nonLues, limite: CFG.limite };
}
