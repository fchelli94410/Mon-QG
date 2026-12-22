// Lots A-5a-1a et A-5a-1b (21/12/2026, feuille de route LMNP, actions 57, 58 et 25) : branchement sur la base (A-5a-1b), appelé par le recalcul des liens
// (api/_compta_base.js, après la liasse) ; résultat rangé dans base-liasse:<an> › fin_lmnp. Lectures seules :
//  - FEC de l'an dernier : faits « fec » du jeu actif de l'exercice précédent (nombre de faits = lignes du jeu, sinon non pris) ;
//  - jeu « nuits » actif de l'exercice (robot « Comptes intermédiaires ») ;
//  - page 2033-A de la plaquette de l'an dernier (base-juge-liasse-prec › page_2033a) et pages du juge de l'exercice (renvoi
//    « cédées », diminutions de la 2033-C), rangées par le robot « Classement ».
// Aucun calcul ici : a-nouveaux.js, cessions.js, part-privee.js.
// Fraîcheur (lot A-5a-1b, relecture 2 du lot A-5a-1) : empreinte canonique UNIQUE des sources (sha256 d'un JSON à clés triées,
// récursif) rangée avec le résultat (fin_lmnp.sources_sha) et recomparée par api/_compta_liasse_suivi.js › liasseAJour à
// l'empreinte recalculée à la lecture (signatureFinLmnp) : une chaîne, que jsonb ne réordonne pas ; jamais JSON.stringify d'un objet
// relu de qg_etat (Postgres réordonne les clés jsonb). Une source changée ou une panne de lecture rend la liasse « à vérifier ».
// Lot A-5a-1c1 (MOYEN de la relecture du lot A-5a-1b ; FAIBLE de la relecture 1 du lot A-5a-1c) : finLmnpBase ne lève jamais : un
// calcul en panne range { erreur (jamais vide), erreurs, sources, sources_sha }, et la fraîcheur compare l'empreinte même en erreur.
// Tout objet lancé (null, undefined, Object.create(null), toString ou message qui lève) devient un texte (texteErreur), jamais une exception.
// Lot A-5a-1e (22/12/2026, FAIBLE de la relecture du lot A-5a-1d2) : banqueComplete lu ici, jamais donné par l'appelant : jeu actif
// « releves » de l'exercice (api/_compta_faits_releves.js › nomJeu('LMNP')) complet (valeur.complet === true), même critère que les
// soldes au 31/12 (lignesSoldes) et que le classement (rangerClassementEntite) ; panne de lecture = non complète. Sa clé entre dans les
// sources (fraîcheur). fecComplet = false toujours : aucun contrôle de complétude du FEC de l'exercice n'existe dans le code (le nombre
// de faits égal aux lignes du jeu prouve seulement que le fichier reçu est rangé en entier) ; les cessions restent « à prouver ».
// Lot A-5a-3 (22/12/2026, action 23) : acquisitions de l'exercice (acquisitions.js) branchées ici, comme les cessions : pièces, liens et
// lignes de banque passés par le recalcul des liens (api/_compta_base.js) ; faits des gérants lus ici (jeux actifs des sources à
// faits.bien, api/_compta_faits_gerants.js › lignesGerant, même lecture que les liens), jamais reçus de l'appelant ; complétude
// (fecComplet, relevesCompletsJusquau, comptesRendusCompletsJusquau) jamais reçue : aucune preuve dans le code, donc absente et
// « à prouver » (fec-non-complet, releves-incomplets, comptes-rendus-incomplets). Contrôle bloquant controlerAcquisitions (recalcul
// depuis les mêmes entrées) : un manquement = rien de rangé (erreur + manquements), rendu au robot « Classement » (ÉCART bloquant).
// Correction de la 1re relecture « non » (22/12/2026) : seule source des acquisitions (l'ancien bloc de fin-annee.js est retiré,
// chercher_base « fin » lit ce résultat) ; fin_lmnp absent = erreurAcquisitions bloquante (jamais vert) ; quote-part partagée avec
// api/_compta_base.js (config-lmnp.js, absente = quote-part-non-fournie) ; sources de gérant sans jeu actif dites (gerants_sans_jeu).
// La régularisation (regularisation.js) n'est PAS branchée : séjours et échéances sans adaptateur, et aucune preuve que les pièces de
// l'exercice suivant sont toutes rangées (un compte sans élément pourrait sortir « egal » sans preuve).
// Lot A-5a-4 (22/12/2026) : complétude lue ici sur les preuves rangées (compta/preuves/completude.js), jamais reçue de l'appelant :
// relevés = jeu actif « releves » de l'exercice (fin du dernier relevé chaîné de chaque compte suivi, la plus petite) ; comptes rendus =
// jeux actifs des sources de gérants (même jeu que leurs lignes, sinon non lu) ; aucune source = sansGerant ; FEC : toujours absent
// (aucune preuve programmée, config acquisitions.completude.fec). L'ouverture calculée ici (a-nouveaux.js) est passée aux acquisitions
// (journal d'ouverture reconnu par son contenu) ; tout est recalculé par le contrôle depuis les mêmes entrées.
// Correction de la 1re relecture « non » (22/12/2026) : (M4) seules les PREUVES sont passées aux acquisitions (jeu « releves », jeux
// des gérants, sources, biens et déclarations par bien, entrées de l'ouverture) : le calcul et le contrôle recalculent chacun complétude
// et ouverture (acquisitions-preuves.js › entreesDesPreuves), jamais des dates reçues ; (M1) biens de l'entité = config/lmnp.json hors
// types_exclus, déclarés un par un (acquisitions.completude.comptes_rendus.biens) ; (FAIBLE) chaque jeu de gérant lu une seule fois
// (lignesGerant rend aussi la valeur du jeu).
// Lot A-5a-5 (22/12/2026) : jeux actifs de l'exercice SUIVANT lus aussi (relevés de l'entité avec les lignes du journal de banque de leurs
// relevés, comptes rendus des gérants), passés en preuves (relevesSuivant, gerantsSuivants) : complétude au-delà du 31/12 seulement par
// eux (completude.js) et leurs mouvements lus par la règle de prudence ; leurs clés entrent dans l'empreinte des sources (fraîcheur).
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { aNouveauxLmnp, VERSION_OUVERTURE } from './a-nouveaux.js';
import { cessionsLmnp, VERSION_CESSIONS } from './cessions.js';
import { partPriveeLmnp, VERSION_PART_PRIVEE } from './part-privee.js';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from './acquisitions.js';
import { VERSION_COMPLETUDE } from './completude.js';
import { entreesDesPreuves } from './acquisitions-preuves.js';
import { lignesGerant } from '../../api/_compta_faits_gerants.js';
import { BIENS_LMNP, QUOTE_PART_A_PROUVER } from './config-lmnp.js';
import { lireLignesCodes, lireRenvois, RANGEES_2033C, CODES_RENVOIS } from './liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json');
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
/** JSON à clés triées, récursif (l'ordre des tableaux compte) @param {any} v @returns {string} */
const canonique = (v) => (Array.isArray(v) ? `[${v.map(canonique).join(',')}]` : v && typeof v === 'object'
  ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonique(v[k])}`).join(',')}}` : JSON.stringify(v ?? null));
/** empreinte canonique : indépendante de l'ordre des clés (valeur écrite ou relue de jsonb) @param {any} v */
export const empreinteCanonique = (v) => sha(canonique(v));
/** texte d'un objet lancé, sans jamais lever (Object.create(null), toString ou message piégé) ; vide ou illisible = défaut
 * @param {any} x @param {string} defaut */
export function texteErreur(x, defaut) {
  try {
    const m = x !== null && (typeof x === 'object' || typeof x === 'function') ? x.message : undefined;
    const t = String(m || x);
    return typeof t === 'string' && t.length ? t : defaut;
  } catch { return defaut; }
}
const JEU_RELEVES = 'releves'; // = api/_compta_faits_releves.js › nomJeu('LMNP') (test tests/compta-lotA5a1e.test.js)
const INTER = req('../../config/intermediaires.json'), LMNP = req('../../config/lmnp.json');
const EMPREINTE_CFG = empreinteCanonique([CFG, req('../../config/liasse_is.json'), INTER, LMNP, req('../../config/comptes-suivis.json')]);
// lot A-5a-3 : mêmes sources de gérants que les liens (api/_compta_base.js › gerantsDe) ; biens et quote-part à prouver de la config
const SOURCES_G = /** @type {any[]} */ ((INTER.sources || []).filter((/** @type {any} */ s) => s.faits && s.faits.bien));
const GERANTS = /** @type {string[]} */ (SOURCES_G.map((/** @type {any} */ s) => s.id));
// lot A-5a-4 (M1) : déclarations des comptes rendus par bien et types de config/lmnp.json qui ne sont pas des biens
const CR = CFG.acquisitions.completude.comptes_rendus, TYPES_EXCLUS = /** @type {string[]} */ (CR.types_exclus || []);
// correction de la 1re relecture « non » (M1) : définition partagée (config-lmnp.js) ; absente = undefined (quote-part-non-fournie)

/** signature des sources de fin_lmnp (aucun montant) ; lot A-5a-5 : jeux de N+1 (relevés, gérants) compris
 * @param {{ fecPrecJeu: string | null, nuitsJeu: string | null, relevesJeu: string | null, precA: string | null, gerants: Record<string, string | null>, suivants?: { releves: string | null, gerants: Record<string, string | null> } }} e */
function sources({ fecPrecJeu, nuitsJeu, relevesJeu, precA, gerants, suivants = { releves: null, gerants: Object.fromEntries(GERANTS.map((g) => [g, null])) } }) {
  return { versions: [VERSION_OUVERTURE, VERSION_CESSIONS, VERSION_PART_PRIVEE, VERSION_ACQUISITIONS, VERSION_COMPLETUDE], config: EMPREINTE_CFG, fec_prec_jeu: fecPrecJeu, nuits_jeu: nuitsJeu, releves_jeu: relevesJeu,
    page_2033a: typeof precA === 'string' ? sha(precA) : null, gerants, releves_suivant_jeu: suivants.releves, gerants_suivants: suivants.gerants };
}
/** lot A-5a-5 : jeux actifs de N+1 (relevés de l'entité, gérants) ; le journal de banque des relevés N+1 n'est lu que si le jeu N+1 existe ;
 * panne = « non-lu » (empreinte différente) et aucune extension @param {any} fx @param {number} an @param {(shas: string[]) => Promise<Map<string, any>>} [lireJournal]
 * @returns {Promise<{ releves: string | null, gerants: Record<string, string | null>, relevesSuivant: any, gerantsSuivants: Record<string, any> }>} */
async function suivantsDe(fx, an, lireJournal) {
  const vide = { releves: null, gerants: Object.fromEntries(GERANTS.map((g) => [g, null])), relevesSuivant: null, gerantsSuivants: {} };
  if (!fx) return vide;
  /** @type {any} */ let relevesSuivant = null, releves = null;
  try {
    const r = await fx.jeuActif(JEU_RELEVES, an + 1);
    releves = r ? r.cle : null;
    if (r && r.valeur && Array.isArray(r.valeur.comptes) && lireJournal) {
      const shas = [...new Set(r.valeur.comptes.flatMap((/** @type {any} */ c) => (c && Array.isArray(c.releves) ? c.releves : []).map((/** @type {any} */ x) => String(x && x.doc).split(':')[1])).filter(Boolean))];
      const j = await lireJournal(shas);
      /** @type {Record<string, any[]>} */ const journal = {};
      for (const [k, x] of j) if (x && x.releve && Array.isArray(x.lignes) && Number(x.releve.operations) === x.lignes.length) journal[k] = x.lignes.map((/** @type {any} */ l) => ({ rang: l.rang, date_op: l.date_op, montant: l.montant, libelle: l.libelle }));
      relevesSuivant = { jeu: r.valeur, journal };
    }
  } catch { releves = 'non-lu'; relevesSuivant = null; }
  /** @type {Record<string, string | null>} */ const gerants = {};
  /** @type {Record<string, any>} */ const gerantsSuivants = {};
  for (const g of GERANTS) {
    try { const x = await lignesGerant(g, an + 1, fx); gerants[g] = x.jeu; if (x.jeu && x.valeur) gerantsSuivants[g] = x.valeur; } catch { gerants[g] = 'non-lu'; }
  }
  return { releves, gerants, relevesSuivant, gerantsSuivants };
}
/** lecture par défaut du journal de banque (chargée seulement quand un jeu N+1 existe) @param {string[]} shas */
const journalParDefaut = async (shas) => (await import('../../api/_compta_faits_releves.js')).journalDesReleves(shas);
/** lot A-5a-3 : lignes des comptes rendus des gérants (jeux actifs) ; jeu sans tableau de lignes ou panne = illisible (null), jamais [] en silence ;
 * lot A-5a-4 : valeur de chaque jeu actif (complétude), prise seulement si c'est le même jeu que celui des lignes (sinon null : non prouvé)
 * @param {any} fx @param {number} an @returns {Promise<{ jeux: Record<string, string | null>, lignes: any[] | null, valeurs: Record<string, any> }>} */
async function gerantsDe(fx, an) {
  if (!fx) return { jeux: Object.fromEntries(GERANTS.map((g) => [g, null])), lignes: null, valeurs: {} };
  // correction de la 1re relecture (FAIBLE) : un seul jeuActif par source ; valeur = celle du jeu des lignes
  const rs = await Promise.all(GERANTS.map((g) => lignesGerant(g, an, fx)));
  const valeurs = Object.fromEntries(GERANTS.map((g, i) => [g, rs[i].jeu && rs[i].valeur ? rs[i].valeur : null]));
  return { jeux: Object.fromEntries(GERANTS.map((g, i) => [g, rs[i].jeu])), lignes: rs.every((r) => Array.isArray(r.lignes)) ? rs.flatMap((r) => r.lignes) : null, valeurs };
}

/**
 * lot A-5a-3 : acquisitions de l'exercice et contrôle bloquant (recalcul depuis les mêmes entrées) ; un manquement ou une panne = aucun
 * résultat (erreur, manquements), jamais une exception @param {any} e entrées d'acquisitionsLmnp
 * @param {{ calculer?: (e: any) => any, controler?: (r: any, e: any) => string[] }} [d] (tests : calcul falsifié)
 */
export function acquisitionsControlees(e, { calculer = acquisitionsLmnp, controler = controlerAcquisitions } = {}) {
  try {
    const r = calculer(e), m = controler(r, e);
    if (!Array.isArray(m)) return { erreur: 'contrôle des acquisitions illisible', manquements: [] };
    return m.length ? { erreur: `contrôle bloquant des acquisitions : ${m.length} manquement(s)`, manquements: m.slice(0, 50).map((x) => String(x).slice(0, 160)) } : { ...r, controle: [] };
  } catch (x) { return { erreur: `acquisitions en panne : ${texteErreur(x, 'sans message').slice(0, 120)}` }; }
}
/** message du robot « Classement » (ÉCART bloquant) : null seulement si les acquisitions sont calculées et contrôlées ; fin_lmnp absent
 * = message (correction G2 de la 1re relecture : jamais vert sans acquisitions) @param {any} f fin_lmnp rangé @returns {string | null} */
export function erreurAcquisitions(f) {
  if (f == null) return 'fin d\'année LMNP absente : acquisitions non calculées';
  if (typeof f !== 'object' || f.erreur) return 'fin d\'année LMNP en panne : acquisitions non contrôlées';
  const a = f.acquisitions;
  if (!a || typeof a !== 'object') return 'acquisitions absentes de la fin d\'année LMNP';
  if (a.erreur) return String(a.erreur).replace(/\d{3,}/g, 'n').slice(0, 160);
  return Array.isArray(a.controle) && a.controle.length === 0 ? null : 'acquisitions sans contrôle passé';
}

/** empreinte actuelle des sources, relue dans la base au moment de l'affichage ; panne de lecture = null (toujours périmée)
 * @param {{ fx: any, an: number, precA: string | null }} e @returns {Promise<string | null>} */
export async function signatureFinLmnp({ fx, an, precA }) {
  if (!fx) return empreinteCanonique(sources({ fecPrecJeu: null, nuitsJeu: null, relevesJeu: null, precA, gerants: (await gerantsDe(null, an)).jeux }));
  try {
    const [a, n, r, g, s] = await Promise.all([fx.jeuActif('fec', an - 1), fx.jeuActif('nuits', an), fx.jeuActif(JEU_RELEVES, an), gerantsDe(fx, an), suivantsDe(fx, an)]);
    return empreinteCanonique(sources({ fecPrecJeu: a ? a.cle : null, nuitsJeu: n ? n.cle : null, relevesJeu: r ? r.cle : null, precA, gerants: g.jeux, suivants: s }));
  } catch { return null; }
}

/** valeurs de la liasse déposée de l'exercice pour la comparaison des cessions ; une valeur non lue = juge non lu (null) @param {any} pages */
function jugeCessions(pages) {
  if (!pages || typeof pages['2033-A'] !== 'string' || typeof pages['2033-C'] !== 'string') return null;
  const r = lireRenvois(pages['2033-A'], CODES_RENVOIS), c = lireLignesCodes(pages['2033-C'], RANGEES_2033C);
  const code = String(CFG.cessions.code_cedees), dims = /** @type {string[]} */ (CFG.cessions.codes_diminutions);
  if (r.illisibles.includes(code) || !(code in r.cases) || dims.some((k) => c.illisibles.includes(k) || !(k in c.cases))) return null;
  return { cedees: r.cases[code], diminutions: Object.fromEntries(dims.map((k) => [k, c.cases[k]])) };
}

/** appel du recalcul des liens (api/_compta_base.js) : finLmnpBase, toute exception devenue { erreur } (la liasse reste rangée)
 * @param {any} e entrées de finLmnpBase */
export const finLmnpSur = (e) => finLmnpBase(e).catch((/** @type {any} */ x) => ({ erreur: texteErreur(x, 'calcul en panne sans message').slice(0, 160) }));

/**
 * @param {{ fx: any, an: number, fec: any[] | null, lignes: any[] | null, precA: string | null, pages: Record<string, string> | null,
 *   journauxOuverture: string[], reglesBilan: any[], biens?: Record<string, any>, pieces?: any[], liens?: any[], biensLmnp?: any[], quotePartLmnp?: string[],
 *   declarationsGerants?: Record<string, any>, controler?: (r: any, e: any) => string[], lireJournal?: (shas: string[]) => Promise<Map<string, any>> }} e
 *   lireJournal : lignes du journal de banque des relevés du jeu « releves » de N+1 (lot A-5a-5 ; tests : lecture inventée)
 *   declarationsGerants : déclarations par bien (défaut : config) ; controler : contrôle (tests : espion)
 *   biens : config/fin-lmnp.json › part_privee.biens ; banqueComplete et fecComplet ne sont jamais reçus de l'appelant (lot A-5a-1e) :
 *   lus ici (jeu « releves ») ou false ; lot A-5a-3 : pieces et liens du recalcul des liens ; biensLmnp, quotePartLmnp : config par
 *   défaut (tests : biens inventés) ; faits des gérants et complétude jamais reçus de l'appelant
 */
export async function finLmnpBase({ fx, an, fec, lignes, precA, pages, journauxOuverture, reglesBilan, biens = CFG.part_privee.biens, pieces = [], liens = [], biensLmnp = BIENS_LMNP, quotePartLmnp = QUOTE_PART_A_PROUVER,
  declarationsGerants = CR.biens, controler = controlerAcquisitions, lireJournal = journalParDefaut }) {
  /** @type {string[]} */ const erreurs = [];
  let fecPrec = null, nuits = null;
  /** @type {string | null} */ let fecPrecJeu = null, nuitsJeu = null, relevesJeu = null;
  let banqueComplete = false;
  /** @type {any} */ let relevesValeur = null;
  if (fx) {
    try {
      const a = await fx.jeuActif('fec', an - 1);
      fecPrecJeu = a ? a.cle : null;
      if (a && a.valeur && a.valeur.doc) {
        const fs = await fx.faitsDuDoc('fec', a.valeur.doc, { max: 50000 });
        if (Number.isInteger(a.valeur.lignes) && fs.length === a.valeur.lignes) fecPrec = fs.map((/** @type {[string, any]} */ [, v]) => v);
        else erreurs.push('FEC de l\'an dernier : nombre de faits différent des lignes du jeu, non pris pour juge');
      }
    } catch (x) { fecPrecJeu = 'non-lu'; erreurs.push(`FEC de l'an dernier non lu (${texteErreur(x, 'sans message').slice(0, 80)})`); }
    try { const r = await fx.jeuActif(JEU_RELEVES, an); relevesJeu = r ? r.cle : null; banqueComplete = !!r && !!r.valeur && r.valeur.complet === true; relevesValeur = r ? r.valeur : null; } catch { relevesJeu = 'non-lu'; erreurs.push('jeu « releves » non lu : banque non prouvée complète'); }
    try { const n = await fx.jeuActif('nuits', an); nuitsJeu = n ? n.cle : null; nuits = n && n.valeur ? n.valeur : null; } catch { nuitsJeu = 'non-lu'; erreurs.push('jeu « nuits » non lu'); }
  }
  // lot A-5a-3 : faits des gérants ; panne = jeux « non-lu » (empreinte différente de toute lecture réussie) et acquisitions non calculées
  /** @type {{ jeux: Record<string, string | null>, lignes: any[] | null, valeurs: Record<string, any> }} */ let ger;
  try { ger = await gerantsDe(fx, an); } catch { ger = { jeux: Object.fromEntries(GERANTS.map((g) => [g, 'non-lu'])), lignes: null, valeurs: {} }; erreurs.push('faits des gérants non lus'); }
  const sv = await suivantsDe(fx, an, lireJournal);
  if (sv.releves === 'non-lu' || Object.values(sv.gerants).includes('non-lu')) erreurs.push('jeux de l\'exercice suivant non lus : complétude au 31/12 seulement');
  const src = sources({ fecPrecJeu, nuitsJeu, relevesJeu, precA, gerants: ger.jeux, suivants: sv }), sources_sha = empreinteCanonique(src);
  try {
    const ouverture = aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec, pagePrec: precA });
    const cessions = cessionsLmnp({ an, lignes, fec, journauxOuverture, banqueComplete, fecComplet: false, actes: (CFG.cessions.actes || {})[String(an)] || [], juge: jugeCessions(pages) });
    const part_privee = Object.fromEntries(Object.entries(biens).map(([b, cfg]) => [b, partPriveeLmnp({ an, bien: b, nuits, fec, cfg })]));
    // complétude absente (aucune preuve dans le code) : fec-non-complet, releves-incomplets, comptes-rendus-incomplets
    // FAIBLE de la 1re relecture : source de gérant sans jeu actif dite (gerants_sans_jeu), jamais [] en silence
    const sansJeu = GERANTS.filter((g) => ger.jeux[g] == null);
    // lot A-5a-4, correction de la 1re relecture (M4) : seules les preuves sont passées ; calcul et contrôle en tirent chacun complétude
    // et ouverture (entreesDesPreuves) ; la complétude rangée ici est la même fonction sur les mêmes preuves
    const preuves = { releves: relevesValeur, gerants: ger.valeurs, sources: SOURCES_G, declarations: declarationsGerants, relevesSuivant: sv.relevesSuivant, gerantsSuivants: sv.gerantsSuivants,
      biens: (Array.isArray(biensLmnp) ? biensLmnp : []).filter((/** @type {any} */ b) => b && typeof b.id === 'string' && !TYPES_EXCLUS.includes(b.type)).map((/** @type {any} */ b) => b.id),
      ouverture: { reglesBilan, fecPrec, pagePrec: precA } };
    const { completude: cp } = entreesDesPreuves(preuves, { an, fec, journauxOuverture });
    const completude = { ...cp, fec: CFG.acquisitions.completude.fec.pourquoi };
    const ac = ger.lignes ? acquisitionsControlees({ an, fec, journauxOuverture, lignes, pieces, liens, lignesGerant: ger.lignes, biens: biensLmnp, quotePart: quotePartLmnp, preuves },
      { controler }) : null;
    const acquisitions = !ac ? { erreur: 'faits des gérants illisibles ou base des faits absente : acquisitions non calculées' } : ac.erreur ? ac : { ...ac, gerants_sans_jeu: sansJeu };
    return { ouverture, cessions, part_privee, acquisitions, completude, erreurs, sources: src, sources_sha };
  } catch (x) {
    // rien de prouvé affiché ; l'empreinte des sources est rangée pour que la fraîcheur suive leurs changements
    return { erreur: texteErreur(x, 'calcul en panne sans message').slice(0, 160), erreurs, sources: src, sources_sha };
  }
}
