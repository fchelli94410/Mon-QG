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
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { aNouveauxLmnp, VERSION_OUVERTURE } from './a-nouveaux.js';
import { cessionsLmnp, VERSION_CESSIONS } from './cessions.js';
import { partPriveeLmnp, VERSION_PART_PRIVEE } from './part-privee.js';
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
const EMPREINTE_CFG = empreinteCanonique([CFG, req('../../config/liasse_is.json')]);

/** signature des sources de fin_lmnp (aucun montant) @param {{ fecPrecJeu: string | null, nuitsJeu: string | null, relevesJeu: string | null, precA: string | null }} e */
function sources({ fecPrecJeu, nuitsJeu, relevesJeu, precA }) {
  return { versions: [VERSION_OUVERTURE, VERSION_CESSIONS, VERSION_PART_PRIVEE], config: EMPREINTE_CFG, fec_prec_jeu: fecPrecJeu, nuits_jeu: nuitsJeu, releves_jeu: relevesJeu,
    page_2033a: typeof precA === 'string' ? sha(precA) : null };
}

/** empreinte actuelle des sources, relue dans la base au moment de l'affichage ; panne de lecture = null (toujours périmée)
 * @param {{ fx: any, an: number, precA: string | null }} e @returns {Promise<string | null>} */
export async function signatureFinLmnp({ fx, an, precA }) {
  if (!fx) return empreinteCanonique(sources({ fecPrecJeu: null, nuitsJeu: null, relevesJeu: null, precA }));
  try {
    const [a, n, r] = await Promise.all([fx.jeuActif('fec', an - 1), fx.jeuActif('nuits', an), fx.jeuActif(JEU_RELEVES, an)]);
    return empreinteCanonique(sources({ fecPrecJeu: a ? a.cle : null, nuitsJeu: n ? n.cle : null, relevesJeu: r ? r.cle : null, precA }));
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

/**
 * @param {{ fx: any, an: number, fec: any[] | null, lignes: any[] | null, precA: string | null, pages: Record<string, string> | null,
 *   journauxOuverture: string[], reglesBilan: any[], biens?: Record<string, any> }} e  biens : config/fin-lmnp.json › part_privee.biens ;
 *   banqueComplete et fecComplet ne sont jamais reçus de l'appelant (lot A-5a-1e) : lus ici (jeu « releves ») ou false
 */
export async function finLmnpBase({ fx, an, fec, lignes, precA, pages, journauxOuverture, reglesBilan, biens = CFG.part_privee.biens }) {
  /** @type {string[]} */ const erreurs = [];
  let fecPrec = null, nuits = null;
  /** @type {string | null} */ let fecPrecJeu = null, nuitsJeu = null, relevesJeu = null;
  let banqueComplete = false;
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
    try { const r = await fx.jeuActif(JEU_RELEVES, an); relevesJeu = r ? r.cle : null; banqueComplete = !!r && !!r.valeur && r.valeur.complet === true; } catch { relevesJeu = 'non-lu'; erreurs.push('jeu « releves » non lu : banque non prouvée complète'); }
    try { const n = await fx.jeuActif('nuits', an); nuitsJeu = n ? n.cle : null; nuits = n && n.valeur ? n.valeur : null; } catch { nuitsJeu = 'non-lu'; erreurs.push('jeu « nuits » non lu'); }
  }
  const src = sources({ fecPrecJeu, nuitsJeu, relevesJeu, precA }), sources_sha = empreinteCanonique(src);
  try {
    const ouverture = aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec, pagePrec: precA });
    const cessions = cessionsLmnp({ an, lignes, fec, journauxOuverture, banqueComplete, fecComplet: false, actes: (CFG.cessions.actes || {})[String(an)] || [], juge: jugeCessions(pages) });
    const part_privee = Object.fromEntries(Object.entries(biens).map(([b, cfg]) => [b, partPriveeLmnp({ an, bien: b, nuits, fec, cfg })]));
    return { ouverture, cessions, part_privee, erreurs, sources: src, sources_sha };
  } catch (x) {
    // rien de prouvé affiché ; l'empreinte des sources est rangée pour que la fraîcheur suive leurs changements
    return { erreur: texteErreur(x, 'calcul en panne sans message').slice(0, 160), erreurs, sources: src, sources_sha };
  }
}
