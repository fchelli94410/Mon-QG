// Lot A77t (étape 77, a11, 24/12/2026) : affectation du résultat de N-1 d'une location meublée (entreprise individuelle) en écriture
// distincte du 1er janvier, après les à-nouveaux. Choix « affectation-resultat-exploitant-individuel » (config/decisions-compta.json :
// CGI art. 38-2, PCG art. 112-2) : bénéfice = débit 120 / crédit du compte de l'exploitant ; perte = débit de l'exploitant / crédit 129 ;
// résultat nul = rien. Le résultat est la ligne MARQUÉE « resultat_n1 » par compta/faits/journal.js › aNouveauxDuFec (classes 6 et 7 du
// FEC de N-1) ; une autre ligne de la classe 12 (120 ou 129 ancien repris du bilan) = rien d'écrit, « affectation-a-prouver » : jamais
// un vieux résultat pris pour celui de N-1, jamais deux résultats sommés. Lignes « a-prouver » : le résultat vient du FEC du cabinet.
// Cas : docs/lancements/LOT-A77t.json. Fonction pure ; branchement : api/_compta_journal_lmnp.js.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {any} */ const REG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_AFFECTATION = 'affectation-1';
export const RAISON_AFFECTATION = 'résultat de N-1 repris des à-nouveaux (FEC de l\'an dernier), non prouvé';
export const CODES_AFFECTATION = Object.freeze(['affectation-a-prouver', 'affectation-sans-destination', 'affectation-sans-a-nouveaux']);
const montant = (/** @type {any} */ x) => Number.isSafeInteger(x) && x >= 0;
const compte = (/** @type {any} */ c) => typeof c === 'string' && /^\d{3,}$/.test(c);

/**
 * @param {{ an: number, ouvertures: any[] | null | undefined, exploitant: any, journal?: any }} e ouvertures : à-nouveaux de
 *   aNouveauxDuFec (null = FEC de N-1 absent ou illisible) ; exploitant : compte de l'exploitant (config du journal)
 * @returns {{ version: string, od: any[], codes: { code: string }[] }}
 */
export function odAffectation({ an, ouvertures, exploitant, journal = REG.journal_od }) {
  const rien = (/** @type {string | null} */ code) => ({ version: VERSION_AFFECTATION, od: [], codes: code ? [{ code }] : [] });
  if (!Array.isArray(ouvertures)) return rien(null);
  const marquees = ouvertures.filter((o) => o && o.resultat_n1 === true);
  const autres = ouvertures.filter((o) => o && o.resultat_n1 !== true && /^12/.test(String(o.compte ?? '')));
  if (!marquees.length) return rien(autres.length ? 'affectation-a-prouver' : null);
  if (marquees.length > 1 || autres.length) return rien('affectation-a-prouver');
  const m = marquees[0], d = m.debit || 0, k = m.credit || 0;
  const benefice = m.compte === '120000' && d === 0 && k > 0, perte = m.compte === '129000' && k === 0 && d > 0;
  if (m.aux != null || !montant(d) || !montant(k) || (!benefice && !perte)) return rien('affectation-a-prouver');
  if (!compte(exploitant)) return rien('affectation-sans-destination');
  if (typeof journal !== 'string' || !/^[A-Z0-9]{2,6}$/.test(journal)) return rien('affectation-a-prouver');
  const v = benefice ? k : d, ligne = (/** @type {string} */ c, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte: c, debit, credit, statut: 'a-prouver', raison: RAISON_AFFECTATION });
  return { version: VERSION_AFFECTATION, codes: [], od: [{ journal, date: `${an}-01-01`, piece: `AFF${an - 1}`, lib: `Affectation du résultat ${an - 1}`, source: `affectation|${an}`, statut: 'a-prouver',
    lignes: benefice ? [ligne(m.compte, v, 0), ligne(exploitant, 0, v)] : [ligne(exploitant, v, 0), ligne(m.compte, 0, v)] }] };
}

/**
 * Calcul du journal avec l'affectation : si les à-nouveaux n'y sont pas écrits (écartés par le journal), l'affectation ne l'est pas non
 * plus (jamais un 120 débité sans à-nouveau en face) : calcul refait sans elle, code « affectation-sans-a-nouveaux ».
 * @param {{ an: number, affectation: { od: any[], codes: { code: string }[] }, calculer: (od: any[]) => any }} e
 */
export function journalAvecAffectation({ an, affectation, calculer }) {
  const j = calculer(affectation.od);
  if (!affectation.od.length || !j || j.erreur || (Array.isArray(j.ecritures) && j.ecritures.some((/** @type {any} */ x) => x && x.source === `ouverture-${an}`))) return { j, codes: affectation.codes };
  return { j: calculer([]), codes: [...affectation.codes, { code: 'affectation-sans-a-nouveaux' }] };
}
