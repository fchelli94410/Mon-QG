// Lot C2-2c6 : 2033-E 376 (dont 657, 651) et 861 prouvées à 0 par l'absence de tout compte de rémunération, de charge sociale ou de
// dette envers le personnel (config/liasse_is.json › zero_prouve › cases) ; 023 (CVAE) jamais prouvée ici. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] };
const OD = (/** @type {any[]} */ lignes) => ({ source: 'od-x', origine: 'od', lignes });
function plaquette() {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'imprime', centimes: ['2033-A|040', '2033-A|044', '2033-C|480', '2033-C|486', '2033-C|490', '2033-C|496'].includes(id) ? 70000 : 0 }; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j) => casesEntite({ an: AN, cfg: CFG, journal: j, liasse: plaquette(), regles: LIASSE_IS }).cases;
const EFF = ['2033-E|376', '2033-E|657', '2033-E|651', '2033-E|861'];

test('C2-2c6-0 : version de la liasse changée', () => assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-13'));

test('C2-2c6-1 : aucun compte du personnel : les 4 cases d\'effectif justes à 0 ; 023 (CVAE) toujours à prouver', () => {
  const c = run(journal([OUV]));
  for (const id of EFF) { assert.equal(c[id].statut, 'juste', id); assert.equal(c[id].appli, 0, id); }
  assert.equal(c['2033-E|023'].statut, 'a-prouver');
});

test('C2-2c6-2 : rémunération, charge sociale, dette envers le personnel ou organisme social (et leur parent) : à prouver sans valeur', () => {
  for (const n of ['641000', '641400', '645000', '647000', '648000', '421000', '428000', '431000', '437000', '640000', '600000']) {
    const c = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]));
    for (const id of EFF) { assert.equal(c[id].statut, 'a-prouver', `${n} ${id}`); assert.equal(c[id].appli, null, `${n} ${id}`); }
  }
});

test('C2-2c6-3 : personnel extérieur, loyer, compte courant, honoraires : effectif juste à 0', () => {
  for (const n of ['621000', '613200', '455000', '622600', '644000']) {
    const c = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]));
    for (const id of EFF) assert.equal(c[id].statut, 'juste', `${n} ${id}`);
  }
});

test('C2-2c6-4 : à-nouveaux absents (journal sans ouverture) : effectif à prouver (préfixes de bilan 42, 43)', () => {
  const c = run(journal([OD([L('613200', 1000, 0), L('512000', 0, 1000)])]));
  for (const id of EFF) assert.equal(c[id].statut, 'a-prouver', id);
});
