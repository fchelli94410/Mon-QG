// Lot SJ-2b (23/12/2026) : op POST recherchepapier de api/compta.js, réservée au robot « Classement » (api/_compta_acces.js).
// Range le résultat final de la recherche des papiers d'un exercice (compta/preuves/recherche-papier.js, schéma fermé) sous une
// seule clé, recherche-papier:<an>, datée par le serveur, remplacée en entier à chaque passage, relue après l'écriture.
// Réponse : un compte ou un code ; jamais un identifiant, une empreinte ni un message d'erreur brut.
import { createRequire } from 'node:module';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { controlerRecherche } from '../compta/preuves/recherche-papier.js';
import { controlerRechercheImmo } from '../compta/preuves/recherche-immo.js';

// En deux temps : lu en une seule ligne, le fichier n'est pas embarqué par Vercel
const req = createRequire(import.meta.url);
const JUGE = req('../config/pieces-juge.json');
export const CLE_RECHERCHE = 'recherche-papier:';
/** JSON à clés triées : la base peut rendre les clés d'un objet dans un autre ordre @param {any} v @returns {string} */
const trie = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/** @param {any} b { an, resultat } @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} [o] @returns {Promise<{ ok: true, lignes: number } | { ok: false, code: string }>} */
export async function rangerRecherche(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  if (!b || typeof b !== 'object' || Object.keys(b).sort().join() !== 'an,resultat' || !Number.isInteger(b.an) || b.an < 2000 || b.an > 2100 || !controlerRecherche(b.resultat, JUGE)) return { ok: false, code: 'schema' };
  try {
    await porte();
  } catch (e) { // sauvegarde trop vieille : un nouvel essai n'y change rien ; sauvegarde impossible à vérifier : passager
    return { ok: false, code: /** @type {any} */ (e)?.status === 423 && !/impossible de vérifier/.test(String(/** @type {any} */ (e)?.message)) ? 'sauvegarde' : 'ecriture' };
  }
  try {
    const cle = CLE_RECHERCHE + b.an, valeur = { ...b.resultat, le: maintenant() };
    await depot.etatEcrire(cle, valeur);
    return trie(await depot.etatLire(cle)) === trie(valeur) ? { ok: true, lignes: valeur.lignes.length } : { ok: false, code: 'ecriture' };
  } catch { return { ok: false, code: 'ecriture' }; }
}

// Lot recherche-immo-2 (28/12/2026, étape 77, D2) : op POST rechercheimmo, réservée au robot « Classement ». Recherche des papiers
// d'achat par bien (compta/preuves/recherche-immo.js, schéma fermé) rangée sous recherche-immo:<an>, datée, relue après l'écriture.
// Réponse : un compte de biens ou un code ; jamais un identifiant ni un nom.
const PAPIERS_ACHAT = req('../config/papiers-achat.json');
export const CLE_RECHERCHE_IMMO = 'recherche-immo:';
/** @param {any} b { an, resultat } @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} [o] @returns {Promise<{ ok: true, biens: number } | { ok: false, code: string }>} */
export async function rangerRechercheImmo(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  if (!b || typeof b !== 'object' || Object.keys(b).sort().join() !== 'an,resultat' || !Number.isInteger(b.an) || b.resultat?.an !== b.an || !controlerRechercheImmo(b.resultat, PAPIERS_ACHAT)) return { ok: false, code: 'schema' };
  try {
    await porte();
  } catch (e) {
    return { ok: false, code: /** @type {any} */ (e)?.status === 423 && !/impossible de vérifier/.test(String(/** @type {any} */ (e)?.message)) ? 'sauvegarde' : 'ecriture' };
  }
  try {
    const cle = CLE_RECHERCHE_IMMO + b.an, valeur = { ...b.resultat, le: maintenant() };
    await depot.etatEcrire(cle, valeur);
    return trie(await depot.etatLire(cle)) === trie(valeur) ? { ok: true, biens: valeur.biens.length } : { ok: false, code: 'ecriture' };
  } catch { return { ok: false, code: 'ecriture' }; }
}
