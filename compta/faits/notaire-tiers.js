// Lot chelsy-notaire-tiers-2 (27/12/2026, fiche docs/lancements/LOT-chelsy-notaire-tiers-2.json, avis avant code « pro » ; règle
// chelsy-notaire-tiers-preuve de config/decisions-compta.json) : preuve du versement au notaire fait par un tiers pour le compte de
// l'entité (crédit « Reçu de <payeur> (CPTE DE <entité>) » du relevé du notaire, motif od.notaire.pour_compte).
// La jambe du compte courant d'associé (od.notaire.compte_associe) passe « prouve » seulement si, pour CHAQUE crédit du tiers :
//   - le payeur imprimé (motif od.notaire.payeur, un seul groupe de capture) a la même clé de nom (cleNom : mots triés, voir plus bas)
//     qu'UN seul associé personne physique de l'attestation de détention de l'exercice (jeu jur, signée, a_prouver vide, lecteur en vigueur) ;
//   - la banque du tiers (od.notaire.banque_tiers : comptes suivis de l'utilisateur, titulaire unique) porte, dans la fenêtre
//     [crédit − delai_jours, crédit] couverte par ses relevés jugés, UNE seule ligne lisible de montant = − crédit au centime, au motif
//     de libellé de config, distincte de celle des autres crédits, datée avant le début de suivi de son compte ;
//   - la qualité d'associé est établie à la date du débit (statuts rangés : maj ≤ date, payeur associé personne physique ; mêmes
//     associés, formes et parts que l'attestation).
// Sinon « à prouver » avec la raison exacte de la fiche. Fonctions pures ; aucun nom ni montant réel ici : les noms sont ceux lus en base.
import { createRequire } from 'node:module';
import { normaliserNom } from './fait-enregistre.js';

const req = createRequire(import.meta.url);
const VERSION_JUR = req('../../config/lecteurs.json')['jur-entite'];
/** comptes suivis de config (lecture seule) : { id, entites, debut } */
export const SUIVIS_CONFIG = req('../../config/comptes-suivis.json').comptes;
/** nombre de lignes demandé à la base ; une réponse de cette taille = lecture partielle */
export const LIMITE_TIERS = 1000;

const P = 'versement au notaire par un tiers : ';
export const RAISONS_TIERS = {
  NON_LUE: 'versement au notaire par un tiers pour le compte de l\'entité : banque du tiers non lue',
  ILLISIBLE: `${P}réglage banque_tiers illisible`,
  JOINT: `${P}compte du tiers non réservé à l'associé`,
  LISTE: `${P}liste des associés non lue (attestation de détention)`,
  ABSENT: `${P}payeur imprimé par le notaire absent de la liste des associés (attestation de détention)`,
  AMBIGU: `${P}payeur ambigu dans la liste des associés`,
  PARTIELLE: `${P}lecture partielle des lignes du tiers`,
  COUVERTURE: `${P}relevés du compte du tiers non lus sur toute la fenêtre`,
  PLUSIEURS: `${P}plusieurs lignes possibles`,
  CROISEES: `${P}plusieurs lignes possibles (une ligne de banque pour plusieurs crédits du notaire)`,
  AUTRE_COMPTA: `${P}ligne suivie par une autre comptabilité : double usage non contrôlé`,
  QUALITE: `${P}qualité d'associé non établie à la date du paiement`,
  /** @param {number} n */
  aucune: (n) => `${P}aucune ligne de la banque du tiers (comptes de config) du même montant dans les ${n} jours avant le crédit du notaire`,
  PROUVE: 'versement au notaire par un associé pour le compte de l\'entité, prouvé par la ligne de sa banque ; limites : nature prêt ou apport non tranchée ; relevé de l\'associé non contrôlé en solde, la ligne imprimée suffit à prouver ce paiement ; ligne prise seulement si datée avant le début de suivi de son compte (aucun classement d\'une autre comptabilité lu) ; aucune écriture de la banque de l\'associé dans ce journal ; titulaire du compte = payeur : déclaré en config (comptes de l\'utilisateur), non lu sur le relevé'
};

const JOUR = /^\d{4}-\d\d-\d\d$/;
const vraieDate = (/** @type {any} */ d) => { if (typeof d !== 'string' || !JOUR.test(d)) return false; const t = new Date(`${d}T12:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const motif = (/** @type {any} */ s) => { if (typeof s !== 'string' || !s) return null; try { return new RegExp(s, 'i'); } catch { return null; } };
const groupes = (/** @type {RegExp} */ r) => (/** @type {RegExpExecArray} */ (new RegExp(`${r.source}|`).exec(''))).length - 1; // « |» : le motif vide répond toujours

/**
 * Réglage lu : null si illisible (comptes non liste, identifiant hors ^[a-z0-9-]+$, compte absent des comptes suivis ou pas à
 * l'utilisateur, délai non entier positif, motif de libellé ou du payeur absent, invalide, payeur sans exactement un groupe).
 * @param {any} N od.notaire @param {any[]} suivis
 */
function reglage(N, suivis) {
  const B = N && N.banque_tiers;
  if (!B || typeof B !== 'object' || Array.isArray(B)) return null;
  if (!Array.isArray(B.comptes) || !B.comptes.length) return null;
  /** @type {Map<string, string>} */ const debuts = new Map();
  for (const c of B.comptes) {
    if (typeof c !== 'string' || !/^[a-z0-9-]+$/.test(c)) return null;
    const s = (Array.isArray(suivis) ? suivis : []).find((x) => x && x.id === c);
    if (!s || !Array.isArray(s.entites) || !s.entites.includes('perso') || !vraieDate(s.debut)) return null;
    debuts.set(c, s.debut);
  }
  if (!Number.isInteger(B.delai_jours) || B.delai_jours <= 0) return null;
  const libelle = motif(B.libelle), payeur = motif(N.payeur);
  if (!libelle || !payeur || groupes(payeur) !== 1) return null;
  const RR = motif(N.recu), RC = motif(N.pour_compte);
  if (!RR || !RC) return null;
  return { comptes: /** @type {string[]} */ (B.comptes), delai: /** @type {number} */ (B.delai_jours), libelle, payeur, debuts, RR, RC, titulaire: B.titulaire_unique === true };
}

/** attestation de l'exercice lue, signée, jeu sans réserve, lecteur en vigueur ; sinon null @param {any} jur */
function associesLus(jur) {
  if (!jur || typeof jur !== 'object' || jur.version_code !== VERSION_JUR) return null;
  if (!Array.isArray(jur.a_prouver) || jur.a_prouver.length) return null;
  const a = jur.attestation;
  if (!a || !a.signature_vue_le || !Array.isArray(a.associes) || !a.associes.length) return null;
  return a;
}

// Lot chelsy-notaire-ordre-2 (28/12/2026, fiche docs/lancements/LOT-chelsy-notaire-ordre-2.json, avis avant code « pro ») : le notaire
// imprime « NOM Prénom », l'attestation « Prénom Nom » : le nom d'une personne physique est comparé par le multiensemble COMPLET de ses
// mots (normaliserNom, civilité de tête retirée par liste fermée, mots triés, doublons gardés), ordre libre ; jamais d'inclusion ni de
// nom partiel ; clé vide (nom non texte, blanc, réduit à une civilité) = jamais égale. Deux associés à la même clé = ambigu.
const CIVILITES = new Set(['m', 'mr', 'mme', 'mlle', 'monsieur', 'madame', 'mademoiselle']);
/** clé de nom d'une personne physique : mots normalisés triés, civilité du premier mot retirée ; '' si illisible @param {any} s */
export function cleNom(s) {
  if (typeof s !== 'string') return '';
  const mots = normaliserNom(s).split(' ').filter(Boolean);
  if (mots.length && CIVILITES.has(mots[0])) mots.shift();
  return mots.sort().join(' ');
}
/** associés personnes physiques d'une liste dont la clé de nom est celle donnée (jamais vide) @param {any[]} l @param {string} cle */
const memeNom = (l, cle) => (cle ? l.filter((x) => x && x.forme === 'physique' && cleNom(x.nom) === cle) : []);
/** même liste d'associés (clé de nom des personnes physiques, nom normalisé des personnes morales, forme, parts), à l'ordre près
 * (MOYEN 2 de l'avis : la clé triée ne vaut que pour les personnes physiques) @param {any[]} a @param {any[]} b */
const memesAssocies = (a, b) => {
  const k = (/** @type {any[]} */ l) => l.map((x) => JSON.stringify([x && x.forme === 'physique' ? cleNom(x.nom) : normaliserNom(x && x.nom), x && x.forme, x && x.parts])).sort().join('|');
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && k(a) === k(b);
};

/**
 * Contrôles qui ne demandent aucune ligne de banque. Rend { raison } (à prouver) ou { R, attestation, payeurs } (clé de nom du payeur de chaque crédit).
 * @param {any} N @param {any[]} credits lignes « tiers » du relevé du notaire @param {any} jur @param {any[]} suivis
 */
function avant(N, credits, jur, suivis) {
  const R = reglage(N, suivis);
  if (!R) return { raison: RAISONS_TIERS.ILLISIBLE };
  if (!R.titulaire) return { raison: RAISONS_TIERS.JOINT };
  const attestation = associesLus(jur);
  if (!attestation) return { raison: RAISONS_TIERS.LISTE };
  /** @type {string[]} */ const payeurs = [];
  for (const c of credits) {
    const m = R.payeur.exec(String(c.libelle || ''));
    const nom = m && m[1] ? cleNom(m[1]) : '';
    const n = nom ? memeNom(attestation.associes, nom).length : 0;
    if (n === 0) return { raison: RAISONS_TIERS.ABSENT };
    if (n > 1) return { raison: RAISONS_TIERS.AMBIGU };
    payeurs.push(nom);
  }
  return { R, attestation, payeurs };
}

/** crédits « pour le compte de » l'entité d'une liste de lignes du relevé du notaire @param {any[]} lignes @param {any} R */
const creditsTiers = (lignes, R) => lignes.filter((x) => x && x.credit > 0 && !R.RR.test(x.libelle) && R.RC.test(x.libelle));

/**
 * Requête des lignes de la banque du tiers, seulement si tous les contrôles sans banque tiennent ; sinon null (aucune requête).
 * @param {{ N: any, not: any, jur: any, an: number, suivis?: any[] }} e
 * @returns {{ comptes: string[], montants: number[], du: string, au: string } | null}
 */
export function demandeTiers({ N, not, jur, suivis = SUIVIS_CONFIG }) {
  if (!N || N.banque_tiers === undefined || !not || !Array.isArray(not.releves)) return null;
  const R = reglage(N, suivis);
  if (!R) return null;
  const credits = creditsTiers(not.releves.flatMap((/** @type {any} */ r) => (Array.isArray(r && r.lignes) ? r.lignes : [])), R).filter((x) => vraieDate(x.date) && Number.isInteger(x.credit));
  if (!credits.length) return null;
  const a = avant(N, credits, jur, suivis);
  if (!a.R) return null;
  const dates = credits.map((x) => x.date).sort();
  return { comptes: R.comptes, montants: [...new Set(credits.map((x) => -x.credit))], du: plusJours(dates[0], -R.delai), au: dates[dates.length - 1] };
}

/** chaque jour de [du, au] est dans un relevé jugé du compte @param {any[]} releves @param {string} compte @param {string} du @param {string} au */
function couvert(releves, compte, du, au) {
  const ps = releves.filter((r) => r && r.compte === compte && vraieDate(r.du) && vraieDate(r.au) && r.du <= r.au).sort((a, b) => a.du.localeCompare(b.du));
  let jour = du;
  for (const r of ps) {
    if (r.du > jour) break;
    if (r.au >= jour) jour = plusJours(r.au, 1);
    if (jour > au) return true;
  }
  return jour > au;
}

/** ligne de base utilisable comme preuve ; sinon ignorée @param {any} l */
const lisible = (l) => l && (typeof l.id === 'string' || Number.isInteger(l.id)) && String(l.id) !== '' && typeof l.compte === 'string' && vraieDate(l.date) && Number.isInteger(l.montant)
  && typeof l.libelle === 'string' && l.libelle.trim() !== '' && typeof l.releve === 'string' && /^[0-9a-f]{64}$/.test(l.releve) && Number.isInteger(l.page) && l.page > 0 && Number.isInteger(l.rang) && l.rang > 0;

/**
 * Statut de la jambe du compte courant d'associé.
 * @param {{ N: any, tiers: any[], lu: { lignes: any[] | null, releves?: any[], limite?: number } | undefined, jur: any, suivis?: any[] }} e
 *   tiers : crédits du tiers du relevé du notaire (une ligne par ligne imprimée, champ fait) ; lu : lignes lues par le serveur
 *   (undefined : paramètre absent, ancienne raison ; lignes null : aucune requête faite)
 * @returns {{ statut: 'prouve' | 'a-prouver', raison: string, preuve: string | null }}
 */
export function preuveTiers({ N, tiers, lu, jur, suivis = SUIVIS_CONFIG }) {
  const non = (/** @type {string} */ raison) => ({ statut: /** @type {'a-prouver'} */ ('a-prouver'), raison, preuve: null });
  if (lu === undefined || !N || N.banque_tiers === undefined) return non(RAISONS_TIERS.NON_LUE);
  if (!Array.isArray(tiers) || !tiers.length) return non(RAISONS_TIERS.NON_LUE);
  const a = avant(N, tiers, jur, suivis);
  if (!a.R) return non(/** @type {string} */ (a.raison));
  const { R, attestation, payeurs } = a;
  if (!lu || !Array.isArray(lu.lignes)) return non(RAISONS_TIERS.NON_LUE);
  const limite = Number.isInteger(lu.limite) ? /** @type {number} */ (lu.limite) : LIMITE_TIERS;
  const releves = Array.isArray(lu.releves) ? lu.releves : [];
  if (lu.lignes.length >= limite || releves.length >= limite) return non(RAISONS_TIERS.PARTIELLE);
  const lignes = lu.lignes.filter(lisible).filter((l) => R.comptes.includes(l.compte) && R.libelle.test(l.libelle));
  /** @type {any[]} */ const choisies = [];
  for (const c of tiers) {
    if (!vraieDate(c.date) || !Number.isInteger(c.credit)) return non(RAISONS_TIERS.aucune(R.delai));
    const du = plusJours(c.date, -R.delai);
    if (!R.comptes.every((k) => couvert(releves, k, du, c.date))) return non(RAISONS_TIERS.COUVERTURE);
    const cand = lignes.filter((l) => l.montant === -c.credit && l.date >= du && l.date <= c.date);
    if (!cand.length) return non(RAISONS_TIERS.aucune(R.delai));
    if (cand.length > 1) return non(RAISONS_TIERS.PLUSIEURS);
    choisies.push(cand[0]);
  }
  // une ligne ne prouve qu'un seul crédit : ligne choisie deux fois, ou candidate pour un autre crédit = ambigu
  const ids = choisies.map((l) => String(l.id));
  if (new Set(ids).size !== ids.length) return non(RAISONS_TIERS.CROISEES);
  for (const l of choisies) if (l.date >= /** @type {string} */ (R.debuts.get(l.compte))) return non(RAISONS_TIERS.AUTRE_COMPTA);
  // qualité d'associé à la date de chaque débit : statuts rangés en vigueur à cette date, mêmes associés que l'attestation
  const st = jur.statuts;
  if (!st || !vraieDate(st.maj) || !Array.isArray(st.associes) || !memesAssocies(st.associes, attestation.associes)) return non(RAISONS_TIERS.QUALITE);
  for (let i = 0; i < choisies.length; i++) if (st.maj > choisies[i].date || memeNom(st.associes, payeurs[i]).length !== 1) return non(RAISONS_TIERS.QUALITE);
  const jetons = [attestation.fait, st.fait, ...choisies.map((l) => `ligne-banque:${l.id}:${l.releve}:p${l.page}:r${l.rang}`)].filter((x) => typeof x === 'string' && x);
  return { statut: 'prouve', raison: RAISONS_TIERS.PROUVE, preuve: jetons.join(' ') };
}
