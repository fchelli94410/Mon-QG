// Lot 63h (24/12/2026) : enregistrer ce qu'une personne a choisi, mécanique unique des lots EC-1, EC-4 et 63h, sortie de _compta_ecarts.js.
// Porte d'écriture, file, puis relecture et recontrôle à chaque essai ; écriture seulement si la clé n'a pas changé depuis sa lecture ;
// réponse perdue : dit enregistré seulement si tous nos changements sont dans l'historique relu. Tout ou rien.
import { depotSupabase } from './_pieces.js';
import { enFile, porteEcriture } from './_porte.js';
import { trie } from '../compta/preuves/ecarts-constates.js';

const ESSAIS = 5;
/** une lecture de la base en échec se distingue d'une erreur du programme @template T @param {Promise<T>} p @returns {Promise<T>} */
const lecture = (p) => p.catch(() => { throw Object.assign(new Error('lecture'), { lecture: true }); });
export const valeurDe = (/** @type {any} */ lu) => (lu ? lu.valeur : null);

/** @typedef {{ statut: number, code: string | null, id?: string | null, ecrits?: string[], essais: number }} Rendu */
/** @param {{ cle: string, source: string | null, preparer: (range: any, source: any, le: string) => any }} d @param {any} o @returns {Promise<Rendu>} */
async function ranger({ cle, source, preparer }, o) {
  const depot = o.depot || depotSupabase();
  for (let essais = 1; essais <= ESSAIS; essais++) {
    const [lu, liste] = await lecture(Promise.all([depot.etatLireMaj(cle), source ? depot.etatLireMaj(source) : null]));
    const r = preparer(valeurDe(lu), valeurDe(liste), (o.maintenant || (() => new Date().toISOString()))());
    if (r.code) return { statut: r.statut, code: r.code, id: r.id, essais };
    const fait = { statut: 200, code: null, ecrits: r.entrees.map((/** @type {any} */ x) => x.id), essais };
    if (!r.entrees.length) return fait;
    let ecrit;
    try { ecrit = await depot.etatEcrireSi(cle, r.valeur, lu ? lu.maj : null); } catch { // réponse perdue ? tous nos changements sont dans l'historique, ou rien n'est dit enregistré
      const relu = valeurDe(await lecture(depot.etatLireMaj(cle)));
      const connus = new Set(relu && Array.isArray(relu.historique) ? relu.historique.map(trie) : []);
      ecrit = r.entrees.every((/** @type {any} */ x) => connus.has(trie(x)));
      if (!ecrit) return { statut: 503, code: 'ecriture-ratee', essais };
    }
    if (ecrit) return fait;
  }
  return { statut: 503, code: 'occupe', essais: ESSAIS };
}

/**
 * @param {{ cle: string, source: string | null, preparer: (range: any, source: any, le: string) => any }} d cle : ce qui s'écrit ; source : ce que la personne a lu, null = pas
 *   relue ; preparer : { statut, code, id? } ou { valeur, entrees: [{ id, … }] }, entrees vides = déjà rangé
 * @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} o remplacés par les essais @returns {Promise<Rendu>}
 */
export async function enregistrerChoix(d, o) {
  try { await (o.porte || porteEcriture)(); } catch { return { statut: 423, code: 'sauvegarde', essais: 0 }; }
  try { return await enFile(d.cle, () => ranger(d, o)); } catch (e) { return /** @type {any} */ (e)?.lecture ? { statut: 503, code: 'lecture-ratee', essais: 0 } : { statut: 500, code: 'erreur', essais: 0 }; }
}
