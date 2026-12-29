// Lot valider-societe-1 (étape 48, cas : docs/lancements/LOT-valider-societe-1.json) : empreinte des réglages que lit le journal d'une société.
// Écrite dans la trace du dernier calcul complet (api/_compta_journal_entite.js), refaite par l'écran (api/_compta_valider.js) : un réglage
// changé sans nouvelle version du journal n'est donc jamais dit « à jour ». Liste fermée, tenue par un essai qui suit les imports du calcul.
// Hors liste : config/liasses-deposees.json, réglage privé dont le calcul d'une société ne lit rien (textes des prêts de la location meublée).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { refConfig } from '../faits/don-fait.js';

const req = createRequire(import.meta.url);
export const FICHIERS = Object.freeze(/** @type {Record<string, any>} */ ({
  'journal-entites.json': req('../../config/journal-entites.json'), 'classement-entites.json': req('../../config/classement-entites.json'), 'liasse_is.json': req('../../config/liasse_is.json'), 'liasse-cases.json': req('../../config/liasse-cases.json'),
  'decisions-compta.json': req('../../config/decisions-compta.json'), 'lecteurs.json': req('../../config/lecteurs.json'), 'comptes-suivis.json': req('../../config/comptes-suivis.json'),
  'ouverture-entites.json': req('../../config/ouverture-entites.json'), 'ouverture-lue.json': req('../../config/ouverture-lue.json'), 'formats-releves.json': req('../../config/formats-releves.json') }));

/** toute référence « ref » écrite dans les réglages de la société (donateurs, titulaire des titres, associés…), où qu'elle soit, dans l'ordre @param {any} x @returns {any[]} */
const refsDe = (x) => (!x || typeof x !== 'object' ? [] : Object.entries(x).flatMap(([k, v]) => (k === 'ref' ? [v] : refsDe(v))));

/** @param {string} E société, en majuscules @param {Record<string, any>} [fichiers] @param {(ref: any) => string | null} [resoudre] remplacés par les tests */
export function empreinteReglagesSociete(E, fichiers = FICHIERS, resoudre = refConfig) {
  return createHash('sha256').update(JSON.stringify([E, fichiers, refsDe(fichiers['journal-entites.json'].entites[E]).map((r) => [r, resoudre(r)])])).digest('hex');
}
