// Lot A25 (22/12/2026) : pièces des nuits louées (config/intermediaires.json › piecesNuits : relevés des réservations Booking et relevés
// fiscaux annuels des plateformes), cherchées dans OneDrive par leur nom, lues une fois et rangées en faits (compta/faits/releves-nuits.js)
// pour le jeu « nuits » (api/_compta_faits_nuits.js). Fichier inchangé (id + date de modification) et lecteur inchangé = rien relu.
// Panne d'OneDrive ou de la base = erreur (rien d'écrit, l'ancien jeu reste). Pièce illisible = dite « illisible », aucune ligne prise.
import { INTERMEDIAIRES, telechargerItem } from './_compta_intermediaires.js';
import { enfants } from './_compta_journal.js';
import { faitsBookingSejours, faitsReleveAnnuel, VERSION_BOOKING_SEJOUR, VERSION_RELEVE_ANNUEL } from '../compta/faits/releves-nuits.js';

/** @typedef {{ source: string, sorte: string, plateforme: string, id: string, modifie: string | null, doc: string | null, version: string, illisible: string | null }} Piece */
/** @typedef {{ sortes: string[], typeDe: (sorte: string) => string, versionDe: (sorte: string) => string, lire: (f: any, fichier: any, pages: string[] | null) => { doc: [string, any], faits: [string, any][] }, garder?: (source: any, nom: string) => any }} Lecteur garder : champs de plus d'une pièce (bien du dossier, date du nom) */
/** type de fait d'une pièce des nuits */
export const typeDe = (/** @type {string} */ sorte) => (sorte === 'sejours' ? 'booking-sejour' : 'releve-annuel');
/** @type {Lecteur} */ const NUITS = { sortes: ['sejours', 'annuel'], typeDe, versionDe: (sorte) => (sorte === 'sejours' ? VERSION_BOOKING_SEJOUR : VERSION_RELEVE_ANNUEL),
  lire: (f, fichier, pages) => (f.sorte === 'sejours' ? faitsBookingSejours(fichier) : faitsReleveAnnuel(f.plateforme, fichier, pages)) };
// Lot A-55-56 : le même chemin (lister, lire une fois, ranger) sert aux pièces de la taxe de séjour, avec un autre lecteur (d.lecteur).
/** {an}, {aa} : année et ses deux chiffres ; {an-1}, {aa+1}… : année voisine @param {string} s @param {number} an */
export const avecAnnee = (s, an) => s.replace(/\{(an|aa)([+-]\d)?\}/g, (_, k, n) => { const a = String(an + Number(n || 0)); return k === 'aa' ? a.slice(-2) : a; });

/** fichiers de l'exercice de chaque source (motif : {an} = année) ; ordre stable @param {string} at @param {number} an @param {any} [d] */
export async function listerPiecesNuits(at, an, d = {}) {
  const cfg = d.piecesNuits || /** @type {any} */ (INTERMEDIAIRES).piecesNuits, lister = d.lister || enfants, lecteur = d.lecteur || NUITS;
  const out = [];
  for (const s of cfg.sources) {
    if (!lecteur.sortes.includes(s.sorte)) throw new Error('piecesNuits : sorte inconnue');
    const re = new RegExp(avecAnnee(s.motif, an)), dossier = `${INTERMEDIAIRES.racine}/${avecAnnee(s.dossier, an)}`;
    // noms rendus par OneDrive en lettres accentuées composées ou décomposées : comparés composés
    const l = (await lister(at, dossier)).filter((/** @type {any} */ f) => re.test(f.nom.normalize('NFC')));
    for (const f of l) out.push({ source: s.id, sorte: s.sorte, plateforme: s.plateforme, id: f.id, nom: f.nom, modifie: f.modifie || null, version: lecteur.versionDe(s.sorte), ...(lecteur.garder ? lecteur.garder(s, f.nom.normalize('NFC')) : {}) });
  }
  return out.sort((a, b) => (`${a.source}|${a.id}` < `${b.source}|${b.id}` ? -1 : 1));
}

/** pièce déjà lue : même fichier, même date, même lecteur ; une pièce illisible est réessayée à chaque passage @param {any} f @param {Piece[]} avant */
const dejaLue = (f, avant) => (f.modifie ? avant.find((p) => !!p.doc && p.id === f.id && p.source === f.source && p.modifie === f.modifie && p.version === f.version) || null : null);
/** toutes les pièces listées sont-elles déjà dans le jeu, et rien d'autre ? @param {any[]} liste @param {Piece[]} avant */
export const memesPieces = (liste, avant) => liste.length === avant.length && liste.every((f) => {
  // valeur tirée du nom (jour d'un export) changée par un renommage : le jeu est refait, sans retéléchargement
  const vue = /** @type {any} */ (dejaLue(f, avant));
  return !!vue && Object.entries(f).every(([k, x]) => k === 'nom' || vue[k] === undefined || vue[k] === x);
});

/**
 * Lit les pièces nouvelles ou changées ; rend les pièces, leurs faits et les paires à écrire.
 * @param {string} at @param {any[]} liste @param {Piece[]} avant pièces du jeu actif @param {any} faits @param {any} [d]
 */
export async function lirePiecesNuits(at, liste, avant, faits, d = {}) {
  /** @type {(Piece & { faits: [string, any][] })[]} */ const pieces = [], lecteur = /** @type {Lecteur} */ (d.lecteur || NUITS);
  /** @type {Map<string, any>} */ const paires = new Map();
  let telecharges = 0;
  for (const f of liste) {
    const { nom, ...base } = f, vue = dejaLue(f, avant);
    if (vue) { pieces.push({ ...vue, ...base, doc: vue.doc, illisible: vue.illisible, faits: vue.doc ? await faits.faitsDuDoc(lecteur.typeDe(f.sorte), vue.doc) : [] }); continue; }
    const octets = await (d.telecharger || telechargerItem)(at, f.id);
    telecharges++;
    const pages = /\.pdf$/i.test(nom) ? await (d.textePdf || (await import('./_pj.js')).textePDFBrut)(octets) : null;
    let lu;
    try {
      lu = lecteur.lire(f, { octets, nom, id: f.id, modifie: f.modifie }, pages);
    } catch (e) { pieces.push({ ...base, doc: null, illisible: String((e && /** @type {any} */ (e).message) || e).slice(0, 160), faits: [] }); continue; }
    // même contenu déjà rangé (copie, fichier déplacé) : le document garde sa première description
    if (!paires.has(lu.doc[0]) && !(await faits.lire([lu.doc[0]])).has(lu.doc[0])) paires.set(lu.doc[0], lu.doc[1]);
    for (const [k, v] of lu.faits) paires.set(k, v);
    pieces.push({ ...base, doc: lu.doc[0], illisible: null, faits: lu.faits });
  }
  return { pieces, paires, telecharges };
}
