// Lot liasse-chelsy-ameliorations-1 (28/12/2026), choix liasse-2033e-non-a-fournir : tableau 2033-E « non à fournir » quand le chiffre
// d'affaires de l'exercice de douze mois n'exige pas le tableau (notice 2033-NOT-SD 2026, 2033-E ; BOI-CVAE-BASE-20-10 § 1 ;
// BOI-CVAE-BASE-40 § 1 et § 70). Aucun second calcul : la borne est compta/faits/pme.js › chiffreAffaires › borne2033E (centimes des
// cases 2033-B déjà calculées par compta/faits/liasse-entite.js), la durée est conditionsPme › duree, le seuil est api/_regime.js ›
// exige2033E. Réglages : config/liasse-entite-regles.json › non_a_fournir. Fonction pure ; toute condition non prouvée = règle refusée,
// avec sa raison ; jamais un 0 ni « non à fournir » par défaut.
import { exige2033E } from '../../api/_regime.js';
import { arrondiEuro } from '../preuves/liasse.js';
import { compteVu } from './cases-sans-regle.js';

const commence = (/** @type {string} */ n, /** @type {string[] | undefined} */ p) => (p || []).some((x) => String(n).startsWith(x));
/** cases 2033-B de la borne : un compte de classe 7 classé ailleurs n'est pas dans la borne */
export const CASES_BORNE = ['210', '214', '218', '230', '280'];

/**
 * @param {{ cfg: any, journal: any, liasse: any, global: string[], pme: any, regle: any, connus: Iterable<string>, classes7: Record<string, string> }} e
 *   pme : retour de conditionsPme ; connus : comptes de la balance, des statuts, des réglages à prouver et des alternatives ;
 *   classes7 : compte de classe 7 de solde non nul → case 2033-B où les règles le classent (même calcul que les cases)
 * @returns {null | { applique: boolean, inactive?: boolean, raison: string, borne: number | null, mois: number | null }} null : règle absente du réglage
 */
export function nonAFournir({ cfg, journal, liasse, global, pme, regle, connus, classes7 }) {
  if (!regle) return null;
  const ca = pme && pme.conditions && pme.conditions.ca;
  const b = ca && ca.borne2033E ? ca.borne2033E : null;
  const borne = b && Number.isInteger(b.centimes) ? /** @type {number} */ (b.centimes) : null;
  const mois = pme && pme.duree && Number.isInteger(pme.duree.mois) ? /** @type {number} */ (pme.duree.mois) : null;
  const non = (/** @type {string} */ raison) => ({ applique: false, raison: `non à fournir refusé : ${raison}`, borne, mois });
  if (global.length) return non(`cause générale de l'entité : ${[...new Set(global)].join(' ; ')}`);
  if (!journal) return non('journal de l\'exercice absent');
  if (!Array.isArray(journal.ecritures) || !journal.balance) return non('écritures ou balance du journal absentes');
  if (!liasse || !liasse.cases) return non('plaquette de l\'exercice absente');
  if (mois === null) return non(`durée de l'exercice non lue (conditionsPme) : ${(pme && pme.duree_raison) || 'raison absente'} ; prorata non utilisé`);
  if (borne === null) return non(`borne du chiffre d'affaires sans montant : ${(b && b.raison) || 'chiffre d\'affaires non calculé'}`);
  const liste = [...new Set([...connus].map(String))].sort();
  // comptes qui peuvent porter un chiffre d'affaires hors des cinq cases de la borne
  const hors = liste.filter((n) => (regle.hors_borne || []).some((/** @type {string} */ p) => compteVu(n, p)));
  const ailleurs = Object.entries(classes7 || {}).filter(([, k]) => !CASES_BORNE.includes(k)).map(([n, k]) => `${n} (case 2033-B ${k})`);
  if (hors.length || ailleurs.length) return non(`produit hors des cases 2033-B ${CASES_BORNE.join(', ')} : compte${hors.length + ailleurs.length > 1 ? 's' : ''} ${[...hors, ...ailleurs].join(', ')}`);
  // classement incertain ou statut non prouvé : la case de la borne n'est alors pas sûre
  const cites = [...Object.keys((cfg && cfg.comptes_a_prouver) || {}), ...Object.entries((cfg && cfg.alternatives) || {}).flatMap(([n, l]) => [n, ...(/** @type {string[]} */ (l) || [])])].filter((n) => /^7/.test(String(n)));
  if (cites.length) return non(`compte ${[...new Set(cites)].sort().join(', ')} à classement incertain en réglage (produit possible)`);
  for (const s of journal.statuts || []) if (s && s.statut !== 'prouve' && (s.comptes || []).some((/** @type {string} */ n) => /^[67]/.test(String(n)))) return non(`statut « ${s.quoi} » non prouvé sur le compte ${(s.comptes || []).filter((/** @type {string} */ n) => /^[67]/.test(String(n))).join(', ')}`);
  const ecr = /** @type {any[]} */ (journal.ecritures).filter((x) => x && x.origine !== 'ouverture');
  // commission sur vente : le chiffre d'affaires peut être brut d'un intermédiaire
  const com = [...new Set(ecr.flatMap((x) => (x.lignes || []).filter((/** @type {any} */ l) => commence(l.compte, regle.commission) && l.debit > 0).map((/** @type {any} */ l) => String(l.compte))))];
  if (com.length) return non(`commission sur vente au journal (compte ${com.join(', ')} débité)`);
  // crédit d'un compte de tiers sans contrepartie de banque ni de charge : vente possible hors des comptes 7
  const banque = (/** @type {string} */ n) => commence(n, regle.banques) || Object.values((cfg && cfg.comptes) || {}).includes(n);
  /** @type {Map<string, number>} */ const enc = new Map();
  for (const x of ecr) {
    const ls = /** @type {any[]} */ (x.lignes || []);
    for (const l of ls) {
      if (!(l.credit > 0) || !commence(l.compte, regle.surveilles)) continue;
      const deb = ls.filter((y) => y !== l && y.debit > 0);
      if (deb.length && deb.every((y) => commence(y.compte, regle.charge_ou_actif))) continue;
      if (deb.length && deb.every((y) => banque(y.compte))) { enc.set(l.compte, (enc.get(l.compte) || 0) + l.credit); continue; }
      return non(`crédit sans contrepartie : compte ${l.compte} crédité contre ${deb.map((y) => y.compte).join(', ') || 'aucun débit'}`);
    }
  }
  // encaissement d'un compte de tiers : rendu (débit du même compte contre la banque) ou porté en produit dans l'exercice
  for (const [n, s] of enc) {
    let couvert = 0;
    for (const x of ecr) {
      const ls = /** @type {any[]} */ (x.lignes || []);
      if (!ls.some((y) => y.credit > 0 && y.compte !== n && (banque(y.compte) || commence(y.compte, regle.couverture)))) continue;
      for (const y of ls) if (y.compte === n) couvert += y.debit;
    }
    if (couvert < s) return non(`crédit sans contrepartie : encaissements du compte ${n} non rendus ni portés en produit dans l'exercice`);
  }
  // seuil : une seule comparaison (api/_regime.js) ; seuil absent = erreur = règle refusée
  let exige;
  try { exige = exige2033E(borne / 100, mois); } catch (err) { return non(`seuil illisible : ${/** @type {Error} */ (err).message}`); }
  if (exige) return { applique: false, inactive: true, raison: `non à fournir inactif : borne du chiffre d'affaires ${arrondiEuro(borne)} € au-dessus du seuil du tableau 2033-E (api/_regime.js › exige2033E) : tableau à fournir`, borne, mois };
  // plaquette : comparaison seulement, jamais une preuve
  const imprime = (/** @type {string} */ id) => { const p = liasse.cases[id]; return p && p.etat === 'imprime' && Number.isInteger(p.centimes) ? /** @type {number} */ (p.centimes) : null; };
  const contre = (regle.cases || []).map((/** @type {string} */ k) => `2033-E|${k}`).filter((/** @type {string} */ id) => { const v = imprime(id); return v !== null && v !== 0; });
  if (contre.length) return non(`plaquette : montant imprimé en ${contre.join(', ')} (cadre réservé aux assujettis à la CVAE)`);
  const caP = (regle.ca_plaquette || []).map(imprime);
  if (caP.some((/** @type {number | null} */ v) => v !== null) && caP.reduce((/** @type {number} */ t, /** @type {number | null} */ v) => t + (v || 0), 0) > borne) return non('plaquette : chiffre d\'affaires imprimé au-dessus de la borne');
  return { applique: true, raison: `non à fournir : borne du chiffre d'affaires ${arrondiEuro(borne)} € (cases 2033-B ${CASES_BORNE.join(', ')}) sous le seuil du tableau 2033-E, exercice de ${mois} mois (notice 2033-NOT-SD 2026, 2033-E ; BOI-CVAE-BASE-40 § 70)`, borne, mois };
}
