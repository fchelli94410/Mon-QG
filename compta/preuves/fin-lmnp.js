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
// sources (fraîcheur). fecComplet : contrôle programmé depuis le lot A23a (fec-complet.js), jamais reçu de l'appelant.
// Lot A-5a-3 (22/12/2026, action 23) : acquisitions de l'exercice (acquisitions.js) branchées ici, comme les cessions : pièces, liens et
// lignes de banque passés par le recalcul des liens (api/_compta_base.js) ; faits des gérants lus ici (jeux actifs des sources à
// faits.bien, api/_compta_faits_gerants.js › lignesGerant, même lecture que les liens), jamais reçus de l'appelant ; complétude
// (fecComplet, relevesCompletsJusquau, comptesRendusCompletsJusquau) jamais reçue : calculée sur les preuves, sinon « à prouver »
// (fec-non-complet, releves-incomplets, comptes-rendus-incomplets). Contrôle bloquant controlerAcquisitions (recalcul
// depuis les mêmes entrées) : un manquement = rien de rangé (erreur + manquements), rendu au robot « Classement » (ÉCART bloquant).
// Correction de la 1re relecture « non » (22/12/2026) : seule source des acquisitions (l'ancien bloc de fin-annee.js est retiré,
// chercher_base « fin » lit ce résultat) ; fin_lmnp absent = erreurAcquisitions bloquante (jamais vert) ; quote-part partagée avec
// api/_compta_base.js (config-lmnp.js, absente = quote-part-non-fournie) ; sources de gérant sans jeu actif dites (gerants_sans_jeu).
// La régularisation (regularisation.js) n'est PAS branchée : séjours et échéances sans adaptateur, et aucune preuve que les pièces de
// l'exercice suivant sont toutes rangées (un compte sans élément pourrait sortir « egal » sans preuve).
// Lot A-5a-4 (22/12/2026) : complétude lue ici sur les preuves rangées (compta/preuves/completude.js), jamais reçue de l'appelant :
// relevés = jeu actif « releves » de l'exercice (fin du dernier relevé chaîné de chaque compte suivi, la plus petite ; plafonnée au 31/12 au lot A-5a-5c) ; comptes rendus =
// jeux actifs des sources de gérants (même jeu que leurs lignes, sinon non lu) ; aucune source = sansGerant ; FEC : lot A23a
// (fec-complet.js, config acquisitions.completude.fec). L'ouverture calculée ici (a-nouveaux.js) est passée aux acquisitions
// (journal d'ouverture reconnu par son contenu) ; tout est recalculé par le contrôle depuis les mêmes entrées.
// Correction de la 1re relecture « non » (22/12/2026) : (M4) seules les PREUVES sont passées aux acquisitions (jeu « releves », jeux
// des gérants, sources, biens et déclarations par bien, entrées de l'ouverture) : le calcul et le contrôle recalculent chacun complétude
// et ouverture (acquisitions-preuves.js › entreesDesPreuves), jamais des dates reçues ; (M1) biens de l'entité = config/lmnp.json hors
// types_exclus, déclarés un par un (acquisitions.completude.comptes_rendus.biens) ; (FAIBLE) chaque jeu de gérant lu une seule fois
// (lignesGerant rend aussi la valeur du jeu).
// Lot A-5a-5c (22/12/2026) : seuls les jeux de l'exercice sont lus (relevés, gérants) ; aucun jeu de l'exercice suivant ni journal de
// banque de ses relevés (extension des lots A-5a-5 / A-5a-5b retirée) ; empreinte des sources sans clé de l'exercice suivant ; relevés
// prouvés au plus tard jusqu'au 31/12 (completude.js).
// Lot A23a (22/12/2026, actions 23 et 58) : FEC complet prouvé par programme (fec-complet.js : suite des numéros, écritures équilibrées,
// ouverture prouvée, cases de la liasse du juge égales à l'euro) ; un seul résultat (entreesDesPreuves), repris par les acquisitions et
// les cessions, rangé dans completude.fec. Lignes de banque reçues rapprochées du jeu « releves » (completude.js › banqueDuJeu : somme
// des lignes de chaque compte = solde au 31/12 − solde d'ouverture) : une banque vide ou partielle n'est jamais « complète ». Les pages du juge sont suivies par liasseAJour (juge_sha), la version entre dans les sources.
// Lot A-26-impots (22/12/2026, action 26) : impôts et taxes depuis les avis (impots-taxes.js) rangés dans fin_lmnp.impots ; panne à part.
// Lot d7-abritel-rapports-2 (27/12/2026, étape 77) : rapports de paiement Abritel (pièces du jeu actif « taxe-tva » de l'exercice, faits
// déjà rangés) et n° de tous les faits des documents du jeu actif « abritel » (export « Revenus ») passés aux séjours à recevoir ; clés
// des deux jeux dans les sources (taxe_tva_jeu, abritel_jeu) ; panne de lecture = « non-lu », le reste calculé comme avant.
// Lot liasse-apres-taxe-1 (27/12/2026) : la clé du jeu « taxe-tva » entier est remplacée dans les sources par l'empreinte des seules
// pièces « paiements-abritel » rangées (rapports_abritel, empreinteRapportsAbritel), même fonction au calcul et à la lecture : un jeu
// refait pour une autre entrée ne périme plus la liasse ; aucun calcul changé.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { aNouveauxLmnp, VERSION_OUVERTURE } from './a-nouveaux.js';
import { cessionsLmnp, VERSION_CESSIONS } from './cessions.js';
import { partPriveeLmnp, VERSION_PART_PRIVEE } from './part-privee.js';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from './acquisitions.js';
import { impotsTaxes, VERSION_IMPOTS } from './impots-taxes.js';
import { sejoursARecevoirSur, lireFaitsSejours, VERSION_SEJOURS_A_RECEVOIR } from './sejours-a-recevoir.js';
import { chargesAvanceSur, textesALire, VERSION_CHARGES_AVANCE } from './charges-avance.js';
import { dettesClotureSur, VERSION_DETTES_CLOTURE } from './dettes-cloture.js';
import { empreintesDeLaRecherche, rechercheDettesSur, rechercheImpossible, VERSION_RECHERCHE_DETTES } from './recherche-dettes.js';
import { sortiesSur, VERSION_SORTIES } from './sorties-remplacement.js'; // lot A58c
import { immeublesSur, textesImmeubles, VERSION_IMMEUBLES } from './immeubles-cedes.js'; // lot A58d
import { dotationsSur, VERSION_DOTATIONS } from './dotations-jours.js';
import { VERSION_LIMITE_39C } from './limite-39c.js'; // lot A59 : rangé à côté (liasse › limite_39c), même fraîcheur
import { VERSION_COMPLETUDE, banqueDuJeu } from './completude.js';
import { VERSION_FEC_COMPLET } from './fec-complet.js';
import { entreesDesPreuves } from './acquisitions-preuves.js';
import { lignesGerant } from '../../api/_compta_faits_gerants.js';
import { BIENS_LMNP, QUOTE_PART_A_PROUVER } from './config-lmnp.js';
import { FIN_LMNP_BRUT, LMNP_BRUT as LMNP } from '../../api/_brut.js';
import { siLu } from '../../api/_prive.js';
import { lireLignesCodes, lireRenvois, RANGEES_2033C, CODES_RENVOIS } from './liasse-pages.js';
import { LECTEUR_TAXE } from '../../api/_compta_faits_taxe.js';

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
const JEU_STATUT = 'statutbic'; // jeu du statut du loueur (compta/faits/statut-bic.js)
// lot d7-abritel-rapports-2 : jeu des relevés de taxe (api/_compta_faits_taxe.js) et sorte des rapports de paiement Abritel (config/taxe-tva.json)
const JEU_TAXE = 'taxe-tva', JEU_ABRITEL = 'abritel', SORTE_PAIEMENTS = req('../../config/taxe-tva.json').taxeSejour.plateformes.abritel.paiements;
const INTER = req('../../config/intermediaires.json');
const REGLES_LIASSE = req('../../config/liasse_is.json'); // règles des cases (fec-complet.js)
const EMPREINTE_CFG = siLu(() => empreinteCanonique([FIN_LMNP_BRUT, REGLES_LIASSE, INTER, LMNP, req('../../config/comptes-suivis.json')]));
// lot A-5a-3 : mêmes sources de gérants que les liens (api/_compta_base.js › gerantsDe) ; biens et quote-part à prouver de la config
const SOURCES_G = /** @type {any[]} */ ((INTER.sources || []).filter((/** @type {any} */ s) => s.faits && s.faits.bien));
const GERANTS = /** @type {string[]} */ (SOURCES_G.map((/** @type {any} */ s) => s.id));
// lot A-5a-4 (M1) : déclarations des comptes rendus par bien et types de config/lmnp.json qui ne sont pas des biens
const CR = CFG.acquisitions.completude.comptes_rendus, TYPES_EXCLUS = /** @type {string[]} */ (CR.types_exclus || []);
// correction de la 1re relecture « non » (M1) : définition partagée (config-lmnp.js) ; absente = undefined (quote-part-non-fournie)

/** signature des sources de fin_lmnp (aucun montant) @param {{ fecPrecJeu: string | null, nuitsJeu: string | null, statutJeu: string | null, relevesJeu: string | null, precA: string | null, gerants: Record<string, string | null>,
 *   taxeJeu?: string | null, abritelJeu?: string | null }} e */
function sources({ fecPrecJeu, nuitsJeu, statutJeu, relevesJeu, precA, gerants, taxeJeu = null, abritelJeu = null }) {
  return { versions: [VERSION_OUVERTURE, VERSION_CESSIONS, VERSION_PART_PRIVEE, VERSION_ACQUISITIONS, VERSION_COMPLETUDE, VERSION_FEC_COMPLET, VERSION_IMPOTS, VERSION_SEJOURS_A_RECEVOIR, VERSION_DOTATIONS, VERSION_CHARGES_AVANCE, VERSION_DETTES_CLOTURE, VERSION_RECHERCHE_DETTES, VERSION_LIMITE_39C, VERSION_SORTIES, VERSION_IMMEUBLES], config: EMPREINTE_CFG, fec_prec_jeu: fecPrecJeu, nuits_jeu: nuitsJeu, statut_jeu: statutJeu, releves_jeu: relevesJeu,
    page_2033a: typeof precA === 'string' ? sha(precA) : null, gerants, rapports_abritel: taxeJeu, abritel_jeu: abritelJeu };
}
/** lot liasse-apres-taxe-1 : pièces « paiements-abritel » rangées dans le jeu « taxe-tva », dans leur ordre ; valeur illisible = null
 * @param {any} t jeu actif « taxe-tva » @returns {any[] | null} */
const piecesPaiements = (t) => (t && t.valeur && t.valeur.entrees && Array.isArray(t.valeur.entrees.pieces) ? t.valeur.entrees.pieces.filter((/** @type {any} */ p) => p && p.sorte === SORTE_PAIEMENTS) : null);
/** lot liasse-apres-taxe-1 : empreinte des pièces « paiements-abritel » telles que rangées (sans faits ni marque ajoutée), aucun tri ;
 * jeu absent = null, pièces illisibles = « illisible » @param {any} t jeu actif « taxe-tva » ou null @returns {string | null} */
export function empreinteRapportsAbritel(t) {
  if (!t) return null;
  const ps = piecesPaiements(t);
  return ps ? empreinteCanonique(ps) : 'illisible';
}
/** lot d7-abritel-rapports-2 : rapports de paiement Abritel du jeu « taxe-tva » (faits relus en base, jamais le fichier) et n° des faits du
 * jeu « abritel » ; jeu absent = null (dit par le calcul) ; panne = exception (« non-lu ») @param {any} fx @param {number} an */
async function rapportsAbritelDe(fx, an) {
  const [t, a] = await Promise.all([fx.jeuActif(JEU_TAXE, an), fx.jeuActif(JEU_ABRITEL, an)]);
  const ps = piecesPaiements(t);
  const pieces = ps ? await Promise.all(ps.map(async (/** @type {any} */ p) => ({ ...p, illisible: p.illisible || (p.doc ? null : 'pièce sans document'), faits: p.doc && !p.illisible ? await fx.faitsDuDoc(LECTEUR_TAXE.typeDe(p.sorte), p.doc, { max: 50000 }) : [] }))) : null;
  const docs = a && a.valeur ? (Array.isArray(a.valeur.docs) ? a.valeur.docs : null) : null;
  const numeros = docs ? (await Promise.all(docs.map((/** @type {any} */ d) => fx.faitsDuDoc(JEU_ABRITEL, d.doc, { max: 50000 })))).flat().map((/** @type {any} */ x) => String((x && x[1] && x[1].reference) || '')).filter(Boolean) : null;
  return { jeux: { taxe: empreinteRapportsAbritel(t), abritel: a ? a.cle : null }, entree: { pieces, numeros } };
}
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
/** lot A-26-impots : case 244 depuis les avis ; une panne = { erreur }, les autres contrôles restent @param {any} e entrées d'impotsTaxes @returns {any} */
export function impotsSur(e) {
  try { return impotsTaxes(e); } catch (x) { return { erreur: `impôts en panne : ${texteErreur(x, 'sans message').slice(0, 120)}` }; }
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
  if (!fx) return empreinteCanonique(sources({ fecPrecJeu: null, nuitsJeu: null, statutJeu: null, relevesJeu: null, precA, gerants: (await gerantsDe(null, an)).jeux }));
  try {
    const [a, n, s, r, g, t, ab] = await Promise.all([fx.jeuActif('fec', an - 1), fx.jeuActif('nuits', an), fx.jeuActif(JEU_STATUT, an), fx.jeuActif(JEU_RELEVES, an), gerantsDe(fx, an), fx.jeuActif(JEU_TAXE, an), fx.jeuActif(JEU_ABRITEL, an)]);
    return empreinteCanonique(sources({ fecPrecJeu: a ? a.cle : null, nuitsJeu: n ? n.cle : null, statutJeu: s ? s.cle : null, relevesJeu: r ? r.cle : null, precA, gerants: g.jeux, taxeJeu: empreinteRapportsAbritel(t), abritelJeu: ab ? ab.cle : null }));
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
 *   declarationsGerants?: Record<string, any>, plusRecentes?: any[], impotsDe?: (e: any) => any, dotationsDe?: (e: any) => any, lireTextes?: ((empreintes: string[]) => Promise<Map<string, any>>) | null, lireSuivantes?: (() => Promise<any[]>) | null, lireSuite?: (() => Promise<any>) | null, controler?: (r: any, e: any) => string[] }} e
 *   lireTextes : textes déjà gardés des pièces, par empreinte (lot A24d) ; lireSuivantes : banque des premiers mois suivants (lot A24g) ;
 *   lireSuite : pièces rangées sous l'année suivante, fichiers rangés et listes des fichiers suivis (lot A77g6a-1, api/_compta_pieces_suivantes.js) ;
 *   plusRecentes : liasses plus récentes connues du juge (base-juge-liasse › plus_recentes, lot A23a) ;
 *   declarationsGerants : déclarations par bien (défaut : config) ; controler : contrôle (tests : espion)
 *   biens : config/fin-lmnp.json › part_privee.biens ; banqueComplete et fecComplet ne sont jamais reçus de l'appelant (lot A-5a-1e) :
 *   lus ici (jeu « releves ») ou calculés (lot A23a) ; lot A-5a-3 : pieces et liens du recalcul des liens ; biensLmnp, quotePartLmnp : config par
 *   défaut (tests : biens inventés) ; faits des gérants et complétude jamais reçus de l'appelant
 */
export async function finLmnpBase({ fx, an, fec, lignes, precA, pages, journauxOuverture, reglesBilan, biens = CFG.part_privee.biens, pieces = [], liens = [], biensLmnp = BIENS_LMNP, quotePartLmnp = QUOTE_PART_A_PROUVER,
  declarationsGerants = CR.biens, plusRecentes = [], impotsDe = impotsSur, dotationsDe = dotationsSur, controler = controlerAcquisitions, lireTextes = null, lireSuivantes = null, lireSuite = null }) {
  /** @type {string[]} */ const erreurs = [];
  let fecPrec = null, nuits = null, statut = null;
  /** @type {string | null} */ let fecPrecJeu = null, nuitsJeu = null, statutJeu = null, relevesJeu = null, taxeJeu = null, abritelJeu = null;
  /** @type {any} */ let rapportsAbritel = null; // lot d7-abritel-rapports-2 : null = non lu (panne), dit par le calcul
  let banqueComplete = false;
  /** @type {any} */ let faitsSejours = null;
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
    try { const r = await fx.jeuActif(JEU_RELEVES, an); relevesJeu = r ? r.cle : null; banqueComplete = !!r && !!r.valeur && r.valeur.complet === true && banqueDuJeu(r.valeur, lignes); relevesValeur = r ? r.valeur : null; } catch { relevesJeu = 'non-lu'; erreurs.push('jeu « releves » non lu : banque non prouvée complète'); }
    try { const n = await fx.jeuActif('nuits', an); nuitsJeu = n ? n.cle : null; nuits = n && n.valeur ? n.valeur : null; } catch { nuitsJeu = 'non-lu'; erreurs.push('jeu « nuits » non lu'); }
    // lot A24b : versements des séjours ; panne = empreinte « non-lu », refait au passage suivant
    try { faitsSejours = await lireFaitsSejours(fx, nuits); } catch { nuitsJeu = 'non-lu'; erreurs.push('versements des séjours non lus'); }
    // lot d7-abritel-rapports-2 : panne = empreintes « non-lu », refait au passage d'après ; les séjours du jeu « nuits » restent calculés
    try { const x = await rapportsAbritelDe(fx, an); taxeJeu = x.jeux.taxe; abritelJeu = x.jeux.abritel; rapportsAbritel = x.entree; } catch { taxeJeu = 'non-lu'; abritelJeu = 'non-lu'; erreurs.push('rapports de paiement Abritel non lus'); }
    // lot A25 : statut du loueur, dont dépend la méthode de la part privée
    try { const s = await fx.jeuActif(JEU_STATUT, an); statutJeu = s ? s.cle : null; statut = s && s.valeur ? s.valeur : null; } catch { statutJeu = 'non-lu'; erreurs.push('jeu du statut du loueur non lu'); }
  }
  // lot A-5a-3 : faits des gérants ; panne = jeux « non-lu » (empreinte différente de toute lecture réussie) et acquisitions non calculées
  /** @type {{ jeux: Record<string, string | null>, lignes: any[] | null, valeurs: Record<string, any> }} */ let ger;
  try { ger = await gerantsDe(fx, an); } catch { ger = { jeux: Object.fromEntries(GERANTS.map((g) => [g, 'non-lu'])), lignes: null, valeurs: {} }; erreurs.push('faits des gérants non lus'); }
  // lot A24d : textes gardés des dépenses ; panne = empreinte différente de toute lecture réussie, refait au passage suivant
  /** @type {Map<string, any> | null} */ let textes = null;
  const idsImmeubles = (Array.isArray(biensLmnp) ? biensLmnp : []).filter((/** @type {any} */ b) => b && typeof b.id === 'string' && !TYPES_EXCLUS.includes(b.type)).map((/** @type {any} */ b) => b.id);
  try { textes = lireTextes ? await lireTextes([...new Set([...textesALire(pieces), ...textesImmeubles(an, pieces, idsImmeubles)])]) : null; } catch { erreurs.push('textes des pièces non lus'); }
  // lot A24g : mouvements d'après la clôture, relus à chaque passage ; panne ou absence = aucune dette affirmée
  /** @type {any[] | null} */ let suivantes = null; let suivantesEnPanne = false;
  try { suivantes = lireSuivantes ? await lireSuivantes() : null; } catch { suivantesEnPanne = true; erreurs.push('banque de l\'année suivante non lue'); }
  // lot A77g6a-1 : pièces de N+1, fichiers rangés et listes ; textes de N+1 lus à part : leur panne ne touche que la recherche (dettes d'avant)
  /** @type {any} */ let suite = null; /** @type {string | null} */ let suiteEnPanne = null; /** @type {Map<string, any> | null} */ let textesSuite = null;
  if (lireSuite) { try { suite = await lireSuite(); } catch { suiteEnPanne = 'lecture de l\'année suivante en panne'; } }
  if (suite && textes && lireTextes) { try { textesSuite = await lireTextes(empreintesDeLaRecherche(an, pieces, suite)); } catch { suiteEnPanne = 'textes de l\'année suivante non lus'; } }
  const src = { ...sources({ fecPrecJeu, nuitsJeu, statutJeu, relevesJeu, precA, gerants: ger.jeux, taxeJeu, abritelJeu }), ...(lireTextes && !textes ? { textes_pieces: 'non-lu' } : {}) }, sources_sha = empreinteCanonique(src);
  try {
    const ouverture = aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec, pagePrec: precA });
    const part_privee = Object.fromEntries(Object.entries(biens).map(([b, cfg]) => [b, partPriveeLmnp({ an, bien: b, nuits, fec, statut, cfg })]));
    // FAIBLE de la 1re relecture : source de gérant sans jeu actif dite (gerants_sans_jeu), jamais [] en silence
    const sansJeu = GERANTS.filter((g) => ger.jeux[g] == null);
    // lot A-5a-4, correction de la 1re relecture (M4) : seules les preuves sont passées ; calcul et contrôle en tirent chacun complétude
    // et ouverture (entreesDesPreuves) ; la complétude rangée ici est la même fonction sur les mêmes preuves
    const preuves = { releves: relevesValeur, gerants: ger.valeurs, sources: SOURCES_G, declarations: declarationsGerants,
      biens: idsImmeubles,
      ouverture: { reglesBilan, fecPrec, pagePrec: precA }, fec: { pages, regles: REGLES_LIASSE, plusRecentes } };
    const { completude, fecComplet } = entreesDesPreuves(preuves, { an, fec, journauxOuverture });
    const cessions = cessionsLmnp({ an, lignes, fec, journauxOuverture, banqueComplete, fecComplet, actes: (CFG.cessions.actes || {})[String(an)] || [], juge: jugeCessions(pages) });
    const ac = ger.lignes ? acquisitionsControlees({ an, fec, journauxOuverture, lignes, pieces, liens, lignesGerant: ger.lignes, biens: biensLmnp, quotePart: quotePartLmnp, preuves },
      { controler }) : null;
    const acquisitions = !ac ? { erreur: 'faits des gérants illisibles ou base des faits absente : acquisitions non calculées' } : ac.erreur ? ac : { ...ac, gerants_sans_jeu: sansJeu };
    const impots = impotsDe({ an, pieces, liens, lignes, fec, journauxOuverture, biens: (Array.isArray(biensLmnp) ? biensLmnp : []).filter((/** @type {any} */ b) => b && !TYPES_EXCLUS.includes(b.type)), quotePart: quotePartLmnp, banqueComplete });
    if (impots.erreur) erreurs.push(impots.erreur);
    const sejours_a_recevoir = faitsSejours ? sejoursARecevoirSur({ an, fec, journauxOuverture, nuits, faits: faitsSejours, lignes, banqueComplete, suivantes, rapportsAbritel }) /* lot A77s */ : { erreur: 'versements des séjours non lus' }; // lot A24b (action 24)
    // lot A24d (action 24) : charges payées d'avance (486) ; immobilisations = pièces des acquisitions contrôlées, sinon aucun total
    const immobilisations = Array.isArray(acquisitions.acquisitions) ? acquisitions.acquisitions.map((/** @type {any} */ a) => a.piece).filter(Boolean) : null;
    const entreesTextes = { an, fec, journauxOuverture, pieces, liens, lignes, biens: biensLmnp, quotePart: quotePartLmnp, textes, immobilisations };
    const charges_avance = textes ? chargesAvanceSur({ ...entreesTextes, lignesGerant: ger.lignes }) : { erreur: 'textes des pièces non lus' };
    // lot A24g (action 24) : dettes fournisseurs (401, 408), soldes du FEC repris de charges_avance
    const tousTextes = textes && textesSuite ? new Map([...textesSuite, ...textes].filter(([, v]) => v)) /* un texte de N déjà lu passe toujours */ : textes;
    // lot A77g6a-3 : aux dettes, seuls les textes de N et ceux des fichiers de N+1 ; un texte de pièce de N venu de la lecture de N+1 n'y passe jamais
    const fichiersSuite = new Set(suite && Array.isArray(suite.pieces) ? suite.pieces.map((/** @type {any} */ q) => String(q.empreinte_fichier)) : []);
    const textesDettes = textes && textesSuite ? new Map([...[...textesSuite].filter(([k, v]) => v && fichiersSuite.has(k) && !textes.has(k)), ...textes]) : textes;
    const dettes_cloture = !textes ? { erreur: 'textes des pièces non lus' } : suivantesEnPanne ? { erreur: 'banque de l\'année suivante non lue' } : dettesClotureSur({ ...entreesTextes, textes: textesDettes, suivantes, banqueComplete, ...(suite && textesSuite ? { piecesSuivantes: suite.pieces } : {}) }, charges_avance);
    // lot A77g6a-1 : preuve de la recherche des dettes, rangée à part ; jamais lue comme une dette
    const recherche_dettes = !lireSuite ? rechercheDettesSur(null) : !suite ? rechercheImpossible('pieces-suivantes-non-lues', suiteEnPanne || undefined)
      : rechercheDettesSur({ ...suite, an, pieces, piecesSuivantes: suite.pieces, textes: textesSuite ? tousTextes : null, suivantes: suivantesEnPanne ? null : suivantes, erreur: suiteEnPanne || (!textes ? 'textes des pièces non lus' : null) });
    // lot A28a (action 28) : dotations en jours réels, statut de chaque achat repris des acquisitions contrôlées ; panne à part
    const dotations = dotationsDe({ an, immos: LMNP.immobilisations, acquisitions });
    if (dotations.erreur) erreurs.push(dotations.erreur);
    const sorties = sortiesSur({ an, acquisitions, pieces, textes }); // lot A58c (action 58) : équipements remplacés, prouvés par leur facture
    if (sorties.erreur && textes && immobilisations) erreurs.push(sorties.erreur); // entrée absente : déjà dite
    const immeubles = immeublesSur({ an, biens: idsImmeubles, pieces, textes, cessions, suivantes }); // lot A58d (action 58) : immeubles non cédés, information seule
    if (immeubles.erreur && textes) erreurs.push(immeubles.erreur);
    return { ouverture, cessions, sorties, immeubles, part_privee, impots, sejours_a_recevoir, charges_avance, dettes_cloture, recherche_dettes, acquisitions, dotations, completude, erreurs, sources: src, sources_sha };
  } catch (x) {
    // rien de prouvé affiché ; l'empreinte des sources est rangée pour que la fraîcheur suive leurs changements
    return { erreur: texteErreur(x, 'calcul en panne sans message').slice(0, 160), erreurs, sources: src, sources_sha };
  }
}
