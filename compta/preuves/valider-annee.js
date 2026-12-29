// Lot valider-lecture-2 (étape 48, cas : docs/lancements/LOT-valider-lecture-2.json) : ce que l'écran « Valider l'année » montre quand des
// points bloquent, ou quand l'année est déjà validée. Fonctions pures : range les raisons de journal-validable.js en groupes et compte les
// lignes du grand livre par leur statut ; ne juge rien, ne lit ni n'écrit rien. « pret » (lot valider-fraicheur-1) : journal contrôlé en
// entier (controle_le, compta/preuves/controle-complet.js), aucune raison, lignes comptées ; un papier attendu ne l'empêche pas.
import { DIT_REPRIS } from '../faits/grand-livre.js';

export const VERSION_VALIDER = 'valider-annee-4';
/** raisons qu'un choix de l'utilisateur lève (liste fermée) ; toute autre raison, connue ou non, va à l'appli */
const REPONSES = ['compte d\'attente, choix comptable à faire', 'decisions-refusees'];
export const GROUPES = Object.freeze([
  { id: 'reponse', titre: 'Réponse attendue', sous: 'Une partie peut encore être réglée par l’appli' },
  { id: 'appli', titre: 'L’appli s’en occupe', sous: '' }]);
const FRAICHEUR = { ou: 'général', champ: 'à jour', exige: 'mêmes jeux et mêmes versions du code', vu: 'attendu non fourni', nombre: 1 };
const LIGNES = { ou: 'grand livre', champ: 'lignes', exige: 'chaque ligne comptée une fois, par son statut', vu: 'lignes-non-comptees', nombre: null };
const NON_LU = { ou: 'journal', champ: 'contrôles de l\'appli', exige: 'banque, équilibre, emprunts et écarts avec l\'expert-comptable lus justes', vu: 'controle-non-lu', nombre: null };
const DITS = { banque: 'Chaque compte bancaire suivi tombe juste avec son relevé du 31 décembre.', equilibre: 'Débits et crédits sont égaux.', sansEmprunt: 'Aucun emprunt dans le journal.', expert: 'Chaque écart avec l’expert-comptable a sa raison.' };
/** société : raisons qui disent que tout n'est pas compté */
const RESTE = { vus: ['a-prouver', 'repris-cabinet', 'virement interne à prouver'], champs: ['.controles.a_prouver', '.controles.ventes.a_prouver'] };
/** champs qui portent un code : il vaut un, quel que soit le nombre de choses en cause ; nombre non rendu */
const CODE = /\braisons\[\]\.code$/;
/** phrases connues, par ce qui est vu ; sinon « exigé : vu », tel quel */
const PHRASES = /** @type {Record<string, string>} */ ({
  'compte d\'attente, choix comptable à faire': 'À trancher au compte d’attente', 'decisions-refusees': 'Un choix enregistré est refusé',
  'compte d\'attente, référence de la ligne en face non rangée': 'Compte d’attente : opération en face pas encore reliée', 'compte d\'attente, recherche du papier à faire': 'Compte d’attente : recherche du papier à finir',
  'attente-non-soldee': 'Compte d’attente pas à zéro', 'lignes-a-prouver': 'Des écritures restent à prouver', 'liasse-perimee': 'Déclaration à recalculer', 'liasse-absente': 'Déclaration pas encore calculée',
  'lignes-non-comptees': 'Lignes du grand livre non comptées', 'controle-non-lu': 'Contrôle non lu', 'capital-restant-du-different': 'Emprunt : reste dû différent', 'echeances-de-pret-incompletes': 'Emprunt : échéances incomplètes', 'virements-non-soldes': 'Virements entre comptes à relier', 'carte-non-soldee': 'Carte bancaire pas à zéro',
  'banque-non-controlee': 'Relevés de banque à contrôler', 'releve-manquant-ou-en-double': 'Relevé de banque manquant ou en double', 'dettes-ou-creances-ouvertes': 'Dettes ou créances encore ouvertes',
  'factures-de-decembre-non-payees-non-lues': 'Factures de décembre non payées : pas encore lues', 'achats-de-decembre-a-ecrire': 'Achats de décembre à écrire', 'plateformes-incompletes': 'Plateformes : papiers à compléter',
  'gerants-incompletes': 'Gérants : comptes rendus à compléter', 'conciergerie-incompletes': 'Conciergerie : factures à compléter' });
const texteDe = (/** @type {any} */ x) => (x.champ === 'à jour' ? (x.vu === 'périmé' ? 'Le journal est à recalculer' : 'Fraîcheur du journal pas entièrement contrôlée')
  : x.champ === 'exercice' && x.vu === 'pas fini' ? 'L’année n’est pas finie' : Object.hasOwn(PHRASES, x.vu) ? PHRASES[x.vu] : `${x.exige} : ${x.vu}`);

/** chaque raison dans un groupe et un seul ; points = nombre de raisons, jamais une somme de lignes @param {any[]} raisons */
const grouper = (raisons) => GROUPES.map((g) => {
  const siennes = raisons.filter((x) => REPONSES.includes(x.vu) === (g.id === 'reponse'));
  return { ...g, points: siennes.length, raisons: siennes.map((x) => ({ texte: texteDe(x), nombre: x.nombre === 1 && CODE.test(x.champ) ? null : x.nombre, ou: x.ou, champ: x.champ, exige: x.exige, vu: x.vu })) };
});

/**
 * Papiers attendus : motifs et montants recopiés du jugement (en_attente.par_raison). Location meublée, recherche des papiers non lue : « non
 * mesuré », jamais 0. Société (lot valider-societe-2) : « au moins » tant qu'une raison dit une ligne, un compte ou une vente à prouver. Raison « lignes-a-prouver » encore là : le compte est un minimum (journal-validable.js › leverPapiers, tout ou rien).
 * @param {any} jugement @param {boolean} rechercheLue @param {boolean} [societe]
 */
export function papiersDe(jugement, rechercheLue, societe = false) {
  const par = jugement.en_attente.par_raison, non_mesures = par.filter((/** @type {any} */ x) => x.mesure === false).map((/** @type {any} */ x) => ({ vu: x.vu, nombre: x.nombre, dit: 'montant non mesuré' }));
  // lot attente-cherchee-1 : lignes cherchées à la main, jugées sans la recherche automatique : elles se disent, le compte est un minimum
  const seules = !rechercheLue && !societe;
  if (seules && !par.some((/** @type {any} */ x) => x.mesure !== false)) return { mesure: 'non-mesure', nombre: null, montant: null, motifs: [], non_mesures, phrase: 'Pas mesuré.' };
  const motifs = par.filter((/** @type {any} */ x) => x.mesure !== false).map((/** @type {any} */ x) => ({ vu: x.vu, nombre: x.nombre, montant: x.montant })), partiel = seules || jugement.raisons.some((/** @type {any} */ x) => x.vu === 'lignes-a-prouver' || (societe && (RESTE.vus.includes(x.vu) || RESTE.champs.includes(x.champ))));
  const somme = (/** @type {'nombre' | 'montant'} */ k) => motifs.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x[k], 0);
  return { mesure: partiel ? 'au-moins' : 'mesure', nombre: somme('nombre'), montant: somme('montant'), motifs, non_mesures,
    phrase: `${seules ? 'Recherche automatique des papiers non lue. ' : ''}${partiel ? 'Au moins : d’autres lignes restent à prouver. ' : ''}Somme des montants, sans signe${non_mesures.length ? ', hors motifs non mesurés' : ''}. Ne bloque pas.` };
}

/**
 * Lignes du grand livre par statut. « prouvé » couvre un relevé, une pièce, un calcul de l'appli : la phrase ne dit jamais plus. Reprises de
 * N-1 à part (société : statut repris ; location meublée : à-nouveau). Statut inconnu, ou somme différente du grand livre : rien n'est rendu.
 * @param {any} gl
 */
function lignesDe(gl) {
  const n = { a_prouver: 0, reprises: 0, prouvees: 0 };
  for (const c of gl.comptes) for (const l of c.lignes) {
    if (l.statut === 'à prouver') n.a_prouver++; else if (l.statut === DIT_REPRIS || (l.statut === 'prouvé' && !gl.entite && l.origine === 'à-nouveau')) n.reprises++; else if (l.statut === 'prouvé') n.prouvees++; else return null;
  }
  return n.a_prouver === gl.a_prouver && n.a_prouver + n.reprises + n.prouvees === gl.lignes ? { total: gl.lignes, ...n, phrase: 'Lignes que le journal compte prouvées' } : null;
}

/**
 * Lot valider-ecran-3 : les quatre contrôles que l'écran « prêt » coche, chacun LU dans le journal rangé et sa comparaison, jamais déduit du
 * jugement ; un seul absent, faux ou de forme inconnue = null. « juste » faux : sans objet, dit sans coche.
 * @param {any} v journal rangé @param {any} comparaison valeur de base-fec-comptes @param {number} an
 * @returns {{ id: string, juste: boolean, texte: string }[] | null}
 */
export function controlesLus(v, comparaison, an) {
  const j = v && v.journal, c = comparaison && comparaison.comparaison, plein = (/** @type {any} */ l) => Array.isArray(l) && l.length > 0, zero = (/** @type {any} */ x) => !!x && x.sans_cause && x.sans_cause.nombre === 0;
  if (!j || !j.controles_banque || !plein(j.controles_banque.soldes) || !j.controles_banque.soldes.every((/** @type {any} */ s) => s && s.egal === true && s.date === `${an}-12-31`)) return null;
  if (!j.controles || j.controles.equilibre !== true || !Array.isArray(j.prets) || !j.prets.every((/** @type {any} */ p) => p && p.ecart_restant_du === 0)) return null;
  if (!c || !plein(c.comptes) || !c.comptes.every(zero) || !c.resultat || c.resultat.sans_cause !== 0) return null;
  return [{ id: 'banque', juste: true, texte: DITS.banque }, { id: 'equilibre', juste: true, texte: DITS.equilibre },
    j.prets.length ? { id: 'emprunts', juste: true, texte: 'Le reste dû de chaque emprunt du journal est celui de la banque.' } : { id: 'emprunts', juste: false, texte: DITS.sansEmprunt },
    { id: 'expert', juste: true, texte: DITS.expert }];
}
/**
 * Lot valider-societe-3 : les mêmes quatre contrôles, lus dans le journal rangé d'une société. Un écart ou un résultat a une cause écrite
 * (« a-prouver » n'en est pas une). Emprunt : ce journal ne contrôle aucun reste dû ; un compte d'emprunt (16, dépôts reçus 165 à part) = null.
 * @param {any} v jeu « journal-<société> » @param {number} an @returns {{ id: string, juste: boolean, texte: string }[] | null}
 */
export function controlesSociete(v, an) {
  const k = v && v.controles, c = v && v.comparaison, plein = (/** @type {any} */ l) => Array.isArray(l) && l.length > 0;
  const cause = (/** @type {any} */ x) => !!x && (x.egal === true || (x.egal === false && typeof x.cause === 'string' && x.cause.trim() !== '' && x.cause !== 'a-prouver'));
  if (!k || k.equilibre !== true || !plein(k.soldes_banque) || !k.soldes_banque.every((/** @type {any} */ s) => s && s.egal === true && s.date === `${an}-12-31`)) return null;
  if (!v.balance || typeof v.balance !== 'object' || Array.isArray(v.balance) || Object.keys(v.balance).some((n) => /^16(?!5)/.test(n))) return null;
  if (!c || c.sansCause !== 0 || !plein(c.lignes) || !c.lignes.every(cause) || !cause(c.resultat_avant_is)) return null;
  return [{ id: 'banque', juste: true, texte: DITS.banque }, { id: 'equilibre', juste: true, texte: DITS.equilibre }, { id: 'emprunts', juste: false, texte: DITS.sansEmprunt }, { id: 'expert', juste: true, texte: DITS.expert }];
}
/** dépenses sans facture tranchées par choix écrit, comptées ou non : nombre du code « sans-justificatif » du journal ; absent = 0, illisible = null @param {any} v */
export function choixLus(v) {
  const rs = v && v.journal && Array.isArray(v.journal.raisons) ? v.journal.raisons.filter((/** @type {any} */ x) => x && x.code === 'sans-justificatif') : null;
  return !rs || rs.length > 1 ? null : !rs.length ? 0 : Number.isSafeInteger(rs[0].nombre) && rs[0].nombre > 0 ? rs[0].nombre : null;
}

/**
 * @param {{ entite: string, an: number, gl: any, jugement?: any, rechercheLue?: boolean, perime?: boolean, valide_le?: string | null, controle_le?: string | null, controles?: any[] | null, choix?: number | null, papiers?: any }} e
 *   gl : grand livre du même journal ; jugement : jugerJournal du même journal ; perime : une source comparée a changé ; valide_le : jour de
 *   la validation (heure de Paris) d'une année déjà validée ; controle_le : début du dernier calcul complet de ce journal, null s'il ne vaut plus ;
 *   controles, choix : controlesLus et choixLus du même journal, exigés pour « pret » et rendus avec lui seulement ; société : controlesSociete, et choix
 *   null, son journal n'en porte pas le nombre ;
 *   papiers : ceux de la fiche d'une année validée, rendus tels quels
 */
export function lectureValider({ entite, an, gl, jugement, rechercheLue = false, perime = false, valide_le = null, controle_le = null, controles = null, choix = null, papiers = null }) {
  const tete = { version: VERSION_VALIDER, entite, an, maj: gl ? gl.maj : null, controle_le: /** @type {string | null} */ (null) };
  if (valide_le) return { ...tete, etat: 'valide', valide_le, lignes: lignesDe(gl), groupes: [], papiers };
  if (perime) return { ...tete, etat: 'bloque', valide_le: null, lignes: null, groupes: grouper([{ ...FRAICHEUR, vu: 'périmé' }]), papiers: null };
  const dite = jugement.raisons.some((/** @type {any} */ x) => x.champ === 'à jour'), frais = !dite && !!controle_le, lignes = lignesDe(gl);
  const raisons = [...(dite || frais ? [] : [FRAICHEUR]), ...jugement.raisons, ...(lignes ? [] : [LIGNES])];
  if (!raisons.length && (!controles || (choix === null && entite === 'LMNP'))) raisons.push(NON_LU);
  return { ...tete, etat: raisons.length ? 'bloque' : 'pret', ...(raisons.length ? {} : { controles, choix }), valide_le: null, controle_le: frais ? controle_le : null, lignes, groupes: grouper(raisons), papiers: papiersDe(jugement, rechercheLue, entite !== 'LMNP') };
}
