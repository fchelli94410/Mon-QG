// Règle de vérité (V1, V2 du cahier des charges compta ; DC17 du 06/12/2026). Fonctions pures, sans réseau.
// V1 : toute information affichée est un ENREGISTREMENT : valeur, source, date, méthode. Sans ces 4 champs l'écriture est
//      refusée. Une source est une preuve qu'on peut relire : une ligne de relevé, une pièce avec son empreinte SHA-256, ou une
//      lecture de site datée. Une note libre (texte seul : « avis 2025 », « noté par Claude ») n'est jamais une preuve : elle
//      peut être gardée (pour ne rien redemander) mais elle ne fait passer aucune case en vert : elle reste « non vérifié ».
// V2 : les statuts sont posés UNIQUEMENT par le code de contrôle fixe ci-dessous (statutDeControle), jamais par Claude ni à la
//      main : un champ « statut » ou « vérifié » dans une saisie est refusé (refuserStatutSaisi). Seul « vérifié » est vert.
//      Source en panne, lecture vide ou échouée = « contrôle impossible » : ni vert ni rouge, alerte au-delà de 7 jours.
//      « aucun document attendu » exige une liste vide LUE et DATÉE.
// Branchée aux points d'écriture existants : api/_sites.js (saisie et passage du robot des sites), api/_gestion.js
// (noter_chiffre → qg_etat « chiffres_connus », et le passage au vert d'une case par un chiffre connu).
// Banque (V3, api/_banque_juge.js) : « justifié » sans papier ni décision = « à justifier », banque attendue vide = « contrôle
// impossible » : mêmes règles, gardées là-bas (pas doublées ici). Secrets écrits : api/_secret.js.

export const STATUTS = /** @type {const} */ (['vérifié', 'à revérifier', 'non vérifiable', 'contrôle impossible', 'non vérifié', 'compte clos', 'aucun document attendu']);
export const STATUT_DEFAUT = 'non vérifié';
export const JOURS_ALERTE = 7; // « contrôle impossible » depuis plus de 7 jours = alerte

/** Seul « vérifié » est vert. @param {string} statut */
export const estVert = (statut) => statut === 'vérifié';
/** Couleur d'un statut : vert (vérifié), rouge (écart vu : à revérifier), gris pour tout le reste (jamais vert ni rouge). */
export const couleur = (/** @type {string} */ statut) => (statut === 'vérifié' ? 'vert' : statut === 'à revérifier' ? 'rouge' : 'gris');

const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/;
const dateValide = (d) => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(d.slice(0, 10) + 'T12:00:00Z'));
const plein = (v) => v != null && String(v).trim() !== '';

/**
 * Contrôle d'une source (V1). Renvoie null si c'est une preuve, sinon la raison du refus.
 *  - { type: 'releve', releve, ligne } : une ligne d'un relevé nommé ;
 *  - { type: 'piece', empreinte } : une pièce avec son empreinte SHA-256 (64 caractères hexadécimaux) ;
 *  - { type: 'site', site, lu_le } : une lecture de site datée.
 * Tout le reste (texte libre, objet sans type) est une note libre : refusée comme preuve.
 * @param {any} s
 */
export function raisonSource(s) {
  if (!plein(s)) return 'écriture sans source refusée (V1)';
  if (typeof s !== 'object' || Array.isArray(s)) return 'une note libre n’est pas une preuve (V1) : source = ligne de relevé, pièce avec empreinte ou lecture de site datée';
  if (s.type === 'releve') return plein(s.releve) && plein(s.ligne) ? null : 'ligne de relevé incomplète : il faut le relevé et la ligne';
  if (s.type === 'piece') return /^[0-9a-f]{64}$/i.test(String(s.empreinte || '')) ? null : 'pièce sans empreinte SHA-256 : pas une preuve';
  if (s.type === 'site') return plein(s.site) && dateValide(s.lu_le) ? null : 'lecture de site sans site ou sans date';
  return `type de source « ${String(s.type || '').slice(0, 30)} » inconnu (releve, piece ou site)`;
}

/**
 * Refuse toute saisie qui pose elle-même un statut (V2) : un « vérifié » posé à la main est refusé.
 * @param {any} entree @returns {string | null} la raison du refus, ou null
 */
export function refuserStatutSaisi(entree) {
  if (!entree || typeof entree !== 'object') return null;
  for (const k of Object.keys(entree)) if (/statut|verifi|vérifi|clos/i.test(k)) return 'le statut est posé par l’outil seulement (code de contrôle fixe, V2), jamais à la main';
  return null;
}

/**
 * Contrôle d'un enregistrement (V1) : valeur, source (preuve), date, méthode ; aucun statut saisi (V2).
 * @param {any} e @returns {{ erreur: string } | { enregistrement: { valeur: any, source: any, date: string, methode: string } }}
 */
export function controlerEnregistrement(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { erreur: 'enregistrement illisible' };
  const statut = refuserStatutSaisi(e);
  if (statut) return { erreur: statut };
  const manquent = ['valeur', 'source', 'date', 'methode'].filter((k) => !plein(e[k]));
  if (manquent.length) return { erreur: `écriture refusée (V1) : il manque ${manquent.join(', ')}` };
  const src = raisonSource(e.source);
  if (src) return { erreur: src };
  if (!dateValide(e.date)) return { erreur: 'date illisible (AAAA-MM-JJ)' };
  return { enregistrement: { valeur: e.valeur, source: e.source, date: e.date, methode: String(e.methode).trim().slice(0, 120) } };
}

/** Vrai si l'enregistrement est complet et prouvé (la seule chose qui peut faire passer une case en vert). @param {any} e */
export const estPreuve = (e) => 'enregistrement' in controlerEnregistrement(e);

const norm = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * LE code de contrôle fixe (V2) : le seul endroit qui pose un statut.
 * @param {null | { ok?: boolean, erreur?: string, valeur?: any, liste?: any[], lu_le?: string }} lecture résultat de la lecture de la source
 * @param {{ attendu?: any, clos?: boolean, verifiable?: boolean, listeAttendue?: boolean }} [o]
 *   attendu : valeur de la fiche à comparer ; clos : compte fermé ; verifiable = faux : aucune source lisible n'existe ;
 *   listeAttendue : on contrôle une liste de documents (vide, lue et datée = « aucun document attendu »).
 * @returns {typeof STATUTS[number]}
 */
export function statutDeControle(lecture, { attendu, clos = false, verifiable = true, listeAttendue = false } = {}) {
  if (clos) return 'compte clos';
  if (!verifiable) return 'non vérifiable';
  if (!lecture) return STATUT_DEFAUT;
  if (lecture.erreur || lecture.ok === false) return 'contrôle impossible'; // source en panne : ni vert ni rouge
  if (listeAttendue) {
    if (!Array.isArray(lecture.liste) || !dateValide(lecture.lu_le)) return 'contrôle impossible';
    return lecture.liste.length ? STATUT_DEFAUT : 'aucun document attendu';
  }
  if (!plein(lecture.valeur)) return 'contrôle impossible'; // lecture vide
  if (!plein(attendu)) return STATUT_DEFAUT; // rien sur la fiche à comparer
  return norm(lecture.valeur) === norm(attendu) ? 'vérifié' : 'à revérifier';
}

/** Alerte quand le contrôle est impossible depuis plus de 7 jours (dates AAAA-MM-JJ ou ISO). */
export function alerteControleImpossible(depuis, auj) {
  if (!dateValide(depuis) || !dateValide(auj)) return false;
  const j = (Date.parse(String(auj).slice(0, 10) + 'T12:00:00Z') - Date.parse(String(depuis).slice(0, 10) + 'T12:00:00Z')) / 864e5;
  return j > JOURS_ALERTE;
}
