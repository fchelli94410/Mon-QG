// Lot C2-2c3 : cases une à une prouvées à 0 par l'absence de tout compte de leurs préfixes (config/liasse_is.json › zero_prouve ›
// cases ; plan refaire-zero/chelsy/plan-c2-2c3.md). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const req = createRequire(import.meta.url);
const ZPC = /** @type {{ formulaire: string, cases: string[], p: string[], raison: string }[]} */ (req('../config/liasse_is.json').zero_prouve.cases);
const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ o = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: o.statuts || [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] };
const OD = (/** @type {any[]} */ lignes) => ({ source: 'od-x', origine: 'od', lignes });
function plaquette(/** @type {Record<string, number>} */ autres = {}, absent = false) {
  if (absent) return null;
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'imprime', centimes: autres[id] ?? (['2033-A|040', '2033-A|044', '2033-C|480', '2033-C|486', '2033-C|490', '2033-C|496'].includes(id) ? 70000 : 0) }; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j, /** @type {any} */ p = plaquette(), cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: p, regles: LIASSE_IS }).cases;
const IDS = ZPC.flatMap((z) => z.cases.map((k) => `${z.formulaire}|${k}`));

test('C2-2c3-1 : config : 17 cases connues de la liste commune, sans doublon, hors cadres déjà prouvés, hors attente d\'IS', () => {
  assert.equal(IDS.length, 31); // 13 (lot C2-2c3) + 4 (lot C2-2c4) + 4 effectifs (lot C2-2c6) + 10 (lot chelsy-c2-zero : 131, 259, 260, 374, 378, 397, 398, 399, 780, 2033-E 128)
  assert.equal(new Set(IDS).size, IDS.length);
  for (const id of IDS) assert.ok(LIASSE_CASES.cases.some((c) => `${c.formulaire}|${c.case}` === id), id);
  for (const z of ZPC) { assert.ok(z.p.length && z.p.every((x) => /^[1-7][0-9]*$/.test(x)), z.raison); assert.ok(z.raison.includes('{n}'), z.raison); }
  const DEP = req('../config/liasse-dependances.json');
  for (const id of IDS) { assert.ok(!DEP.attend_is.includes(id), id); assert.ok(!(id in (DEP.corrections || {})), id); }
});

test('C2-2c3-2 : aucun compte des préfixes, plaquette à 0 : 17 cases justes à 0 ; plaquette absente ou case imprimée non nulle : aucune juste', () => {
  const c = run(journal([OUV]));
  for (const id of IDS) { assert.equal(c[id].statut, 'juste', id); assert.equal(c[id].appli, 0, id); }
  const sans = run(journal([OUV]), plaquette({}, true));
  for (const id of IDS) assert.equal(sans[id].statut, 'illisible', id);
  const e = run(journal([OUV]), plaquette({ '2033-D|601': 50000 }));
  assert.equal(e['2033-D|601'].statut, 'ecart');
  const nul = run(null);
  for (const id of IDS) { assert.equal(nul[id].statut, 'a-prouver', id); assert.equal(nul[id].appli, null, id); }
});

test('C2-2c3-3 : chaque préfixe vu par la balance, un statut du journal ou une alternative : ses cases à prouver, sans valeur ; les autres restent justes', () => {
  for (const z of ZPC) for (const x of z.p) {
    const n = (x + '000000').slice(0, 6);
    const ids = z.cases.map((k) => `${z.formulaire}|${k}`);
    const viaBalance = run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]));
    const viaStatut = run(journal([OUV], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: [n] }] }));
    const viaAlt = run(journal([OUV]), plaquette(), { ...CFG, comptes_a_prouver: { '627000': 'nature' }, alternatives: { '627000': [n] } });
    for (const c of [viaBalance, viaStatut, viaAlt]) for (const id of ids) {
      assert.equal(c[id].statut, 'a-prouver', `${n} ${id}`);
      assert.equal(c[id].appli, null, `${n} ${id}`);
      assert.ok(c[id].raison.includes(z.raison.replace('{n}', n)), `${n} ${id}`);
    }
  }
  const t = run(journal([OUV, OD([L('706000', 1000, 0), L('512000', 0, 1000)])]));
  assert.equal(t['2033-B|209'].statut, 'a-prouver');
  assert.equal(t['2033-B|255'].statut, 'juste');
});

test('C2-2c3-4 : compte parent d\'un préfixe (600000, 680000, 490000), cases retirées, compte ouvert à l\'ouverture seulement, à-nouveaux absents : à prouver', () => {
  for (const [n, id] of [['680000', '2033-B|255'], ['600000', '2033-D|601'], ['490000', '2033-A|066'], ['700000', '2033-B|209'], ['400000', '2033-A|094']]) assert.equal(run(journal([OUV, OD([L(n, 1000, 0), L('512000', 0, 1000)])]))[id].statut, 'a-prouver', n);
  assert.equal(run(journal([OUV, OD([L('627000', 1000, 0), L('512000', 0, 1000)])]))['2033-B|209'].statut, 'juste');
  for (const id of ['2033-B|247', '2033-B|318', '2033-D|690', '2033-B|997']) assert.equal(run(journal([OUV]))[id].statut, 'a-prouver', id); // retirées après relecture (260, 374, 399 : remises par le lot chelsy-c2-zero, tests/chelsy-c2-zero.test.js)
  const o = run(journal([{ ...OUV, lignes: [...OUV.lignes, L('490000', 0, 1000), L('512000', 1000, 0)] }]));
  assert.equal(o['2033-A|066'].statut, 'a-prouver');
  const sansOuv = run(journal([{ source: 'x', origine: 'banque', lignes: [L('512000', 1000, 0), L('101300', 0, 1000)] }]));
  for (const id of ['2033-A|066', '2033-A|086', '2033-A|094', '2033-D|601', '2033-D|607']) { assert.equal(sansOuv[id].statut, 'a-prouver', id); assert.match(sansOuv[id].raison, /à-nouveaux absents/, id); }
  assert.equal(sansOuv['2033-B|209'].statut, 'juste');
});
