// Feuille de route, action 14 (choix de l'utilisateur du 22/12/2026) : scans lus par DEUX lecteurs gratuits (tesseract, RapidOCR), sur le robot
// « Classement » (compta/preuves/scans.mjs). Op POST scansrobot de api/compta.js, réservée à ce robot :
//   { demander: [sha], v }          → { manquants: [sha] } : scans pas encore lus par cette version (lu une fois = rangé)
//   { ranger: { sha256, id, nom, modifie, pages1, pages2 }, v } → texte-ocr:<sha> (textes masqués), relu après écriture
//   { attendus: true, an }          → { fichiers: [id] } : fichiers des pièces encore sans preuve, à lire même si leur nom porte une autre année
//   { finir: true, an }             → pièces notées sans preuve sur leur ancien texte rejugées, puis liens recalculés ; aPlacer = scans des
//                                     pièces encore en doute dont la place des lignes n'est pas rangée (empreintes seulement)
//   { placer: { sha256, pages }, v } → place-ocr:<sha> : place de chaque ligne sur la page droite, pour l'encadrer (écran « Papiers à valider »)
// Le texte gardé par lire_piece_jointe (texte-piece:<sha>) n'est jamais réécrit : des faits portent leur position dedans.
// Réponse : des comptes seulement (journal public, règle 11).
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { masquerSurPlace, masquerTexte, reduirePoints } from './_secret.js';
import { ecrireGroupe, lireGroupe, piecesDeLAnnee, recalculerLiens } from './_compta_base.js';
import { CLE_REPONSES, cleReponse, enDoute, ligneUtile } from '../compta/preuves/a-valider.js';
import { pieceRetrouvee } from '../compta/preuves/lecture-scan.js';
import { pieceVerifiee, pieceLueOcr } from '../compta/preuves/piece-verifiee.js';

export const CLE_SCAN = 'texte-ocr:';
export const CLE_PLACE = 'place-ocr:';
export const MAX_DEMANDES = 500;
const SHA = /^[0-9a-f]{64}$/, VERSION = /^[0-9a-f]{16}$/, JOUR = /^\d{4}-\d\d-\d\d$/;
const MAX_PAGES = 2000, MAX_PAGE = 60000;
/** lecture envoyée par le robot : schéma fermé @param {any} x */
const lectureOk = (x) => !!x && typeof x === 'object' && SHA.test(String(x.sha256)) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 200
  && typeof x.nom === 'string' && x.nom.length <= 300 && Number.isFinite(Date.parse(String(x.modifie)))
  && [x.pages1, x.pages2].every((p) => Array.isArray(p) && p.length > 0 && p.length <= MAX_PAGES && p.every((t) => typeof t === 'string' && t.length <= MAX_PAGE))
  && x.pages1.length === x.pages2.length;

/** place des lignes envoyée par le robot : schéma fermé @param {any} x */
const placeOk = (x) => !!x && typeof x === 'object' && SHA.test(String(x.sha256)) && Array.isArray(x.pages) && x.pages.length <= MAX_PAGES && x.pages.every((/** @type {any} */ p) => p
  && Number.isInteger(p.page) && p.page >= 1 && p.page <= MAX_PAGES && [0, 90, 180, 270].includes(p.deg) && typeof p.ratio === 'number' && p.ratio > 0 && p.ratio < 100 && Array.isArray(p.lignes) && p.lignes.length <= 400
  && p.lignes.every((/** @type {any} */ l) => Array.isArray(l) && l.length === 6 && typeof l[0] === 'string' && l[0].length <= 200
    && l.slice(1, 5).every((n) => typeof n === 'number' && n >= 0 && n <= 1) && Number.isInteger(l[5]) && l[5] >= 0 && l[5] <= 1));

/** Lignes d'une page, secrets cherchés sur la page entière (un libellé et sa valeur peuvent être sur deux lignes) ; coordonnées gardées. C17 @param {any[][]} lignes */
export function lignesMasquees(lignes) {
  const textes = masquerSurPlace(lignes.map((l) => l[0].replaceAll('\0', '').replace(/[\n\r]/g, ' ')).join('\n')).split('\n');
  return lignes.map((l, i) => [reduirePoints(textes[i]), ...l.slice(1)]);
}

/**
 * Pièce notée (lue une première fois par noter_pieces) retrouvée par l'un des lecteurs du scan : montant sur une ligne de total ET date de
 * pièce, chez le MÊME lecteur, sur la page notée (page inconnue : seulement si le PDF n'a qu'une page). Deux tickets côte à côte :
 * chez le lecteur 2, dans le même ticket ; le lecteur 1 ne les sépare pas, il n'est pas consulté. Rend le lecteur, ou null.
 * @param {{ montant?: any, date?: any, page?: any }} p @param {{ pages1: string[], pages2: string[] }} s @returns {1 | 2 | null}
 */
export function pieceDansLeScan(p, s) {
  if (!Number.isInteger(p.montant) || !p.montant || !JOUR.test(String(p.date || ''))) return null;
  const nb = s.pages1.length, n = Number.isInteger(p.page) ? p.page : nb === 1 ? 1 : 0;
  if (n < 1 || n > nb) return null;
  const trouve = (/** @type {string} */ t) => pieceRetrouvee(t.split('\n'), Math.abs(p.montant), String(p.date)), zones = s.pages2[n - 1].split('\f');
  if (zones.some(trouve)) return 2;
  return zones.length === 1 && trouve(s.pages1[n - 1]) ? 1 : null;
}

/** pièces de l'année notées sans preuve sur leur ancien texte : rejugées sur les scans relus ; nombre de pièces changées @param {any} depot @param {number} an */
export async function rejugerScans(depot, an) {
  /** @type {any[]} */ const doute = (await piecesDeLAnnee(depot, an)).filter((p) => !pieceVerifiee(p) && !pieceLueOcr(p) && p.empreinte_fichier);
  const scans = await lireGroupe(depot, [...new Set(doute.map((p) => CLE_SCAN + p.empreinte_fichier))]);
  /** @type {Map<string, { sha: string, rangs: number[] }>} */ const parFichier = new Map();
  const rep = ((await depot.etatLire(CLE_REPONSES + an)) || {}).reponses || {};
  let vues = 0;
  for (const p of doute) {
    const s = scans.get(CLE_SCAN + p.empreinte_fichier);
    if (!s) continue;
    vues++;
    if (rep[cleReponse(p)]) continue; // l'utilisateur a répondu (« je ne sais pas » compris) : un lecteur ne passe jamais devant lui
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
      const par = rangs.includes(p.rang) && !pieceVerifiee(p) ? pieceDansLeScan(p, s) : null;
      if (!par) return p;
      prouvees++;
      return { ...p, montant_ocr: true, ocr_par: `lecteur-${par}:${s.v}` };
    }) }]);
  }
  if (aEcrire.length) await ecrireGroupe(depot, aEcrire);
  // pièces encore en doute, scan lu : leurs lignes seront encadrées sur l'image
  const restent = [...new Set(doute.filter((p) => { const s = !enDoute(p) ? null : scans.get(CLE_SCAN + p.empreinte_fichier); return s && (rep[cleReponse(p)] || !pieceDansLeScan(p, s)); }).map((p) => String(p.empreinte_fichier)))];
  const places = await lireGroupe(depot, restent.map((s) => CLE_PLACE + s));
  return { a_prouver: doute.length, relues: vues, prouvees, aPlacer: restent.filter((s) => places.get(CLE_PLACE + s)?.v !== scans.get(CLE_SCAN + s).v) };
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
  if (b && b.attendus === true) {
    const an = Number(b.an);
    if (!Number.isInteger(an) || an < 2015 || an > 2100) return { ok: false, erreur: 'année illisible' };
    return { ok: true, fichiers: [...new Set((await piecesDeLAnnee(depot, an)).filter(enDoute).map((p) => String(p.fichier)))] };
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
  if (b.placer !== undefined) {
    if (!placeOk(b.placer)) return { ok: false, erreur: 'place des lignes illisible' };
    const cleP = CLE_PLACE + b.placer.sha256, quand = maintenant();
    await porte();
    await ecrireGroupe(depot, [[cleP, { v, le: quand, pages: b.placer.pages.map((/** @type {any} */ p) => ({ page: p.page, deg: p.deg, ratio: p.ratio,
      lignes: lignesMasquees(p.lignes).filter((/** @type {any[]} */ l, /** @type {number} */ i) => ligneUtile(p.lignes[i][0])) })) }]]);
    const lu = (await lireGroupe(depot, [cleP])).get(cleP);
    return lu && lu.v === v && lu.le === quand ? { ok: true } : { ok: false, erreur: 'place des lignes non relue après écriture' };
  }
  const x = b.ranger;
  if (!lectureOk(x)) return { ok: false, erreur: 'lecture illisible' };
  const cle = CLE_SCAN + x.sha256, le = maintenant();
  // un NUL refusé par la base est retiré ; secrets masqués page par page, comme les autres textes gardés
  const net = (/** @type {string[]} */ ps) => ps.map((t) => masquerTexte(t.replaceAll('\0', '')).texte);
  await porte();
  await ecrireGroupe(depot, [[cle, { v, le, id: x.id, nom: masquerTexte(x.nom).texte, modifie: x.modifie, pages1: net(x.pages1), pages2: net(x.pages2) }]]);
  const relu = (await lireGroupe(depot, [cle])).get(cle);
  return relu && relu.v === v && relu.le === le ? { ok: true } : { ok: false, erreur: 'lecture non relue après écriture' };
}
