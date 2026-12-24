// Lot memoire-journal-1 (24/12/2026) : ce que le robot « Journal de banque » a déjà lu, gardé sur place d'un passage à l'autre, pour ne plus
// reprendre sur OneDrive ni relire par OCR un fichier qui n'a pas changé (skill fabrication-appli : « ne relire que le nouveau »).
//   1. la liste de l'appli (op=releves, op=documents) donne pour chaque fichier son chemin réel, sa taille et l'empreinte quickXorHash de OneDrive
//   2. une valeur gardée ne sert que si identifiant, chemin, taille et quickXorHash sont tous égaux ; sinon le fichier est pris et lu
//   3. une valeur n'est gardée que si taille et quickXorHash, recalculés sur les octets reçus, sont ceux de la liste
//   4. le texte gardé repasse à chaque passage par le lecteur, le juge et la comparaison à la base : aucun verdict n'est gardé
// Fichier chiffré (memoire-fichier.js) dans le cache de GitHub Actions, lisible par une demande de fusion venue d'ailleurs. Jeté au bout de
// sept jours, ou si le code de lecture ou les outils changent. Journal public : nombres et phrases fixes seulement. Au moindre doute : pas
// de mémoire, passage comme avant.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { quickXorHash } from './fichier-direct.js';
import { chiffrerFichier, ouvrirFichier } from './memoire-fichier.js';

const AGE_MAX = 7 * 86_400_000;
const CODE = ['memoire-journal.js', 'memoire-fichier.js', 'fichier-direct.js', 'ocr-colonnes.js', 'charger.mjs'];
const PAQUETS = ['poppler-utils', 'libpoppler[0-9]*', 'tesseract-ocr', 'tesseract-ocr-fra', 'libtesseract[0-9]*'];

/** @typedef {{ id: string, nom: string, fichier?: string, taille?: number, quickXor?: string }} Suivi fichier annoncé par la liste
 *  @typedef {{ empreinte: string, texte?: string, origine?: 'texte'|'ocr' }} Lu */

/** versions des outils qui lisent (paquets du robot) ; lève si l'un manque */
const versionsOutils = () => execFileSync('dpkg-query', ['-W', '-f=${Package} ${Version}\n', ...PAQUETS], { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
/** code et outils qui lisent : un octet changé = mémoire jetée @param {string} [versions] */
export function empreinteLecture(versions = versionsOutils()) {
  const h = createHash('sha256');
  for (const f of CODE) h.update(readFileSync(new URL(f, import.meta.url))).update('\0');
  return h.update(versions).digest('hex');
}

/** ce qui doit être égal pour resservir une lecture ; null si la liste n'annonce pas tout @param {Suivi} f */
export const cleSuivi = (f) => (f && f.id && f.fichier && Number.isInteger(f.taille) && f.quickXor ? JSON.stringify([f.id, f.fichier, f.taille, f.quickXor]) : null);

/**
 * Mémoire de ce passage ; null = passage comme avant (tout est pris et lu).
 * @param {{ appel: (q: string) => Promise<any>, chemin?: string, maintenant?: number, empreinte?: () => string, dire?: (t: string) => void }} o
 */
export async function memoireJournal({ appel, chemin, maintenant = Date.now(), empreinte = empreinteLecture, dire = console.log }) {
  if (!chemin) return null;
  const r = await appel('op=clejournal').catch(() => null), cle = r && r.ok === true && /^[0-9a-f]{64}$/.test(String(r.cle)) ? String(r.cle) : null;
  if (!cle) { dire('mémoire sur place : clé indisponible, tout est relu'); return null; }
  let code = '';
  try { code = empreinte(); } catch { dire('mémoire sur place : versions des outils illisibles, tout est relu'); return null; }
  let raison = 'aucun fichier gardé';
  /** @type {ReturnType<typeof ouvrirFichier> | null} */ let f = null;
  if (existsSync(chemin)) {
    try { f = ouvrirFichier(readFileSync(chemin), cle); } catch { raison = 'fichier illisible'; }
    if (f && f.empreinte !== code) { f = null; raison = 'code ou outils changés'; } else if (f && !(f.depuis <= maintenant && maintenant - f.depuis < AGE_MAX)) { f = null; raison = 'fichier de plus de sept jours'; }
  }
  dire(`mémoire sur place : ${f ? `${f.lignes.size} lecture(s) gardée(s)` : `${raison}, tout est relu`}`);
  const lignes = f ? f.lignes : new Map(), depuis = f ? f.depuis : maintenant;
  /** @param {string | null} k @returns {Lu | null} */
  const lue = (k) => { const x = k ? lignes.get(k) : null; if (!x) return null; try { return JSON.parse(x.json); } catch { return null; } };
  /** @type {Set<string | null>} */ const reprises = new Set();
  let nouvelles = 0, nonGardables = 0;
  return {
    /** lecture gardée du même contenu ; null = fichier à prendre @param {Suivi} s @param {boolean} avecTexte faut-il son texte ? */
    prendre(s, avecTexte) {
      const k = cleSuivi(s), x = lue(k);
      if (!x || (avecTexte && !x.texte)) return null;
      reprises.add(k);
      return x;
    },
    /** garde la lecture d'un fichier reçu si ses octets sont bien ceux que la liste annonce @param {Suivi} s @param {string | undefined} fichier
     * chemin rendu avec le contenu @param {Buffer} octets @param {Lu} l */
    noter(s, fichier, octets, l) {
      const k = cleSuivi(s);
      reprises.delete(k); // pris quand même (son texte manquait)
      if (!k || fichier !== s.fichier || octets.length !== s.taille || quickXorHash(octets) !== s.quickXor) { nonGardables++; return; }
      const texte = l.texte && l.texte.trim() ? { texte: l.texte, origine: l.origine } : {}, avant = lue(k);
      if (avant && avant.empreinte === l.empreinte && (avant.texte || !texte.texte)) return; // déjà gardé, avec son texte s'il y en a un
      lignes.set(k, { maj: maintenant, json: JSON.stringify({ empreinte: l.empreinte, ...texte }) });
      nouvelles++;
    },
    /** écrit le fichier si une lecture est nouvelle (celles des autres entités et années y restent) ; vrai si écrit */
    enregistrer() {
      if (nouvelles) { mkdirSync(dirname(chemin), { recursive: true }); writeFileSync(chemin, chiffrerFichier({ empreinte: code, depuis, lignes }, cle)); }
      dire(`mémoire sur place : ${reprises.size} lecture(s) reprise(s) sans reprendre le fichier, ${nouvelles} nouvelle(s), ${nonGardables} fichier(s) non gardable(s) ; fichier ${nouvelles ? 'écrit' : 'inchangé'}`);
      return nouvelles > 0;
    }
  };
}
