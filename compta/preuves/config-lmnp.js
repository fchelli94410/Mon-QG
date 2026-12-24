// Lot A-5a-3 (correction de la 1re relecture « non », M1, 22/12/2026) : UNE définition de la liste des biens dont la quote-part n'est
// pas prouvée (config/intermediaires.json › piecesBiens.quotePartAProuver), partagée par api/_compta_base.js (liasse) et
// compta/preuves/fin-lmnp.js (acquisitions). Rien par défaut : config absente = undefined (acquisitions.js › quote-part-non-fournie),
// jamais une liste vide qui dirait « tout est prouvé ».
import { createRequire } from 'node:module';
import { LMNP_BRUT } from '../../api/_brut.js';

const req = createRequire(import.meta.url);

/** liste lue telle quelle ; absente = undefined @param {any} inter contenu de config/intermediaires.json @returns {any} */
export function quotePartDe(inter) {
  const p = inter && typeof inter === 'object' ? inter.piecesBiens : undefined;
  return p && typeof p === 'object' ? p.quotePartAProuver : undefined;
}
export const QUOTE_PART_A_PROUVER = quotePartDe(req('../../config/intermediaires.json'));
export const BIENS_LMNP = LMNP_BRUT.biens || [];

/** ids des biens à quote-part non prouvée ; liste absente ou illisible = TOUS les biens (prudence), jamais aucun
 * @param {any[]} biens @param {any} q @returns {string[]} */
export function biensAQuotePart(biens, q) {
  const bs = Array.isArray(biens) ? biens : [];
  if (!Array.isArray(q)) return bs.map((b) => b.id);
  return bs.filter((b) => q.includes(b.nomCourt) || q.includes(b.nom) || q.includes(b.id)).map((b) => b.id);
}
