// Feuille de route, action 14 (choix de Franck du 22/12/2026) : scans lus par DEUX lecteurs gratuits (tesseract, RapidOCR), sur le robot
// « Classement » (compta/preuves/scans.mjs). Op POST scansrobot de api/compta.js, réservée à ce robot :
//   { demander: [sha], v }          → { manquants: [sha] } : scans pas encore lus par cette version (lu une fois = rangé)
//   { ranger: { sha256, id, nom, modifie, pages1, pages2, pieces }, v } → texte-ocr:<sha> (textes masqués), relu après écriture
//   { finir: true, an }             → pièces notées sans preuve sur leur ancien texte rejugées, puis liens recalculés
// Le texte gardé par lire_piece_jointe (texte-piece:<sha>) n'est jamais réécrit : des faits portent leur position dedans.
// Réponse : des comptes seulement (journal public, règle 11).
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { montantsDuTexte } from './_verite.js';
import { dateDansTexte, ecrireGroupe, lireGroupe, piecesDeLAnnee, recalculerLiens } from './_compta_base.js';
import { dates, montants } from '../compta/preuves/lecture-scan.js';

export const CLE_SCAN = 'texte-ocr:';
export const MAX_DEMANDES = 500;
const SHA = /^[0-9a-f]{64}$/, VERSION = /^[0-9a-f]{16}$/, JOUR = /^\d{4}-\d\d-\d\d$/;
const MAX_PAGES = 500, MAX_PAGE = 60000;
const RAISONS = ['total-non-prouve', 'total-desaccord', 'date-incertaine', 'date-desaccord', 'plusieurs-totaux'];
const entierOuNul = (/** @type {any} */ x) => x === null || Number.isSafeInteger(x);

/** lecture envoyée par le robot : schéma fermé @param {any} x */
const lectureOk = (x) => !!x && typeof x === 'object' && SHA.test(String(x.sha256)) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 200
  && typeof x.nom === 'string' && x.nom.length <= 300 && Number.isFinite(Date.parse(String(x.modifie)))
  && [x.pages1, x.pages2].every((p) => Array.isArray(p) && p.length > 0 && p.length <= MAX_PAGES && p.every((t) => typeof t === 'string' && t.length <= MAX_PAGE))
  && x.pages1.length === x.pages2.length
  && Array.isArray(x.pieces) && x.pieces.every((/** @type {any} */ p) => p && Number.isInteger(p.page) && p.page >= 1 && p.page <= x.pages1.length && entierOuNul(p.montant)
    && [null, 'tva', 'repete'].includes(p.preuve) && (p.date === null || JOUR.test(p.date)) && typeof p.sur === 'boolean'
    && Array.isArray(p.raisons) && p.raisons.every((/** @type {any} */ r) => RAISONS.includes(r)) && p.sur === !p.raisons.length);

/**
 * Montant ET date d'une pièce notée retrouvés chez l'un des deux lecteurs ; page imprimée connue : cherchés sur cette page seulement
 * (un lot de tickets porte les montants de tous). La pièce a déjà été lue une fois (noter_pieces) : ceci est une lecture de plus.
 * @param {{ montant?: any, date?: any, page?: any }} p @param {{ pages1: string[], pages2: string[] }} s
 */
export function pieceDansLeScan(p, s) {
  if (!Number.isInteger(p.montant) || !p.montant || !JOUR.test(String(p.date || ''))) return false;
  const n = Number.isInteger(p.page) ? p.page : null;
  if (n !== null && !(n >= 1 && n <= s.pages1.length)) return false;
  const textes = n !== null ? [s.pages1[n - 1], s.pages2[n - 1]] : [s.pages1.join('\n'), s.pages2.join('\n')];
  const m = Math.abs(p.montant), d = String(p.date);
  return textes.some((t) => montants(t).includes(m) || montantsDuTexte(t).includes(m)) && textes.some((t) => dates(t).includes(d) || dateDansTexte(d, t));
}

/** pièces de l'année notées sans preuve sur leur ancien texte : rejugées sur les scans relus ; nombre de pièces changées @param {any} depot @param {number} an */
export async function rejugerScans(depot, an) {
  /** @type {any[]} */ const doute = (await piecesDeLAnnee(depot, an)).filter((p) => p.montant_verifie !== true && p.montant_ocr !== true && p.empreinte_fichier);
  const scans = await lireGroupe(depot, [...new Set(doute.map((p) => CLE_SCAN + p.empreinte_fichier))]);
  /** @type {Map<string, { sha: string, rangs: number[] }>} */ const parFichier = new Map();
  let vues = 0;
  for (const p of doute) {
    const s = scans.get(CLE_SCAN + p.empreinte_fichier);
    if (!s) continue;
    vues++;
    if (!pieceDansLeScan(p, s)) continue;
    const cle = `base-pieces:${p.domaine}:${an}:${p.fichier}`, f = parFichier.get(cle) || { sha: String(p.empreinte_fichier), rangs: /** @type {number[]} */ ([]) };
    f.rangs.push(p.rang); parFichier.set(cle, f);
  }
  // fiche relue juste avant d'être écrite : notée à nouveau entre-temps sur un autre contenu = laissée telle quelle
  const actuelles = await lireGroupe(depot, [...parFichier.keys()]);
  /** @type {[string, any][]} */ const aEcrire = [];
  let prouvees = 0;
  for (const [cle, { sha, rangs }] of parFichier) {
    const g = actuelles.get(cle);
    if (!g || String(g.empreinte || '').toLowerCase() !== sha || !Array.isArray(g.pieces)) continue;
    const s = scans.get(CLE_SCAN + sha);
    aEcrire.push([cle, { ...g, pieces: g.pieces.map((/** @type {any} */ p) => {
      if (!rangs.includes(p.rang) || p.montant_verifie === true || !pieceDansLeScan(p, s)) return p;
      prouvees++;
      return { ...p, montant_ocr: true, ocr_par: `deux-lecteurs:${s.v}` };
    }) }]);
  }
  if (aEcrire.length) await ecrireGroupe(depot, aEcrire);
  return { a_prouver: doute.length, relues: vues, prouvees };
}

/** Op scansrobot (voir l'en-tête) @param {any} b @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} [o] */
export async function repondreScans(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  if (b && b.finir === true) {
    const an = Number(b.an);
    if (!Number.isInteger(an) || an < 2015 || an > 2100) return { ok: false, erreur: 'année illisible' };
    await porte();
    const r = await rejugerScans(depot, an);
    const l = r.prouvees ? await recalculerLiens(depot, an, maintenant()) : null;
    return { ok: true, ...r, ...(l ? { reliees: l.reliees } : {}) };
  }
  const v = String((b && b.v) || '');
  if (!VERSION.test(v)) return { ok: false, erreur: 'version illisible' };
  if (Array.isArray(b.demander)) {
    const shas = [...new Set(b.demander.map(String))];
    if (shas.length > MAX_DEMANDES || !shas.every((s) => SHA.test(s))) return { ok: false, erreur: 'empreintes illisibles' };
    /** @type {string[]} */ const manquants = [];
    // par petits groupes : chaque valeur porte deux textes entiers
    for (let i = 0; i < shas.length; i += 20) {
      const lot = shas.slice(i, i + 20), m = await lireGroupe(depot, lot.map((s) => CLE_SCAN + s));
      manquants.push(...lot.filter((s) => m.get(CLE_SCAN + s)?.v !== v));
    }
    return { ok: true, manquants };
  }
  const x = b.ranger;
  if (!lectureOk(x)) return { ok: false, erreur: 'lecture illisible' };
  const cle = CLE_SCAN + x.sha256, le = maintenant();
  // un NUL refusé par la base est retiré ; secrets masqués page par page, comme les autres textes gardés
  const net = (/** @type {string[]} */ ps) => ps.map((t) => masquerTexte(t.replaceAll('\0', '')).texte);
  await porte();
  await ecrireGroupe(depot, [[cle, { v, le, id: x.id, nom: masquerTexte(x.nom).texte, modifie: x.modifie, pages1: net(x.pages1), pages2: net(x.pages2),
    pieces: x.pieces.map((/** @type {any} */ p) => ({ page: p.page, montant: p.montant, preuve: p.preuve, date: p.date, sur: p.sur, raisons: p.raisons })) }]]);
  const relu = (await lireGroupe(depot, [cle])).get(cle);
  return relu && relu.v === v && relu.le === le ? { ok: true } : { ok: false, erreur: 'lecture non relue après écriture' };
}
