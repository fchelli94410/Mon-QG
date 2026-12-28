// Lot grand-livre-papiers-1 (étape 48) : papiers reliés à des écritures, pour l'ouverture d'une case (api/_compta_cases_locations.js) et le grand
// livre (api/_compta_grand_livre.js). Fiches lues en un appel, borné : un papier protégé n'a ni nom ni identifiant, une fiche en échec ou muette
// est dite, jamais « aucun papier ». Quel papier : compta/preuves/ouverture-cases-lmnp.js. Lecture seule.
import { idPieceOk, pieceProtegee } from './_compta_pieces.js';
import { PAPIER } from '../compta/preuves/ouverture-cases-lmnp.js';

const DELAI_FICHES_MS = 5000; // plus court que le délai des écrans : fiches muettes = écritures montrées, papiers non lus

/** { ids } ou { dit } de chaque écriture → ce que l'écran montre, dans le même ordre
 * @param {any[]} papiers @param {any} depot @param {{ delaiMs?: number, nonLus: string }} o
 * @returns {Promise<{ lus: ({ id: string, nom: string | null } | { dit: string })[][], non_lus: boolean }>} */
export async function lirePapiers(papiers, depot, { delaiMs = DELAI_FICHES_MS, nonLus }) {
  const ids = [...new Set(papiers.flatMap((p) => p.ids || []).filter(idPieceOk))];
  /** @type {any} */ let t;
  const muettes = new Promise((ok) => { t = setTimeout(() => ok(null), delaiMs); });
  const fiches = ids.length ? await Promise.race([Promise.resolve().then(() => depot.lire(ids)).catch(() => null), muettes]) : new Map();
  clearTimeout(t);
  const un = (/** @type {string} */ id) => { const f = fiches.get(id); return !f ? { dit: PAPIER.fiche } : pieceProtegee(f) ? { dit: PAPIER.protege } : { id, nom: f.nom || null }; };
  const uneFois = (/** @type {any[]} */ l) => l.filter((x, i) => !x.dit || l.findIndex((y) => y.dit === x.dit) === i);
  return { lus: papiers.map((p) => (!p.ids ? [{ dit: p.dit }] : fiches ? uneFois(p.ids.map(un)) : [{ dit: nonLus }])), non_lus: !fiches };
}
