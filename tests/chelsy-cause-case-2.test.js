// Lot chelsy-cause-case-2 : cause écrite d'une case en écart quand la cause d'un compte suit les conditions du notaire
// (si_od, gl_nul, garde_exacte, solde_imprime, prouve_comptes ; fiche docs/lancements/LOT-chelsy-cause-case-2.json).
// Journal, grand livre et plaquette inventés (montants inventés, en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const ART = 'texte inventé § 1, frais par nature';
const CAUSES = () => ({
  '635400': { cause: 'explique', article: ART, si_od: 'notaire-frais', garde_exacte: true },
  '635800': { cause: 'explique', article: ART, od: 'notaire-frais' },
  '622700': { cause: 'explique', article: ART, od: 'notaire-frais' },
  '678000': { cause: 'explique', article: ART, od: 'notaire-correction', prouve_comptes: true },
  '467000': { cause: 'explique', article: ART, si_od: 'notaire-', gl_nul: true, solde_imprime: true },
});
const CFG = (/** @type {any} */ causes = CAUSES()) => ({ comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, correspondance: {}, causes });
// appli : provision versée au notaire en 467, frais par nature (dont un transfert), correction d'erreur avec une jambe de tiers à prouver
const BAL = () => ({ '101300': b(0, 100000), '706000': b(0, 90000), '512000': b(188000, 0), '467000': b(2000, 1800), '635800': b(500, 0), '622700': b(300, 0), '678000': b(4000, 0), '455100': b(0, 3000, 'a-prouver') });
// grand livre du cabinet : provision passée en charge en bloc
const GL = { '101300': [0, 100000], '706000': [0, 90000], '512000': [188000, 0], '635400': [2000, 0] };
const gl = () => ({ totaux: Object.fromEntries(Object.entries(GL).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
const ODS = () => [
  { source: 'notaire-frais', origine: 'od', lignes: [L('635800', 300, 0), L('622700', 300, 0), L('467000', 0, 600)] },
  { source: 'notaire-frais-transfert', origine: 'od', lignes: [L('635800', 200, 0), L('467000', 0, 200)] },
  { source: 'notaire-correction', origine: 'od', lignes: [L('678000', 4000, 0), L('455100', 0, 3000, 'a-prouver'), L('467000', 0, 1000)] },
];
const NOT = () => ({ quoi: 'frais du notaire', statut: 'prouve', raison: null, garde: 2000, solde_imprime: -200 });
function journal(/** @type {any} */ o = {}) {
  const j = { balance: o.balance || BAL(), ecritures: o.ecritures || ODS(), auxiliaires: {}, statuts: o.statuts || [NOT()], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  const nt = j.statuts.find((/** @type {any} */ s) => s.quoi === 'frais du notaire' && s.statut === 'prouve') || null;
  return { ...j, comparaison: comparer(j, gl(), o.cfgCmp || CFG(), new Set(), { an: AN, notaire: o.ntCmp === undefined ? nt : o.ntCmp }) };
}
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const PL = { '2033-B|244': 20 }; // inventé
const run = (/** @type {any} */ j = journal(), cfg = CFG()) => casesEntite({ an: AN, cfg, journal: j, liasse: plaquette(PL), regles: LIASSE_IS });
const avec = (/** @type {any} */ r, /** @type {string} */ id) => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, 'ecarts-des-comptes', id); };
const sans = (/** @type {any} */ r, /** @type {string} */ id) => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, null, id); assert.match(r.cases[id].raison, /écart sans cause écrite/); };
// statut du notaire à prouver : la case passe « à prouver » (raison du journal), jamais une cause écrite
const jamais = (/** @type {any} */ r, /** @type {string} */ id) => { assert.notEqual(r.cases[id].cause, 'ecarts-des-comptes', id); assert.notEqual(r.cases[id].statut, 'juste', id); };

test('cc2-0 : version de la liasse montée ; le grand livre explique chaque compte du notaire', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-22');
  const l = journal().comparaison.lignes;
  for (const g of ['635400', '635800', '622700', '678000', '467000']) assert.equal(l.find((/** @type {any} */ x) => x.gl === g).cause, 'explique', g);
});

test('cc2-1 : case 244 (compte du cabinet vidé, cause sans od bornée par la garde) et case 300 (prouve_comptes) : cause écrite', () => {
  const r = run();
  avec(r, '2033-B|244'); assert.equal(r.cases['2033-B|244'].appli, 5); // inventé
  assert.match(r.cases['2033-B|244'].raison, /compte 635400 : écart égal à la somme gardée/);
  assert.match(r.cases['2033-B|244'].raison, /compte 635800 : écart expliqué par les écritures notaire-frais\*/);
  avec(r, '2033-B|300'); assert.equal(r.cases['2033-B|300'].appli, 40); // inventé
  avec(r, '2033-B|242');
  assert.equal(r.compteur.sans_cause, Object.values(r.cases).filter((/** @type {any} */ c) => c.statut === 'ecart' && !c.cause).length);
});

test('cc2-2 : préfixe notaire-frais qui prend aussi notaire-frais-transfert : chaque OD une fois, ses seuls comptes', () => {
  const r = run(); avec(r, '2033-B|244');
  // le transfert compté deux fois ferait une somme fausse : on le retire du journal, la balance garde 500 → aucune cause
  sans(run(journal({ ecritures: ODS().filter((x) => x.source !== 'notaire-frais-transfert') })), '2033-B|244');
});

test('cc2-3 : cause sans od et sans montant lu (ni garde_exacte, ni solde_imprime avec gl_nul) → aucune cause', () => {
  const c = CAUSES(); c['635400'] = { cause: 'explique', article: ART, si_od: 'notaire-frais' };
  sans(run(journal(), CFG(c)), '2033-B|244');
  const d = CAUSES(); d['635400'] = { cause: 'explique', article: ART, si_od: 'notaire-frais', solde_imprime: true };
  sans(run(journal(), CFG(d)), '2033-B|244');
});

test('cc2-4 : statut du notaire absent, à prouver, en double à prouver, garde nulle, non entière, ou différente d\'un centime → aucune cause', () => {
  sans(run(journal({ statuts: [] })), '2033-B|244');
  jamais(run(journal({ statuts: [{ ...NOT(), statut: 'a-prouver' }] })), '2033-B|244');
  jamais(run(journal({ statuts: [NOT(), { quoi: 'frais du notaire', statut: 'a-prouver', raison: 'x inventé' }] })), '2033-B|244');
  sans(run(journal({ statuts: [{ ...NOT(), garde: 0 }] })), '2033-B|244');
  sans(run(journal({ statuts: [{ ...NOT(), garde: 2000.5 }] })), '2033-B|244');
  sans(run(journal({ statuts: [{ ...NOT(), garde: 2001 }] })), '2033-B|244');
});

test('cc2-5 : signe de la garde : cabinet − appli = −garde, ou garde négative → aucune cause', () => {
  sans(run(journal({ statuts: [{ ...NOT(), garde: -2000 }] })), '2033-B|244');
});

test('cc2-6 : si_od sans OD de ce préfixe → aucune cause', () => {
  const c = CAUSES(); c['635400'] = { ...c['635400'], si_od: 'autre-' };
  sans(run(journal(), CFG(c)), '2033-B|244');
});

test('cc2-7 : prouve_comptes : jambe à prouver sur un compte de la ligne refusée ; sans prouve_comptes, une jambe à prouver ailleurs refuse', () => {
  const o = ODS(); o[2].lignes[0] = L('678000', 4000, 0, 'a-prouver');
  sans(run(journal({ ecritures: o, cfgCmp: CFG() }), CFG()), '2033-B|300');
  const c = CAUSES(); delete c['678000'].prouve_comptes;
  sans(run(journal(), CFG(c)), '2033-B|300');
});

test('cc2-8 : solde_imprime : appli ≠ −solde imprimé d\'un centime → la cause du 467 ne tient pas (comme le grand livre)', () => {
  const j = journal({ statuts: [{ ...NOT(), solde_imprime: -201 }] });
  assert.notEqual(j.comparaison.lignes.find((/** @type {any} */ x) => x.gl === '467000').cause, 'explique');
});

test('cc2-9 : même garde utilisée par deux lignes à écart de la case → aucune cause', () => {
  // un 2e compte du cabinet vidé dans la même case, cause par la même garde : la garde lue n'explique qu'une ligne
  const g2 = { ...GL, '635100': [2000, 0], '512000': [186000, 0] };
  const glx = () => ({ totaux: Object.fromEntries(Object.entries(g2).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
  const bal = { ...BAL(), '512000': b(186000, 0), '467000': b(4000, 1800) };
  const c = CAUSES(); c['635100'] = { ...c['635400'] };
  const j0 = { balance: bal, ecritures: ODS(), auxiliaires: {}, statuts: [NOT()], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  const j = { ...j0, comparaison: comparer(j0, glx(), CFG(c), new Set(), { an: AN, notaire: NOT() }) };
  const r = casesEntite({ an: AN, cfg: CFG(c), journal: j, liasse: plaquette({ '2033-B|244': 40 }), regles: LIASSE_IS });
  sans(r, '2033-B|244');
});

test('cc2-10 : même jeu à comparer et à la liasse : une ligne refusée par le grand livre l\'est aussi par la liasse', () => {
  // garde fausse : comparer refuse la cause du 635400, la liasse aussi
  const j = journal({ statuts: [{ ...NOT(), garde: 1999 }] });
  assert.notEqual(j.comparaison.lignes.find((/** @type {any} */ x) => x.gl === '635400').cause, 'explique');
  sans(run(j), '2033-B|244');
  // ligne rangée sans « explique » (statut du notaire non passé au grand livre) : la liasse ne la rattrape jamais
  sans(run(journal({ ntCmp: null })), '2033-B|244');
});

test('cc2-11 : ligne de la case à prouver → aucune cause (règle du lot chelsy-cause-case inchangée)', () => {
  const bal = BAL(); bal['635800'] = b(500, 0, 'a-prouver');
  const r = run(journal({ balance: bal }));
  assert.notEqual(r.cases['2033-B|244'].cause, 'ecarts-des-comptes');
});
