// Lot A-5a-4, correction de la 1re relecture « non » (22/12/2026, M4 et M3) : entrées des acquisitions LMNP lues sur les PREUVES, une seule
// définition reprise par le calcul (acquisitions.js › acquisitionsLmnp), par le contrôle (controlerAcquisitions, recalcul indépendant
// des entrées du résultat) et par fin-lmnp.js. Fonctions pures, sans réseau.
//  - complétude des relevés et des comptes rendus : compta/preuves/completude.js, sur les jeux rangés (relevés, gérants) ;
//  - ouverture de l'exercice : compta/preuves/a-nouveaux.js sur le FEC, les règles du bilan, le FEC et la 2033-A de l'an dernier ;
//  - ouverturePrise (M3) : ouverture prouvée égale à la clôture de l'an dernier seulement sans compte « jugé par case »
//    (compteurs.juges_par_case = 0) : un compte jugé par sa case seule peut cacher un à-nouveau compensé dans la case.
// Rien n'est deviné : preuve absente ou illisible = date null, ouverture non prouvée (« à prouver »).
import { createRequire } from 'node:module';
import { relevesJusquau, comptesRendusJusquau } from './completude.js';
import { aNouveauxLmnp } from './a-nouveaux.js';

const req = createRequire(import.meta.url);
const CFG_ALL = req('../../config/fin-lmnp.json');
const VERSION_OUV = CFG_ALL.ouverture.version;
const COMPTEURS_NULS = ['a_prouver', 'ecarts', 'cases_a_prouver', 'cases_ecarts', 'juges_par_case'];

/** ouverture de l'exercice prouvée égale à la clôture de l'an dernier (acquisitions.ouverture_prouvee) : même exercice, même version, statut
 * permis, aucune raison, aucun écart, aucun compte ni case « à prouver », aucun compte jugé par case (M3) ; tolérance (centimes) du statut
 * @param {any} o @param {number} an @param {any} cfg config acquisitions @returns {{ prouve: boolean, statut: string | null, tolerance: number | null }} */
export function ouverturePrise(o, an, cfg) {
  const st = (cfg.ouverture_prouvee || {}).statuts || {}, obj = !!o && typeof o === 'object' && !Array.isArray(o), c = obj ? o.compteurs : null;
  const prouve = obj && o.an === an && o.version === VERSION_OUV && typeof o.statut === 'string' && Object.prototype.hasOwnProperty.call(st, o.statut)
    && Number.isSafeInteger(st[o.statut]) && st[o.statut] >= 0 && Array.isArray(o.raisons) && !o.raisons.length && Array.isArray(o.ecarts) && !o.ecarts.length
    && !!c && typeof c === 'object' && COMPTEURS_NULS.every((k) => c[k] === 0);
  return { prouve, statut: obj && typeof o.statut === 'string' ? o.statut : null, tolerance: prouve ? st[o.statut] : null };
}

/**
 * Entrées des acquisitions recalculées depuis les preuves. Jamais d'exception : preuves illisibles = tout « à prouver ».
 * @param {any} p { releves: valeur du jeu « releves », gerants: { id: valeur du jeu }, sources: sources de gérant (config), biens: ids des
 *   biens de l'entité, declarations: déclarations par bien, ouverture: { reglesBilan, fecPrec, pagePrec }, suivis?: comptes suivis (tests),
 *   relevesSuivant?: { jeu, journal } jeu « releves » de N+1 et lignes de ses relevés par empreinte, gerantsSuivants?: { id: valeur du jeu N+1 } (lot A-5a-5) }
 * @param {{ an: number, fec: any[] | null, journauxOuverture: any }} e
 * @returns {{ relevesCompletsJusquau: string | null, comptesRendusCompletsJusquau: string | null, sansGerant: boolean, ouverture: any, completude: any,
 *   suivantes: { banque: any[], gerant: any[] } }} suivantes : mouvements de N+1 prouvés (lot A-5a-5), lus par la règle de prudence
 */
export function entreesDesPreuves(p, { an, fec, journauxOuverture }) {
  const q = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  // lot A-5a-5 : jeux de N+1 (relevés avec les lignes de leur journal, comptes rendus) ; leurs mouvements prouvés vont à la règle de prudence
  const rel = q.suivis === undefined ? relevesJusquau(q.releves, an, undefined, q.relevesSuivant ?? null) : relevesJusquau(q.releves, an, q.suivis, q.relevesSuivant ?? null);
  const cr = comptesRendusJusquau(q.gerants || {}, Array.isArray(q.sources) ? q.sources : [], an, { biens: q.biens, declarations: q.declarations }, q.gerantsSuivants ?? null);
  const o = q.ouverture && typeof q.ouverture === 'object' ? q.ouverture : {};
  let ouverture = null;
  try { ouverture = aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan: Array.isArray(o.reglesBilan) ? o.reglesBilan : [], fecPrec: o.fecPrec ?? null, pagePrec: o.pagePrec ?? null }); }
  catch { ouverture = null; }
  const { lignes_suivantes: banqueSuivante, ...relSans } = rel, { lignes_suivantes: gerantSuivant, ...crSans } = cr;
  return { relevesCompletsJusquau: rel.date, comptesRendusCompletsJusquau: cr.date, sansGerant: cr.sans_gerant === true, ouverture,
    completude: { releves: { ...relSans, lignes_suivantes: banqueSuivante.length }, comptes_rendus: { ...crSans, lignes_suivantes: gerantSuivant.length } },
    suivantes: { banque: banqueSuivante, gerant: gerantSuivant } };
}
