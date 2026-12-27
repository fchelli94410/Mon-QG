// Lot A77g6a-1 (étape 77, 27/12/2026) : lecture pour la preuve de la recherche des dettes au 31/12 (compta/preuves/recherche-dettes.js),
// en lecture seule : pièces rangées sous l'année suivante (domaine lmnp seulement : poids et vie privée), fichiers rangés de l'exercice et
// de l'année suivante (clés base-pieces, jamais par l'index seul), listes des fichiers suivis avec leur date (maj), dossiers annuels lus
// dans la config des biens. Une base sans lecture par préfixe = fichiers rangés non lus (null) ; toute panne lève : l'appelant le dit.
// Lot A77g6a-4 : jeu actif « releves » de l'année suivante (relevés enchaînés jusqu'au seuil) ; base sans faits = jeu absent (null, cause dite).
import { piecesDeLAnnee, faitsDe } from './_compta_base.js';
import { LMNP } from './_config.js';
import { estLocataire } from './_locataires.js';
import { LISIBLE } from './_pieces.js';

const DOMAINE = 'lmnp';
/** dossiers des biens qui dépendent de l'année @param {number} a @returns {string[]} */
const dossiersAnnuels = (a) => (LMNP.biens || []).flatMap((/** @type {any} */ b) => (b.dossiers || []).filter((/** @type {any} */ d) => typeof d === 'function').map((/** @type {any} */ d) => String(d(a))));

/**
 * @param {any} depot dépôt de la base (etatPrefixe, etatLireMaj) @param {number} an exercice clos @param {{ maintenant?: () => Date }} [o]
 * @returns {Promise<{ pieces: any[], ranges: Record<string, any[] | null>, listes: Record<string, { valeur: any, maj: string } | null>, dossiers: Record<string, string[]>, releves: any, lisible: (nom: string) => boolean, locataire: (f: any) => boolean, maintenant: string }>}
 */
export async function lireSuite(depot, an, { maintenant = () => new Date() } = {}) {
  const annees = [an, an + 1], parListe = typeof depot.etatPrefixe === 'function', faits = faitsDe(depot);
  const [pieces, rangesLus, listesLues, releves] = await Promise.all([
    piecesDeLAnnee(depot, an + 1, DOMAINE),
    parListe ? Promise.all(annees.map((a) => depot.etatPrefixe(`base-pieces:${DOMAINE}:${a}:`))) : Promise.resolve(null),
    Promise.all(annees.map((a) => { if (typeof depot.etatLireMaj !== 'function') throw new Error('listes des fichiers suivis non lues'); return depot.etatLireMaj(`pieces-liste:${DOMAINE}:${a}`); })),
    faits ? faits.jeuActif('releves', an + 1) : Promise.resolve(null)]);
  return {
    pieces,
    ranges: Object.fromEntries(annees.map((a, i) => [String(a), rangesLus ? rangesLus[i] : null])),
    listes: Object.fromEntries(annees.map((a, i) => [String(a), listesLues[i] ? { valeur: listesLues[i].valeur, maj: listesLues[i].maj } : null])),
    dossiers: Object.fromEntries(annees.map((a) => [String(a), dossiersAnnuels(a)])),
    releves: releves ? releves.valeur ?? null : null,
    lisible: (nom) => LISIBLE.test(nom), locataire: estLocataire, maintenant: maintenant().toISOString(),
  };
}
