// Lot grand-livre-entite-1 : journaux inventés pour tests/grand-livre-entite-1.test.js, rangés par le vrai moteur (compta/faits/journal.js).
// Montants en centimes, tous inventés. Aucune donnée réelle.
import { construireJournal } from '../../compta/faits/journal.js';
import { marquerAProuver } from '../../compta/faits/journal-entite.js';
import { ecrituresRangees } from '../../api/_compta_journal_entite.js';
import { REPRIS } from '../../compta/preuves/reprise-n1.js';

export const AN = 2031, MAJ = '2032-01-05T10:00:00Z';
const CFG = { comptes: { ZED: '512010' }, journaux: { ZED: { code: 'BQ1', lib: 'Banque' } }, contreparties: { loyer: '706100' }, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } };
const j2 = (/** @type {string} */ compte, /** @type {number} */ debit, credit = 0, o = {}) => ({ compte, debit, credit, statut: 'prouve', ...o });
const od = (/** @type {string} */ source, /** @type {string} */ date, /** @type {any[]} */ lignes, o = {}) => ({ journal: 'OD', date, source, lib: source, lignes, ...o });

/** entrée du moteur, journal de la location meublée (le même que tests/compta-lotA77gm.test.js) */
export const entreeLmnp = () => ({ an: AN, cfg: CFG,
  ouvertures: [{ compte: '164120', credit: 70000 }, { compte: '108000', debit: 70000 }],
  lignes: [{ id: 'r|1', compte: 'ZED', date: `${AN}-03-02`, montant: 40000, regle: 'loyer', statut: 'reliee', libelle: 'LOYER' }, { id: 'r|2', compte: 'ZED', date: `${AN}-03-02`, montant: -15000, libelle: '=SOMME(A1) ; "carte"\nsuite', raison: 'aucune pièce reliée' }],
  od: [od('passage', `${AN}-01-01`, [j2('512010', 9000), j2('108000', 0, 9000)], { journal: 'AA' }),
    od('partage', `${AN}-03-02`, [j2('164120', 6000, 0, { aux: 'P1', auxLib: 'Prêt un' }), j2('164120', 4000, 0, { aux: 'P2', auxLib: 'Prêt deux' }), j2('471000', 0, 10000)]),
    od('solde', `${AN}-12-31`, [j2('471000', 0, 5000), j2('999000', 5000)])] });

/** valeur de base-journal-lmnp:<an> */
export function journalLmnp() {
  const { controles, ...j } = construireJournal(entreeLmnp());
  if (controles.refusees.length) throw new Error('journal inventé refusé');
  return { an: AN, maj: MAJ, calcul: 'c1', raisons: [{ code: 'plateformes-incompletes', nombre: 2 }], journal: { ...j, statut: 'brouillon', raisons: [{ code: 'validation-dans-un-autre-lot' }], listes: { refusees: [] } } };
}

const RAISON_QP = 'à prouver : contrepartie à prouver (règle inventée) ; produit prouvé par le PV inventé';
/** entrée du moteur, journal d'une société : soldes repris, compte d'à-nouveau seul, un centime, solde négatif, compte soldé, deux jambes d'un compte */
export const entreeSociete = (an = AN) => ({ an, cfg: CFG,
  ouvertures: [{ compte: '101300', credit: 50001, statut: REPRIS, raison: 'repris inventé' }, { compte: '512010', debit: 30000, statut: REPRIS, raison: 'repris inventé' }, { compte: '261000', debit: 20001, statut: REPRIS, raison: 'repris inventé' }],
  lignes: [{ id: 'r|1', compte: 'ZED', date: `${an}-02-10`, montant: 1, regle: 'loyer', statut: 'reliee', libelle: 'UN CENTIME' }, { id: 'r|2', compte: 'ZED', date: `${an}-03-02`, montant: -40000, libelle: 'SORTIE', raison: 'aucune pièce reliée' }],
  od: [od('qp', `${an}-12-31`, [j2('455001', 2500, 0, { aux: 'T1', auxLib: 'Tiers un', statut: 'a-prouver', raison: RAISON_QP }), j2('761000', 0, 2500, { raison: 'prouve : PV inventé' })]),
    od('deux', `${an}-06-30`, [j2('455002', 300, 0, { aux: 'T2', auxLib: 'Tiers deux' }), j2('455002', 0, 300, { aux: 'T3' }), j2('627000', 1), j2('471000', 0, 1)])] });

/** valeur rangée du jeu « journal-<e> » (forme de api/_compta_journal_entite.js › rangerJournalEntite), balance recomptée par journal-entite.js */
export function jeuSociete(entite = 'ZETA', an = AN) {
  const j = construireJournal(entreeSociete(an));
  if (j.controles.refusees.length) throw new Error('journal inventé refusé');
  j.controles.repris = 0;
  marquerAProuver(j, () => false, 'rien'); // recompte statut et a_prouver comme le journal d'une société (repris : jamais à prouver)
  return { regle: 'journal inventé', version_code: j.version, entite, sources: {}, ecritures: ecrituresRangees(j.ecritures), preuves_lignes: true, balance: j.balance, auxiliaires: j.auxiliaires, controles: j.controles, statuts: [], comparaison: null };
}
