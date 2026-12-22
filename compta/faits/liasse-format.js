// Lot e65-format (22/12/2026, action 65 de la feuille de route) : contrôle du « format » de la liasse IS produite par l'appli :
// chaque case de la liste du bon millésime est présente avec un statut (pas le format de télétransmission).
// Millésime des formulaires DGFiP = année de dépôt = exercice + 1 pour une clôture au 31/12 (ce que suppose casesEntite) ;
// un exercice clos en cours d'année n'est pas couvert. Fonctions pures, aucune valeur propre à une société.
import { LIASSE_CASES, idCase, verifierListe } from './liasse-cases.js';
import { STATUTS_R1 } from './liasse-entite.js';

/**
 * Liste des cases à utiliser pour un exercice : seulement celle de son millésime, sinon une erreur qui nomme la liste manquante.
 * @param {number} exercice @param {{ millesime?: number, cases: { formulaire: string, case: string }[] }} [liste]
 * @returns {{ liste: any } | { erreur: string }}
 */
export function listePourExercice(exercice, liste = LIASSE_CASES) {
  if (!Number.isInteger(exercice)) return { erreur: `exercice illisible (${JSON.stringify(exercice)}) : un nombre entier attendu` };
  if (!liste || !Number.isInteger(liste.millesime)) return { erreur: 'liste des cases sans millésime (config/liasse-cases.json)' };
  if (liste !== LIASSE_CASES) { try { verifierListe(/** @type {any} */ (liste)); } catch (e) { return { erreur: `liste des cases invalide : ${/** @type {Error} */ (e).message}` }; } }
  const voulu = exercice + 1;
  if (liste.millesime === voulu) return { liste };
  if (voulu > liste.millesime) return { erreur: `liste des cases du millésime ${voulu} pas encore écrite (formulaires DGFiP de ${voulu}) : seule celle du millésime ${liste.millesime} existe` };
  return { erreur: `pas de liste pour le millésime ${voulu} : seule celle du millésime ${liste.millesime} existe` };
}

/**
 * Contrôle une liasse produite (sortie de casesEntite : { cases: { [formulaire|case]: { statut } } }) contre la liste de son exercice.
 * @param {any} produite @param {number} exercice @param {any} [liste]
 * @returns {{ ok: boolean, erreur: string|null, total: number, absentes: string[], sans_statut: string[], hors_liste: string[] }}
 */
export function controleFormat(produite, exercice, liste = LIASSE_CASES) {
  const vide = { total: 0, absentes: [], sans_statut: [], hors_liste: [] };
  const l = listePourExercice(exercice, liste);
  if ('erreur' in l) return { ok: false, erreur: l.erreur, ...vide };
  const cases = produite && produite.cases;
  if (!cases || typeof cases !== 'object' || Array.isArray(cases)) return { ok: false, erreur: 'liasse produite illisible : objet « cases » attendu', ...vide };
  const ids = l.liste.cases.map((/** @type {any} */ c) => idCase(c.formulaire, c.case)), connus = new Set(ids);
  const absentes = ids.filter((id) => !(id in cases));
  const sansStatut = ids.filter((id) => id in cases && !(cases[id] && STATUTS_R1.includes(cases[id].statut)));
  const horsListe = Object.keys(cases).filter((id) => !connus.has(id)).sort();
  const ok = !absentes.length && !sansStatut.length && !horsListe.length;
  return { ok, erreur: null, total: ids.length, absentes, sans_statut: sansStatut, hors_liste: horsListe };
}

/**
 * Lot e65-branche : résultat de controleFormat en une ligne courte, nombres avant toute liste (journal public coupé à 160 caractères).
 * @param {{ ok?: boolean, erreur?: string | null, absentes?: string[], sans_statut?: string[], hors_liste?: string[] } | null | undefined} f
 */
export function texteFormat(f) {
  if (!f || typeof f !== 'object') return 'contrôle de format illisible';
  if (f.erreur) return String(f.erreur);
  if (f.ok === true) return 'ok';
  const n = (/** @type {any} */ x) => (Array.isArray(x) ? x.length : 0);
  return `incomplet : ${n(f.absentes)} absente(s), ${n(f.sans_statut)} sans statut, ${n(f.hors_liste)} hors liste`;
}
