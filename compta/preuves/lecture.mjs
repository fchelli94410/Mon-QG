// Lot « robot incrémental » (21/12/2026) : lecteurs du robot « Classement » (texte des PDF, OCR des pages scannées et des
// images), sortis de compta/preuves/classement.mjs. Plus aucune coupure à l'horloge : une pièce est lue en entier ou pas du tout,
// le même contenu donne toujours la même lecture (le seul plafond de temps est celui du job, compta-classement.yml ; un passage
// coupé reprend au suivant grâce à la mémoire rangée en base, compta/preuves/cache-robot.js).
// Ce fichier entre dans la version de lecture (versionLecture) : le changer fait relire toutes les pièces une fois.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { texteDuPdf } from './charger.mjs';
import { relireParOcr } from './relier.js';
import { readFileSync } from 'node:fs';
import { extraits, versionDe } from './cache-robot.js';

export const OCR_PAGES_MAX = 8;
export const OCR_DPI = 200, OCR_LANGUE = 'fra';
const REGLAGES = `ocr:${OCR_LANGUE}:${OCR_DPI}dpi:${OCR_PAGES_MAX}p`;

/** nombre de pages d'un PDF (pdfinfo) ; null si illisible */
export function pagesDuPdf(/** @type {Buffer} */ octets) {
  const d = mkdtempSync(join(tmpdir(), 'pg-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    const m = /^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [join(d, 'p.pdf')], { timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'));
    return m ? Number(m[1]) : null;
  } catch { return null; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** texte OCR d'une page d'un PDF (pdftoppm puis tesseract) ; '' si l'outil manque ou échoue */
export function ocrPage(/** @type {Buffer} */ octets, /** @type {number} */ i) {
  const d = mkdtempSync(join(tmpdir(), 'ocr-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    execFileSync('pdftoppm', ['-r', String(OCR_DPI), '-f', String(i + 1), '-l', String(i + 1), '-png', join(d, 'p.pdf'), join(d, 'i')], { timeout: 20000, stdio: ['ignore', 'ignore', 'ignore'] });
    return readdirSync(d).filter((f) => f.endsWith('.png')).map((f) => execFileSync('tesseract', [join(d, f), '-', '-l', OCR_LANGUE], { timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').replace(/\f/g, '')).join('\n');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** texte OCR d'une image (tesseract) ; '' si l'outil manque ou échoue */
export function ocrImage(/** @type {Buffer} */ octets, /** @type {string} */ ext) {
  const d = mkdtempSync(join(tmpdir(), 'img-'));
  try {
    writeFileSync(join(d, `i.${ext}`), octets);
    return execFileSync('tesseract', [join(d, `i.${ext}`), '-', '-l', OCR_LANGUE], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').replace(/\f/g, '');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** PDF lu en entier : pdftotext, puis OCR des pages sans vrai texte (OCR_PAGES_MAX au plus) : { texte, relues, nonLues } */
export function lirePdf(/** @type {Buffer} */ octets) {
  const r = relireParOcr(texteDuPdf(octets), pagesDuPdf(octets), (i) => ocrPage(octets, i), OCR_PAGES_MAX);
  return { texte: r.texte, relues: r.relues, nonLues: r.nonLues };
}

/** texte d'un PDF joint à un mail (compta/preuves/pj.js › lirePieceJointe) ; complet = toutes les pages lues */
export function lirePdfJoint(/** @type {Buffer} */ octets) {
  let r;
  try { r = lirePdf(octets); } catch { return { texte: '', complet: false }; }
  return { texte: r.texte, complet: !r.nonLues, ocr: r.relues > 0 };
}

/** première ligne de la version d'un outil ; '' s'il manque */
const outil = (/** @type {string} */ cmd, /** @type {string[]} */ args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 10000 }); return `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || 'absent'; };

/**
 * Version de lecture : lecteurs du dépôt (ce fichier, pj.js, zip, pdftotext ; de relier.js, seulement relireParOcr, texteDExport, lettresDe) + versions de pdftotext, pdftoppm et
 * tesseract + réglages OCR. @param {{ outils?: boolean }} [o] outils = false dans les tests (aucun programme lancé)
 */
export function versionLecture({ outils = true } = {}) {
  const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
  return versionDe({
    fichiers: [ici('./lecture.mjs'), ici('./pj.js'), ici('../../api/_zip.js')],
    textes: [REGLAGES, texteDuPdf.toString(), extraits(readFileSync(ici('./relier.js'), 'utf8'), ['lettresDe', 'relireParOcr', 'texteDExport']), ...(outils ? [outil('pdftotext', ['-v']), outil('pdftoppm', ['-v']), outil('tesseract', ['--version'])] : [])]
  });
}
/** version des requêtes de la fouille des mails (serveur : api/_compta_mails.js ; mots et montants lus par relier.js) */
export function versionFouille() {
  const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
  return versionDe({ fichiers: [ici('../../api/_compta_mails.js')], textes: [extraits(readFileSync(ici('./relier.js'), 'utf8'), ['COMMUNS', 'sansAccent', 'motsDuLibelle', 'MT', 'montantsDuTexte'])] });
}
