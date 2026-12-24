// Lot memoire-classement-1 (24/12/2026) : mémoire du robot « Classement » gardée sur place d'un passage à l'autre, pour ne plus redemander
// à la base des milliers de textes déjà lus (skill fabrication-appli : « ne relire que le nouveau »). La base reste juge de chaque ligne :
//   1. op=cacherobot, mode « liste » : clés lecture: et pj: de la base avec leur date d'écriture, et la clé qui ouvre le fichier
//   2. une valeur du fichier ne sert que si la base a encore cette clé, à la même date ; sinon elle est demandée à la base
//   3. le fichier ne garde que des valeurs reçues de la base, jamais une valeur seulement notée par le robot
// Fichier chiffré (AES-256-GCM) dans le cache de GitHub Actions : le cache d'un dépôt public est lisible par une demande de fusion venue
// d'ailleurs. La clé n'est jamais écrite (journal, variable, sortie d'étape, erreur). Au moindre doute : pas de fichier, passage comme avant.
// Seule voie qui échappe à la liste : une valeur changée à la main en SQL sans sa date. Règle : supprimer la ligne, ou mettre maj = now() ;
// sinon elle est vue au plus tard sept jours après, quand le fichier est jeté.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const GENRES = ['lecture', 'pj'], AGE_MAX = 7 * 86_400_000;
const CODE = ['memoire-fichier.js', 'cache-robot.js', '../../api/_compta_cache_robot.js'];

/** @typedef {{ maj: number, json: string }} Gardee @typedef {{ empreinte: string, depuis: number, lignes: Map<string, Gardee> }} Fichier */

/** le code de cette mémoire, côté robot et côté appli : un octet changé = fichier jeté */
export const empreinteCode = () => { const h = createHash('sha256'); for (const f of CODE) h.update(readFileSync(new URL(f, import.meta.url))).update('\0'); return h.digest('hex'); };

/** @param {Fichier} f @param {string} cle 64 signes hexadécimaux */
export function chiffrerFichier(f, cle) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(cle, 'hex'), iv);
  const texte = [JSON.stringify({ v: 1, empreinte: f.empreinte, depuis: f.depuis, n: f.lignes.size }), ...[...f.lignes].map(([k, x]) => JSON.stringify([k, x.maj, x.json]))].join('\n');
  const corps = Buffer.concat([c.update(gzipSync(texte)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corps]);
}
/** Lève si le fichier est abîmé, coupé, fabriqué ou d'une autre clé. @param {Buffer} b @param {string} cle @returns {Fichier} */
export function ouvrirFichier(b, cle) {
  const d = createDecipheriv('aes-256-gcm', Buffer.from(cle, 'hex'), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  const [tete, ...l] = gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])).toString('utf8').split('\n');
  const t = JSON.parse(tete), lignes = new Map(l.map((x) => { const [k, maj, json] = JSON.parse(x); return [k, { maj, json }]; }));
  if (t.v !== 1 || lignes.size !== t.n || !Number.isFinite(t.depuis)) throw new Error('fichier incomplet');
  return { empreinte: t.empreinte, depuis: t.depuis, lignes };
}

/** Liste rendue par l'appli : genre:clé → date ; null si une seule ligne est illisible. @param {any} r */
function datesDe(r) {
  if (!r || r.ok !== true || !/^[0-9a-f]{64}$/.test(String(r.cle)) || !r.lignes) return null;
  /** @type {Map<string, number>} */ const dates = new Map();
  for (const g of GENRES) {
    if (!Array.isArray(r.lignes[g])) return null;
    for (const x of r.lignes[g]) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !Number.isFinite(x[1])) return null;
      dates.set(`${g}:${x[0]}`, x[1]);
    }
  }
  return dates;
}

/**
 * Mémoire sur place de ce passage ; null = passage comme avant (tout vient de la base).
 * @param {{ appel: (q: string, corps?: any) => Promise<any>, chemin?: string, maintenant?: number, empreinte?: string, dire?: (t: string) => void }} o
 */
export async function memoireSurPlace({ appel, chemin, maintenant = Date.now(), empreinte = empreinteCode(), dire = console.log }) {
  if (!chemin) return null;
  const r = await appel('op=cacherobot', { mode: 'liste' }).catch(() => null), dates = datesDe(r);
  if (!dates) { dire('mémoire sur place : liste indisponible, tout vient de la base'); return null; }
  let raison = 'aucun fichier gardé';
  /** @type {Fichier|null} */ let f = null;
  if (existsSync(chemin)) {
    try { f = ouvrirFichier(readFileSync(chemin), r.cle); } catch { raison = 'fichier illisible'; }
    if (f && f.empreinte !== empreinte) { f = null; raison = 'code changé'; } else if (f && !(f.depuis <= maintenant && maintenant - f.depuis < AGE_MAX)) { f = null; raison = 'fichier de plus de sept jours'; }
  }
  dire(`mémoire sur place : ${f ? `${f.lignes.size} valeurs gardées` : `${raison}, tout vient de la base`}`);
  const gardees = f ? f.lignes : new Map(), depuis = f ? f.depuis : maintenant;
  /** @type {Map<string, Gardee>} */ const nouvelles = new Map();
  let reprises = 0;
  return {
    /** valeur gardée que la base a toujours, à la même date ; null sinon @param {string} genre @param {string} cle */
    prendre(genre, cle) {
      const k = `${genre}:${cle}`, x = gardees.get(k);
      if (!x || dates.get(k) !== x.maj) return null;
      reprises++;
      return JSON.parse(x.json);
    },
    /** valeur reçue de la base, gardée à la date de la liste (écrite après la liste : redemandée au passage suivant) @param {string} genre @param {string} cle @param {any} valeur */
    recevoir(genre, cle, valeur) {
      const k = `${genre}:${cle}`, maj = dates.get(k);
      if (maj !== undefined && valeur !== null && valeur !== undefined) nouvelles.set(k, { maj, json: JSON.stringify(valeur) });
    },
    /** écrit le fichier si quelque chose a changé ; vrai si écrit */
    enregistrer() {
      const lignes = new Map([...gardees].filter(([k, x]) => dates.get(k) === x.maj)), sorties = gardees.size - lignes.size;
      for (const [k, x] of nouvelles) lignes.set(k, x);
      const ecrire = nouvelles.size > 0 || sorties > 0;
      if (ecrire) { mkdirSync(dirname(chemin), { recursive: true }); writeFileSync(chemin, chiffrerFichier({ empreinte, depuis, lignes }, r.cle)); }
      dire(`mémoire sur place : ${reprises} valeurs reprises sans les redemander, ${nouvelles.size} nouvelles venues de la base, ${sorties} périmées sorties ; fichier ${ecrire ? 'écrit' : 'inchangé'}`);
      return ecrire;
    }
  };
}
