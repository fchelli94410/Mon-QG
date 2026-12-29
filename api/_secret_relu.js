// Lot secrets-justes-1 (29/12/2026) : ce qui ne compte PAS dans l'alerte « secret trouvé » de la sauvegarde de nuit. Le masquage
// (api/_secret.js) ne lit pas ce fichier : tout reste masqué. Trois cas, fermés :
//  1. une LIGNE de texte relue, exacte au signe près, d'au moins LONGUEUR_MIN signes, dont l'empreinte est dans la liste ; la ligne
//     seule doit donner le même passage (un mot-clé sur la ligne d'avant compte toujours) ; jamais un jeton ni une clé ;
//  2. un fichier compressé (gzip) écrit en un seul bloc base64, qui se décompresse en entier : un mot-clé y tombe par hasard ;
//  3. le repère de suivi des dossiers de Microsoft (adresse exacte, chemin fini par /delta).
// La liste est en base (qg_etat, fermée au public), sous une clé qui porte l'empreinte de son texte, avec un aléa ; le dépôt ne porte
// que cette empreinte (config/secrets-relus.json). Liste absente, changée ou illisible = vide : tout est compté.
// Ajouter une ligne : la relire (dans le doute, ne pas l'ajouter), preparerListe() sur TOUTE la liste, ranger { texte } en base sous
// « cle » par ajout, puis l'empreinte dans config/. La base entière est relue la nuit suivante (~30 Mo) : envoi d'un samedi soir.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { passagesProbables, secretsProbables } from './_secret.js';

/** @typedef {{ alea: string, lignes: Set<string> }} Relus */
export const LONGUEUR_MIN = 40;
const PREFIXE = 'zz:textes-relus', RE_SHA = /^[0-9a-f]{64}$/, CLAIR_MAX = 60_000_000, ADRESSE_MAX = 4000; // 18 millions d'octets en clair le 29/12/2026
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const marque = (/** @type {string} */ alea, /** @type {string} */ empreinteLigne) => sha(`${alea}\n${empreinteLigne}`);
/** @returns {Relus} */
export const aucune = () => ({ alea: '', lignes: new Set() });

/** Empreinte de la liste en vigueur ; fichier absent ou abîmé = null (aucune ligne relue). @param {URL} [f] @returns {string | null} */
export function reglageRelus(f = new URL('../config/secrets-relus.json', import.meta.url)) {
  try { const e = JSON.parse(readFileSync(f, 'utf8')).empreinte; return RE_SHA.test(e) ? e : null; } catch { return null; }
}
/** Liste rendue par la base, ou null si ce n'est pas exactement celle du dépôt. @param {any} texte @param {string} empreinte @returns {Relus | null} */
export function listeDe(texte, empreinte) {
  if (typeof texte !== 'string' || sha(texte) !== empreinte) return null;
  try {
    const j = JSON.parse(texte);
    return typeof j.alea === 'string' && Array.isArray(j.lignes) && j.lignes.every((/** @type {any} */ x) => RE_SHA.test(x)) ? { alea: j.alea, lignes: new Set(j.lignes) } : null;
  } catch { return null; }
}
/** Liste lue par le relais ; jamais d'erreur levée : au moindre doute, vide et dite. @param {(q: Record<string, string>) => Promise<any>} dem
 * @param {{ empreinte?: string | null, dire?: (t: string) => void }} [o] @returns {Promise<Relus>} */
export async function lireRelus(dem, { empreinte = reglageRelus(), dire = (t) => console.error(t) } = {}) {
  if (!empreinte || !RE_SHA.test(empreinte)) return aucune();
  const r = await Promise.resolve().then(() => dem({ quoi: 'page', table: 'qg_etat', apres: PREFIXE })).catch(() => null);
  const l = Array.isArray(r?.lignes) ? r.lignes.find((/** @type {any} */ x) => x?.cle === `${PREFIXE}:${empreinte}`) : null;
  const liste = l ? listeDe(l.valeur?.texte, empreinte) : null;
  if (!liste) dire('::warning::liste des textes relus illisible : tout est compté');
  return liste || aucune();
}
/** Texte à ranger en base. @param {{ sha: string, longueur: number }[]} lignes empreinte (sha256) et longueur de chaque ligne relue
 * @param {() => string} [tirer] aléa (essais) */
export function preparerListe(lignes, tirer = () => randomBytes(32).toString('hex')) {
  for (const l of lignes) {
    if (!RE_SHA.test(l.sha)) throw new Error('empreinte de ligne mal formée');
    if (!(l.longueur >= LONGUEUR_MIN)) throw new Error(`ligne trop courte (moins de ${LONGUEUR_MIN} signes)`);
  }
  for (let i = 0; i < 50; i++) { // une empreinte ressemble rarement à un numéro de carte : autre aléa
    const alea = tirer(), texte = JSON.stringify({ alea, lignes: [...new Set(lignes.map((l) => marque(alea, l.sha)))].sort() }), empreinte = sha(texte), cle = `${PREFIXE}:${empreinte}`;
    if (!secretsProbables(texte).length && !secretsProbables(cle).length) return { texte, empreinte, cle };
  }
  throw new Error('aléas refusés de suite');
}

/** Fichier gzip en base64, écrit d'un seul bloc, décompressé jusqu'au dernier octet. @param {string} s */
function blocCompresse(s) {
  if (s.length < 1000 || !s.startsWith('H4sI') || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return false;
  const b = Buffer.from(s, 'base64');
  try { const r = /** @type {any} */ (gunzipSync(b, /** @type {any} */ ({ info: true, maxOutputLength: CLAIR_MAX }))); return r.engine.bytesWritten === b.length; } catch { return false; }
}
/** Le passage est-il le « token » d'une adresse de suivi des dossiers ? Adresse cherchée à ADRESSE_MAX signes au plus autour du
 * passage : une page de plusieurs millions de signes ne coûte rien de plus. @param {string} s @param {{ debut: number, fin: number }} p */
function repereDossiers(s, p) {
  if (!/[?&]token=$/.test(s.slice(Math.max(0, p.debut - 7), p.debut))) return false;
  const avant = /[^\s"'<>]*$/.exec(s.slice(Math.max(0, p.debut - 200), p.debut)), apres = /^[^\s"'<>]*/.exec(s.slice(p.fin, p.fin + ADRESSE_MAX));
  if (String(avant).length === 200) return false; // début de l'adresse pas vu : comptée
  const u = String(avant) + s.slice(p.debut, p.fin) + String(apres);
  if (!u.startsWith('https://graph.microsoft.com/') || /[\\#]/.test(u)) return false; // ce début fixe l'hôte : ni compte, ni port
  try {
    const a = new URL(u), t = a.searchParams.getAll('token');
    return a.pathname.endsWith('/delta') && t.length === 1 && t[0].length >= LONGUEUR_MIN;
  } catch { return false; }
}
/** Motifs d'un texte pour l'alerte : `comptes`, et `relus` (seulement dans des lignes relues). Une erreur ici ne casse jamais la
 * sauvegarde : tout est compté. @param {string} s @param {Relus} relus @returns {{ comptes: string[], relus: string[] }} */
export function motifsCase(s, relus) {
  const passages = passagesProbables(s), comptes = new Set(), vus = new Set();
  if (!passages.length) return { comptes: [], relus: [] };
  try {
    const bloc = passages.some((p) => !p.forme) && blocCompresse(s), lignes = new Map();
    for (const p of passages) {
      if (p.forme ? p.motif === 'paramètre d’adresse sensible' && repereDossiers(s, p) : bloc) continue;
      (!p.forme && ligneRelue(s, p, relus, lignes) ? vus : comptes).add(p.motif);
    }
    return { comptes: [...comptes], relus: [...vus] };
  } catch { return { comptes: [...new Set(passages.map((p) => p.motif))], relus: [] }; }
}
/** @param {string} s @param {{ debut: number, fin: number }} p @param {Relus} liste
 * @param {Map<number, { debut: number, fin: number }[]>} lignes passages de chaque ligne déjà jugée (vide : pas relue) */
function ligneRelue(s, p, liste, lignes) {
  if (!liste.lignes.size) return false;
  const debut = s.lastIndexOf('\n', p.debut - 1) + 1;
  let l = lignes.get(debut);
  if (!l) {
    const n = s.indexOf('\n', p.debut), t = s.slice(debut, n < 0 ? s.length : n);
    l = t.length >= LONGUEUR_MIN && liste.lignes.has(marque(liste.alea, sha(t))) ? passagesProbables(t) : [];
    lignes.set(debut, l);
  }
  return l.some((x) => x.debut === p.debut - debut && x.fin === p.fin - debut);
}
