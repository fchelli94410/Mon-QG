// Lot valider-lecture-2 (étape 48, cas : docs/lancements/LOT-valider-lecture-2.json) : ce que l'écran « Valider l'année » montre quand des
// points bloquent, ou quand l'année est déjà validée. Fonctions pures : range les raisons de journal-validable.js en groupes et compte les
// lignes du grand livre par leur statut ; ne juge rien, ne lit ni n'écrit rien. « pret » (lot valider-fraicheur-1) : journal contrôlé en
// entier (controle_le, compta/preuves/controle-complet.js), aucune raison, lignes comptées ; un papier attendu ne l'empêche pas.
import { DIT_REPRIS } from '../faits/grand-livre.js';

export const VERSION_VALIDER = 'valider-annee-2';
/** raisons qu'un choix de l'utilisateur lève (liste fermée) ; toute autre raison, connue ou non, va à l'appli */
const REPONSES = ['compte d\'attente, choix comptable à faire', 'decisions-refusees'];
export const GROUPES = Object.freeze([
  { id: 'reponse', titre: 'Réponse attendue', sous: 'Une partie peut encore être réglée par l’appli' },
  { id: 'appli', titre: 'L’appli s’en occupe', sous: '' }]);
const FRAICHEUR = { ou: 'général', champ: 'à jour', exige: 'mêmes jeux et mêmes versions du code', vu: 'attendu non fourni', nombre: 1 };
const LIGNES = { ou: 'grand livre', champ: 'lignes', exige: 'chaque ligne comptée une fois, par son statut', vu: 'lignes-non-comptees', nombre: null };
/** champs qui portent un code : il vaut un, quel que soit le nombre de choses en cause ; nombre non rendu */
const CODE = /\braisons\[\]\.code$/;
/** phrases connues, par ce qui est vu ; sinon « exigé : vu », tel quel */
const PHRASES = /** @type {Record<string, string>} */ ({
  'compte d\'attente, choix comptable à faire': 'À trancher au compte d’attente', 'decisions-refusees': 'Un choix enregistré est refusé',
  'compte d\'attente, référence de la ligne en face non rangée': 'Compte d’attente : opération en face pas encore reliée', 'compte d\'attente, recherche du papier à faire': 'Compte d’attente : recherche du papier à finir',
  'attente-non-soldee': 'Compte d’attente pas à zéro', 'lignes-a-prouver': 'Des écritures restent à prouver', 'liasse-perimee': 'Déclaration à recalculer', 'liasse-absente': 'Déclaration pas encore calculée',
  'lignes-non-comptees': 'Lignes du grand livre non comptées', 'capital-restant-du-different': 'Emprunt : reste dû différent', 'echeances-de-pret-incompletes': 'Emprunt : échéances incomplètes', 'virements-non-soldes': 'Virements entre comptes à relier', 'carte-non-soldee': 'Carte bancaire pas à zéro',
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
 * Papiers attendus : motifs et montants recopiés du jugement (en_attente.par_raison). Recherche des papiers non lue, ou société : « non
 * mesuré », jamais 0. Raison « lignes-a-prouver » encore là : le compte est un minimum (journal-validable.js › leverPapiers, tout ou rien).
 * @param {any} jugement @param {boolean} rechercheLue
 */
export function papiersDe(jugement, rechercheLue) {
  const par = jugement.en_attente.par_raison, non_mesures = par.filter((/** @type {any} */ x) => x.mesure === false).map((/** @type {any} */ x) => ({ vu: x.vu, nombre: x.nombre, dit: 'montant non mesuré' }));
  if (!rechercheLue) return { mesure: 'non-mesure', nombre: null, montant: null, motifs: [], non_mesures, phrase: 'Pas mesuré.' };
  const motifs = par.filter((/** @type {any} */ x) => x.mesure !== false).map((/** @type {any} */ x) => ({ vu: x.vu, nombre: x.nombre, montant: x.montant })), partiel = jugement.raisons.some((/** @type {any} */ x) => x.vu === 'lignes-a-prouver');
  const somme = (/** @type {'nombre' | 'montant'} */ k) => motifs.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + x[k], 0);
  return { mesure: partiel ? 'au-moins' : 'mesure', nombre: somme('nombre'), montant: somme('montant'), motifs, non_mesures,
    phrase: `${partiel ? 'Au moins : d’autres lignes restent à prouver. ' : ''}Somme des montants, sans signe${non_mesures.length ? ', hors motifs non mesurés' : ''}. Ne bloque pas.` };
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
 * @param {{ entite: string, an: number, gl: any, jugement?: any, rechercheLue?: boolean, perime?: boolean, valide_le?: string | null, controle_le?: string | null }} e
 *   gl : grand livre du même journal ; jugement : jugerJournal du même journal ; perime : une source comparée a changé ; valide_le : jour de
 *   la validation (heure de Paris) d'une année déjà validée ; controle_le : début du dernier calcul complet de ce journal, null s'il ne vaut plus
 */
export function lectureValider({ entite, an, gl, jugement, rechercheLue = false, perime = false, valide_le = null, controle_le = null }) {
  const tete = { version: VERSION_VALIDER, entite, an, maj: gl ? gl.maj : null, controle_le: /** @type {string | null} */ (null) };
  if (valide_le) return { ...tete, etat: 'valide', valide_le, lignes: lignesDe(gl), groupes: [], papiers: null };
  if (perime) return { ...tete, etat: 'bloque', valide_le: null, lignes: null, groupes: grouper([{ ...FRAICHEUR, vu: 'périmé' }]), papiers: null };
  const dite = jugement.raisons.some((/** @type {any} */ x) => x.champ === 'à jour'), frais = !dite && !!controle_le, lignes = lignesDe(gl);
  const raisons = [...(dite || frais ? [] : [FRAICHEUR]), ...jugement.raisons, ...(lignes ? [] : [LIGNES])];
  return { ...tete, etat: raisons.length ? 'bloque' : 'pret', valide_le: null, controle_le: frais ? controle_le : null, lignes, groupes: grouper(raisons), papiers: papiersDe(jugement, rechercheLue) };
}
