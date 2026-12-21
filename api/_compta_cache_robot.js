// Lot « robot incrémental » (21/12/2026 ; skill fabrication-appli : « lu une fois = rangé en base, ne relire que le nouveau »).
// Op POST cacherobot de api/compta.js, réservée au robot « Classement » (api/_compta_acces.js) : ce que le robot a déjà lu ou
// fouillé est rangé dans qg_etat et relu au passage suivant, au lieu de retélécharger et de relire.
//   cache-robot:fichier:<id OneDrive>   { sha, modifie } : contenu d'une pièce rangée des biens à sa date de modification ;
//                                        lu d'abord ici, sinon dans piece-robot:<id> du lot 14 (même forme : sha, modifie)
//   cache-robot:pj:<sha256(message|pièce)>  { sha } : contenu d'une pièce jointe de mail (une pièce reçue ne change plus)
//   cache-robot:lecture:<sorte>:<sha>   lecture d'un contenu par le robot, avec sa version de lecture v (code et réglages OCR) :
//                                        pdf { v, texte, relues, nonLues } ; export { v, texte|null } ; pj { v, textes, complet, causes }
//   cache-robot:fouille:<sha256(ligne)> fouille Outlook d'une ligne, avec la version des requêtes v (fenêtre close avant l'écriture)
// Schéma fermé : chaque valeur est contrôlée champ par champ avant l'écriture (champ inconnu = refus) ; un texte qui contient un
// secret (api/_secret.js › masquerTexte le change) n'est jamais rangé : le robot le relira (jamais un texte masqué pris pour le vrai).
// Réponse de « lire » : valeurs rangées (textes et montants lus, jamais imprimés par le robot) ; de « ecrire » : comptes seulement.
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { lireGroupe, ecrireGroupe, CLE_ROBOT } from './_compta_base.js';
import { ID_ONEDRIVE } from '../compta/preuves/cache-robot.js';

export const PREFIXE = 'cache-robot:';
export const GENRES = ['fichier', 'pj', 'lecture', 'fouille'];
export const MAX_CLES = 500; // par appel (lecture ou écriture)
export const MAX_TEXTE = 200000; // caractères d'une lecture (au-delà : non rangée, relue au passage suivant)
const SHA = /^[0-9a-f]{64}$/;
const CLES = /** @type {Record<string, RegExp>} */ ({ fichier: ID_ONEDRIVE, pj: SHA, lecture: /^(pdf|export|pj):[0-9a-f]{64}$/, fouille: SHA });
const GENRES_PJ = ['fichier', 'mail'];

const entier = (/** @type {any} */ n) => Number.isInteger(n) && n >= 0 && n <= 1e9;
const chaine = (/** @type {any} */ s, max = 200) => typeof s === 'string' && s.length <= max;
const exactement = (/** @type {any} */ o, /** @type {string[]} */ obligatoires, /** @type {string[]} */ permis = []) => o && typeof o === 'object' && !Array.isArray(o)
  && obligatoires.every((k) => Object.hasOwn(o, k)) && Object.keys(o).every((k) => obligatoires.includes(k) || permis.includes(k));
const version = (/** @type {any} */ v) => chaine(v, 100) && /^[A-Za-z0-9:._-]{1,100}$/.test(v);
const causesListe = (/** @type {any} */ c) => Array.isArray(c) && c.length <= 50 && c.every((x) => chaine(x, 80));

/** valeur contrôlée par genre (et par sorte pour une lecture) ; null = refusée @param {string} genre @param {string} cle @param {any} v */
export function valeurControlee(genre, cle, v) {
  if (genre === 'fichier') return exactement(v, ['sha', 'modifie']) && SHA.test(v.sha) && chaine(v.modifie, 40) && Number.isFinite(Date.parse(v.modifie)) ? { sha: v.sha, modifie: v.modifie } : null;
  if (genre === 'pj') return exactement(v, ['sha']) && SHA.test(v.sha) ? { sha: v.sha } : null;
  if (genre === 'lecture') {
    const sorte = cle.split(':')[0];
    if (sorte === 'pdf') return exactement(v, ['v', 'texte', 'relues', 'nonLues']) && version(v.v) && chaine(v.texte, MAX_TEXTE) && entier(v.relues) && entier(v.nonLues) ? v : null;
    if (sorte === 'export') return exactement(v, ['v', 'texte']) && version(v.v) && (v.texte === null || chaine(v.texte, MAX_TEXTE)) ? v : null;
    if (sorte === 'pj') {
      const ok = exactement(v, ['v', 'textes', 'complet', 'causes']) && version(v.v) && typeof v.complet === 'boolean' && causesListe(v.causes)
        && Array.isArray(v.textes) && v.textes.length <= 500 && v.textes.every((/** @type {any} */ t) => exactement(t, ['texte', 'export']) && typeof t.texte === 'string' && typeof t.export === 'boolean')
        && v.textes.reduce((/** @type {number} */ n, /** @type {any} */ t) => n + t.texte.length, 0) <= MAX_TEXTE;
      return ok ? v : null;
    }
    return null;
  }
  if (genre === 'fouille') {
    const ok = exactement(v, ['v', 'le', 'au', 'mails', 'avecMontant', 'complet'], ['causes', 'aLire', 'completSiLues']) && version(v.v)
      && chaine(v.le, 40) && Number.isFinite(Date.parse(v.le)) && /^\d{4}-\d\d-\d\d$/.test(String(v.au)) && entier(v.mails) && entier(v.avecMontant) && typeof v.complet === 'boolean'
      && (v.causes === undefined || (v.causes && typeof v.causes === 'object' && !Array.isArray(v.causes) && Object.keys(v.causes).length <= 30 && Object.entries(v.causes).every(([k, n]) => chaine(k, 80) && entier(n))))
      && (v.completSiLues === undefined || typeof v.completSiLues === 'boolean')
      && (v.aLire === undefined || (Array.isArray(v.aLire) && v.aLire.length <= 500 && v.aLire.every((/** @type {any} */ a) => exactement(a, ['m', 'pj', 'ext', 'ko', 'genre']) && chaine(a.m, 400) && a.m.length > 0 && chaine(a.pj, 400) && a.pj.length > 0 && /^[a-z0-9]{0,5}$/.test(String(a.ext)) && entier(a.ko) && GENRES_PJ.includes(a.genre))));
    return ok ? v : null;
  }
  return null;
}

/** textes d'une valeur (pour le contrôle des secrets) @param {string} genre @param {any} v @returns {string[]} */
const textesDe = (genre, v) => (genre !== 'lecture' ? [] : Array.isArray(v.textes) ? v.textes.map((/** @type {any} */ t) => t.texte) : typeof v.texte === 'string' ? [v.texte] : []);
/** vrai si un texte contient un secret (masquerTexte le change) */
const contientSecret = (/** @type {string} */ t) => masquerTexte(t).texte !== t;

/**
 * Op cacherobot : { mode: 'lire', genre, cles } → { ok, valeurs: (valeur|null)[] } ; { mode: 'ecrire', genre, entrees: [{ cle, valeur }] }
 * → { ok, ecrites, refusees, secrets } (comptes seulement).
 * @param {any} b @param {{ depot?: any, porte?: () => Promise<any> }} [o]
 */
export async function repondreCacheRobot(b, { depot = depotSupabase(), porte = porteEcriture } = {}) {
  const t0 = Date.now();
  if (!exactement(b, ['mode', 'genre'], ['cles', 'entrees']) || !GENRES.includes(b.genre)) return { ok: false, erreur: 'corps illisible (mode, genre)' };
  const re = CLES[b.genre];
  if (b.mode === 'lire') {
    if (!Array.isArray(b.cles) || b.cles.length > MAX_CLES || !b.cles.every((/** @type {any} */ c) => typeof c === 'string' && re.test(c))) return { ok: false, erreur: `cles : ${MAX_CLES} clés au plus, de la forme attendue` };
    const lus = await lireGroupe(depot, b.cles.map((/** @type {string} */ c) => PREFIXE + b.genre + ':' + c));
    // lot 14 : contenu d'une pièce des biens lue par le robot avant ce lot (piece-robot:<id>, même forme sha + modifie)
    const sansFiche = b.genre === 'fichier' ? b.cles.filter((/** @type {string} */ c) => !lus.get(PREFIXE + 'fichier:' + c)) : [];
    const lot14 = sansFiche.length ? await lireGroupe(depot, sansFiche.map((/** @type {string} */ c) => CLE_ROBOT + c)) : new Map();
    const valeurs = b.cles.map((/** @type {string} */ c) => {
      const v = lus.get(PREFIXE + b.genre + ':' + c) ?? (b.genre === 'fichier' ? lot14.get(CLE_ROBOT + c) ?? null : null);
      if (v === null || v === undefined) return null;
      // une valeur rangée qui ne passe plus le schéma n'est jamais rendue (relue par le robot)
      return b.genre === 'fichier' && v && typeof v === 'object' ? valeurControlee('fichier', c, { sha: v.sha, modifie: v.modifie }) : valeurControlee(b.genre, c, v);
    });
    return { ok: true, valeurs, ms: Date.now() - t0 };
  }
  if (b.mode === 'ecrire') {
    if (!Array.isArray(b.entrees) || b.entrees.length > MAX_CLES) return { ok: false, erreur: `entrees : ${MAX_CLES} au plus` };
    /** @type {[string, any][]} */ const paires = [];
    let refusees = 0, secrets = 0;
    for (const e of b.entrees) {
      const ok = exactement(e, ['cle', 'valeur']) && typeof e.cle === 'string' && re.test(e.cle);
      const v = ok ? valeurControlee(b.genre, e.cle, e.valeur) : null;
      if (!v) { refusees++; continue; }
      if (textesDe(b.genre, v).some(contientSecret)) { secrets++; continue; }
      paires.push([PREFIXE + b.genre + ':' + e.cle, v]);
    }
    if (paires.length) { await porte(); await ecrireGroupe(depot, paires); }
    return { ok: true, ecrites: paires.length, refusees, secrets, ms: Date.now() - t0 };
  }
  return { ok: false, erreur: 'mode inconnu (lire, ecrire)' };
}
