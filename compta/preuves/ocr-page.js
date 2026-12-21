// Lot A-3b-1 (21/12/2026, feuille de route action 14) : jugement d'une page scannée relue par OCR, sans dépendance ni réseau.
// L'image de la page arrive en couleurs (PPM binaire « P6 », sortie de pdftoppm ; mesuré le 21/12 : le gris faisait perdre à tesseract
// des montants que la couleur lisait) ou en gris (PGM « P5 ») ; les mots viennent de tesseract
// (sortie « tsv » : boîte et confiance de chaque mot). Fonctions pures, testées sur des pages inventées
// (tests/compta-ocr-a3b.test.js) ; les programmes sont lancés par compta/preuves/lecture.mjs.
// Mesure du 21/12 sur 6 vrais scans (dossier du projet, aucun contenu dans le dépôt) : une page « lue en partie » était une page
// blanche (verso) ou une page courte (« Page 4/4 ») de moins de 40 lettres, et une page tournée donnait plus de 2 500 lettres
// illisibles, comptées « lues ». Règle : une page est blanche si presque aucun pixel n'est plus sombre que le blanc ; une page courte
// est lue en entier si toute son encre est dans des mots lus avec confiance ; sinon elle reste « non lue » (règle 2 : rien par défaut).

/** Réglages du jugement (entrent dans la version de lecture) : seuil de gris, marge autour d'un mot (pixels à 300 dpi), parts de la page */
export const SEUILS_PAGE = Object.freeze({ gris: 200, marge: 6, vierge: 1e-4, horsMots: 1e-4, confiance: 60, osd: 2 });

/** @typedef {{ l: number, h: number, c: number, px: Buffer }} Image c = 1 (gris) ou 3 (rouge, vert, bleu) octets par pixel */

/** image PGM ou PPM binaire (P5 ou P6, 8 bits) → { l, h, c, px } ; erreur pour tout autre format @param {Buffer} b @returns {Image} */
export function lirePgm(b) {
  const champs = [];
  let i = 2;
  const sorte = b.subarray(0, 2).toString('latin1');
  if (sorte !== 'P5' && sorte !== 'P6') throw new Error('image PGM P5 ou PPM P6 attendue');
  const c = sorte === 'P5' ? 1 : 3;
  while (champs.length < 3) {
    while (i < b.length && /\s/.test(String.fromCharCode(b[i]))) i++;
    if (b[i] === 0x23) { while (i < b.length && b[i] !== 0x0a) i++; continue; } // commentaire
    let s = '';
    while (i < b.length && /\d/.test(String.fromCharCode(b[i]))) s += String.fromCharCode(b[i++]);
    if (!s) throw new Error('en-tête PGM illisible');
    champs.push(Number(s));
  }
  const [l, h, max] = champs;
  if (max !== 255) throw new Error('PGM 8 bits attendu');
  const px = b.subarray(i + 1, i + 1 + l * h * c);
  if (px.length !== l * h * c) throw new Error('PGM tronqué');
  return { l, h, c, px: Buffer.from(px) };
}

/** { l, h, c, px } → PGM (c = 1) ou PPM (c = 3) binaire @param {Image} p */
export const pgm = (p) => Buffer.concat([Buffer.from(`P${p.c === 3 ? 6 : 5}\n${p.l} ${p.h}\n255\n`, 'latin1'), p.px]);
/** gris du pixel i (luminance) @param {Image} p @param {number} i */
const gris = (p, i) => (p.c === 3 ? (p.px[3 * i] * 299 + p.px[3 * i + 1] * 587 + p.px[3 * i + 2] * 114) / 1000 : p.px[i]);

/** image tournée de 0, 90, 180 ou 270 degrés dans le sens des aiguilles d'une montre @param {Image} p @param {number} deg @returns {Image} */
export function tourner(p, deg) {
  if (deg === 0) return p;
  if (![90, 180, 270].includes(deg)) throw new Error('rotation de 90, 180 ou 270 degrés seulement');
  const { l, h, c, px } = p;
  const L = deg === 180 ? l : h, H = deg === 180 ? h : l;
  const o = Buffer.alloc(l * h * c);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const X = deg === 90 ? h - 1 - y : deg === 180 ? l - 1 - x : y, Y = deg === 90 ? x : deg === 180 ? h - 1 - y : l - 1 - x;
    for (let k = 0; k < c; k++) o[(Y * L + X) * c + k] = px[(y * l + x) * c + k];
  }
  return { l: L, h: H, c, px: o };
}

/** mots lus par tesseract (sortie tsv) : boîte, confiance, texte, clé de ligne (bloc|paragraphe|ligne) ; mots vides ou sans confiance écartés */
export function motsTsv(/** @type {string} */ tsv) {
  /** @type {{ x: number, y: number, l: number, h: number, conf: number, texte: string, cle: string }[]} */ const out = [];
  for (const ligne of String(tsv || '').split('\n').slice(1)) {
    const c = ligne.split('\t');
    if (c.length < 12 || c[0] !== '5' || !c[11].trim() || !(Number(c[10]) >= 0)) continue;
    out.push({ x: Number(c[6]), y: Number(c[7]), l: Number(c[8]), h: Number(c[9]), conf: Number(c[10]), texte: c[11].trim(), cle: `${c[2]}|${c[3]}|${c[4]}` });
  }
  return out;
}

/** texte refait depuis les mots : une ligne de tesseract = une ligne, mots séparés par une espace */
export function texteDesMots(/** @type {ReturnType<typeof motsTsv>} */ mots) {
  /** @type {string[]} */ const lignes = [];
  let cle = null;
  for (const m of mots) { if (m.cle !== cle) { lignes.push(m.texte); cle = m.cle; } else lignes[lignes.length - 1] += ` ${m.texte}`; }
  return lignes.join('\n');
}

/**
 * Page jugée : vierge (aucun mot et moins de SEUILS_PAGE.vierge de la page plus sombre que le gris seuil), complete (au moins un
 * mot, tous lus avec confiance, et moins de SEUILS_PAGE.horsMots de la page en encre hors des boîtes des mots, marge comprise).
 * @param {Image} p @param {ReturnType<typeof motsTsv>} mots
 */
export function jugerPage(p, mots) {
  const { l, h } = p, S = SEUILS_PAGE;
  const dans = new Uint8Array(l * h);
  for (const m of mots) {
    const x0 = Math.max(0, m.x - S.marge), x1 = Math.min(l, m.x + m.l + S.marge), y0 = Math.max(0, m.y - S.marge), y1 = Math.min(h, m.y + m.h + S.marge);
    for (let y = y0; y < y1; y++) dans.fill(1, y * l + x0, y * l + x1);
  }
  let encre = 0, hors = 0;
  for (let i = 0; i < l * h; i++) if (gris(p, i) < S.gris) { encre++; if (!dans[i]) hors++; }
  const n = l * h || 1;
  return {
    vierge: !mots.length && encre / n <= S.vierge,
    complete: mots.length > 0 && mots.every((m) => m.conf >= S.confiance) && hors / n <= S.horsMots,
    encre: encre / n, horsMots: hors / n,
  };
}

/**
 * Lot A-3b-2 (FAIBLE du lot A-3b-1) : résultat de la détection d'orientation (tesseract --psm 0, spawnSync) : disponible seulement si
 * l'outil a fini sans erreur et a écrit « Rotate: » ; sinon la page est lue sans rotation et le robot compte « orientation indisponible ».
 * @param {{ status?: number | null, stdout?: string, stderr?: string, error?: any }} r @returns {{ deg: number, disponible: boolean }}
 */
export function etatOsd(r) {
  const sortie = `${r?.stdout || ''}`;
  const disponible = !r?.error && r?.status === 0 && /Rotate:\s*\d+/.test(sortie);
  return { deg: disponible ? rotationOsd(sortie) : 0, disponible };
}

/** rotation (degrés, sens des aiguilles) que la détection d'orientation de tesseract (--psm 0) demande ; 0 si sa confiance est faible */
export function rotationOsd(/** @type {string} */ sortie) {
  const r = /Rotate:\s*(\d+)/.exec(String(sortie || '')), c = /Orientation confidence:\s*([\d.]+)/.exec(String(sortie || ''));
  const deg = r ? Number(r[1]) : 0;
  return c && Number(c[1]) >= SEUILS_PAGE.osd && [90, 180, 270].includes(deg) ? deg : 0;
}
