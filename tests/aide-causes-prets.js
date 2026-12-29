// Lot causes-prets-1 (28/12/2026) : jeux inventés de partage d'échéances qui échoue, communs au test et au jeu figé. Tableaux, montants
// (centimes entiers), dates, prêts et libellés : tous inventés.
import { createHash } from 'node:crypto';
import { J, T, LCL, CA, APRES, CFGC } from './aide-journal-prets.js';

const P1 = (o = {}) => ({ cfgc: { prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'], compte_differes: '164890', delai_retard_jours: 7, ...o }, ...CFGC.prets.slice(1)] } });
const T3 = LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 90], APRES]);
const JUIN = CA(100000, [['2031-05-05', 10000, 110], ['2031-06-05', 10000, 100], ['2031-07-05', 10000, 90], ['2032-01-05', 10000, 80]]);
const TROIS = [['p1', '2031-05-05', -10110], ['p1', '2031-06-05', -6000, 'ECH PRET CAPITAL 06/06/2031'], ['p1', '2031-06-05', -3000], ['p1', '2031-06-10', -1100, 'ECH PRET SOLDE RETARD PRET 0042'], ['p1', '2031-07-05', -10090]];
const mod = (/** @type {number} */ i, /** @type {any[]} */ l) => TROIS.map((y, k) => (k === i ? l : y));
const FIN = LCL(100000, [['2031-12-30', 1000, 100], ['2032-01-30', 1000, 90]]);
/** chaque jeu : nom → journal */
export const JEUX = {
  'deux-debits': () => J([['p1', '2031-01-05', -600], ['p1', '2031-01-05', -500], ['p1', '2031-02-05', -1090]], [T('p1')], { p1: T3 }),
  'debit-different': () => J([['p1', '2031-01-05', -1099], ['p1', '2031-02-05', -1090]], [T('p1')], { p1: T3 }),
  'autre-jour': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-01-20', -50], ['p1', '2031-02-05', -1090]], [T('p1')], { p1: T3 }),
  'echeance-nulle': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -10]], [T('p1')], { p1: LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 0, 0], APRES]) }),
  'pas-ecrit': () => J([['p1', '2031-01-05', -1100]], [T('p1')], { p1: T3 }, { classe: () => ({ statut: 'a-prouver', raison: 'x' }) }),
  'rendu': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1090], ['charge', '2031-02-20', 1090]], [T('p1')], { p1: T3 }),
  'fenetre-somme': () => J(mod(3, ['p1', '2031-06-10', -1105, 'SOLDE RETARD PRET']), [T('p1', 'ca')], { p1: JUIN }, P1()),
  'credit-refuse': () => J(mod(3, ['p1', '2031-06-09', 1100, 'SOLDE RETARD PRET']), [T('p1', 'ca')], { p1: JUIN }, P1()),
  'fenetre-pas-ecrit': () => J(TROIS, [T('p1', 'ca')], { p1: JUIN }, { ...P1(), classe: (/** @type {number} */ i) => (i === 3 ? { statut: 'a-prouver', raison: 'x' } : null) }),
  'fin-exercice': () => J([['p1', '2031-12-30', -600], ['p1', '2031-12-30', -400]], [T('p1')], { p1: FIN }, P1()),
  'refuse': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1090]], [], {}),
  'partage': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1090]], [T('p1')], { p1: T3 })
};
/** journal sans causes, version ni empreinte des écritures (elle porte les causes), trié, en empreinte : ce qui ne doit pas changer */
const canon = (/** @type {any} */ x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => !['causes', 'version', 'empreinte'].includes(k)).sort().map((k) => [k, canon(x[k])])) : x);
// réunion avec factures-dites-1 : « listes.factures », champ neuf de cet autre lot, mis à part ; tout le reste garde ses empreintes d'avant
const sansFactures = (/** @type {any} */ j) => { const { factures: _f, ...listes } = j.listes || {}; return { ...j, listes }; };
export const empreinte = (/** @type {any} */ j) => createHash('sha256').update(JSON.stringify(canon(sansFactures(j)))).digest('hex');
