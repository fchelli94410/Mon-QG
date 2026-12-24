// Lot A26j-1 (étape 26) : lecture des cases LMNP du journal (clé base-cases-lmnp:<an>, écrite par api/_compta_journal_lmnp.js avec le journal,
// sous le même calcul), pour chercher_base table « liasse ». Montrées à côté de la case, jamais à la place de son statut ni de son montant.
// À jour = même liasse, mêmes versions du code, mêmes choix « sans justificatif » que ceux d'aujourd'hui ; sinon aucun montant n'est rendu.
import { CLES, CLE_DECISIONS, VERSIONS, empreinte } from './_compta_journal_lmnp.js';
import { lireGroupe } from './_compta_base.js';
import { VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';

/** @param {any} depot @param {number} an @param {string | null | undefined} liasseMaj date de la liasse rendue
 * @returns {Promise<any>} { etat: 'a-jour' | 'pas-calcule' | 'a-recalculer' | 'journal-en-erreur' | 'lecture-ratee', maj?, cases?, … } */
export async function casesRangees(depot, an, liasseMaj) {
  /** @type {any} */ let v, choix;
  try { const cles = [CLES(an)[2], CLE_DECISIONS(an)], m = await lireGroupe(depot, cles); [v, choix] = cles.map((k) => m.get(k) ?? null); } catch { return { etat: 'lecture-ratee' }; }
  if (!v) return { etat: 'pas-calcule' };
  const maj = v.maj ?? null, s = v.sources;
  if (v.erreur) return { etat: 'journal-en-erreur', maj };
  const aJour = liasseMaj && v.liasse_maj === liasseMaj && v.version === VERSION_CASES_LMNP && s && empreinte(s.versions) === empreinte(VERSIONS) && s.decisions_sha === empreinte(choix) && v.cases && typeof v.cases === 'object';
  if (!aJour) return { etat: 'a-recalculer', maj };
  return { etat: 'a-jour', maj, cases: v.cases, non_rendues: v.non_rendues, sans_case: v.sans_case, manques: v.manques };
}

/** lignes de la table « liasse » avec, sur chaque case de la 2033-B lue au journal, son champ « journal » (centimes)
 * @param {any} depot @param {number} an @param {any} l base-liasse rendue @param {any[]} lignes @returns {Promise<{ lignes: any[], cases_journal: any }>} */
export async function joindreCases(depot, an, l, lignes) {
  const { cases = {}, ...reste } = await casesRangees(depot, an, l.maj);
  return { lignes: lignes.map((x) => (x.formulaire === '2033-B' && Object.hasOwn(cases, x.case) ? { ...x, journal: cases[x.case] } : x)), cases_journal: reste };
}
