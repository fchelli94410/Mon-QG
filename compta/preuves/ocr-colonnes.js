// Lot FCI-30 (21/12/2026) : texte « en colonnes » d'un relevé SCANNÉ (PDF sans texte), pour LE lecteur des relevés
// (compta/preuves/releves.js › lireReleve), comme le donne « pdftotext -layout » pour un PDF texte.
// Méthode mesurée sur les 4 scans CA de 2025 : pages rendues à 300 dpi en gris (pdftoppm), tesseract « --psm 4 » (une colonne
// de texte de taille variable) en sortie TSV (position de chaque mot), puis chaque ligne rebâtie en plaçant chaque mot à sa
// colonne (x / largeur d'un caractère) ; deux mots proches (écart < 2,5 caractères) restent collés par une espace, comme sur
// le papier. Les traits de tableau lus comme des mots (« | », « [ », « Ü »…) sont écartés : ce ne sont jamais des valeurs.
// L'OCR ne prouve jamais une absence : un relevé scanné qui ne passe pas le juge (soldes et totaux au centime) reste un écart.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** largeur d'un caractère à 300 dpi (pixels), mesurée sur les relevés CA : place les mots dans les colonnes du lecteur */
export const LARGEUR_CARACTERE = 12.4;
const TRAIT = /^[|[\]()ÜüÛ_—-]+$/;
const BRUIT = [/^\((ie|a|I)\)?$/, /^\[[IaO]\]?$/];

/**
 * TSV de tesseract (une chaîne par page) → texte en colonnes, pages séparées par « \f » (comme pdftotext).
 * @param {string[]} tsvs @param {number} [px]
 */
export function colonnesDepuisTsv(tsvs, px = LARGEUR_CARACTERE) {
  return tsvs.map((t) => {
    /** @type {Map<string, { top: number, mots: { x: number, fin: number, t: string }[] }>} */ const lignes = new Map();
    for (const r of String(t).split('\n').slice(1)) {
      const c = r.split('\t');
      if (c.length < 12 || c[0] !== '5') continue; // niveau 5 = mot
      const mot = c[11].trim();
      if (!mot || TRAIT.test(mot) || BRUIT.some((b) => b.test(mot))) continue;
      const cle = `${c[2]}-${c[3]}-${c[4]}`; // bloc, paragraphe, ligne
      if (!lignes.has(cle)) lignes.set(cle, { top: Number(c[7]), mots: [] });
      /** @type {any} */ (lignes.get(cle)).mots.push({ x: Number(c[6]), fin: Number(c[6]) + Number(c[8]), t: mot.replace(/^\|+|\|+$/g, '') });
    }
    return [...lignes.values()].sort((a, b) => a.top - b.top).map((l) => {
      let s = '', fin = -1e9;
      for (const w of l.mots.sort((a, b) => a.x - b.x)) {
        if (!w.t) continue;
        const col = Math.round(w.x / px);
        if (s && w.x - fin < 2.5 * px) s += ' ';
        else s = s.length < col ? s.padEnd(col) : `${s}  `;
        s += w.t; fin = w.fin;
      }
      return s;
    }).join('\n');
  }).join('\n\f');
}

/** un texte pdftotext sans aucun mot lisible = scan (aucune valeur à lire sans OCR) */
export const estScan = (/** @type {string} */ texte) => !/[A-Za-z]{3,}/.test(String(texte || ''));

/**
 * OCR d'un PDF scanné (octets) → texte en colonnes. Exige pdftoppm (poppler) et tesseract avec la langue « fra ».
 * @param {Buffer} octets
 */
export function texteOcrColonnes(octets) {
  const dir = mkdtempSync(join(tmpdir(), 'ocr-releve-'));
  try {
    writeFileSync(join(dir, 'r.pdf'), octets);
    execFileSync('pdftoppm', ['-r', '300', '-gray', '-png', join(dir, 'r.pdf'), join(dir, 'p')]);
    const pages = readdirSync(dir).filter((f) => /^p-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
    const tsvs = pages.map((p) => execFileSync('tesseract', [join(dir, p), 'stdout', '-l', 'fra', '--psm', '4', 'tsv'], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'));
    return colonnesDepuisTsv(tsvs);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

