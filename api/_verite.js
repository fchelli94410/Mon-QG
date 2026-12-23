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

import { enFile } from './_porte.js';
import { nombreSecret, masquerSurPlace, reduirePoints } from './_secret.js'; // C17 : aucun mot de passe dans les contextes gardés
import { PERSO, PRENOM } from './_config.js'; // libellés de config/perso.json dans le dictionnaire des libellés (6e relecture)
export const STATUTS = /** @type {const} */ (['vérifié', 'à revérifier', 'non vérifiable', 'contrôle impossible', 'non vérifié', 'compte clos', 'aucun document attendu']);
export const STATUT_DEFAUT = 'non vérifié';
export const JOURS_ALERTE = 7; // « contrôle impossible » depuis plus de 7 jours = alerte

/** Seul « vérifié » est vert. @param {string} statut */
export const estVert = (statut) => statut === 'vérifié';
/** Couleur d'un statut : vert (vérifié), rouge (écart vu : à revérifier), gris pour tout le reste (jamais vert ni rouge). */
export const couleur = (/** @type {string} */ statut) => (statut === 'vérifié' ? 'vert' : statut === 'à revérifier' ? 'rouge' : 'gris');

const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/;
const dateValide = (d) => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(d.slice(0, 10) + 'T12:00:00Z'));
// 4e relecture du 07/12 : une date de preuve dans le futur (au-delà de demain, marge des fuseaux) n'est pas une preuve
const pasFutur = (d) => String(d).slice(0, 10) <= new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const datePreuve = (d) => dateValide(d) && pasFutur(d);
// champs permis dans la source, selon son type (4e relecture du 07/12) : tout autre champ = refusé
export const CHAMPS_SOURCE = Object.freeze({
  releve: ['type', 'releve', 'ligne', 'compte', 'date'], piece: ['type', 'nom', 'empreinte', 'lu_le', 'texte', 'montant_trouve', 'hors_libelle'],
  site: ['type', 'site', 'lu_le', 'adresse_lue'], mail: ['type', 'id', 'de', 'a', 'recu_le', 'objet', 'nature', 'transfert']
});
const plein = (v) => v != null && String(v).trim() !== '';

/**
 * Contrôle d'une source (V1). Renvoie null si c'est une preuve, sinon la raison du refus.
 *  - { type: 'releve', releve, ligne } : une ligne d'un relevé nommé ;
 *  - { type: 'piece', empreinte } : une pièce avec son empreinte SHA-256 (64 caractères hexadécimaux) ;
 *  - { type: 'site', site, lu_le } : une lecture de site datée ;
 *  - { type: 'mail', id, de, a, recu_le } : un mail réellement reçu (id du mail, expéditeur, adresse destinataire, date).
 * Tout le reste (texte libre, objet sans type) est une note libre : refusée comme preuve.
 * @param {any} s
 */
export function raisonSource(s) {
  if (!plein(s)) return 'écriture sans source refusée (V1)';
  if (typeof s !== 'object' || Array.isArray(s)) return 'une note libre n’est pas une preuve (V1) : source = ligne de relevé, pièce avec empreinte ou lecture de site datée';
  // 5e relecture du 07/12 : date du relevé ou de lecture de la pièce dans le futur = pas une preuve
  if ((s.type === 'releve' && dateValide(s.date) && !pasFutur(s.date)) || (s.type === 'piece' && dateValide(s.lu_le) && !pasFutur(s.lu_le))) return `${s.type === 'releve' ? 'relevé' : 'pièce'} daté dans le futur : pas une preuve`;
  if (s.type === 'releve') return plein(s.releve) && plein(s.ligne) ? null : 'ligne de relevé incomplète : il faut le relevé et la ligne';
  if (s.type === 'piece') return /^[0-9a-f]{64}$/i.test(String(s.empreinte || '')) ? null : 'pièce sans empreinte SHA-256 : pas une preuve';
  if (s.type === 'site') return plein(s.site) && datePreuve(s.lu_le) ? null : 'lecture de site sans site ou sans date (ou date dans le futur)';
  if (s.type === 'mail') return plein(s.id) && /@/.test(String(s.de || '')) && /@/.test(String(s.a || '')) && datePreuve(s.recu_le) ? null : 'mail sans id, expéditeur, destinataire ou date (ou date dans le futur) : pas une preuve';
  return `type de source « ${String(s.type || '').slice(0, 30)} » inconnu (releve, piece, site ou mail)`;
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

// Doute écrit dans la méthode (relecture du 07/12) : la valeur n'est pas prouvée telle quelle
export const DOUTE = /suppos|presum|dedui|devin|non verifi|pas verifi|a verifier|a controler|a confirmer|a revoir|probabl|sans doute|peut-etre|retouch|corrige|converti|ajout|modifi|devenu|non lue?\b|ecrit en http|\bhttps ici\b/;
// Champs permis dans un enregistrement (3e relecture du 07/12) : tout autre champ est refusé
export const CHAMPS_ENREGISTREMENT = Object.freeze(['valeur', 'source', 'date', 'methode', 'aVerifier']);
// Domaine d'une adresse (« espace-client.credit-agricole.fr » → « credit-agricole.fr » ; « cfspro.impots.gouv.fr » → « impots.gouv.fr »)
const domaine = (u) => { let h = ''; try { h = new URL(String(u)).hostname.toLowerCase(); } catch { return ''; } const p = h.split('.'); return p.slice(/^(gouv|co|com|org|net|ac)$/.test(p[p.length - 2] || '') ? -3 : -2).join('.'); };
/**
 * Contrôle d'un enregistrement (V1) : valeur, source (preuve), date, méthode ; aucun statut saisi (V2).
 * @param {any} e @returns {{ erreur: string } | { enregistrement: { valeur: any, source: any, date: string, methode: string } }}
 */
export function controlerEnregistrement(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { erreur: 'enregistrement illisible' };
  // relecture du 07/12 (G3) : « aVerifier » est le seul champ de doute permis ; rempli, la valeur n'est jamais une preuve
  if (plein(e.aVerifier)) return { erreur: `à vérifier : ${String(e.aVerifier).trim().slice(0, 160)} (pas une preuve)` };
  const statut = refuserStatutSaisi((({ aVerifier: _a, ...r }) => r)(e));
  if (statut) return { erreur: statut };
  const inconnus = Object.keys(e).filter((k) => !CHAMPS_ENREGISTREMENT.includes(k));
  if (inconnus.length) return { erreur: `champ inconnu dans l’enregistrement : ${inconnus.join(', ').slice(0, 80)} (permis : ${CHAMPS_ENREGISTREMENT.join(', ')})` };
  const manquent = ['valeur', 'source', 'date', 'methode'].filter((k) => !plein(e[k]));
  if (manquent.length) return { erreur: `écriture refusée (V1) : il manque ${manquent.join(', ')}` };
  const src = raisonSource(e.source);
  if (src) return { erreur: src };
  const autres = Object.keys(e.source).filter((k) => !(CHAMPS_SOURCE[e.source.type] || []).includes(k));
  if (autres.length) return { erreur: `champ inconnu dans la source « ${e.source.type} » : ${autres.join(', ').slice(0, 80)} (permis : ${CHAMPS_SOURCE[e.source.type].join(', ')})` };
  if (!dateValide(e.date)) return { erreur: 'date illisible (AAAA-MM-JJ)' };
  if (!pasFutur(e.date)) return { erreur: 'date dans le futur : pas une preuve' };
  // le doute se lit aussi dans les textes de la source (objet, ligne, nom…), pas seulement dans la méthode
  const douteux = Object.entries(e.source).filter(([k, v]) => typeof v === 'string' && !['type', 'id', 'empreinte', 'de', 'a'].includes(k) && DOUTE.test(v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())).map(([k]) => k);
  if (douteux.length) return { erreur: `source qui doute (${douteux.join(', ')}) : pas une preuve (mettre le doute dans aVerifier)` };
  // relecture du 07/12 (G3) : une méthode qui dit « supposé », « à vérifier » ou que la valeur a été retouchée n'est pas une preuve
  // source « site » d'une adresse : la valeur est l'adresse lue, sur la page lue (même domaine) ou donnée par la page (source.adresse_lue)
  if (e.source.type === 'site' && /^https?:\/\//i.test(String(e.valeur)) && !(String(e.valeur) === String(e.source.site) || (plein(e.source.adresse_lue) && String(e.valeur) === String(e.source.adresse_lue))
    || (domaine(e.valeur) && domaine(e.valeur) === domaine(e.source.site)))) return { erreur: 'source « site » : la valeur doit être l’adresse lue sur cette page (même site, ou « adresse_lue » de la page)' };
  if (DOUTE.test(String(e.methode).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())) return { erreur: 'méthode qui dit « supposé », « à vérifier » ou une valeur retouchée : pas une preuve (mettre le doute dans aVerifier)' };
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

// ---------- Cases de collecte (points 32 à 34, 08/12) ----------
// Chaque case des écrans LMNP, sociétés et perso reçoit son statut V2 par statutDeControle, jamais à la main :
// la « lecture » est la liste du dossier OneDrive lue à ce calcul (source = pièce rangée, date = maj de l'écran,
// méthode = liste du dossier) ; « reçu » attendu seulement pour une case due. Pas due (à venir, selon l'activité) = non vérifié ;
// tranchée par l’utilisateur (sans objet, introuvable) = non vérifiable (aucune source ne peut le confirmer) ; dossier non lu = contrôle impossible.
/** @param {any} c case ; @param {{ lu_le?: string, panne?: boolean, clos?: boolean }} [o] */
export function statutDeCase(c, { lu_le, panne = false, clos = false } = {}) {
  const preuve = c.etat === 'ok' && !c.presume && ((Array.isArray(c.fichiers) && c.fichiers.length > 0) || !!(c.preuve && c.preuve.type === 'pointage')); // présumé sans mouvement (pas de relevé lu) : jamais vert
  const tranche = !c.banque && !(c.connu && c.connu.prouve) && (c.decision === 'sansobjet' || c.decision === 'introuvable' || c.etat === 'introuvable'); // décision de l’utilisateur seulement (pas une preuve du code)
  const due = preuve || c.etat === 'manque' || c.etat === 'a_reverifier';
  if (!due && !tranche && !clos) return statutDeControle(null);
  const lecture = panne && !preuve ? { ok: false, erreur: 'dossier non lu' } : { ok: true, valeur: preuve ? 'reçu' : 'absent', lu_le };
  return statutDeControle(lecture, { attendu: due ? 'reçu' : undefined, clos, verifiable: !tranche });
}
/** Pose le statut de chaque case et rend les deux chiffres (V4) : vérifiées / non vérifiables (cases dues sans preuve automatique),
 * à revérifier (rouges) et tranchées par l’utilisateur (sans objet, introuvable : décision du 04/12, ne font pas baisser le %) à part.
 * Cases « à venir » hors compte. panne : une source de l'écran n'a pas été lue (case sans pièce = contrôle impossible). Pur.
 * @param {any[]} groupes biens LMNP ou groupes d'une société ; @param {string} lu_le @param {{ clos?: boolean, panne?: boolean }} [o] */
export function poserStatuts(groupes, lu_le, { clos = false, panne: panneEcran = false } = {}) {
  const tot = { verifiees: 0, nonVerifiables: 0, aReverifier: 0, tranchees: 0, le: lu_le };
  for (const g of groupes || []) {
    const n = { verifiees: 0, nonVerifiables: 0, aReverifier: 0, tranchees: 0, le: lu_le };
    const panne = panneEcran || (Array.isArray(g.dossiersAbsents) && g.dossiersAbsents.length > 0);
    for (const d of g.docs || []) for (const c of d.cases || []) {
      c.statut = statutDeCase(c, { lu_le, panne, clos });
      if (c.etat === 'a_venir') continue;
      if (c.statut === 'vérifié') n.verifiees++; else if (c.statut === 'à revérifier') n.aReverifier++; else if (c.statut === 'non vérifiable') n.tranchees++; else n.nonVerifiables++;
    }
    g.controle = n;
    for (const k of ['verifiees', 'nonVerifiables', 'aReverifier', 'tranchees']) tot[k] += n[k];
  }
  return tot;
}

/** Alerte quand le contrôle est impossible depuis plus de 7 jours (dates AAAA-MM-JJ ou ISO). */
export function alerteControleImpossible(depuis, auj) {
  if (!dateValide(depuis) || !dateValide(auj)) return false;
  const j = (Date.parse(String(auj).slice(0, 10) + 'T12:00:00Z') - Date.parse(String(depuis).slice(0, 10) + 'T12:00:00Z')) / 864e5;
  return j > JOURS_ALERTE;
}

// ---------- Pièces lues : empreinte et montants (V1, relectures du 06/12) ----------
// lire_piece_jointe rend l'empreinte SHA-256 d'une pièce SEULEMENT quand la lecture a réussi ; le serveur garde, une clé par
// pièce dans qg_etat (« piece_lue:<sha256> » : { noms, le, texte, montants }) : les noms sous lesquels elle a été lue, si elle a
// un vrai texte (PDF à texte ou XML ; un scan lu par OCR n'en a pas) et les montants trouvés dans ce texte (en centimes).
// noter_chiffre n'accepte qu'une empreinte connue, lue sous le nom donné en source, et ne dit « prouvé » que si le montant noté
// figure parmi les montants de la pièce : taper deux fois le même nombre ne suffit plus. Scan sans texte : jamais prouvé.
export const PREFIXE_PIECE = 'piece_lue:';
export const clePiece = (/** @type {string} */ sha) => PREFIXE_PIECE + String(sha).toLowerCase();
const SHA = /^[0-9a-f]{64}$/;
/** Nom de base d'une pièce, sans dossier ni extension, sans accents, casse ni ponctuation. @param {any} s */
export const nomDePiece = (s) => String(String(s ?? '').split(/[\\/]/).pop()).replace(/\.[a-z0-9]{1,5}$/i, '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Montant écrit avec ou sans séparateur de milliers (espace, point, virgule), entier ou à une ou deux décimales → centimes (valeur absolue).
// 3e relecture : deux nombres voisins ne sont jamais collés (« 2 500 100 % » = 2 500 et 100 %) ; une année (1990-2039, sans
// décimales ni €), un code postal, un pourcentage ou un nombre de parts n'est pas un montant (« faible » : jamais une preuve,
// mais connu pour ne pas refuser à tort). 4e relecture : le chiffre d'un code de case (« 1GB ») n'est pas un nombre ; un code
// postal se lit sur la même ligne seulement ; « Avance : 2000 » (deux-points juste avant) est un montant, pas une année ;
// la règle des parts ne vaut que pour « nombre de parts » ou « parts : » suivi d'un petit nombre (1 ou 2 chiffres).
const ESP = '[ \\u00a0\\u202f]';
const RE_MONTANT = new RegExp(`(?<![\\d,.])(?:(\\d{1,3}(?:,\\d{3})+)\\.(\\d{2})|(\\d{1,3}(?:(?:${ESP}|\\.)\\d{3})+|\\d+)(?:[,.](\\d{1,2}))?)(?!\\d)(?![A-Za-z]{2}\\b)`, 'g');
const EURO = /^\s*(€|eur\b|euros?\b)/i;
const PARTS = /(nombre\s+de\s+parts?|\bparts?\s*:)\s*$/i;
// 22/12/2026, lot date-montant : ce qui, juste avant un nombre à plusieurs groupes, dit que son premier groupe finit une date ou une heure.
const DEBUT_AMJ = /(?:^|\D)(?:19|20)\d{2}([-/])(?:0[1-9]|1[0-2])\1$/; // « 2025-07- », puis le jour
const DEBUT_JMA = /(?:^|\D)(?:0[1-9]|[12]\d|3[01])([-/])(?:0[1-9]|1[0-2])\1$/; // « 15/07/ », puis l'année sur deux chiffres
const DEBUT_JM = /(?:^|[^\d/])(?:0[1-9]|[12]\d|3[01])\/$/; // « 15/ », puis le mois
const DEBUT_HEURE = /(?:^|\D|\D(?:19|20)\d{2})(?:[01]\d|2[0-3])[:h](?:[0-5]\d:)?$/; // « 14: », « 14h », « 14:32: », puis minutes ou secondes
/**
 * Le premier groupe d'un nombre appartient-il à une date ou une heure (le jour, l'année courte, les minutes), ou commence-t-il par zéro (des
 * milliers ne commencent jamais par zéro) ? Jamais si le reste commence par zéro. sur = le montant porte des centimes ou €.
 * @param {string} avant texte juste avant @param {string[]} groupes @param {boolean} centimes @param {boolean} sur
 */
function finDeDate(avant, groupes, centimes, sur) {
  const g = groupes[0], n = Number(g);
  if (groupes.length < 2 || !/^\d{1,3}$/.test(g) || groupes[1].startsWith('0')) return false;
  if (g.startsWith('0') && sur) return true;
  if (g.length > 2) return false;
  if (DEBUT_AMJ.test(avant)) return n >= 1 && n <= 31;
  return g.length === 2 && (DEBUT_JMA.test(avant) || (centimes && n >= 1 && n <= 12 && DEBUT_JM.test(avant)) || (sur && n < 60 && DEBUT_HEURE.test(avant)));
}
/** Nombres d'un texte, dans l'ordre : [{ c (centimes), i (début), fin, faible (false ou son genre) }]. @param {any} texte @returns {{ c: number, i: number, fin: number, faible: any }[]} */
function lireNombres(texte) {
  const s = String(texte ?? ''), out = [];
  for (const m of s.matchAll(RE_MONTANT)) {
    const i = /** @type {number} */ (m.index), finMatch = i + m[0].length, apres = s.slice(finMatch, finMatch + 40);
    if (m[1]) { out.push({ c: Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]), i, fin: finMatch, faible: false }); continue; }
    if (/^\d$/.test(m[0]) && /^ (?!HT\b)[A-Z]{2}\b/.test(apres)) continue; // « 1 GB » : code de case (5e relecture)
    if (/\bpages?\s*(\d{1,3}\s*\/\s*)?$/i.test(s.slice(Math.max(0, i - 20), i)) && /^\d{1,3}$/.test(m[0])) continue; // « Page 1/2 » : numéro de page (7e relecture)
    if (/\bart(icle)?\.?\s*$/i.test(s.slice(Math.max(0, i - 10), i)) && /^\d{1,4}$/.test(m[0])) continue; // « art. 62 » : numéro d'article (9e relecture)
    const dec = m[4] ? Number(m[4].padEnd(2, '0')) : 0;
    let groupes = m[3].split(new RegExp(ESP)), debut = i, fin = finMatch;
    if (groupes.length > 1 && !m[4] && /^\s*%/.test(apres)) { // dernier groupe = pourcentage
      const der = String(groupes[groupes.length - 1]), j = i + m[3].lastIndexOf(der);
      out.push({ c: Number(der) * 100, i: j, fin: finMatch, faible: 'pourcent' });
      groupes = groupes.slice(0, -1); fin = j;
    }
    const avantLigne = s.slice(s.lastIndexOf('\n', i - 1) + 1, i);
    if (groupes.length > 1 && groupes[0].length <= 2 && PARTS.test(avantLigne.slice(-30))) { // nombre de parts, puis le montant
      out.push({ c: Number(groupes[0]) * 100, i, fin: i + groupes[0].length, faible: 'parts' });
      debut = i + groupes[0].length + 1; groupes = groupes.slice(1);
    } else if (finDeDate(s.slice(Math.max(0, i - 16), i), groupes, !!m[4], !!m[4] || EURO.test(apres))) { // date ou heure, puis le montant
      out.push({ c: Number(groupes[0]) * 100, i, fin: i + groupes[0].length, faible: 'date' });
      debut = i + groupes[0].length + 1; groupes = groupes.slice(1);
    }
    const brut = groupes.join(''), entier = Number(brut.replace(/\./g, ''));
    if (!Number.isFinite(entier) || entier >= 1e10) continue;
    const seul = groupes.length === 1 && !brut.includes('.') && !m[4] && !EURO.test(apres);
    const annee = seul && /^\d{4}$/.test(brut) && entier >= 1990 && entier <= 2039 && !/[:=]\s*$/.test(avantLigne);
    const postal = seul && /^\d{5}$/.test(brut) && /^[ \t]+[A-ZÀ-Ý][A-Za-zÀ-ÿ'-]{2,}/.test(apres);
    const pourcent = !m[4] && groupes.length === 1 && /^\s*%/.test(apres);
    const parts = groupes.length === 1 && brut.length <= 2 && debut === i && PARTS.test(avantLigne.slice(-30));
    out.push({ c: entier * 100 + dec, i: debut, fin, faible: annee ? 'annee' : postal ? 'postal' : pourcent ? 'pourcent' : parts ? 'parts' : false });
  }
  return out.sort((a, b) => a.i - b.i);
}
/** Nombres lus, sans ceux qui sont un mot de passe : ni « € », ni centimes (C17). @param {string} s */
function nombresGardes(s) {
  const ns = lireNombres(s);
  if (!ns.length) return ns;
  const secret = nombreSecret(s);
  return ns.filter((x) => EURO.test(s.slice(x.fin, x.fin + 12)) || /[.,]\d{1,2}$/.test(s.slice(x.i, x.fin)) || !secret(x.i, x.fin));
}
/** Montants (centimes, sans signe, sans doublon) trouvés dans un texte (années, codes postaux, pourcentages écartés). @param {any} texte @returns {number[]} */
export function montantsDuTexte(texte) {
  return [...new Set(nombresGardes(String(texte ?? '')).filter((x) => !x.faible).map((x) => x.c))].sort((a, b) => a - b);
}
/**
 * Chaque nombre avec son libellé : avant = le texte qui le précède sur sa ligne (200 caractères au plus), arrêté au montant
 * précédent ; dessus = toute la ligne du dessus, seulement si la ligne du nombre ne porte qu'un seul nombre (faibles compris,
 * 6e relecture). faible : 'annee', 'postal', 'pourcent', 'parts' ou 'date'. [{ c, avant, dessus?, faible? }]
 * @param {any} texte
 */
export function contextesDuTexte(texte) {
  const s = String(texte ?? ''), ns = nombresGardes(s);
  if (!ns.length) return [];
  const sur = masquerSurPlace(s, { codes: false }); // positions et règles lues sur le texte d'origine, morceaux gardés pris dans le texte masqué
  const net = (a, b) => reduirePoints(sur.slice(a, b).replace(/\s+/g, ' '));
  const borne = (deb, jusqua) => ns.reduce((b, p) => (!p.faible && p.fin <= jusqua && p.fin > b ? p.fin : b), deb);
  return ns.slice(0, 500).map((x) => {
    const ligne = s.lastIndexOf('\n', x.i - 1) + 1;
    const finLigne = s.indexOf('\n', x.i) < 0 ? s.length : s.indexOf('\n', x.i);
    const b = borne(ligne, x.i), avant = net(Math.max(b, x.i - 200), x.i);
    const seul = ns.filter((p) => p.i >= ligne && p.i < finLigne).length === 1;
    let dessus = '', suite = '';
    if (ligne > 0 && seul) {
      const finPrec = ligne - 1, debPrec = s.lastIndexOf('\n', finPrec - 1) + 1;
      dessus = net(Math.max(debPrec, finPrec - 300), finPrec).trim();
    }
    // 7e relecture : libellé coupé APRÈS le montant (« Revenu fiscal de   34 567\nréférence ») : début de la ligne suivante,
    // seulement si le montant est seul sur sa ligne et que rien d'autre qu'un séparateur ne le suit
    if (seul && finLigne < s.length && !/[A-Za-z0-9À-ÿ]/.test(s.slice(x.fin, finLigne).replace(/€|\beur(os?)?\b/gi, ''))) suite = net(finLigne + 1, Math.min(s.length, finLigne + 81)).split('\n')[0].trim();
    return { c: x.c, avant, ...(b > ligne && b > x.i - 200 ? { colle: true } : {}), ...(dessus ? { dessus } : {}), ...(suite ? { suite } : {}), ...(x.faible ? { faible: x.faible } : {}) };
  });
}
// 07/12 (relecture G2) : formulaires de TVA écrits dans le texte d'une pièce (gardés avec elle : noter_tva vérifie le formulaire)
export const FORMULAIRES_TVA = { CA3: /\b3310\s*-?\s*CA\s*3\b|\bCA\s*-?\s*3\b/i, CA12: /\b3517\b|\bCA\s*-?\s*12\b/i };
/** @param {any} texte @returns {string[]} */
export const formulairesDuTexte = (texte) => Object.entries(FORMULAIRES_TVA).filter(([, re]) => re.test(String(texte ?? ''))).map(([f]) => f);
// 07/12 (2e relecture M-b) : périodes écrites dans le texte d'une pièce, d'après deux dates qui se suivent (« du 01/01/2026 au
// 31/03/2026 ») : mois entier = AAAA-MM, trimestre civil = AAAA-T1 à T4, année civile = AAAA. Gardées avec la pièce : noter_tva
// n'accepte qu'une période lue dans la déclaration, jamais une période saisie seule.
const DATE_TXT = /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b|\b(20\d\d)-(\d{2})-(\d{2})\b/g;
/** @param {any} texte @returns {string[]} */
export function periodesDuTexte(texte) {
  const s = String(texte ?? ''), dates = [];
  for (const m of s.matchAll(DATE_TXT)) {
    const [j, mo, a] = m[1] ? [Number(m[1]), Number(m[2]), Number(m[3])] : [Number(m[6]), Number(m[5]), Number(m[4])];
    if (mo >= 1 && mo <= 12 && j >= 1 && j <= 31) dates.push({ j, mo, a, i: /** @type {number} */ (m.index), fin: /** @type {number} */ (m.index) + m[0].length });
  }
  const dernier = (/** @type {number} */ a, /** @type {number} */ mo) => new Date(Date.UTC(a, mo, 0)).getUTCDate();
  const vues = new Set();
  for (let k = 0; k + 1 < dates.length; k++) {
    const d1 = dates[k], d2 = dates[k + 1];
    if (d2.i - d1.fin > 40 || d1.a !== d2.a || d1.j !== 1 || d2.j !== dernier(d2.a, d2.mo)) continue;
    if (d1.mo === d2.mo) vues.add(`${d1.a}-${String(d1.mo).padStart(2, '0')}`);
    else if (d1.mo === 1 && d2.mo === 12) vues.add(String(d1.a));
    else if ((d1.mo - 1) % 3 === 0 && d2.mo === d1.mo + 2) vues.add(`${d1.a}-T${(d1.mo + 2) / 3}`);
  }
  return [...vues];
}
/** Montant noté → centimes sans signe. @param {any} montant */
export const centimes = (montant) => Math.round(Math.abs(Number(montant)) * 100);

/** Pièces lues avec succès dans une réponse de lire_piece_jointe : [{ nom, empreinte, texte, montants }] (jamais un échec). @param {any} r */
export function empreintesDe(r) {
  if (!r || typeof r !== 'object') return [];
  const l = [r, ...(Array.isArray(r.lus) ? r.lus : [])];
  return l.filter((x) => x && !x.erreur && SHA.test(String(x.empreinte || '')) && plein(x.nom))
    .map((x) => ({ nom: String(x.nom).slice(0, 200), empreinte: x.empreinte, texte: x._texte === true, montants: x._texte === true && Array.isArray(x._montants) ? x._montants : [], ...(x._texte === true && Array.isArray(x._contextes) ? { contextes: x._contextes } : {}), ...(x._texte === true && Array.isArray(x._formulaires) ? { formulaires: x._formulaires } : {}), ...(x._texte === true && Array.isArray(x._periodes) ? { periodes: x._periodes } : {}), ...(x.onedrive_id ? { onedrive_id: String(x.onedrive_id), modifie: x.modifie || null } : {}) }));
}
/** Réponse montrée à Claude : sans les champs internes (_texte, _texteEntier, _montants, _contextes). @param {any} r */
export function sansInterne(r) {
  if (!r || typeof r !== 'object') return r;
  const net = (x) => { if (!x || typeof x !== 'object') return x; const { _texte, _texteEntier, _montants, _contextes, _formulaires, _periodes, ...reste } = x; return reste; };
  const sortie = net(r);
  return Array.isArray(sortie.lus) ? { ...sortie, lus: sortie.lus.map(net) } : sortie;
}

// 09/12 (D45) : la base (jsonb Postgres) refuse le caractère nul \u0000 qu'ont certains PDF (factures Vercel) : « empreinte non
// gardée », puis noter_fiche_lue refusait « empreinte inconnue ». Il est retiré de tout texte gardé (aucun autre changement).
/** Copie sans caractère nul (pure). @param {any} v */
export const sansNul = (v) => typeof v === 'string' ? v.replace(/\u0000/g, '') : Array.isArray(v) ? v.map(sansNul) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [sansNul(k), sansNul(x)])) : v;
/** Fiche d'une pièce mise à jour (pure) : noms ajoutés (20 au plus), texte et montants de la dernière lecture. */
export function fusionPiece(avant, lue, le) {
  const a = avant && typeof avant === 'object' && !Array.isArray(avant) ? avant : {};
  const noms = [...new Set([...(Array.isArray(a.noms) ? a.noms : []), lue.nom])].slice(-20);
  // 08/12 (n° 1) : fichiers OneDrive lus avec cette empreinte (id → date de modification), 20 au plus
  const fichiers = { ...(a.fichiers && typeof a.fichiers === 'object' && !Array.isArray(a.fichiers) ? a.fichiers : {}), ...(lue.onedrive_id ? { [lue.onedrive_id]: lue.modifie || null } : {}) };
  const f20 = Object.fromEntries(Object.entries(fichiers).slice(-20));
  return { noms, le, ...(Object.keys(f20).length ? { fichiers: f20 } : {}), texte: lue.texte, montants: lue.montants, ...(lue.contextes ? { contextes: lue.contextes } : {}), ...(lue.formulaires ? { formulaires: lue.formulaires } : {}), ...(lue.periodes ? { periodes: lue.periodes } : {}) };
}

/** Raison du refus d'une empreinte pour une source nommée, ou null si la pièce est connue sous ce nom. @param {any} fiche lue sous clePiece(empreinte) */
export function raisonEmpreinte(fiche, empreinte, source) {
  if (!SHA.test(String(empreinte || '').trim().toLowerCase())) return 'empreinte illisible (64 caractères hexadécimaux)';
  if (!fiche || !Array.isArray(fiche.noms) || !fiche.noms.length) return 'empreinte inconnue : elle doit venir d’une lecture réussie par lire_piece_jointe';
  const n = nomDePiece(source);
  if (!n || !fiche.noms.some((x) => nomDePiece(x) === n)) return `cette empreinte est celle de « ${fiche.noms.join(' », « ')} », pas de « ${String(source).slice(0, 120)} » : source = nom de la pièce lue`;
  return null;
}
// Preuve par le libellé (6e relecture : nouvelle méthode, dictionnaire unique). Un nombre de la pièce ne prouve un chiffre que
// si LE libellé connu le plus proche est celui de la case notée :
//  - d'abord à gauche du montant sur sa ligne (arrêté au montant précédent) : le libellé connu qui finit le plus près ;
//  - sinon sur la ligne du dessus, seulement si la ligne du montant ne porte qu'un seul nombre (années, %, codes postaux
//    compris) et que toute la ligne du dessus ne contient qu'un seul libellé connu.
// Libellés connus : tous les codes de case (1AJ, 1GB…), les libellés réels de l'avis d'impôt (LIBELLES_AVIS), ceux de
// config/perso.json et celui de la case notée. Un autre libellé connu, ou aucun, donne « hors contexte » (non vérifié).
// Seul repli gardé (anciens cas) : aucun libellé connu à gauche et case sans code → phrase ou 2 mots distinctifs du libellé.
const sansAccents = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const libNet = (x) => sansAccents(x).replace(/[^a-z0-9]+/g, ' ').trim();
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const MOTS_VIDES = new Set(['pour', 'dans', 'avec', 'case', 'montant', 'total', 'avis', 'annee', 'cette', 'sans', 'des', 'les', 'sur',
  'revenu', 'revenus', 'impot', 'impots', 'net', 'nets', 'nette', 'nettes', ...MOIS]);
// 5e relecture : « 1GB » ou « 1 GB » (espace, 2 majuscules) ; jamais « 12 000 HT »
const RE_CODE = /\b\d[a-z]{2}\b|\b\d (?!HT\b)[A-Z]{2}\b/gi;
const estCode = (x) => /^\d[a-z]{2}$/i.test(x) || /^\d [A-Z]{2}$/.test(x);
/** Codes de case d'un texte, dans l'ordre, sans espace et en majuscules (« 1 GB » → « 1GB »). @param {any} t */
function codesDe(t) { return (String(t ?? '').match(RE_CODE) || []).filter(estCode).map((x) => x.replace(' ', '').toUpperCase()); }
// 9e relecture : libellé officiel de la déclaration 2042 de chaque code de case : après le code, ses mots sont admis quelle que
// soit leur longueur (« 1GB Revenus des associés et gérants article 62 du CGI 12 345 ») ; les autres mots restent limités à 3.
// Textes vérifiés le 07/12/2026, mot pour mot, sur les formulaires officiels impots.gouv.fr (revenus 2024, millésime 2025) :
// 2042 (www.impots.gouv.fr/sites/default/files/formulaires/2042/2025/2042_5180.pdf) et, pour 5GF (location meublée non
// professionnelle, déficit de 2019), 2042-C-PRO (…/2042/2025/2042_5124.pdf). Les mentions en italique qui portent un montant
// ou un mot de montant (« n'excédant pas 15 000 € », « maximum 1 000 € », « Abattement de 40 % si option barème ») sont omises.
export const LIBELLES_2042 = {
  '1AJ': 'Traitements et salaires', '1BJ': 'Traitements et salaires', '1AK': 'Frais réels', '1BK': 'Frais réels',
  '1GB': 'Revenus des associés et gérants article 62 du CGI', '1HB': 'Revenus des associés et gérants article 62 du CGI',
  '1AS': 'Pensions, retraites et rentes', '1BS': 'Pensions, retraites et rentes',
  '1AP': 'Autres revenus imposables (chômage, préretraite)', '1BP': 'Autres revenus imposables (chômage, préretraite)',
  '2TR': 'Intérêts et autres produits de placement à revenu fixe', '2DC': 'Revenus des actions et parts', '2CK': 'Prélèvement forfaitaire non libératoire déjà versé',
  '4BA': 'Revenus fonciers imposables', '4BE': 'Recettes brutes sans abattement', '4BB': 'Déficit imputable sur les revenus fonciers', '4BC': 'Déficit imputable sur le revenu global',
  '5GF': 'Déficits des années antérieures non encore déduits', '6DE': 'CSG déductible, calculée sur les revenus du patrimoine',
  '7UF': 'Dons versés à d’autres organismes d’intérêt général, aux associations d’utilité publique, aux candidats aux élections',
  '7UD': 'Dons versés à des organismes d’aide aux personnes en difficulté',
  '8HV': 'Prélèvement à la source déjà payé : retenue à la source sur les salaires et pensions'
};
/** Libellés réels de l'avis d'impôt, par clé (le premier est celui affiché). */
export const LIBELLES_AVIS = {
  'avis.rfr': ['Revenu fiscal de référence'],
  'avis.parts': ['Nombre de parts'],
  'avis.revenuImposable': ['Revenu net imposable', 'Revenu imposable'],
  'avis.impot': ['Impôt sur le revenu net'],
  'avis.prelevementsSociaux': ['Prélèvements sociaux'],
  'avis.retenueSource': ['Retenue à la source', 'Prélèvement à la source'],
  'avis.acomptes': ['Acomptes'],
  'avis.avance': ['Montant de votre avance', 'Avance de janvier'],
  'avis.solde': ['Reste à payer', 'Solde à payer'],
  'avis.rembourse': ['Montant remboursé', 'Somme à rembourser']
};
/** Libellé réel d'une clé (avis.rfr → « Revenu fiscal de référence »), sinon la clé. @param {string} cle */
export const libelleDeCle = (cle) => ((/** @type {any} */ (LIBELLES_AVIS))[cle] || [cle])[0];
const sansParentheses = (x) => String(x ?? '').replace(/\([^)]*\)/g, ' ');
/** Entrée du dictionnaire : id et expression accent-insensible sur le texte normalisé (même longueur que le brut). */
const entree = (id, phrase) => { const mots = libNet(phrase).split(' ').filter(Boolean); return mots.length ? { id, phrase: mots.join(' '), re: new RegExp(`(?<![a-z0-9])${mots.join('\\s+')}(?![a-z0-9])`, 'g') } : null; };
// 8e relecture : libellés connus seulement pour refuser (jamais une preuve à eux seuls) : un montant derrière eux n'est pas à
// une autre case (« 1AJ revenus fonciers 4 000 », « Impôt net avant réductions 3 500 »)
const CONNUS_SEULS = ['Impôt net', 'Revenus fonciers'];
let DICO = null;
/** Dictionnaire unique (construit une fois) : libellés de l'avis et de config/perso.json (un libellé à code ne compte que par son code). */
function dictionnaire() {
  if (DICO) return DICO;
  const l = [...Object.entries(LIBELLES_AVIS).flatMap(([id, ps]) => ps.map((p) => entree(id, p))), ...CONNUS_SEULS.map((p) => entree(`connu:${libNet(p)}`, p))];
  for (const [k, a] of Object.entries(/** @type {Record<string, any>} */ (PERSO || {}))) if (/^annee20\d\d$/.test(k) && a && Array.isArray(a.revenus)) {
    for (const r of a.revenus) if (r && r.libelle && !codesDe(r.libelle).length) l.push(entree(`perso:${libNet(sansParentheses(r.libelle))}`, sansParentheses(r.libelle)));
  }
  const vus = new Set();
  DICO = /** @type {any[]} */ (l.filter((e) => e && !vus.has(e.id + '|' + e.phrase) && vus.add(e.id + '|' + e.phrase)));
  return DICO;
}
/** Texte normalisé caractère par caractère (même longueur) : minuscules sans accents, le reste en espaces. @param {string} s */
const normal = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { const n = sansAccents(s[i])[0] || ' '; o += /[a-z0-9]/.test(n) ? n : ' '; } return o; };
/** Libellés connus trouvés dans un texte : [{ id, debut, fin }] (un libellé contenu dans un plus long est écarté). */
function libellesDans(texte, extra = []) {
  const s = String(texte ?? ''), n = normal(s), out = [];
  for (const e of [...dictionnaire(), ...extra]) for (const m of n.matchAll(e.re)) out.push({ id: e.id, debut: /** @type {number} */ (m.index), fin: /** @type {number} */ (m.index) + m[0].length });
  for (const m of s.matchAll(RE_CODE)) if (estCode(m[0])) out.push({ id: `case:${m[0].replace(' ', '').toUpperCase()}`, debut: /** @type {number} */ (m.index), fin: /** @type {number} */ (m.index) + m[0].length });
  return out.filter((x) => !out.some((y) => y !== x && y.debut <= x.debut && y.fin >= x.fin && y.fin - y.debut > x.fin - x.debut));
}
/** Identifiants de la case notée (son code, sinon sa clé et les libellés connus qu'elle contient) et son libellé à ajouter. @param {{ cle?: any, libelle?: any }} q */
function casesDe(q) {
  const codes = codesDe(`${(q && q.libelle) || ''} ${String((q && q.cle) || '').replace(/[._]/g, ' ')}`);
  if (codes.length) { // 8e relecture : libellés connus du libellé de la case (« Salaires (case 1AJ) » → salaires), seuls permis après son code
    const officiels = codes.map((c) => (/** @type {any} */ (LIBELLES_2042))[c] || '').join(' ');
    const ln = ` ${libNet(sansParentheses(q && q.libelle))} ${libNet(officiels)} `, propres = dictionnaire().filter((e) => ln.includes(` ${e.phrase} `)).map((e) => e.id);
    return { ids: codes.map((c) => `case:${c}`), extra: [], code: true, propres, officiels: new Set(libNet(officiels).split(' ').filter(Boolean)) };
  }
  const ids = new Set(), ln = ` ${libNet(sansParentheses(q && q.libelle))} `;
  if (q && q.cle && (/** @type {any} */ (LIBELLES_AVIS))[q.cle]) ids.add(q.cle);
  for (const e of dictionnaire()) if (!e.id.startsWith('connu:') && ln.includes(` ${e.phrase} `)) ids.add(e.id);
  const id = [...ids][0] || 'case:notee';
  const propre = entree(id, sansParentheses(q && q.libelle));
  return { ids: [...ids.add(id)], extra: propre ? [propre] : [], code: false, propres: [], officiels: new Set() };
}
/** Codes de case, mots distinctifs et phrase d'un libellé (repli des anciens cas). @param {{ cle?: any, libelle?: any }} q */
export function reperesDe(q) {
  const t = `${(q && q.libelle) || ''} ${String((q && q.cle) || '').replace(/[._]/g, ' ')}`;
  const codes = [...new Set(codesDe(t))];
  const mots = [...new Set(sansAccents(t).split(/[^a-z]+/).filter((m) => m.length >= 4 && !MOTS_VIDES.has(m)))];
  return { codes, mots, phrase: libNet(sansParentheses(q && q.libelle)) };
}
// 7e relecture (règle d'adjacence) : entre la fin du libellé et le montant, seulement des séparateurs (espaces, « : », « . »,
// « € », « = ») et ces mots de liaison (et une année) ; tout autre mot (« avant crédits d'impôt », « Revenu brut global »…) donne « autre ».
// 8e et 9e relectures : UNE année permise, juste après le libellé, et seulement si un « : » la suit directement
// (« Avance de janvier 2026 : 1 234 » oui ; « Montant de votre avance 2025 1 000 € » ou en tableau non).
const LIAISON = /(?<![a-z0-9])(du foyer|de l annee|en euros)(?![a-z0-9])/g;
/** Que des séparateurs et mots de liaison. @param {any} t */
const pur = (t) => !/[a-z0-9]/.test(normal(String(t ?? '')).replace(LIAISON, ' '));
/** @param {any} t texte entre le libellé et le montant @param {any} [annee] année permise (libellé à gauche du montant) */
const adjacent = (t, annee = null) => {
  const a = annee ? /^[\s:.€=]*(?:19|20)\d\d(?![0-9])([\s\S]*)$/.exec(String(t ?? '')) : null;
  return a ? pur(a[1]) && /^[ \t]*:/.test(a[1]) : pur(t);
};
/** Rien d'écrit (aucune lettre hors mots de liaison) : @param {string} t */
const sansLettre = (t) => !/[a-z]/.test(normal(String(t ?? '')).replace(LIAISON, ' '));
// Mots qui disent un autre montant (« 1GB Total imposable 12 345 ») : jamais une désignation, sauf dans le libellé officiel.
const MOTS_MONTANT = new Set(['total', 'imposable', 'imposables', 'net', 'nets', 'nette', 'brut', 'brute', 'montant', 'reste', 'solde', 'impot', 'frais', 'deduction', 'abattement', 'cumul', 'sous']);
/** Après un code : les mots de son libellé officiel 2042 (toute longueur), sinon au plus 3 mots sans chiffre ni mot de montant. @param {string} t @param {Set<string>} officiels */
const courteDesignation = (t, officiels) => {
  const mots = normal(String(t ?? '')).replace(LIAISON, ' ').trim().split(/\s+/).filter(Boolean);
  if (!mots.length || mots.every((m) => officiels.has(m))) return true;
  return mots.length <= 3 && !/\d/.test(t) && !mots.some((m) => MOTS_MONTANT.has(m) && !officiels.has(m));
};
/**
 * Libellé d'un nombre (contexte gardé : avant = sa ligne à gauche, dessus = ligne du dessus si sa ligne n'a qu'un nombre) :
 * 'oui' si c'est le libellé de la case notée, 'autre' si c'est un autre libellé connu, null si aucun.
 * @param {{ avant?: any, dessus?: any, suite?: any, colle?: boolean }} x @param {{ cle?: any, libelle?: any }} q
 */
export function libelleDuNombre(x, q) {
  const { ids, extra, code, propres, officiels } = casesDe(q);
  const avant = String(x.avant ?? ''), verdict = (id) => (ids.includes(id) ? 'oui' : 'autre');
  const tous = libellesDans(avant, extra).sort((a, b) => a.fin - b.fin || (a.fin - a.debut) - (b.fin - b.debut) || Number(ids.includes(a.id)) - Number(ids.includes(b.id)));
  // case à code : le code le plus proche décide (les mots autour d'un code ne le masquent pas : « Case 1GB salaires 12 345 ») ;
  // un code est sans ambiguïté, quelques mots (sa désignation) peuvent le suivre
  const codes = tous.filter((y) => y.id.startsWith('case:'));
  if (code && codes.length) {
    const d = codes[codes.length - 1], apres = avant.slice(d.fin);
    const autre = libellesDans(apres).some((y) => !y.id.startsWith('case:') && !propres.includes(y.id)); // « 1AJ Reste à payer 4 000 »
    return verdict(d.id) === 'oui' && !autre && courteDesignation(apres, officiels) ? 'oui' : 'autre';
  }
  if (tous.length) { // 7e relecture : le libellé doit toucher le montant (séparateurs et mots de liaison seulement)
    const d = tous[tous.length - 1];
    if (!adjacent(avant.slice(d.fin), x)) return 'autre';
    if (x.colle && pur(avant.slice(0, d.debut))) return 'autre'; // « 1 234 € Montant de votre avance 1 000 € » : libellé collé au montant d'avant
    return verdict(d.id);
  }
  // libellé coupé après le montant : « Revenu fiscal de   34 567 » puis « référence »
  if (x.suite) {
    const t = `${avant.trimEnd()} ${x.suite}`, coupe = avant.trimEnd().length;
    const l = [...new Set(libellesDans(t, extra).filter((y) => y.debut < coupe && y.fin > coupe + 1).map((y) => y.id))];
    if (l.length === 1) return verdict(l[0]);
  }
  if (x.dessus && sansLettre(avant)) { // 7e relecture : la ligne du dessus seulement si rien d'écrit à gauche du montant
    const d = [...new Set(libellesDans(x.dessus, extra).map((y) => y.id))];
    if (d.length === 1) return verdict(d[0]);
    if (d.length > 1) return 'autre';
  }
  if (code) return null;
  // repli (aucun libellé connu à gauche) : la phrase du libellé, ou 2 mots distinctifs dont le dernier touche le montant
  const { mots, phrase } = reperesDe(q), n = normal(avant);
  const finDe = (re) => { let f = -1; for (const m of n.matchAll(re)) f = /** @type {number} */ (m.index) + m[0].length; return f; };
  const fp = phrase ? finDe(new RegExp(`(?<![a-z0-9])${phrase.split(' ').join('\\s+')}(?![a-z0-9])`, 'g')) : -1;
  if (fp >= 0) return adjacent(avant.slice(fp), x) ? 'oui' : 'autre';
  const fins = mots.map((m) => finDe(new RegExp(`(?<![a-z0-9])${m}[a-z]*`, 'g'))).filter((f) => f >= 0);
  return fins.length >= 2 && adjacent(avant.slice(Math.max(...fins)), x) ? 'oui' : null;
}
/** Le libellé avant un nombre désigne-t-il ce chiffre ? (texte seul, sans ligne du dessus) @param {any} texte @param {{ cle?: any, libelle?: any }} q */
export const avantParleDe = (texte, q) => libelleDuNombre({ avant: texte }, q) === 'oui';
/**
 * Le montant figure-t-il dans la pièce, à côté de son libellé ? 'oui' (preuve), 'hors contexte' (présent mais pas à côté de son
 * libellé : non vérifié), 'non' (absent : refusé), ou 'sans texte' (scan : jamais prouvé). Un nombre faible (année, %, code
 * postal) ne prouve jamais rien ; le nombre de parts seulement pour la case des parts.
 * @param {any} fiche @param {any} montant @param {{ cle?: any, libelle?: any }} [q]
 */
export function montantDansPiece(fiche, montant, q = {}) {
  if (!fiche || fiche.texte !== true) return 'sans texte';
  const c = centimes(montant);
  if (!Array.isArray(fiche.contextes)) return (fiche.montants || []).includes(c) ? 'hors contexte' : 'non'; // pièce gardée avant le 07/12
  const vus = fiche.contextes.filter((x) => x && x.c === c);
  if (!vus.length) return 'non';
  const parts = casesDe(q).ids.includes('avis.parts');
  return vus.some((x) => (!x.faible || (x.faible === 'parts' && parts)) && libelleDuNombre(x, q) === 'oui') ? 'oui' : 'hors contexte';
}

// File d'attente par nom : UNE seule file pour tout le serveur, celle de api/_porte.js (V6), ré-exportée ici (5e relecture) :
// jamais deux files pour les mêmes clés.
export { enFile };

/**
 * Garde chaque pièce d'une réponse de lire_piece_jointe (lectures réussies seulement) : une clé par pièce, lue et écrite seule,
 * en file d'attente puis relue (3 essais) comme chiffres_connus. Ne lève jamais : un échec rend la raison.
 * @param {any} r @param {{ etatLire: Function, etatEcrire: Function }} depot
 */
export async function retenirEmpreintesLues(r, depot, le = new Date().toISOString()) {
  const lues = empreintesDe(r);
  /** @type {string[]} */
  const erreurs = [];
  let gardees = 0;
  await Promise.all(lues.map((x) => enFile(clePiece(x.empreinte), async () => {
    try {
      for (let essai = 0; essai < 3; essai++) {
        await depot.etatEcrire(clePiece(x.empreinte), sansNul(fusionPiece(await depot.etatLire(clePiece(x.empreinte)), x, le)));
        const relue = await depot.etatLire(clePiece(x.empreinte));
        if (relue && Array.isArray(relue.noms) && relue.noms.includes(sansNul(x.nom))) { gardees++; return; }
      }
      erreurs.push(`${x.nom} : pas gardée (écritures en même temps)`);
    } catch (e) { erreurs.push(`${x.nom} : ${(e && /** @type {any} */ (e).message) || 'écriture impossible'}`); }
  })));
  return { gardees, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}

// ---------- Chiffres notés (noter_chiffre → qg_etat « chiffres_connus ») et chiffres de config/perso.json (V1, relectures) ----------
export const noteProuvee = (n) => !!n && n.relu === true && !!n.preuve && n.preuve.texte === true && n.preuve.montant_trouve === true
  && estPreuve({ valeur: n.montant, source: n.preuve, date: n.date, methode: n.methode });
/** Note d'un scan sans texte : décision « illisible, à faire voir à Franck » (n'est plus relancée). */
export const noteAFaireVoir = (n) => !!n && n.a_faire_voir === true;
// Chiffres de config/perso.json d'une année (revenus et montants de l'avis ; ni taux ni date) : à prouver comme les autres
export function chiffresDePerso(a) {
  if (!a || typeof a !== 'object') return [];
  const avis = a.avis && typeof a.avis === 'object' ? a.avis : {};
  return [...(Array.isArray(a.revenus) ? a.revenus : []).filter((x) => x && Number.isFinite(x.montant)).map((x) => ({ libelle: String(x.libelle), montant: x.montant })),
    ...Object.entries(avis).filter(([c, v]) => Number.isFinite(v) && c !== 'tmi').map(([c, v]) => ({ cle: `avis.${c}`, libelle: libelleDeCle(`avis.${c}`), montant: v }))]; // 6e relecture : clé ET libellé réel
}
// 3e relecture (points 4, 5) : une note ne traite un chiffre que si c'est le MÊME chiffre (même clé, sinon même libellé ou même
// code de case, comme valeurConnue) ; montants comparés sans le signe (CSG -163 lue « 163 »).
/** La note n parle-t-elle du chiffre c ({ cle?, libelle }) ? */
export function memeChiffre(n, c) {
  if (!n || !c) return false;
  if (n.cle && c.cle) return n.cle === c.cle;
  const a = libNet(n.libelle), b = libNet(c.libelle);
  if (a && a === b) return true;
  if ((n.cle && libNet(n.cle) === b) || (c.cle && libNet(c.cle) === a)) return true;
  const cn = reperesDe(n).codes;
  return reperesDe(c).codes.some((x) => cn.includes(x));
}
const memeMontant = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) === Math.abs(b);
/** Note prouvée qui contredit le chiffre c (même chiffre, autre montant), ou une note prouvée qui porte deux valeurs prouvées. */
export function conflitDe(notes, c) {
  const ns = (notes || []).filter((n) => n && memeChiffre(n, c) && noteProuvee(n));
  return ns.find((n) => n.conflit && n.conflit.prouve) || (ns.some((n) => memeMontant(n.montant, c.montant)) ? null : ns[0]) || null;
}
/** Chiffre traité : prouvé par une note du même montant, scan décidé « à faire voir », ou conflit (à faire voir à Franck). @param {any[]} notes @param {{ cle?: any, libelle?: any, montant: number }} c */
export const traiteParNote = (notes, c) => (notes || []).some((n) => n && memeChiffre(n, c) && ((memeMontant(n.montant, c.montant) && noteProuvee(n)) || noteAFaireVoir(n))) || !!conflitDe(notes, c);
const fr = (m) => `${m} €`;
// 06/12 (V1, relectures) : à relire = toute note non prouvée (sauf scan décidé « à faire voir ») et, si perso est donné, tout
// chiffre de perso.json sans note prouvée du même chiffre et du même montant. 3e relecture : un conflit n'est pas relancé (il va
// dans « à faire voir à Franck »), sinon la relance ne finit jamais.
/** @param {any} notes @param {any} [perso] config/perso.json (ses chiffres non prouvés sont listés aussi) */
export function chiffresARelire(notes, perso = null) {
  const out = [];
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) {
    for (const x of l) if (x && !noteProuvee(x) && !noteAFaireVoir(x)) out.push({ an: Number(k.slice(5)), ...(x.cle ? { cle: x.cle } : {}), libelle: x.libelle, montant: x.montant, source: x.source || '' });
  }
  for (const [k, a] of Object.entries(perso || {})) if (/^annee20\d\d$/.test(k)) {
    const ns = Array.isArray((notes || {})[k]) ? notes[k] : [];
    // 7e relecture : une note non prouvée du même chiffre et du même montant est déjà listée : une seule ligne
    const dejaListe = (c) => ns.some((n) => n && !noteProuvee(n) && !noteAFaireVoir(n) && memeChiffre(n, c) && memeMontant(n.montant, c.montant));
    for (const c of chiffresDePerso(a)) if (!traiteParNote(ns, c) && !dejaListe(c)) out.push({ an: Number(k.slice(5)), ...(c.cle ? { cle: c.cle } : {}), libelle: c.libelle, montant: c.montant, source: 'config/perso.json' });
  }
  return out;
}
/**
 * À faire voir à Franck (décision proposée) : scans sans texte, deux pièces prouvées qui disent deux montants, et chiffres de
 * config/perso.json contredits par une pièce prouvée. @param {any} notes @param {any} [perso]
 */
export function chiffresAFaireVoir(notes, perso = null) {
  const out = [];
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) {
    const an = Number(k.slice(5));
    for (const x of l) {
      if (noteAFaireVoir(x)) out.push({ an, libelle: x.libelle, montant: x.montant, source: x.source || '', decision: x.hors_libelle ? `montant trouvé hors de son libellé (2 lectures), à faire voir à ${PRENOM}` : `illisible, à faire voir à ${PRENOM}` });
      else if (x && x.conflit && x.conflit.prouve && noteProuvee(x)) {
        const toutes = [x, x.conflit, ...(x.conflit.autres || [])];
        out.push({ an, libelle: x.libelle, montant: x.montant, source: x.source || '', autre: { montant: x.conflit.montant, source: x.conflit.source }, ...(x.conflit.autres ? { autres: x.conflit.autres.map((c) => ({ montant: c.montant, source: c.source })) } : {}), decision: `${toutes.length > 2 ? `${toutes.length} pièces prouvées disent` : 'deux pièces prouvées disent'} ${toutes.map((c) => `${fr(c.montant)} (${c.source})`).join(' et ')} : à faire voir à ${PRENOM}, qui choisit d’un clic dans l’appli${x.proposition ? ` (proposé : ${fr(x.proposition.montant)}, « ${x.proposition.texte} »)` : ''}`, ...(x.proposition ? { proposition: x.proposition } : {}) });
      } else if (x && x.proposition && noteProuvee(x)) out.push({ an, ...(x.cle ? { cle: x.cle } : {}), libelle: x.libelle, montant: x.montant, source: x.source || '', proposition: x.proposition, decision: `proposé : ${fr(x.proposition.montant)} au lieu de ${fr(x.montant)} (« ${x.proposition.texte} ») : à faire voir à ${PRENOM}, qui choisit d’un clic dans l’appli` });
    }
  }
  for (const [k, a] of Object.entries(perso || {})) if (/^annee20\d\d$/.test(k)) {
    const ns = Array.isArray((notes || {})[k]) ? notes[k] : [];
    for (const c of chiffresDePerso(a)) {
      const n = conflitDe(ns, c);
      if (n && !(n.conflit && n.conflit.prouve)) out.push({ an: Number(k.slice(5)), ...(c.cle ? { cle: c.cle } : {}), libelle: c.libelle, montant: n.montant, source: n.source || '', perso: c.montant, decision: `perso.json dit ${fr(c.montant)}, la pièce dit ${fr(n.montant)} (${n.source}) : à faire voir à ${PRENOM}` });
    }
  }
  return out;
}
