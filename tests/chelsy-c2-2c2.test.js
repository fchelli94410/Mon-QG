// Lot C2-2c2 : 2033-C cadre III et 2033-D cadre I-B prouvés à 0 par l'absence d'opération (plan
// refaire-zero/chelsy/plan-c2-2c2.md v2 relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ o = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = 'a-prouver'; }
  return { ecritures: o.sansEcritures ? undefined : ecritures, balance, statuts: o.statuts || [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] };
const OD = (/** @type {any[]} */ lignes) => ({ source: 'od-x', origine: 'od', lignes });
function plaquette(absent = false) {
  if (absent) return null;
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'imprime', centimes: ['2033-A|040', '2033-A|044', '2033-C|480', '2033-C|486', '2033-C|490', '2033-C|496'].includes(id) ? 70000 : 0 }; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j, /** @type {any} */ p = plaquette(), cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: p, regles: LIASSE_IS }).cases;
const CIII = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-C' && c.cadre.startsWith('III - ')).map((c) => `${c.formulaire}|${c.case}`);
const DIB = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-D' && c.cadre.startsWith('I-B ')).map((c) => `${c.formulaire}|${c.case}`);
const prouve = (/** @type {any} */ c, /** @type {string[]} */ ids, /** @type {boolean} */ juste, /** @type {string} */ m) => { for (const id of ids) { assert.equal(c[id].statut === 'juste', juste, `${m} ${id}`); if (!juste) assert.equal(c[id].appli, null, `${m} ${id}`); } };

test('C2-2c2-1 : aucune opération, plaquette à 0 : 35 cases justes à 0 ; plaquette absente : aucune juste ; autres cadres de la 2033-D à prouver', () => {
  assert.equal(CIII.length + DIB.length, 35);
  const c = run(journal([OUV]));
  prouve(c, [...CIII, ...DIB], true, 'vide');
  for (const id of [...CIII, ...DIB]) assert.equal(c[id].appli, 0);
  const sans = run(journal([OUV]), plaquette(true));
  for (const id of [...CIII, ...DIB]) assert.notEqual(sans[id].statut, 'juste', id);
  for (const id of ['2033-D|780', '2033-D|982', '2033-D|860', '2033-D|397', '2033-D|398', '2033-D|690']) assert.equal(c[id].statut, 'a-prouver', id); // 374, 378 : zéro prouvé (lot C2-2c3)
});

test('C2-2c2-2 : chaque préfixe par la balance, un statut du journal ou une alternative : cadre(s) à prouver', () => {
  for (const n of ['675100', '775100', '657100', '757100', '667100', '767100', '672000', '772000', '778000', '758000', '462000', '297000', '105000', '146000', '612200']) {
    prouve(run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])])), CIII, false, n);
    prouve(run(journal([OUV], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: [n] }] })), CIII, false, `statut ${n}`);
  }
  for (const n of ['145000', '687250', '787250']) { const c = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])])); prouve(c, DIB, false, n); prouve(c, CIII, false, n); }
  prouve(run(journal([OUV]), plaquette(), { ...CFG, comptes_a_prouver: { '627000': 'nature' }, alternatives: { '627000': ['687250'] } }), DIB, false, 'alternative');
});

test('C2-2c2-3 : crédit sur une immobilisation (avec ou sans ligne du tableau), débit 28, compte crédité à alternative en classe 2 : C III à prouver ; crédit en ouverture seule : rien', () => {
  for (const n of ['261000', '217000']) prouve(run(journal([OUV, OD([L('512000', 10000, 0), L(n, 0, 10000)])])), CIII, false, n);
  prouve(run(journal([OUV, OD([L('281000', 10000, 0), L('218000', 0, 10000)])])), CIII, false, '28');
  const alt = { ...CFG, comptes_a_prouver: { '455001': 'nature' }, alternatives: { '455001': ['267000'] } };
  prouve(run(journal([OUV, OD([L('512000', 10000, 0), L('455001', 0, 10000)])]), plaquette(), alt), CIII, false, 'alternative 267');
  const o = run(journal([{ ...OUV, lignes: [...OUV.lignes, L('512000', 5000, 0), L('218000', 0, 5000)] }]));
  prouve(o, DIB, true, 'ouverture'); prouve(o, CIII, true, 'ouverture');
});

test('C2-2c2-4 : écritures absentes avec immobilisation au bilan ; titres 27 et produits 76 : C III à prouver ; I-B inchangé', () => {
  const c = run(journal([OUV], { sansEcritures: true }));
  prouve(c, CIII, false, 'sans écritures');
  const alt = { ...CFG, comptes_a_prouver: { '455001': 'nature' }, alternatives: { '455001': ['267000'] } };
  const j = journal([{ source: 'x', origine: 'banque', lignes: [L('512000', 100000, 0), L('101300', 0, 100000)] }, OD([L('512000', 1000, 0), L('455001', 0, 1000)])], { sansEcritures: true });
  prouve(run(j, plaquette(), alt), CIII, false, 'sans écritures, alternative de classe 2');
  const t = run(journal([OUV, OD([L('271000', 10000, 0), L('512000', 0, 10000)]), OD([L('512000', 500, 0), L('764000', 0, 500)])]));
  prouve(t, CIII, false, '27 et 76'); prouve(t, DIB, true, '27 et 76');
});
