// Lot g4-verdicts-1 (étape 77, g4, 27/12/2026) : code de cause d'une unité « pièce attendue » du journal LMNP (liste fermée
// config/causes.json). Le code vient de l'état lu : verdict posé sur l'unité par le classement (trancherPieces), verdict unique du
// jeu de verdicts, pièces des deux, et trois textes fixes exportés par le juge (verdicts.js). Jamais un texte assemblé relu, jamais
// montant_ocr lu (seulement verdictVerifie). Tout état non prévu = controle-non-fait ou cause-inconnue, qui bloquent. Fonction pure.
import { AUCUNE_PIECE, DOMAINES, LIGNE_ILLISIBLE } from './verdicts.js';
import { verdictVerifie } from './piece-verifiee.js';

const liste = (/** @type {any} */ p) => Array.isArray(p) && p.every((x) => typeof x === 'string');
const memes = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

/**
 * code de cause d'une unité classée « pièce attendue » (ligne entière ou part de carte) ; null hors de ce statut
 * @param {any} u unité du classement @param {any} verdicts jeu de verdicts ({ ok, parLigne }) @returns {string | null}
 */
export function codePieceAttendue(u, verdicts) {
  if (!u || u.statut !== 'piece-attendue') return null;
  if (!verdicts || verdicts.ok !== true || !(verdicts.parLigne instanceof Map)) return 'controle-non-fait';
  const vs = verdicts.parLigne.get(String(u.id)) || [];
  if (vs.length !== 1 || !vs[0] || typeof u.verdict !== 'string' || vs[0].verdict !== u.verdict) return 'controle-non-fait';
  const v = vs[0], vp = v.pieces;
  if (!liste(vp) || !liste(u.pieces) || !memes(vp, u.pieces) || typeof v.raison !== 'string') return 'controle-non-fait';
  if (v.verdict === 'annule') return 'remboursement-possible';
  if (v.verdict === 'reliee') return verdictVerifie(v) ? 'controle-non-fait' : 'montant-incertain';
  if (v.verdict !== 'a-prouver') return 'controle-non-fait'; // perso sans entité, ou verdict hors liste
  if (v.raison.startsWith(AUCUNE_PIECE)) return vp.length ? 'controle-non-fait' : 'nature-non-lue';
  if (vp.length) return v.raison.startsWith(DOMAINES) ? 'autre-regime' : 'paiement-non-trouve';
  return v.raison === LIGNE_ILLISIBLE ? 'controle-non-fait' : 'cause-inconnue';
}
