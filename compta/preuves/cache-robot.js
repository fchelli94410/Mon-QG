// Lot « robot incrémental » (21/12/2026) : mémoire du robot « Classement » rangée en base (op cacherobot de api/compta.js,
// api/_compta_cache_robot.js). Lu une fois = rangé ; au passage suivant, seul ce qui manque, ou dont la version a changé, est
// retéléchargé et relu. Sans IA, sans réseau propre : l'appel à l'appli est donné par l'appelant (tests : mémoire).
//   fichier  id OneDrive → { sha, modifie }       (même date de modification = même contenu, rien à télécharger)
//   pj       sha256(message|pièce) → { sha }       (pièce jointe reçue : ne change plus)
//   lecture  <sorte>:<sha> → lecture du contenu   (version de lecture v : code des lecteurs + outils + réglages OCR)
//   fouille  sha256(ligne) → résultat du serveur   (version des requêtes v ; rangée seulement fenêtre de dates close et sans cause passagère)
// surPlace (lot memoire-classement-1, memoire-fichier.js) : lecture et pj déjà reçues de la base à un passage d'avant, à la même date : pas redemandées.
// sansCache : rien n'est lu en base (passage complet de contrôle) ; ce qui est lu est quand même rangé.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

/** id d'un fichier OneDrive accepté comme clé (api/_compta_cache_robot.js le reprend) */
export const ID_ONEDRIVE = /^[A-Za-z0-9!._-]{1,200}$/;
export const sha256 = (/** @type {string|Buffer} */ x) => crypto.createHash('sha256').update(x).digest('hex');
// LOT_LIRE_TEXTES : 20 lectures × 200 000 caractères au plus ≈ 4 Mo, sous la réponse de 4,5 Mo de Vercel
const LOT_LIRE = 400, LOT_LIRE_TEXTES = 20, LOT_ECRIRE = 150, ECRIRE_OCTETS = 3e6; // corps d'un appel sous les 4,5 Mo de Vercel
// lot robot-cache-2 : une valeur de plus de 500 000 octets part compressée ({ cle, gz }) ; une valeur rangée chiffrée revient { gz }
const GZ_OCTETS = 5e5;
/** valeur rendue par le serveur : { gz } = JSON compressé (valeur rangée chiffrée, ouverte par le serveur) ; null si illisible */
const deballer = (/** @type {any} */ v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== 1 || typeof v.gz !== 'string') return v ?? null;
  try { return JSON.parse(gunzipSync(Buffer.from(v.gz, 'base64')).toString('utf8')); } catch { return null; }
};

/**
 * Version (16 hexadécimaux) d'un ensemble de sources : fichiers du dépôt (contenu entier) et textes libres (réglages, outils).
 * Un octet changé dans un lecteur = nouvelle version = tout relu une fois.
 * @param {{ fichiers?: (string|URL)[], textes?: string[] }} s
 */
export function versionDe({ fichiers = [], textes = [] }) {
  const h = crypto.createHash('sha256');
  for (const f of fichiers) h.update(readFileSync(f)).update('\0');
  for (const t of textes) h.update(String(t)).update('\0');
  return h.digest('hex').slice(0, 16);
}

/**
 * Déclarations nommées d'un fichier source (fonction de haut niveau jusqu'à sa « } » de fin en colonne 0, ou constante d'une ligne),
 * pour qu'une version ne dépende que du code qui lit, pas du reste du fichier. Un nom introuvable rend le fichier ENTIER (jamais
 * une version qui oublie du code).
 * @param {string} source @param {string[]} noms
 */
export function extraits(source, noms) {
  const parts = [];
  for (const n of noms) {
    const f = new RegExp(`^(?:export )?(?:async )?function ${n}\\b[\\s\\S]*?^\\}`, 'm').exec(source);
    const c = new RegExp(`^(?:export )?const ${n}\\b.*$`, 'm').exec(source);
    const x = f || c;
    if (!x) return source;
    parts.push(x[0]);
  }
  return parts.join('\n');
}

/** clé d'une fouille : la ligne entière (id, date, montant, libellé) @param {{ id: string, date: string, montant: number, libelle: string }} l */
export const cleFouille = (l) => sha256(JSON.stringify([String(l.id), l.date, l.montant, l.libelle]));
/** relecture 2 (MOYEN) : clé d'une lecture ; pour une pièce jointe, le lecteur dépend de l'extension : elle entre dans la clé
 * @param {string} sorte @param {string} sha @param {string} [ext] */
export const cleLecture = (sorte, sha, ext = '') => (sorte === 'pj' ? `pj:${sha256(`${String(ext).toLowerCase()}|${sha}`)}` : `${sorte}:${sha}`);
/** clé d'une pièce jointe @param {{ m: string, pj: string }} a */
export const clePJ = (a) => sha256(`${a.m}|${a.pj}`);

// causes d'une fouille non finie qui ne changent pas d'un passage à l'autre (mots fixes de api/_compta_mails.js) ; toute autre
// (temps, erreur Outlook, délai, pièces jointes injoignables) est passagère : la fouille n'est pas rangée, elle sera refaite
// relecture 2 (GRAVE) : « recherche coupée » sort aussi d'une coupure par le temps côté serveur (api/_compta_mails.js) : passagère
// lot robot-cache-2 : le serveur qui répond « coupes: 'taille' » ne dit plus « recherche coupée » que pour trop de réponses (200,
// ou recherche sans date qui n'atteint pas la fenêtre) ; une coupure par le temps y rend l'état de la fouille, repris par le robot.
// « recherche coupée » est alors stable (fenêtre close) ; d'un serveur plus ancien, elle reste passagère.
const CAUSES_STABLES = new Set(['mail joint ou lien en ligne']);
/** causes qui empêchent de ranger une fouille (mots fixes) ; [] = rangeable
 * @param {any} x résultat du serveur @param {string} au dernier jour de la fenêtre @param {string} aujourdhui jour de la fouille (Paris)
 * @param {{ coupeeStable?: boolean }} [o] */
export function causesNonRangement(x, au, aujourdhui, { coupeeStable = false } = {}) {
  if (!x || typeof x !== 'object') return ['réponse illisible'];
  const out = aujourdhui > au ? [] : ['fenêtre ouverte'];
  for (const c of Object.keys(x.causes || {})) if (!CAUSES_STABLES.has(c) && !(coupeeStable && c === 'recherche coupée')) out.push(c);
  return out;
}
/**
 * Une fouille se range-t-elle ? Fenêtre de dates close le jour de la fouille (aucun mail ne peut plus y arriver) et aucune cause passagère.
 * @param {any} x @param {string} au @param {string} aujourdhui @param {{ coupeeStable?: boolean }} [o]
 */
export function fouilleRangeable(x, au, aujourdhui, o = {}) {
  return causesNonRangement(x, au, aujourdhui, o).length === 0;
}

/**
 * reemploi (lot A-3b-1) : une lecture rangée d'une autre version est rendue si reemploi(lecture) est vrai (lecture.mjs › reemploiLecture :
 * lecture complète sans OCR, que le changement de l'OCR ne change pas) ; sans reemploi, seule la même version est rendue.
 * @param {{ appel: (q: string, corps?: any) => Promise<any>, sansCache?: boolean, reemploi?: (x: any) => boolean, surPlace?: Awaited<ReturnType<typeof import('./memoire-fichier.js').memoireSurPlace>> }} o
 */
export function creerCache({ appel, sansCache = false, reemploi = () => false, surPlace = null }) {
  /** @type {Record<string, Map<string, any>>} */ const memo = { fichier: new Map(), pj: new Map(), lecture: new Map(), fouille: new Map() };
  /** @type {Record<string, [string, any][]>} */ const attente = { fichier: [], pj: [], lecture: [], fouille: [] };
  const compte = { lus: 0, trouves: 0, ecrits: 0, chiffrees: 0, refuses: 0, secrets: 0, erreurs: 0, motifs: /** @type {Record<string, number>} */ ({}) };
  return {
    compte,
    /** lit en base, par lots, les clés pas encore connues @param {string} genre @param {string[]} cles */
    async precharger(genre, cles) {
      let manquent = [...new Set(cles)].filter((c) => !memo[genre].has(c));
      if (sansCache) { for (const c of manquent) memo[genre].set(c, null); return; }
      if (surPlace) manquent = manquent.filter((c) => { const v = surPlace.prendre(genre, c); if (v !== null) memo[genre].set(c, v); return v === null; });
      // mesure du 21/12 : 400 lectures (textes jusqu'à 200 000 caractères) dépassent la réponse permise par l'hébergeur ; un lot en
      // erreur est redécoupé en deux jusqu'à une clé (seule une clé seule en erreur reste absente, relue au passage)
      const lireLot = async (/** @type {string[]} */ lot) => {
        const r = await appel('op=cacherobot', { mode: 'lire', genre, cles: lot }).catch(() => null);
        if (!r || !r.ok || !Array.isArray(r.valeurs) || r.valeurs.length !== lot.length) {
          if (lot.length > 1) { const m = Math.ceil(lot.length / 2); await lireLot(lot.slice(0, m)); await lireLot(lot.slice(m)); return; }
          compte.erreurs++; memo[genre].set(lot[0], null); return;
        }
        lot.forEach((c, k) => { const v = deballer(r.valeurs[k]); memo[genre].set(c, v); compte.lus++; if (v) { compte.trouves++; surPlace?.recevoir(genre, c, v); } });
      };
      const taille = genre === 'lecture' ? LOT_LIRE_TEXTES : LOT_LIRE;
      for (let i = 0; i < manquent.length; i += taille) await lireLot(manquent.slice(i, i + taille));
    },
    /** valeur rangée (ou notée pendant ce passage) ; null si absente @param {string} genre @param {string} cle */
    obtenir(genre, cle) { return memo[genre].get(cle) ?? null; },
    /** lecture rangée de la bonne version ; null sinon @param {string} cle @param {string} v */
    lecture(cle, v) { const x = memo.lecture.get(cle); return x && (x.v === v || reemploi(x)) ? x : null; },
    /** note une valeur à ranger (écrite au prochain vider) @param {string} genre @param {string} cle @param {any} valeur */
    noter(genre, cle, valeur) { memo[genre].set(cle, valeur); attente[genre].push([cle, valeur]); },
    /** écrit en base tout ce qui a été noté (lots sous 3 Mo) ; une erreur n'arrête rien : la valeur sera relue au passage suivant */
    async vider() {
      for (const genre of Object.keys(attente)) {
        const tout = attente[genre].splice(0);
        /** @type {[string, any][][]} */ const lots = [[]];
        let taille = 0;
        for (const p of tout) {
          const n = Buffer.byteLength(JSON.stringify(p));
          if ((taille + n > ECRIRE_OCTETS || lots[lots.length - 1].length >= LOT_ECRIRE) && lots[lots.length - 1].length) { lots.push([]); taille = 0; }
          lots[lots.length - 1].push(p); taille += n;
        }
        // un lot en erreur est redécoupé en deux jusqu'à une entrée (même mesure que precharger)
        const ecrireLot = async (/** @type {[string, any][]} */ lot) => {
          const entrees = lot.map(([cle, valeur]) => { const j = JSON.stringify(valeur); return Buffer.byteLength(j) > GZ_OCTETS ? { cle, gz: gzipSync(Buffer.from(j, 'utf8')).toString('base64') } : { cle, valeur }; });
          const r = await appel('op=cacherobot', { mode: 'ecrire', genre, entrees }).catch(() => null);
          if (!r || !r.ok) {
            if (lot.length > 1) { const m = Math.ceil(lot.length / 2); await ecrireLot(lot.slice(0, m)); await ecrireLot(lot.slice(m)); return; }
            compte.erreurs++; return;
          }
          compte.ecrits += Number(r.ecrites) || 0; compte.chiffrees += Number(r.chiffrees) || 0; compte.refuses += Number(r.refusees) || 0; compte.secrets += Number(r.secrets) || 0;
          for (const [m, n] of Object.entries(r.motifs && typeof r.motifs === 'object' ? r.motifs : {})) compte.motifs[String(m).slice(0, 60)] = (compte.motifs[String(m).slice(0, 60)] || 0) + (Number(n) || 0);
        };
        for (const lot of lots.filter((l) => l.length)) await ecrireLot(lot);
      }
    }
  };
}
