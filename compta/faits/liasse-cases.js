// Lot C2-1 (21/12/2026, feuille de route actions 34 et 38) : liste COMMUNE des cases de la liasse IS au régime simplifié
// (config/liasse-cases.json, formulaires DGFiP 2026). FCI et Chelsy (et toute autre société à l'IS) lisent la MÊME liste ;
// seules les valeurs imprimées sont propres à chaque société. Le compteur « N sur N » prend N = taille de cette liste.
// Fonctions pures, aucune valeur propre à une société.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const BRUT = req('../../config/liasse-cases.json');

export const FORMULAIRES_LIASSE_IS = ['2033-A', '2033-B', '2033-C', '2033-D', '2033-E', '2065'];
/** types de valeur d'une case (absent = montant) : liste fermée (lot C2-2a2-z1) */
export const TYPES_CASE = ['montant', 'nombre', 'date', 'coche'];
/** identifiant d'une case : formulaire + code, jamais de montant */
export const idCase = (/** @type {string} */ formulaire, /** @type {string} */ code) => `${formulaire}|${code}`;

/**
 * Contrôle la liste (erreur claire, jamais une liste fausse en silence).
 * @param {{ version: string, minimum: number, cases: { formulaire: string, cadre: string, case: string, libelle: string, type?: string }[] }} d
 */
export function verifierListe(d) {
  if (!d || typeof d.version !== 'string' || !d.version) throw new Error('liasse-cases : version absente');
  if (!Number.isInteger(d.minimum) || d.minimum < 1) throw new Error('liasse-cases : minimum absent');
  if (!Array.isArray(d.cases)) throw new Error('liasse-cases : cases absentes');
  const vus = new Set();
  for (const c of d.cases) {
    if (!c || !FORMULAIRES_LIASSE_IS.includes(c.formulaire)) throw new Error(`liasse-cases : formulaire inconnu (${c && c.formulaire})`);
    for (const k of /** @type {const} */ (['cadre', 'case', 'libelle'])) if (typeof c[k] !== 'string' || !c[k].trim()) throw new Error(`liasse-cases : ${k} vide (${c.formulaire})`);
    if (c.type !== undefined && !TYPES_CASE.includes(c.type)) throw new Error(`liasse-cases : type inconnu (${c.formulaire}|${c.case} : ${c.type})`);
    const id = idCase(c.formulaire, c.case);
    if (vus.has(id)) throw new Error(`liasse-cases : case en double (${id})`);
    vus.add(id);
  }
  if (d.cases.length < d.minimum) throw new Error(`liasse-cases : ${d.cases.length} cases, minimum ${d.minimum}`);
  return d;
}

export const LIASSE_CASES = verifierListe(BRUT);

/**
 * Compteur « N sur N » : statuts = { id de case : { statut, raison } }. Une case de la liste sans statut est comptée « sans raison » ;
 * un statut sur une case hors liste est refusé (jamais un total gonflé). « juste » = statut « juste ».
 * @param {Record<string, { statut: string, raison?: string }>} statuts
 * @param {{ cases: { formulaire: string, case: string }[] }} [liste]
 */
export function compterCases(statuts, liste = LIASSE_CASES) {
  const ids = liste.cases.map((c) => idCase(c.formulaire, c.case));
  const connus = new Set(ids);
  const horsListe = Object.keys(statuts || {}).filter((id) => !connus.has(id)).sort();
  const sansRaison = ids.filter((id) => { const s = statuts && statuts[id]; return !s || (s.statut !== 'juste' && !(s.raison && String(s.raison).trim())); });
  const justes = ids.filter((id) => statuts && statuts[id] && statuts[id].statut === 'juste').length;
  return { justes, total: ids.length, affichage: `${justes} sur ${ids.length}`, sans_raison: sansRaison, hors_liste: horsListe };
}
