// Lot C2-2c1 : cases 2033-C cadres I-II et 2033-D cadre I-A calculées depuis le journal de l'entité (plan
// refaire-zero/chelsy/plan-c2-2c1.md v2 relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { centimesAnnexes } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const DEP = createRequire(import.meta.url)('../config/liasse-dependances.json');
const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
/** journal inventé construit depuis ses écritures (balance = somme des lignes) */
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ o = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = 'a-prouver'; }
  return { ecritures, balance, statuts: o.statuts || [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = (/** @type {any[]} */ lignes) => ({ source: `ouverture-${AN}`, origine: 'ouverture', lignes });
const E = (/** @type {string} */ source, /** @type {any[]} */ lignes) => ({ source, origine: 'banque', lignes });
// ouverture : titres 26 pour 700 €, capital 1 000, banque 300 (inventé)
const BASE = [OUV([L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)])];
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const PLAQ = { '2033-A|040': 700, '2033-A|044': 700, '2033-A|084': 300, '2033-A|096': 300, '2033-A|110': 1000, '2033-A|120': 1000, '2033-A|142': 1000, '2033-A|180': 1000, '2033-C|480': 700, '2033-C|486': 700, '2033-C|490': 700, '2033-C|496': 700 };
const run = (/** @type {any} */ j, /** @type {any} */ p = plaquette(PLAQ), cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: p, regles: LIASSE_IS }).cases;
const IDS = LIASSE_CASES.cases.filter((c) => (c.formulaire === '2033-C' && /^(I|II) - /.test(c.cadre)) || (c.formulaire === '2033-D' && c.cadre.startsWith('I-A '))).map((c) => `${c.formulaire}|${c.case}`);

test('C2-2c1-1 : titres en à-nouveau seulement, prouvés : 480 / 486 / 490 / 496 = montant, justes ; cases sans compte à 0 justes ; « dont » 601-607 hors règle', () => {
  const c = run(journal(BASE));
  for (const id of ['2033-C|480', '2033-C|486', '2033-C|490', '2033-C|496']) { assert.equal(c[id].appli, 700, id); assert.equal(c[id].statut, 'juste', id); }
  for (const id of IDS.filter((x) => !/\|(480|486|490|496|601|603|605|607)$/.test(x))) { assert.equal(c[id].appli, 0, id); assert.equal(c[id].statut, 'juste', id); }
  for (const id of ['2033-D|601', '2033-D|607', '2033-D|870']) // 2033-C III et 2033-D I-B : lot C2-2c2 (zéro prouvé)
    assert.equal(c[id].statut, 'a-prouver', id);
});

test('C2-2c1-2 : mouvements bruts (achat et cession séparés), amortissements (dotation = crédit), provisions ; cohérence des totaux du graphe', () => {
  const j = journal([...BASE, E('b1', [L('218300', 50000, 0), L('512000', 0, 50000)]), E('b2', [L('512000', 20000, 0), L('218300', 0, 20000)]), E('d1', [L('681100', 5000, 0), L('281830', 0, 5000)]), E('p1', [L('681500', 3000, 0), L('151000', 0, 3000)])]);
  const c = run(j, plaquette({}));
  assert.deepEqual(['470', '472', '474', '476'].map((k) => c[`2033-C|${k}`].appli), [0, 500, 200, 300]);
  assert.deepEqual(['560', '562', '564', '566'].map((k) => c[`2033-C|${k}`].appli), [0, 50, 0, 50]);
  assert.deepEqual(['620', '622', '624', '626'].map((k) => c[`2033-D|${k}`].appli), [0, 30, 0, 30]);
  assert.deepEqual(['490', '492', '494', '496'].map((k) => c[`2033-C|${k}`].appli), [700, 500, 200, 1000]);
  // graphe des dépendances = formules de centimesAnnexes
  const comptes = { '205000': { debit: 1234, credit: 34, ouverture: { debit: 1000, credit: 0 } }, '280500': { debit: 0, credit: 77, ouverture: { debit: 0, credit: 7 } }, '261000': { debit: 5, credit: 0 }, '151000': { debit: 1, credit: 9, ouverture: { debit: 0, credit: 2 } }, '491000': { debit: 0, credit: 3 } };
  const a = centimesAnnexes(comptes, LIASSE_IS);
  const val = (/** @type {string} */ id) => { const [f, k] = id.split('|'); return (f === '2033-C' ? a.C[k] : a.D[k]) || 0; };
  let n = 0;
  for (const [id, d] of Object.entries(DEP.totaux)) {
    if (!/^2033-[CD]/.test(id)) continue;
    n += 1; assert.equal(val(id), /** @type {any} */ (d).plus.reduce((t, /** @type {string} */ x) => t + val(x), 0), id);
  }
  assert.equal(n, 12); assert.ok(a.C['490'] !== 0 && a.D['680'] !== 0 && a.C['570'] !== 0);
});

test('C2-2c1-3 : contamination : ligne à prouver, statut du journal citant un compte absent de la balance, alternative de config, comptes_a_prouver', () => {
  const ap = run(journal([OUV([L('261000', 70000, 0, 'a-prouver'), L('512000', 30000, 0), L('101300', 0, 100000)])]));
  for (const id of ['2033-C|480', '2033-C|486', '2033-C|490', '2033-C|496']) assert.equal(ap[id].statut, 'a-prouver', id);
  const st = run(journal(BASE, { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: ['213100'] }] }));
  assert.equal(st['2033-C|430'].statut, 'a-prouver'); assert.equal(st['2033-C|490'].statut, 'a-prouver');
  const alt = run(journal(BASE), plaquette(PLAQ), { ...CFG, comptes_a_prouver: { '455000': 'nature' }, alternatives: { '455000': ['267000'] } });
  assert.equal(alt['2033-C|480'].statut, 'a-prouver'); assert.match(alt['2033-C|480'].raison, /455000/);
  assert.equal(alt['2033-C|410'].statut, 'juste');
});

test('C2-2c1-4 : garde-fous : ouverture absente, 269, 232, virement de poste à poste, extourne', () => {
  const sans = run(journal([E('x', [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)])]));
  for (const id of ['2033-C|480', '2033-C|486', '2033-C|400', '2033-D|626']) { assert.equal(sans[id].statut, 'a-prouver', id); assert.match(sans[id].raison, /à-nouveaux absents/); }
  assert.equal(sans['2033-C|482'].statut, 'ecart'); // augmentation calculée (pas d'ouverture lue : tout le débit est de l'année)
  const v = run(journal([...BASE, E('v', [L('269000', 0, 100), L('512000', 100, 0)])]), plaquette({}));
  assert.match(v['2033-C|484'].raison, /269 \/ 279/);
  const i = run(journal([...BASE, E('i', [L('232000', 100, 0), L('512000', 0, 100)])]), plaquette({}));
  assert.match(i['2033-C|412'].raison, /232 \/ 237/); assert.match(i['2033-C|472'].raison, /232 \/ 237/);
  const vir = run(journal([...BASE, E('a', [L('231000', 500, 0), L('512000', 0, 500)]), E('vp', [L('213000', 500, 0), L('231000', 0, 500)])]), plaquette({}));
  for (const id of ['2033-C|432', '2033-C|474']) assert.match(vir[id].raison, /poste à poste/, id);
  assert.match(vir['2033-C|492'].raison, /dépend de/);
  const ext = run(journal([...BASE, E('p', [L('681500', 100, 0), L('151000', 0, 100)]), { source: 'extourne-p', origine: 'od', lignes: [L('151000', 100, 0), L('681500', 0, 100)] }]), plaquette({}));
  assert.match(ext['2033-D|622'].raison, /extourne/);
  // un achat multi-comptes (même sens) n'est pas un virement
  const multi = run(journal([...BASE, E('m', [L('218300', 100, 0), L('218400', 100, 0), L('512000', 0, 200)])]), plaquette({ '2033-C|472': 2, '2033-C|476': 2 }));
  assert.doesNotMatch(multi['2033-C|472'].raison || '', /poste à poste/);
});

test('C2-2c1-5 : compte de classe 2 sans ligne du tableau (217, 2810) : cadres I et II à prouver ; 232 en alternative ; statut sur un compte de provision', () => {
  for (const n of ['217000', '281000']) {
    const c = run(journal([...BASE, E('s', [L(n, 0, 5000, 'a-prouver'), L('512000', 5000, 0)])]), plaquette({}));
    for (const id of ['2033-C|490', '2033-C|496', '2033-C|572', '2033-C|576', '2033-C|410']) { assert.equal(c[id].statut, 'a-prouver', `${n} ${id}`); assert.match(c[id].raison, new RegExp(`${n} de classe 2 sans ligne`)); }
  }
  const alt = run(journal(BASE), plaquette(PLAQ), { ...CFG, comptes_a_prouver: { '218300': 'nature' }, alternatives: { '218300': ['232000'] } });
  assert.match(alt['2033-C|410'].raison, /232 \/ 237/);
  const pr = run(journal(BASE, { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: ['151000'] }] }), plaquette(PLAQ));
  assert.equal(pr['2033-D|620'].statut, 'a-prouver'); assert.equal(pr['2033-D|680'].statut, 'a-prouver'); assert.equal(pr['2033-D|610'].statut, 'juste');
});
