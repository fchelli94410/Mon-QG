// Lot A25 (22/12/2026) : pièces des nuits louées (config/intermediaires.json › piecesNuits : relevés des réservations Booking et relevés
// fiscaux annuels des plateformes), cherchées dans OneDrive par leur nom, lues une fois et rangées en faits (compta/faits/releves-nuits.js)
// pour le jeu « nuits » (api/_compta_faits_nuits.js). Fichier inchangé (id + date de modification) et lecteur inchangé = rien relu.
// Panne d'OneDrive ou de la base = erreur (rien d'écrit, l'ancien jeu reste). Pièce illisible = dite « illisible », aucune ligne prise.
import { INTERMEDIAIRES, telechargerItem } from './_compta_intermediaires.js';
import { enfants } from './_compta_journal.js';
import { faitsBookingSejours, faitsReleveAnnuel, VERSION_BOOKING_SEJOUR, VERSION_RELEVE_ANNUEL } from '../compta/faits/releves-nuits.js';

/** @typedef {{ source: string, sorte: string, plateforme: string, id: string, modifie: string | null, doc: string | null, version: string, illisible: string | null }} Piece */
const typeDe = (/** @type {string} */ sorte) => (sorte === 'sejours' ? 'booking-sejour' : 'releve-annuel');
const versionDe = (/** @type {string} */ sorte) => (sorte === 'sejours' ? VERSION_BOOKING_SEJOUR : VERSION_RELEVE_ANNUEL);

/** fichiers de l'exercice de chaque source (motif : {an} = année) ; ordre stable @param {string} at @param {number} an @param {any} [d] */
export async function listerPiecesNuits(at, an, d = {}) {
  const cfg = d.piecesNuits || /** @type {any} */ (INTERMEDIAIRES).piecesNuits, lister = d.lister || enfants;
  const out = [];
  for (const s of cfg.sources) {
    if (!['sejours', 'annuel'].includes(s.sorte)) throw new Error('piecesNuits : sorte inconnue');
    const re = new RegExp(s.motif.replaceAll('{an}', String(an))), dossier = `${INTERMEDIAIRES.racine}/${s.dossier.replaceAll('{aa}', String(an).slice(-2))}`;
    // noms rendus par OneDrive en lettres accentuées composées ou décomposées : comparés composés
    const l = (await lister(at, dossier)).filter((/** @type {any} */ f) => re.test(f.nom.normalize('NFC')));
    for (const f of l) out.push({ source: s.id, sorte: s.sorte, plateforme: s.plateforme, id: f.id, nom: f.nom, modifie: f.modifie || null, version: versionDe(s.sorte) });
  }
  return out.sort((a, b) => (`${a.source}|${a.id}` < `${b.source}|${b.id}` ? -1 : 1));
}

/** pièce déjà lue : même fichier, même date, même lecteur ; une pièce illisible est réessayée à chaque passage @param {any} f @param {Piece[]} avant */
const dejaLue = (f, avant) => (f.modifie ? avant.find((p) => !!p.doc && p.id === f.id && p.source === f.source && p.modifie === f.modifie && p.version === f.version) || null : null);
/** toutes les pièces listées sont-elles déjà dans le jeu, et rien d'autre ? @param {any[]} liste @param {Piece[]} avant */
export const memesPieces = (liste, avant) => liste.length === avant.length && liste.every((f) => dejaLue(f, avant));

/**
 * Lit les pièces nouvelles ou changées ; rend les pièces, leurs faits et les paires à écrire.
 * @param {string} at @param {any[]} liste @param {Piece[]} avant pièces du jeu actif @param {any} faits @param {any} [d]
 */
export async function lirePiecesNuits(at, liste, avant, faits, d = {}) {
  /** @type {(Piece & { faits: [string, any][] })[]} */ const pieces = [];
  /** @type {Map<string, any>} */ const paires = new Map();
  let telecharges = 0;
  for (const f of liste) {
    const { nom, ...base } = f, vue = dejaLue(f, avant);
    if (vue) { pieces.push({ ...vue, faits: vue.doc ? await faits.faitsDuDoc(typeDe(f.sorte), vue.doc) : [] }); continue; }
    const octets = await (d.telecharger || telechargerItem)(at, f.id);
    telecharges++;
    const pages = /\.pdf$/i.test(nom) ? await (d.textePdf || (await import('./_pj.js')).textePDFBrut)(octets) : null;
    let lu;
    try {
      lu = f.sorte === 'sejours' ? faitsBookingSejours({ octets, nom, id: f.id, modifie: f.modifie }) : faitsReleveAnnuel(f.plateforme, { octets, nom, id: f.id, modifie: f.modifie }, pages);
    } catch (e) { pieces.push({ ...base, doc: null, illisible: String((e && /** @type {any} */ (e).message) || e).slice(0, 160), faits: [] }); continue; }
    // même contenu déjà rangé (copie, fichier déplacé) : le document garde sa première description
    if (!paires.has(lu.doc[0]) && !(await faits.lire([lu.doc[0]])).has(lu.doc[0])) paires.set(lu.doc[0], lu.doc[1]);
    for (const [k, v] of lu.faits) paires.set(k, v);
    pieces.push({ ...base, doc: lu.doc[0], illisible: null, faits: lu.faits });
  }
  return { pieces, paires, telecharges };
}
