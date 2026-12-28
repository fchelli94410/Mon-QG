// Lot « robot incrémental » (21/12/2026 ; skill fabrication-appli : « lu une fois = rangé en base, ne relire que le nouveau »).
// Op POST cacherobot de api/compta.js, réservée au robot « Classement » (api/_compta_acces.js) : ce que le robot a déjà lu ou
// fouillé est rangé dans qg_etat et relu au passage suivant, au lieu de retélécharger et de relire.
//   cache-robot:fichier:<id OneDrive>   { sha, modifie } : contenu d'une pièce rangée des biens à sa date de modification ;
//                                        lu d'abord ici, sinon dans piece-robot:<id> du lot 14 (même forme : sha, modifie)
//   cache-robot:pj:<sha256(message|pièce)>  { sha } : contenu d'une pièce jointe de mail (une pièce reçue ne change plus)
//   cache-robot:lecture:<sorte>:<sha>   lecture d'un contenu par le robot, avec sa version de lecture v (code et réglages OCR) :
//                                        pdf { v, texte, relues, nonLues, vt?, vierges?, sansOrientation? } ; export { v, texte|null, vt? } ; pj { v, textes, complet, causes, vt? }
//   cache-robot:fouille:<sha256(ligne)> fouille Outlook d'une ligne, avec la version des requêtes v (fenêtre close avant l'écriture)
// Schéma fermé : chaque valeur est contrôlée champ par champ avant l'écriture (champ inconnu = refus).
// Lot robot-cache-2 (21/12/2026, 3e passage : « 22 refusées, 102 non rangées (secret) », relues à chaque passage) : un texte qui
// contient un secret (api/_secret.js › masquerTexte le change) ou plus long que MAX_TEXTE est rangé CHIFFRÉ : { chiffre } =
// base64(iv | tag | AES-256-GCM(gzip(JSON))), clé dérivée des secrets du serveur (modèle api/_lmnp_coffre.js), jamais en clair dans
// qg_etat ; jamais un texte masqué pris pour le vrai. Rendu au seul robot « Classement » (garde de api/compta.js) sous la forme
// { gz } (JSON compressé, sous la réponse de 4,5 Mo). Clé changée ou valeur abîmée = absente (relue) ; sans clé = non rangée.
// Une grosse valeur arrive compressée du robot : { cle, gz }. La chaîne chiffrée est contrôlée sans forme de secret (sauvegarde).
// Lot memoire-classement-1 (24/12/2026) : mode « liste » = clés lecture: et pj: avec leur date d'écriture, et la clé du fichier que le
// robot garde sur place (compta/preuves/memoire-fichier.js) ; aucune valeur. Cette clé n'ouvre rien de la base.
// Réponse de « lire » : valeurs rangées (textes et montants lus, jamais imprimés par le robot) ; de « ecrire » : comptes seulement.
import crypto from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { lireGroupe, ecrireGroupe, CLE_ROBOT } from './_compta_base.js';
import { secretLong } from './_compta_cle_journal.js';
import { ID_ONEDRIVE } from '../compta/preuves/cache-robot.js';

export const PREFIXE = 'cache-robot:';
export const GENRES = ['fichier', 'pj', 'lecture', 'fouille'];
export const MAX_CLES = 500; // par appel (lecture ou écriture)
export const MAX_TEXTE = 200000; // caractères d'une lecture rangée en clair (au-delà : rangée chiffrée et compressée)
export const MAX_TEXTE_CHIFFRE = 8e6; // caractères d'une lecture rangée chiffrée (au-delà : refusée, relue au passage suivant)
export const MAX_CHIFFRE = 2e6; // caractères base64 d'une valeur chiffrée (sous la réponse de 4,5 Mo, une clé à la fois)
const MAX_GZ = 16e6; // octets d'un envoi compressé une fois ouvert
const SHA = /^[0-9a-f]{64}$/;
const CLES = /** @type {Record<string, RegExp>} */ ({ fichier: ID_ONEDRIVE, pj: SHA, lecture: /^(pdf|export|pj):[0-9a-f]{64}$/, fouille: SHA });
const GENRES_PJ = ['fichier', 'mail'];

const entier = (/** @type {any} */ n) => Number.isInteger(n) && n >= 0 && n <= 1e9;
const chaine = (/** @type {any} */ s, max = 200) => typeof s === 'string' && s.length <= max;
const exactement = (/** @type {any} */ o, /** @type {string[]} */ obligatoires, /** @type {string[]} */ permis = []) => o && typeof o === 'object' && !Array.isArray(o)
  && obligatoires.every((k) => Object.hasOwn(o, k)) && Object.keys(o).every((k) => obligatoires.includes(k) || permis.includes(k));
const version = (/** @type {any} */ v) => chaine(v, 100) && /^[A-Za-z0-9:._-]{1,100}$/.test(v);
const causesListe = (/** @type {any} */ c, n = 1) => Array.isArray(c) && c.length <= 50 * n && c.every((x) => chaine(x, 80));

/** valeur contrôlée par genre (et par sorte pour une lecture) ; null = refusée ; large = limites d'une valeur rangée chiffrée
 * @param {string} genre @param {string} cle @param {any} v @param {boolean} [large] */
export function valeurControlee(genre, cle, v, large = false) {
  const MAX_T = large ? MAX_TEXTE_CHIFFRE : MAX_TEXTE, N = large ? 10 : 1;
  if (genre === 'fichier') return exactement(v, ['sha', 'modifie']) && SHA.test(v.sha) && chaine(v.modifie, 40) && Number.isFinite(Date.parse(v.modifie)) ? { sha: v.sha, modifie: v.modifie } : null;
  if (genre === 'pj') return exactement(v, ['sha']) && SHA.test(v.sha) ? { sha: v.sha } : null;
  if (genre === 'lecture') {
    const sorte = cle.split(':')[0];
    // lot A-3b-1 : vt = version « texte » (lecteurs sans OCR, lecture.mjs › versionTexte) ; vierges = pages blanches d'un PDF
    const vt = !Object.hasOwn(v || {}, 'vt') || version(v.vt);
    // lot robot-cache-3 : sansOrientation = pages OCR sans orientation détectée (lot A-3b-2, lecture.mjs › lirePdf) ; refusé avant ce lot (relu à chaque passage)
    // lot constat-pages-1 : numéros des pages vierges et non lues (croissants, sans double, pas plus nombreux que les compteurs)
    const numeros = (/** @type {any} */ l, /** @type {any} */ n) => Array.isArray(l) && Number.isInteger(n) && l.length <= n && l.every((/** @type {any} */ x, /** @type {number} */ i) => Number.isInteger(x) && x >= 1 && x <= 100000 && (i === 0 || x > l[i - 1]));
    if (sorte === 'pdf') return exactement(v, ['v', 'texte', 'relues', 'nonLues'], ['vt', 'vierges', 'sansOrientation', 'pagesVierges', 'pagesNonLues']) && version(v.v) && vt && chaine(v.texte, MAX_T) && entier(v.relues) && entier(v.nonLues)
      && (!Object.hasOwn(v, 'vierges') || entier(v.vierges)) && (!Object.hasOwn(v, 'sansOrientation') || entier(v.sansOrientation))
      && (!Object.hasOwn(v, 'pagesVierges') || numeros(v.pagesVierges, v.vierges ?? 0)) && (!Object.hasOwn(v, 'pagesNonLues') || numeros(v.pagesNonLues, v.nonLues)) ? v : null;
    if (sorte === 'export') return exactement(v, ['v', 'texte'], ['vt']) && version(v.v) && vt && (v.texte === null || chaine(v.texte, MAX_T)) ? v : null;
    if (sorte === 'pj') {
      const ok = exactement(v, ['v', 'textes', 'complet', 'causes'], ['vt']) && version(v.v) && vt && typeof v.complet === 'boolean' && causesListe(v.causes, N)
        && Array.isArray(v.textes) && v.textes.length <= 500 * N && v.textes.every((/** @type {any} */ t) => exactement(t, ['texte', 'export']) && typeof t.texte === 'string' && typeof t.export === 'boolean')
        && v.textes.reduce((/** @type {number} */ n, /** @type {any} */ t) => n + t.texte.length, 0) <= MAX_T;
      return ok ? v : null;
    }
    return null;
  }
  if (genre === 'fouille') {
    const ok = exactement(v, ['v', 'le', 'au', 'mails', 'avecMontant', 'complet'], ['causes', 'aLire', 'completSiLues']) && version(v.v)
      && chaine(v.le, 40) && Number.isFinite(Date.parse(v.le)) && /^\d{4}-\d\d-\d\d$/.test(String(v.au)) && entier(v.mails) && entier(v.avecMontant) && typeof v.complet === 'boolean'
      && (v.causes === undefined || (v.causes && typeof v.causes === 'object' && !Array.isArray(v.causes) && Object.keys(v.causes).length <= 30 * N && Object.entries(v.causes).every(([k, n]) => chaine(k, 80) && entier(n))))
      && (v.completSiLues === undefined || typeof v.completSiLues === 'boolean')
      && (v.aLire === undefined || (Array.isArray(v.aLire) && v.aLire.length <= 500 * N && v.aLire.every((/** @type {any} */ a) => exactement(a, ['m', 'pj', 'ext', 'ko', 'genre']) && chaine(a.m, 400) && a.m.length > 0 && chaine(a.pj, 400) && a.pj.length > 0 && /^[a-z0-9]{0,5}$/.test(String(a.ext)) && entier(a.ko) && GENRES_PJ.includes(a.genre))));
    return ok ? v : null;
  }
  return null;
}

/** textes d'une valeur (pour le contrôle des secrets) @param {string} genre @param {any} v @returns {string[]} */
const textesDe = (genre, v) => (genre !== 'lecture' ? [] : Array.isArray(v.textes) ? v.textes.map((/** @type {any} */ t) => t.texte) : typeof v.texte === 'string' ? [v.texte] : []);
/** vrai si un texte contient un secret (masquerTexte le change) */
const contientSecret = (/** @type {string} */ t) => masquerTexte(t).texte !== t;

/** clé de chiffrement (32 octets) dérivée des secrets du serveur ; null s'il n'y en a aucun (rien n'est alors rangé chiffré)
 * @param {Record<string, string|undefined>} [env] */
export function cleCache(env = process.env) {
  const a = String(env.MICROSOFT_CLIENT_SECRET || ''), b = String(env.APP_PASSWORD || '');
  if (!a && !b) return null;
  return crypto.createHash('sha256').update(`mon-qg-cache-robot-v1|${a}|${b}`).digest();
}
/** clé (64 hexadécimaux) du fichier gardé sur place : étiquette à elle, tirée d'un secret long du serveur (secretLong ; jamais du mot de
 * passe de l'appli, qui se devinerait à partir d'un fichier public) ; null sans lui @param {Record<string, string|undefined>} [env] */
export function cleFichier(env = process.env) {
  const s = secretLong(env);
  return s ? crypto.createHmac('sha256', s).update('mon-qg-memoire-classement-v1').digest('hex') : null;
}
/** base64(iv | tag | AES-256-GCM(gzip(JSON))) ; nouvel iv tant que la chaîne a une forme de secret (sauvegarde) ; null sinon
 * @param {any} v @param {Buffer} cle */
export function chiffrer(v, cle) {
  const z = gzipSync(Buffer.from(JSON.stringify(v), 'utf8'));
  for (let essai = 0; essai < 8; essai++) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cle, iv);
    const data = Buffer.concat([c.update(z), c.final()]);
    const s = Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
    if (!contientSecret(s)) return s;
  }
  return null;
}
/** valeur déchiffrée ; null si la clé a changé, la chaîne est abîmée ou illisible @param {any} s @param {Buffer|null} cle */
export function dechiffrer(s, cle) {
  if (!cle || typeof s !== 'string' || s.length < 40) return null;
  try {
    const b = Buffer.from(s, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', cle, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]), { maxOutputLength: MAX_GZ }).toString('utf8'));
  } catch { return null; }
}
/** envoi compressé du robot ({ cle, gz }) ouvert ; undefined si illisible ou trop gros @param {any} gz */
const ouvrir = (gz) => { try { return typeof gz === 'string' ? JSON.parse(gunzipSync(Buffer.from(gz, 'base64'), { maxOutputLength: MAX_GZ }).toString('utf8')) : undefined; } catch { return undefined; } };
const compter = (/** @type {Record<string, number>} */ o, /** @type {string} */ k) => { o[k] = (o[k] || 0) + 1; };

/**
 * Op cacherobot : { mode: 'lire', genre, cles } → { ok, valeurs: (valeur|{ gz }|null)[] } ; { mode: 'ecrire', genre, entrees: [{ cle,
 * valeur } | { cle, gz }] } → { ok, ecrites, chiffrees, refusees, secrets, motifs } (comptes seulement, motifs en mots fixes) ;
 * { mode: 'liste' } → { ok, cle, lignes: { lecture: [clé, date][], pj: [clé, date][] } }.
 * @param {any} b @param {{ depot?: any, porte?: () => Promise<any>, cle?: Buffer|null, fichier?: string|null }} [o]
 */
export async function repondreCacheRobot(b, { depot = depotSupabase(), porte = porteEcriture, cle = cleCache(), fichier = cleFichier() } = {}) {
  const t0 = Date.now();
  if (exactement(b, ['mode']) && b.mode === 'liste') {
    if (!fichier) return { ok: false, erreur: 'pas de clé pour la mémoire sur place' };
    const [lecture, pj] = await Promise.all(['lecture', 'pj'].map(async (g) => (await depot.etatDates(`${PREFIXE}${g}:`)).map((/** @type {any} */ l) => [String(l.cle).slice(PREFIXE.length + g.length + 1), Date.parse(l.maj)])));
    return { ok: true, cle: fichier, lignes: { lecture, pj }, ms: Date.now() - t0 };
  }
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
      // valeur rangée chiffrée : déchiffrée, contrôlée, rendue compressée ({ gz }) ; illisible = absente (relue par le robot)
      if (exactement(v, ['chiffre'])) {
        const x = dechiffrer(v.chiffre, cle), ok = x !== null && valeurControlee(b.genre, c, x, true);
        return ok ? { gz: gzipSync(Buffer.from(JSON.stringify(x), 'utf8')).toString('base64') } : null;
      }
      // une valeur rangée qui ne passe plus le schéma n'est jamais rendue (relue par le robot)
      return b.genre === 'fichier' && v && typeof v === 'object' ? valeurControlee('fichier', c, { sha: v.sha, modifie: v.modifie }) : valeurControlee(b.genre, c, v);
    });
    return { ok: true, valeurs, ms: Date.now() - t0 };
  }
  if (b.mode === 'ecrire') {
    if (!Array.isArray(b.entrees) || b.entrees.length > MAX_CLES) return { ok: false, erreur: `entrees : ${MAX_CLES} au plus` };
    /** @type {[string, any][]} */ const paires = [];
    let refusees = 0, secrets = 0, chiffrees = 0;
    /** @type {Record<string, number>} */ const motifs = {};
    const refus = (/** @type {string} */ m) => { refusees++; compter(motifs, m); };
    for (const e of b.entrees) {
      const forme = (exactement(e, ['cle', 'valeur']) || exactement(e, ['cle', 'gz'])) && typeof e.cle === 'string' && re.test(e.cle);
      const brute = !forme ? undefined : Object.hasOwn(e, 'gz') ? ouvrir(e.gz) : e.valeur;
      if (brute === undefined) { refus(forme ? 'envoi compressé illisible' : 'schéma'); continue; }
      const v = valeurControlee(b.genre, e.cle, brute);
      const secret = !!v && textesDe(b.genre, v).some(contientSecret);
      if (v && !secret) { paires.push([PREFIXE + b.genre + ':' + e.cle, v]); continue; }
      // secret ou trop long : rangé chiffré (jamais en clair), si le serveur a sa clé
      const large = v || valeurControlee(b.genre, e.cle, brute, true);
      if (!large) { refus('schéma'); continue; }
      if (secret || textesDe(b.genre, large).some(contientSecret)) secrets++;
      if (!cle) { compter(motifs, secret ? 'secret sans clé du serveur' : 'trop long sans clé du serveur'); if (!secret) refusees++; continue; }
      const s = chiffrer(large, cle);
      if (!s || s.length > MAX_CHIFFRE) { refus('trop long même compressé'); continue; }
      paires.push([PREFIXE + b.genre + ':' + e.cle, { chiffre: s }]); chiffrees++;
    }
    if (paires.length) { await porte(); await ecrireGroupe(depot, paires); }
    return { ok: true, ecrites: paires.length, chiffrees, refusees, secrets, motifs, ms: Date.now() - t0 };
  }
  return { ok: false, erreur: 'mode inconnu (lire, ecrire)' };
}
