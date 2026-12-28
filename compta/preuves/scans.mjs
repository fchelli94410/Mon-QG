// Feuille de route, action 14 (22/12/2026) : dernière étape du robot « Classement ». Chaque PDF des biens qui porte des pages scannées est
// lu par un second lecteur gratuit et local (RapidOCR, compta/preuves/ocr2.py), une seule fois par contenu et par version. Les deux textes
// sont rangés et les pièces notées sans preuve y sont cherchées (api/_compta_scans.js). Rien ne sort de la machine
// du robot vers un service de lecture. Placée en dernier : si le plafond du job la coupe, ce qui est lu est déjà rangé.
// Journal PUBLIC : des comptes et des durées seulement.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { texteDuPdf } from './charger.mjs';
import { OCR_DPI, OCR_PAGES_MAX } from './lecture.mjs';
import { lignesDesMots, lignesSituees, ticketsDeLaPage } from './lecture-scan.js';
import { ligneUtile } from './a-valider.js';
import { etatOsd, lirePgm, pgm, tourner } from './ocr-page.js';

const ici = (/** @type {string} */ f) => new URL(f, import.meta.url);
const PYTHON = process.env.OCR2_PYTHON || 'python3';
// relecture (MOYEN) : les paquets du second lecteur ne voient aucune variable du robot (surtout pas de quoi demander son jeton)
const ENV_PYTHON = { PATH: String(process.env.PATH || ''), HOME: tmpdir(), LANG: 'C.UTF-8' };
const PAGE_MAX = 60000; // caractères gardés par page (api/_compta_scans.js)
const ENVOI_MAX = 4_000_000; // octets d'un envoi : l'hébergeur refuse au-delà de 4,5 Mo
/**
 * Version des TEXTES rangés : à changer (16 caractères 0-9a-f) seulement quand un lecteur change (ocr2.py, ses paquets, ocr-page.js, OCR_DPI,
 * lignesDesMots, ticketsDeLaPage) ; tous les scans sont alors relus une fois. Un test bloque un lecteur changé sans nouvelle version. Les
 * règles qui cherchent un total ou une date dans le texte n'en font pas partie : elles ne font rien relire (lu une fois = rangé).
 */
export const VERSION_SCANS = '4c82701ec9d72515';

/** le second lecteur répond-il ? (paquets installés par compta-classement.yml) */
export const lecteur2Pret = () => spawnSync(PYTHON, [ici('./ocr2.py').pathname], { env: ENV_PYTHON, encoding: 'utf8', timeout: 120000 }).status === 0;

// même mesure que relier.js › lettresDe, recopiée : l'exporter changerait la version du premier lecteur et ferait relire tous les scans
const lettresDe = (/** @type {string} */ t) => (t.match(/[A-Za-zÀ-ÿ]/g) || []).length;
/** pages d'un PDF sans vrai texte (rang à partir de 0), au plus OCR_PAGES_MAX, comme le premier lecteur @param {string[]} pages texte pdftotext */
export const pagesScannees = (pages) => pages.map((t, i) => ({ t, i })).filter(({ t }) => lettresDe(t) < 40).slice(0, OCR_PAGES_MAX).map(({ i }) => i);

/** @typedef {{ mots: import('./lecture-scan.js').Mot[] | null, deg: number, l: number, h: number }} Vue une page lue : mots, rotation faite pour la redresser (sens des aiguilles), taille de l'image droite */

/** mots lus par RapidOCR sur des pages d'un PDF (image droite, 300 dpi) ; mots null pour une page non lue
 * @param {Buffer} octets @param {number[]} pages @returns {Vue[]} */
export function motsLecteur2(octets, pages) {
  if (!pages.length) return [];
  const d = mkdtempSync(join(tmpdir(), 'ocr2-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    const images = pages.map((i) => {
      execFileSync('pdftoppm', ['-r', String(OCR_DPI), '-f', String(i + 1), '-l', String(i + 1), join(d, 'p.pdf'), join(d, `i${i}`)], { timeout: 60000, stdio: ['ignore', 'ignore', 'ignore'] });
      const f = join(d, String(readdirSync(d).find((x) => x.startsWith(`i${i}-`))));
      const { deg } = etatOsd(spawnSync('tesseract', [f, '-', '--psm', '0', '--dpi', String(OCR_DPI)], { encoding: 'utf8', timeout: 60000 }));
      const droite = tourner(lirePgm(readFileSync(f)), deg);
      if (deg) writeFileSync(f, pgm(droite));
      return { f, deg, l: droite.l, h: droite.h };
    });
    const sortie = execFileSync(PYTHON, [ici('./ocr2.py').pathname, ...images.map((x) => x.f)], { env: ENV_PYTHON, timeout: 60000 + 60000 * images.length, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
    const lignes = sortie.trim().split('\n').map((l) => JSON.parse(l));
    if (lignes.length !== images.length) throw new Error('second lecteur : une réponse par page attendue');
    return lignes.map((l, k) => ({ deg: images[k].deg, l: images[k].l, h: images[k].h,
      mots: Array.isArray(l.mots) ? l.mots.map((/** @type {any[]} */ [texte, , x0, y0, x1, y1]) => ({ texte, x0, y0, x1, y1 })) : null }));
  } finally { rmSync(d, { recursive: true, force: true }); }
}

/**
 * Textes des deux lecteurs, page par page. Page de texte réel : gardée une seule fois (pages1), vide chez le lecteur 2. Deux tickets côte
 * à côte sur une page : séparés par « \f » chez le lecteur 2. illisibles = pages que le second lecteur n'a pas pu lire.
 * @param {{ texte1: string, reel: string[], scannees: number[], mots: (import('./lecture-scan.js').Mot[] | null)[] }} o texte1 = lecteur 1, pages
 *   séparées par « \f » ; reel = texte pdftotext par page ; mots = lecteur 2, une entrée par page scannée
 */
export function textesDesLecteurs({ texte1, reel, scannees, mots }) {
  const p1 = texte1.split('\f'), pages1 = reel.map((_, i) => String(p1[i] || '').slice(0, PAGE_MAX));
  const pages2 = reel.map((_, i) => ticketsDeLaPage(mots[scannees.indexOf(i)] || []).map((z) => lignesDesMots(z).join('\n')).join('\f').slice(0, PAGE_MAX));
  return { pages1, pages2, illisibles: scannees.filter((_, k) => !mots[k]).length };
}

/**
 * Place de chaque ligne lue sur les pages scannées, pour l'encadrer sur l'image (écran « Papiers à valider ») : parts de la page droite,
 * de 0 à 1 ; seulement les lignes avec un montant ou une date (relecture : rien d'autre n'est gardé). ratio = largeur / hauteur : une image
 * d'une autre forme n'est pas encadrée. zone = ticket de la page (deux tickets côte à côte). @param {number[]} scannees @param {Vue[]} vues
 */
export function placesDesLignes(scannees, vues) {
  const part = (/** @type {number} */ x, /** @type {number} */ t) => Math.round(Math.min(1, Math.max(0, x / t)) * 1e4) / 1e4;
  return scannees.flatMap((i, k) => {
    const { mots, deg, l, h } = vues[k];
    return mots ? [{ page: i + 1, deg, ratio: Math.round((l / h) * 1e4) / 1e4, lignes: ticketsDeLaPage(mots).flatMap((z, zone) => lignesSituees(z).filter((m) => ligneUtile(m.texte)).map((m) => [m.texte.slice(0, 200), part(m.x0, l), part(m.y0, h), part(m.x1, l), part(m.y1, h), zone])).slice(0, 400) }] : [];
  });
}

/**
 * @param {{ an: number, scans: { id: string, nom: string, modifie: string, sha: string, texte: string }[], appel: (q: string, corps?: any) => Promise<any>,
 *   telecharger: (x: any) => Promise<{ octets: Buffer, sha: string } | null>, version?: string, pret?: () => boolean,
 *   lire?: (octets: Buffer) => { reel: string[], scannees: number[], vues: Vue[] }, log?: (l: string) => void }} o
 * @returns {Promise<{ erreur: string | null, lus: number }>}
 */
export async function etapeScans({ an, scans, appel, telecharger, version = VERSION_SCANS, pret = lecteur2Pret, lire = lireScan, log = (l) => console.log(l) }) {
  const parSha = new Map(scans.filter((x) => x.modifie).map((x) => [x.sha, x]));
  /** @type {Record<string, number>} */ const causes = {};
  const c = { lus: 0, injoignables: 0, erreurs: 0, illisibles: 0 };
  /** @type {Map<string, any[]>} */ const places = new Map();
  const shas = [...parSha.keys()];
  /** @type {string[]} */ const manquants = [];
  for (let i = 0; i < shas.length; i += 100) {
    const r = await appel('op=scansrobot', { v: version, demander: shas.slice(i, i + 100) }).catch(() => null);
    if (!r || !r.ok || !Array.isArray(r.manquants)) return { erreur: 'scans : liste des lectures indisponible', lus: 0 };
    manquants.push(...r.manquants);
  }
  if (manquants.length && !pret()) return { erreur: `scans : second lecteur absent, ${manquants.length} scan(s) non comparé(s)`, lus: 0 };
  for (const s of manquants) {
    const x = /** @type {any} */ (parSha.get(s)), t = await telecharger(x);
    if (!t || t.sha !== s) { c.injoignables++; continue; }
    try {
      const l = lire(t.octets), { pages1, pages2, illisibles } = textesDesLecteurs({ texte1: x.texte, reel: l.reel, scannees: l.scannees, mots: l.vues.map((y) => y.mots) });
      places.set(s, placesDesLignes(l.scannees, l.vues));
      const corps = { v: version, ranger: { sha256: s, id: x.id, nom: x.nom, modifie: x.modifie, pages1, pages2 } };
      // trop lourd : les pages de texte réel sont laissées vides (leur texte est déjà gardé par l'étape « pièces »)
      if (Buffer.byteLength(JSON.stringify(corps)) > ENVOI_MAX) corps.ranger.pages1 = pages1.map((t, i) => (l.scannees.includes(i) ? t : ''));
      const r = await appel('op=scansrobot', corps);
      if (!r || !r.ok) { c.erreurs++; causes[r ? 'refusé par la base' : 'sans réponse'] = (causes[r ? 'refusé par la base' : 'sans réponse'] || 0) + 1; continue; }
      c.lus++; c.illisibles += illisibles;
    } catch (e) { const x = /** @type {any} */ (e), k = String(x?.code || x?.name || 'autre').replace(/[^A-Za-z_]/g, ''); c.erreurs++; causes[k] = (causes[k] || 0) + 1; } // type de l'erreur seulement : son message cite un fichier
  }
  const f = await appel('op=scansrobot', { finir: true, an }).catch(() => null);
  log(`scans lus par deux lecteurs : ${shas.length} scan(s), ${shas.length - manquants.length} déjà en base, ${c.lus} lu(s), ${c.injoignables} injoignable(s), ${c.erreurs} en erreur${c.erreurs ? ` (${Object.entries(causes).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''} ; pages illisibles pour le second lecteur ${c.illisibles}`);
  if (!f || !f.ok) return { erreur: 'scans : pièces notées non rejugées', lus: c.lus };
  log(`pièces notées sans preuve sur leur texte : ${f.a_prouver}, dont scan relu ${f.relues}, montant et date retrouvés par un lecteur ${f.prouvees}${f.reliees === undefined ? '' : ` ; pièces reliées ${f.reliees}`}`);
  // scans des seules pièces encore en doute : place des lignes, pour les encadrer sur l'image (déjà lue à ce passage = pas relue)
  const aPlacer = (Array.isArray(f.aPlacer) ? f.aPlacer : []).filter((/** @type {string} */ s) => parSha.has(s));
  let placees = 0, injoignables = 0;
  if (aPlacer.length && (manquants.length || pret())) for (const s of aPlacer) {
    try {
      let ps = places.get(s);
      if (!ps) { const t = await telecharger(/** @type {any} */ (parSha.get(s))); if (!t || t.sha !== s) { injoignables++; continue; } const l = lire(t.octets); ps = placesDesLignes(l.scannees, l.vues); }
      const r = await appel('op=scansrobot', { v: version, placer: { sha256: s, pages: ps } });
      if (r && r.ok) placees++;
    } catch { /* compté non placé ci-dessous ; repris au passage suivant */ }
  }
  log(`lignes à encadrer sur l'écran « Papiers à valider » : ${aPlacer.length} scan(s) en doute, ${placees} placé(s), ${injoignables} injoignable(s)`);
  return { erreur: c.erreurs ? `scans : ${c.erreurs} lecture(s) en erreur` : aPlacer.length > placees + injoignables ? `scans : ${aPlacer.length - placees - injoignables} scan(s) sans place des lignes` : null, lus: c.lus };
}

/** un PDF : texte réel par page, pages scannées, mots du second lecteur @param {Buffer} octets */
export function lireScan(octets) {
  const reel = texteDuPdf(octets).split('\f');
  if (reel.length > 1 && !reel[reel.length - 1].trim()) reel.pop(); // « \f » final de pdftotext
  const scannees = pagesScannees(reel);
  return { reel, scannees, vues: motsLecteur2(octets, scannees) };
}

/**
 * Lot lignes-lmnp-2026-1 : scans déjà lus par les deux lecteurs, jugés AVANT les liens (rien n'est lu ni téléchargé). La dernière étape le
 * refait après ses lectures ; un passage arrêté avant elle ne jugeait jamais les siens. Appelé seulement pour une année sans cabinet : une
 * année comparée au cabinet garde l'ordre de toujours. Une panne est dite, ce qui est déjà retrouvé est gardé et le passage continue.
 * @param {number} an @param {(q: string, corps?: any) => Promise<any>} appel @param {(t: any) => string} net texte sans chiffre @returns {Promise<string>} ligne du journal
 */
export async function rejugerAvant(an, appel, net) {
  const r = await appel('op=scansrobot', { finir: true, an }).catch((/** @type {any} */ e) => ({ ok: false, erreur: e.message }));
  return r && r.ok ? `scans déjà lus, jugés avant les liens : ${r.relues} pièce(s) en doute, ${r.prouvees} retrouvée(s)` : `scans déjà lus : jugement arrêté avant les liens (${net((r && r.erreur) || 'réponse vide')}), ce qui est retrouvé est gardé, le reste au prochain passage`;
}
