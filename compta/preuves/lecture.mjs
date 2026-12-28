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
import { etatOsd, jugerPage, lirePgm, motsTsv, pgm, SEUILS_PAGE, texteDesMots, tourner } from './ocr-page.js';

// Lot A-3b-1 (21/12/2026) : réglages comparés sur 6 vrais scans (16 pages ; mesures sans montant dans docs/PLAN-RECONSTRUCTION.md) :
// 300 dpi en couleurs au lieu de 200 (plus de mots sûrs, plus de montants lus sur les tickets ; le gris en perdait), détection d'orientation (psm 0) puis
// rotation de l'image, mise en page automatique (psm 3 ; psm 6 lisait moins), résolution donnée à tesseract (--dpi : une image PPM n'en
// porte pas, et tesseract supposait 70 dpi : 2 montants perdus sur une page mesurée), 30 pages au lieu de 8 (lots de tickets scannés de 20 pages).
export const OCR_PAGES_MAX = 30;
export const OCR_DPI = 300, OCR_LANGUE = 'fra';
const REGLAGES = `ocr:${OCR_LANGUE}:${OCR_DPI}dpi:couleur:osd:psm3:dpi-donne:${OCR_PAGES_MAX}p:${JSON.stringify(SEUILS_PAGE)}`;

/** nombre de pages d'un PDF (pdfinfo) ; null si illisible */
export function pagesDuPdf(/** @type {Buffer} */ octets) {
  const d = mkdtempSync(join(tmpdir(), 'pg-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    const m = /^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [join(d, 'p.pdf')], { timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'));
    return m ? Number(m[1]) : null;
  } catch { return null; } finally { rmSync(d, { recursive: true, force: true }); }
}

/**
 * Une page d'un PDF relue par OCR : image en couleurs à 300 dpi (pdftoppm), orientation détectée (tesseract --psm 0) et corrigée,
 * mots lus (tesseract, tsv), page jugée (ocr-page.js › jugerPage) : { texte, vierge, complete } ; texte '' si un outil manque ou échoue.
 */
export function ocrPage(/** @type {Buffer} */ octets, /** @type {number} */ i) {
  const d = mkdtempSync(join(tmpdir(), 'ocr-'));
  const vide = { texte: '', vierge: false, complete: false };
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    execFileSync('pdftoppm', ['-r', String(OCR_DPI), '-f', String(i + 1), '-l', String(i + 1), join(d, 'p.pdf'), join(d, 'i')], { timeout: 60000, stdio: ['ignore', 'ignore', 'ignore'] });
    const f = readdirSync(d).find((x) => x.endsWith('.ppm'));
    if (!f) return vide;
    let image = lirePgm(readFileSync(join(d, f)));
    const osd = spawnSync('tesseract', [join(d, f), '-', '--psm', '0', '--dpi', String(OCR_DPI)], { encoding: 'utf8', timeout: 60000 });
    const { deg, disponible } = etatOsd(osd); // lot A-3b-2 : orientation indisponible tracée (page lue sans rotation)
    if (deg) { image = tourner(image, deg); writeFileSync(join(d, 'r.ppm'), pgm(image)); }
    const tsv = execFileSync('tesseract', [join(d, deg ? 'r.ppm' : f), '-', '-l', OCR_LANGUE, '--psm', '3', '--dpi', String(OCR_DPI), 'tsv'], { timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
    const mots = motsTsv(tsv), j = jugerPage(image, mots);
    return { texte: texteDesMots(mots), vierge: j.vierge, complete: j.complete, orientation: disponible };
  } catch { return vide; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** texte OCR d'une image (tesseract) ; '' si l'outil manque ou échoue */
export function ocrImage(/** @type {Buffer} */ octets, /** @type {string} */ ext) {
  const d = mkdtempSync(join(tmpdir(), 'img-'));
  try {
    writeFileSync(join(d, `i.${ext}`), octets);
    return execFileSync('tesseract', [join(d, `i.${ext}`), '-', '-l', OCR_LANGUE], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').replace(/\f/g, '');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** PDF lu en entier : pdftotext, puis OCR des pages sans vrai texte (OCR_PAGES_MAX au plus) : { texte, relues, nonLues, vierges, sansOrientation } */
export function lirePdf(/** @type {Buffer} */ octets) {
  let sansOrientation = 0; // lot A-3b-2 : pages relues par OCR dont la détection d'orientation a échoué
  const r = relireParOcr(texteDuPdf(octets), pagesDuPdf(octets), (i) => { const o = ocrPage(octets, i); if (o.orientation === false) sansOrientation++; return o; }, OCR_PAGES_MAX);
  return { texte: r.texte, relues: r.relues, nonLues: r.nonLues, vierges: r.vierges, sansOrientation, pagesVierges: r.pagesVierges, pagesNonLues: r.pagesNonLues };
}

/** texte d'un PDF joint à un mail (compta/preuves/pj.js › lirePieceJointe) ; complet = toutes les pages lues */
export function lirePdfJoint(/** @type {Buffer} */ octets) {
  let r;
  try { r = lirePdf(octets); } catch { return { texte: '', complet: false }; }
  return { texte: r.texte, complet: !r.nonLues, ocr: r.relues > 0 || r.vierges > 0 }; // page blanche jugée sur l'image : absence non prouvée
}

/** Lot A-3b-1 : tableur .xls (ancien format) lu par xls2csv (catdoc, gratuit), cellules séparées par une tabulation, feuilles par '\f' */
export function lireXls(/** @type {Buffer} */ octets) {
  return texteXls(parFichier(octets, 'xls', (f) => execFileSync('xls2csv', ['-d', 'utf-8', '-q', '0', '-c', '\t', f], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString('utf8')));
}
/** l'outil lit un fichier (xls2csv et catdoc ne lisent pas l'entrée standard) @template T @param {Buffer} octets @param {string} ext @param {(f: string) => T} fn */
function parFichier(octets, ext, fn) {
  const d = mkdtempSync(join(tmpdir(), `${ext}-`));
  try { writeFileSync(join(d, `p.${ext}`), octets); return fn(join(d, `p.${ext}`)); } finally { rmSync(d, { recursive: true, force: true }); }
}
/** nombres d'une sortie de xls2csv (« 45.95 », « 1234.5 », « 26.439999999999998 ») écrits au centime à la française ; tout autre texte gardé */
export function texteXls(/** @type {string} */ t) {
  return String(t).replace(/[^\t\n\f]+/g, (c) => {
    if (!/^-?\d+(\.\d+)?$/.test(c)) return c;
    const n = Number(c), k = Math.round(n * 100);
    return Math.abs(n * 100 - k) < 1e-6 ? (k / 100).toFixed(2).replace('.', ',') : c;
  });
}
/** document Word .doc (ancien format) lu par catdoc (gratuit) */
export const lireDoc = (/** @type {Buffer} */ octets) => parFichier(octets, 'doc', (f) => execFileSync('catdoc', ['-d', 'utf-8', '-w', f], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString('utf8'));
/** mail Outlook .msg converti en mail MIME (.eml) par msgconvert (paquet libemail-outlook-message-perl, gratuit) */
export function lireMsg(/** @type {Buffer} */ octets) {
  return parFichier(octets, 'msg', (f) => { execFileSync('msgconvert', ['--outfile', `${f}.eml`, f], { timeout: 60000, stdio: ['ignore', 'ignore', 'ignore'] }); return readFileSync(`${f}.eml`); });
}

/**
 * Lot A-3b-1 : lecture rangée faite sans OCR et complète (PDF tout en texte, pièce jointe lue en entier, export) : le changement de
 * l'OCR et des lecteurs .xls/.doc/.msg ne la change pas. Une pièce jointe lue en entier n'a jamais d'OCR (pj.js : l'OCR rend toujours
 * « absence non prouvée »). @param {any} x
 */
export function lectureSansOcr(x) {
  if (!x || typeof x !== 'object') return false;
  if ('relues' in x || 'nonLues' in x) return typeof x.texte === 'string' && x.relues === 0 && x.nonLues === 0 && !(x.vierges > 0);
  if ('complet' in x) return x.complet === true && Array.isArray(x.textes) && !(Array.isArray(x.causes) && x.causes.length);
  return typeof x.texte === 'string';
}
// version de lecture du lot précédent (journal du robot « Classement » du 21/12, passage du commit 37d4bb91) : entre elle et ce lot,
// seuls l'OCR (lecture.mjs, relireParOcr) et les lecteurs .xls/.doc/.msg (jamais complets avant) ont changé
export const VERSIONS_SANS_OCR_EGALES = Object.freeze(['0fcd95d7821ac93b']);
/** réemploi d'une lecture d'une autre version : sans OCR et complète, et même version « texte » (ou version listée ci-dessus)
 * @param {{ texte: string, anciennes?: readonly string[] }} o texte = versionTexte() du passage */
export const reemploiLecture = ({ texte, anciennes = VERSIONS_SANS_OCR_EGALES }) => (/** @type {any} */ x) => !!x && (x.vt === texte || anciennes.includes(x.v)) && lectureSansOcr(x);

/** première ligne de la version d'un outil ; '' s'il manque */
const outil = (/** @type {string} */ cmd, /** @type {string[]} */ args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 10000 }); return `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || 'absent'; };

/**
 * Version de lecture : lecteurs du dépôt (ce fichier, pj.js, zip, pdftotext ; de relier.js, seulement relireParOcr, texteDExport, lettresDe) + versions de pdftotext, pdftoppm et
 * tesseract + réglages OCR. @param {{ outils?: boolean }} [o] outils = false dans les tests (aucun programme lancé)
 */
export function versionLecture({ outils = true } = {}) {
  const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
  return versionDe({
    fichiers: [ici('./lecture.mjs'), ici('./ocr-page.js'), ici('./pj.js'), ici('../../api/_zip.js')],
    textes: [REGLAGES, texteDuPdf.toString(), extraits(readFileSync(ici('./relier.js'), 'utf8'), ['lettresDe', 'relireParOcr', 'texteDExport']), ...(outils ? [outil('pdftotext', ['-v']), outil('pdftoppm', ['-v']), outil('tesseract', ['--version']), ...OUTILS_BUREAU.map(([c, a]) => outil(c, a))] : [])]
  });
}
// outils des lecteurs .xls, .doc, .msg (catdoc, libemail-outlook-message-perl) et leur option de version
const OUTILS_BUREAU = /** @type {[string, string[]][]} */ ([['xls2csv', ['-V']], ['catdoc', ['-V']], ['msgconvert', ['--help']]]);
/**
 * Lot A-3b-1 : version « texte » (lecteurs sans OCR : pj.js, zip, pdftotext, texteDExport) ; une lecture sans OCR de même version texte
 * est gardée. Lot A-3b-2 (MOYEN 1 du lot A-3b-1) : + lecteurs lireXls, lireDoc, lireMsg, texteXls, parFichier et versions de
 * 'xls2csv', 'catdoc', 'msgconvert' : une correction de ces lecteurs fait relire.
 */
export function versionTexte({ outils = true } = {}) {
  const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
  return versionDe({ fichiers: [ici('./pj.js'), ici('../../api/_zip.js')], textes: [texteDuPdf.toString(), extraits(readFileSync(ici('./relier.js'), 'utf8'), ['texteDExport']),
    lireXls.toString(), lireDoc.toString(), lireMsg.toString(), texteXls.toString(), parFichier.toString(), JSON.stringify(OUTILS_BUREAU),
    ...(outils ? [outil('pdftotext', ['-v']), ...OUTILS_BUREAU.map(([c, a]) => outil(c, a))] : [])] });
}
/** version des requêtes de la fouille des mails (serveur : api/_compta_mails.js ; mots et montants lus par relier.js) */
export function versionFouille() {
  const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
  return versionDe({ fichiers: [ici('../../api/_compta_mails.js')], textes: [extraits(readFileSync(ici('./relier.js'), 'utf8'), ['COMMUNS', 'sansAccent', 'motsDuLibelle', 'MT', 'montantsDuTexte'])] });
}
