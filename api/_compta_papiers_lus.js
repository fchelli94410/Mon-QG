// Lot grand-livre-papiers-1 (étape 48) : papiers reliés à des écritures, pour l'ouverture d'une case (api/_compta_cases_locations.js) et le grand
// livre (api/_compta_grand_livre.js). Fiches lues en un appel, borné : un papier protégé n'a ni nom ni identifiant, une fiche en échec ou muette
// est dite, jamais « aucun papier ». Quel papier : compta/preuves/ouverture-cases-lmnp.js. Lecture seule.
// Lot grand-livre-papiers-2 : même chose pour le grand livre d'une société (compta/preuves/papiers-entite.js), fiches « doc: » de la base des faits.
import { idPieceOk, pieceProtegee } from './_compta_pieces.js';
import { FORME } from './_faits.js';
import { estLocataire } from './_locataires.js';
import { DITS } from '../compta/preuves/papiers-entite.js';
import { PAPIER } from '../compta/preuves/ouverture-cases-lmnp.js';

const DELAI_FICHES_MS = 5000; // plus court que le délai des écrans : fiches muettes = écritures montrées, papiers non lus

const uneFois = (/** @type {any[]} */ l) => l.filter((x, i) => !x.dit || l.findIndex((y) => y.dit === x.dit) === i);
/** fiches lues en un appel borné ; null = en échec ou muettes @param {string[]} cles @param {(l: string[]) => Promise<any>} lire @param {number} delaiMs @returns {Promise<Map<string, any> | null>} */
async function fichesLues(cles, lire, delaiMs) {
  if (!cles.length) return new Map();
  /** @type {any} */ let t;
  const muettes = new Promise((ok) => { t = setTimeout(() => ok(null), delaiMs); });
  try { const m = await Promise.race([Promise.resolve().then(() => lire(cles)).catch(() => null), muettes]); return m instanceof Map ? m : null; } finally { clearTimeout(t); }
}

/** { ids } ou { dit } de chaque écriture → ce que l'écran montre, dans le même ordre
 * @param {any[]} papiers @param {any} depot @param {{ delaiMs?: number, nonLus: string }} o
 * @returns {Promise<{ lus: ({ id: string, nom: string | null } | { dit: string })[][], non_lus: boolean }>} */
export async function lirePapiers(papiers, depot, { delaiMs = DELAI_FICHES_MS, nonLus }) {
  const ids = [...new Set(papiers.flatMap((p) => p.ids || []).filter(idPieceOk))];
  const fiches = await fichesLues(ids, (l) => depot.lire(l), delaiMs);
  const un = (/** @type {string} */ id) => { const f = fiches && fiches.get(id); return !f ? { dit: PAPIER.fiche } : pieceProtegee(f) ? { dit: PAPIER.protege } : { id, nom: f.nom || null }; };
  return { lus: papiers.map((p) => (!p.ids ? [{ dit: p.dit }] : fiches ? uneFois(p.ids.map(un)) : [{ dit: nonLus }])), non_lus: !fiches };
}

/** papiersEntite() → ce que l'écran montre : { doc, nom } ouvrable par vue=piece-doc, ou { dit } ; la phrase d'un groupe est dite avant ses papiers
 * @param {Record<string, any[]>} parNum @param {(cles: string[]) => Promise<Map<string, any>>} lire @param {{ delaiMs?: number }} [o]
 * @returns {Promise<{ papiers: Record<string, ({ doc: string, nom: string | null } | { dit: string })[]>, papiers_non_lus: boolean }>} */
export async function lirePapiersEntite(parNum, lire, { delaiMs = DELAI_FICHES_MS } = {}) {
  const cles = [...new Set(Object.values(parNum).flat().flatMap((g) => g.docs || []))].filter((c) => FORME.doc.test(c)), fiches = await fichesLues(cles, lire, delaiMs);
  const un = (/** @type {string} */ doc) => { const f = fiches && fiches.get(doc); return !f || !Array.isArray(f.sources) || typeof f.sources[0] !== 'string' || !idPieceOk(f.sources[0]) ? { dit: PAPIER.fiche } : estLocataire({ nom: f.nom }) ? { dit: PAPIER.protege } : { doc, nom: (typeof f.nom === 'string' && f.nom.trim()) || null }; };
  const groupe = (/** @type {any} */ g) => (g.dit ? [g] : g.docs.length && !fiches ? [{ dit: PAPIER.nonLusPage }, ...(g.lu ? [{ dit: DITS.lu }] : [])] : [...(g.avant ? [{ dit: g.avant }] : []), ...uneFois(g.docs.map(un)), ...(g.lu ? [{ dit: DITS.lu }] : [])]);
  return { papiers: Object.fromEntries(Object.entries(parNum).map(([n, l]) => [n, l.flatMap(groupe)])), papiers_non_lus: !fiches };
}
