// Lot C2-2c4 : 2033-B 380 et 2033-D 325, 327, 381, 399 prouvées à 0 par l'absence de tout compte de l'exploitant, d'assurance, de
// charges sociales, de stock, d'achat ou de vente (config/liasse_is.json › zero_prouve › cases). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite } from '../compta/faits/liasse-entite.js';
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
const COTIS = ['2033-B|380', '2033-D|325', '2033-D|327', '2033-D|381'];

test('C2-2c4-1 : aucun compte : les 5 cases justes à 0', () => {
  const c = run(journal([OUV]));
  for (const id of [...COTIS, '2033-D|399']) { assert.equal(c[id].statut, 'juste', id); assert.equal(c[id].appli, 0, id); }
});

test('C2-2c4-2 : assurance, charges sociales ou compte de l\'exploitant (et leur parent) : cotisations à prouver ; 399 seulement pour 108, 644, 646', () => {
  for (const n of ['616000', '616100', '645000', '645200', '647000', '644000', '646000', '108000', '640000', '610000']) {
    const c = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]));
    for (const id of COTIS) { assert.equal(c[id].statut, 'a-prouver', `${n} ${id}`); assert.equal(c[id].appli, null, `${n} ${id}`); }
    assert.equal(c['2033-D|399'].statut, ['644000', '646000', '108000', '640000'].includes(n) ? 'a-prouver' : 'juste', `${n} 399`);
  }
});

test('C2-2c4-3 : stock, achat ou vente : 399 à prouver, cotisations justes', () => {
  for (const n of ['370000', '601000', '607000', '707000', '706000']) {
    const c = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]));
    assert.equal(c['2033-D|399'].statut, 'a-prouver', n);
    for (const id of COTIS) assert.equal(c[id].statut, 'juste', `${n} ${id}`);
  }
  const parent6 = run(journal([OUV, OD([L('600000', 1000, 0), L('512000', 0, 1000)])])); // compte parent de 616, 644… : tout à prouver
  for (const id of [...COTIS, '2033-D|399']) assert.equal(parent6[id].statut, 'a-prouver', `600000 ${id}`);
  const autre = run(journal([OUV, OD([L('613200', 1000, 0), L('512000', 0, 1000)])]));
  for (const id of [...COTIS, '2033-D|399']) assert.equal(autre[id].statut, 'juste', `loyer ${id}`);
});
