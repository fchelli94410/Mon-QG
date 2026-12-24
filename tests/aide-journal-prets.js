// Lot A77m (23/12/2026) : briques des tests du partage des échéances de prêt (compta/preuves/journal-prets.js), reprises du test du lot
// A77b. Tableaux, montants (centimes entiers), dates, prêts et libellés : tous inventés.
import { readFileSync } from 'node:fs';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

export const m2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
export const eu = (/** @type {number} */ c) => `${String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${m2(c % 100)}`;
const jma = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/** tableau « lcl » : [date, capital, intérêts, assurance, frais, différés] ; prêt débloqué en décembre 2030 (inventé) */
export const LCL = (/** @type {number} */ pret, /** @type {any[]} */ ech) => { let r = pret; return [`DBL 01/12/2030   0,00   0,00   0,00   0,00   0,00   ${eu(r)}   0,00   ${eu(r)}`, ...ech.map(([d, k, i, a = 0, f = 0, x = 0]) => { r -= k; return `ECH ${jma(d)}   ${[k, i, a, f, k + i + a + f, r, x, r + x].map(eu).join('   ')}`; })].join('\n'); };
/** tableau « lcl-num » (nouveau prêt) : départ la veille de la 1re date, montant débloqué en tête ; [date, capital, intérêts, assurance] (inventé) */
export const NUM = (/** @type {number} */ pret, /** @type {string} */ depart, /** @type {any[]} */ ech) => { let r = pret; return [`DATE DE DEPART DU PRET : ${depart.split('-').reverse().join('.')}`, `MONTANT TOTAL DEBLOQUE : EUR ${eu(pret)}`, ...ech.map(([d, k, i, a = 0], n) => { r -= k; return `${String(n + 1).padStart(3, '0')} ${jma(d)}   ${[k, i, a, 0, k + i + a, r].map(eu).join('   ')}`; })].join('\n'); };
/** tableau « ca » : [date, capital, intérêts, remb] ou [date, différé] (inventé) */
export const CA = (/** @type {number} */ pret, /** @type {any[]} */ ech) => { let r = pret; return [`REALISATION 01/12/2030   ${eu(r)}   ${eu(r)}`, ...ech.map(([d, k, i, remb = 0]) => { if (i === undefined) { r += k; return `ECHEANCE DIFFEREE ${jma(d)}   ${eu(k)}   ${eu(r)}`; } r -= k + remb; return `ECHEANCE DE ${jma(d)}   ${eu(k + i)}   ${eu(k)}   ${eu(i)}   ${eu(r)}`; })].join('\n'); };
export const APRES = ['2032-01-05', 100, 1];

export const CFGC = {
  prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'] }, { id: 'p2', bien: 'b2', comptes: ['164910'] }, { id: 'p-prive', bien: 'b3', comptes: [] }, { id: 'p-double', bien: 'b1', comptes: ['164920', '164930'] }],
  quotesParts: { tiers: { num: 1, den: 3 }, vieux: { taux: 0.33 }, vide: { taux: null }, mixte: { num: 1, den: 4 } },
  regles: [...['p1', 'p2', 'p-prive', 'p-double'].map((p) => ({ id: p, categorie: { type: 'pret', pret: p } })), { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }, { id: 'charge-mixte', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'mixte' } }]
};
export const CFG = { comptes: { A: '512010' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: {}, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'AN' }, exploitant: '108000', carte: '467900',
  comptes_pieces: JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8')).lmnp.comptes_pieces, passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900', intermediaires: {}, delai_virement_jours: 5 };
/** ligne de banque ; libellé inventé (« ECHEANCE n ») sauf s'il est donné */
export const L = (/** @type {number} */ rang, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle = `ECHEANCE ${rang}`) => ({ compte: 'A', releve: 'r1', rang, date, montant, libelle });
export const C = (/** @type {any} */ l, /** @type {string} */ regle, o = {}) => { const k = /** @type {any} */ (CFGC.regles.find((r) => r.id === regle)).categorie; return { id: `A|r1|${l.rang}#0`, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte ?? null, bien: k.bien ?? null, statut: 'classee', raison: null, journal_ok: true, ...o }; };
export const T = (/** @type {string} */ pret, lecteur = 'lcl', o = {}) => ({ pret, lecteur, fichier: `${pret}.pdf`, ...o });
export const AN = [{ compte: '213000', debit: 100000, credit: 0 }, { compte: '164900', debit: 0, credit: 100000 }];
/** lignes = [[prêt, date, montant, libellé?]], textes = { tableau: texte } ; o.cfgc complète la configuration du classement */
export const J = (/** @type {any[]} */ lignes, /** @type {any} */ tableaux, /** @type {any} */ textes, /** @type {any} */ o = {}) => {
  const ls = lignes.map(([, d, m, lib], i) => L(i + 1, d, m, lib));
  return journalLmnp({ an: 2031, banque: ls, classement: ls.map((l, i) => C(l, lignes[i][0], (o.classe && o.classe(i)) || {})), cfgClassement: { ...CFGC, ...(o.cfgc || {}) }, cfg: CFG, ouvertures: AN, biensQuotePart: [], tableaux, lus: textes && Object.fromEntries(Object.entries(textes).map(([k, texte]) => [k, { texte, fichier: `${k}.pdf` }])), ...o });
};
export const ep = (/** @type {any} */ j) => j.ecritures.filter((/** @type {any} */ e) => e.journal === 'EP');
export const jambes = (/** @type {any} */ e) => e.lignes.map((/** @type {any} */ x) => [x.compte, x.debit, x.credit]);
export const banque = (/** @type {any} */ j, /** @type {number} */ n) => j.ecritures.find((/** @type {any} */ e) => e.source === `A|r1|${n}`).lignes[1];
export const pret = (/** @type {any} */ j, id = 'p1') => j.prets.find((/** @type {any} */ p) => p.pret === id);
export const codes = (/** @type {any} */ j) => j.raisons.map((/** @type {any} */ r) => r.code);
export const solde = (/** @type {any} */ j, /** @type {string} */ c) => (j.balance[c] ? j.balance[c].solde : 0);

const UNE = [['2031-01-05', 85000, 12000, 3000], ['2032-01-05', 1000, 10, 10]];
const PAUSE = [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 90], ['2031-04-05', 10000, 180, 180], ['2032-01-05', 10000, 80]];
const MOIS = Array.from({ length: 12 }, (_, i) => [`2031-${m2(i + 1)}-05`, 1000 + i, 500 - 7 * i, 101]);
const SUCC = [T('t1', 'lcl', { pretDe: 'p1', periode: { au: '2031-01-31' }, quotePart: 'tiers' }), T('t2', 'lcl', { pretDe: 'p1', periode: { du: '2031-02-01' }, quotePart: 'tiers' })];
const PER = [T('t1', 'ca', { pretDe: 'p1', periode: { au: '2031-02-28' } }), T('t2', 'ca', { pretDe: 'p1', periode: { du: '2031-03-01' } })];
/** prêts déjà partagés avant le lot A77m (cas du test du lot A77b) : leurs écritures et leur résumé sont figés */
export const DEJA_PARTAGES = {
  'lcl-une': () => J([['p1', '2031-01-05', -100000]], [T('p1')], { p1: LCL(100000, UNE) }),
  'lcl-douze-mois-tiers': () => J(MOIS.map(([d, k, i, a]) => ['p1', d, -(k + i + a)]), [T('p1', 'lcl', { quotePart: 'tiers' })], { p1: LCL(100000, [...MOIS, APRES]) }),
  'ca-pause': () => J([['p1', '2031-01-05', -10100], ['p1', '2031-04-05', -10180]], [T('p1', 'ca')], { p1: CA(100000, PAUSE) }),
  'ca-pause-tiers': () => J([['p1', '2031-01-05', -10100], ['p1', '2031-04-05', -10180]], [T('p1', 'ca', { quotePart: 'tiers' })], { p1: CA(100000, PAUSE) }),
  'lcl-successifs-tiers': () => J([['p1', '2031-01-05', -1100], ['p1', '2031-02-05', -1080], ['p1', '2031-03-05', -1079]], SUCC, { t1: LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 99], ['2031-03-05', 1000, 98]]), t2: LCL(100000, [['2031-01-05', 1000, 100], ['2031-02-05', 1000, 80], ['2031-03-05', 1000, 79], ['2032-01-05', 1000, 78]]) }),
  'ca-successifs': () => J([['p1', '2031-01-05', -10100], ['p1', '2031-03-05', -10180]], PER, { t1: CA(100000, [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 10000, 180]]), t2: CA(100000, [['2031-01-05', 10000, 100], ['2031-02-05', 90], ['2031-03-05', 10000, 180, 90], ['2032-01-05', 10000, 80]]) }),
  'deux-prets-meme-jour': () => J([['p2', '2031-01-05', -1000], ['p1', '2031-01-05', -1000]], [T('p1'), T('p2')], { p1: LCL(100000, [['2031-01-05', 900, 100], APRES]), p2: LCL(50000, [['2031-01-05', 700, 300], APRES]) })
};
/** ce qui est figé : écritures du journal des prêts et résumé des prêts */
export const fige = (/** @type {any} */ j) => ({ ecritures: ep(j), prets: j.prets });
