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
import { ecrireGroupe, lireGroupe, piecesDeLAnnee, recalculerLiens } from './_compta_base.js';
import { pieceRetrouvee } from '../compta/preuves/lecture-scan.js';

export const CLE_SCAN = 'texte-ocr:';
export const MAX_DEMANDES = 500;
const SHA = /^[0-9a-f]{64}$/, VERSION = /^[0-9a-f]{16}$/, JOUR = /^\d{4}-\d\d-\d\d$/;
const MAX_PAGES = 2000, MAX_PAGE = 60000;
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
 * Pièce notée (lue une première fois par noter_pieces) retrouvée par l'un des lecteurs du scan : montant sur une ligne de total ET date de
 * pièce, chez le MÊME lecteur, sur la page notée (page inconnue : seulement si le PDF n'a qu'une page, ou est sûrement une seule pièce). Deux tickets
 * sur une page : chez le lecteur 2, dans le même ticket ; le lecteur 1 ne les sépare pas, il n'est pas consulté. Rend le lecteur, ou null.
 * Ce n'est pas la règle « sûr » d'une lecture sans personne (compta/preuves/lecture-scan.js › lirePiece) : ici une lecture existe déjà.
 * @param {{ montant?: any, date?: any, page?: any }} p @param {{ pages1: string[], pages2: string[], pieces?: any[] }} s @returns {1 | 2 | null}
 */
export function pieceDansLeScan(p, s) {
  if (!Number.isInteger(p.montant) || !p.montant || !JOUR.test(String(p.date || ''))) return null;
  const nb = s.pages1.length, n = Number.isInteger(p.page) ? p.page : nb === 1 ? 1 : null, seule = Array.isArray(s.pieces) && s.pieces.length === 1 && s.pieces[0].sur === true;
  if (n === null ? !seule : !(n >= 1 && n <= nb)) return null;
  const m = Math.abs(p.montant), d = String(p.date), trouve = (/** @type {string} */ t) => pieceRetrouvee(t.split('\n'), m, d);
  // un document d'une seule pièce porte souvent son total et sa date sur deux pages
  const zones = seule ? [s.pages2.map((t, i) => t || s.pages1[i]).join('\n').replaceAll('\f', '\n')] : s.pages2[/** @type {number} */ (n) - 1].split('\f');
  if (zones.some(trouve)) return 2;
  return (seule || zones.length === 1) && trouve(seule ? s.pages1.join('\n') : s.pages1[/** @type {number} */ (n) - 1]) ? 1 : null;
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
      const par = rangs.includes(p.rang) && p.montant_verifie !== true ? pieceDansLeScan(p, s) : null;
      if (!par) return p;
      prouvees++;
      return { ...p, montant_ocr: true, ocr_par: `lecteur-${par}:${s.v}` };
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
