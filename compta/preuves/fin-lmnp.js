// Lot A-5a-1a (21/12/2026, feuille de route LMNP, actions 57, 58 et 25) : lecture des sources dans les faits pour les 3 modules,
// pas encore appelée par le serveur (branchement dans le recalcul des liens et fraîcheur au lot A-5a-1b). Lectures seules :
//  - FEC de l'an dernier : faits « fec » du jeu actif de l'exercice précédent (nombre de faits = lignes du jeu, sinon non pris) ;
//  - jeu « nuits » actif de l'exercice (robot « Comptes intermédiaires ») ;
//  - page 2033-A de la plaquette de l'an dernier (base-juge-liasse-prec › page_2033a) et pages du juge de l'exercice (renvoi
//    « cédées », diminutions de la 2033-C), rangées par le robot « Classement ».
// Aucun calcul ici : a-nouveaux.js, cessions.js, part-privee.js.
import { createRequire } from 'node:module';
import { aNouveauxLmnp } from './a-nouveaux.js';
import { cessionsLmnp } from './cessions.js';
import { partPriveeLmnp } from './part-privee.js';
import { lireLignesCodes, lireRenvois, RANGEES_2033C, CODES_RENVOIS } from './liasse-pages.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json');

/** valeurs de la liasse déposée de l'exercice pour la comparaison des cessions ; une valeur non lue = juge non lu (null) @param {any} pages */
function jugeCessions(pages) {
  if (!pages || typeof pages['2033-A'] !== 'string' || typeof pages['2033-C'] !== 'string') return null;
  const r = lireRenvois(pages['2033-A'], CODES_RENVOIS), c = lireLignesCodes(pages['2033-C'], RANGEES_2033C);
  const code = String(CFG.cessions.code_cedees), dims = /** @type {string[]} */ (CFG.cessions.codes_diminutions);
  if (r.illisibles.includes(code) || !(code in r.cases) || dims.some((k) => c.illisibles.includes(k) || !(k in c.cases))) return null;
  return { cedees: r.cases[code], diminutions: Object.fromEntries(dims.map((k) => [k, c.cases[k]])) };
}

/**
 * @param {{ fx: any, an: number, fec: any[] | null, lignes: any[] | null, precA: string | null, pages: Record<string, string> | null,
 *   journauxOuverture: string[], reglesBilan: any[], biens?: Record<string, any> }} e  biens : config/fin-lmnp.json › part_privee.biens
 */
export async function finLmnpBase({ fx, an, fec, lignes, precA, pages, journauxOuverture, reglesBilan, biens = CFG.part_privee.biens }) {
  /** @type {string[]} */ const erreurs = [];
  let fecPrec = null, nuits = null;
  if (fx) {
    try {
      const a = await fx.jeuActif('fec', an - 1);
      if (a && a.valeur && a.valeur.doc) {
        const fs = await fx.faitsDuDoc('fec', a.valeur.doc, { max: 50000 });
        if (Number.isInteger(a.valeur.lignes) && fs.length === a.valeur.lignes) fecPrec = fs.map((/** @type {[string, any]} */ [, v]) => v);
        else erreurs.push('FEC de l\'an dernier : nombre de faits différent des lignes du jeu, non pris pour juge');
      }
    } catch (x) { erreurs.push(`FEC de l'an dernier non lu (${String(/** @type {any} */ (x).message || x).slice(0, 80)})`); }
    try { const n = await fx.jeuActif('nuits', an); nuits = n && n.valeur ? n.valeur : null; } catch { erreurs.push('jeu « nuits » non lu'); }
  }
  const ouverture = aNouveauxLmnp({ an, fec, journauxOuverture, reglesBilan, fecPrec, pagePrec: precA });
  const cessions = cessionsLmnp({ an, lignes, fec, journauxOuverture, actes: (CFG.cessions.actes || {})[String(an)] || [], juge: jugeCessions(pages) });
  const part_privee = Object.fromEntries(Object.entries(biens).map(([b, cfg]) => [b, partPriveeLmnp({ an, bien: b, nuits, fec, cfg })]));
  return { ouverture, cessions, part_privee, erreurs };
}
