// Lot C2-2d1 : cadre « Valeur ajoutée » du tableau 2033-E calculé depuis le journal de l'entité (plan
// refaire-zero/chelsy/plan-c2-2d1.md v2 relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { centimesValeurAjoutee, casesValeurAjoutee } from '../compta/faits/valeur-ajoutee.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ o = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = 'a-prouver'; }
  return { ecritures, balance, statuts: o.statuts || [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('512000', 500000, 0), L('101300', 0, 500000)] };
const E = (/** @type {string} */ n, /** @type {number} */ m, statut = 'prouve') => ({ source: `s-${n}`, origine: 'banque', lignes: [L(n, m, 0, statut), L('512000', 0, m)] });
const P = (/** @type {string} */ n, /** @type {number} */ m) => ({ source: `p-${n}`, origine: 'banque', lignes: [L('512000', m, 0), L(n, 0, m)] });
/** plaquette : 0 imprimé partout sauf les valeurs données (euros) */
function plaquette(/** @type {Record<string, number>} */ v, absent = false) {
  if (absent) return null;
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'imprime', centimes: (v[id] || 0) * 100 }; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j, /** @type {any} */ p = plaquette({}), cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: p, regles: LIASSE_IS }).cases;
const VA = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-E' && c.cadre === 'Valeur ajoutée').map((c) => c.case);
const SIMPLES = ['108', '118', '119', '106', '115', '143', '113', '111', '153', '144', '121', '145', '125', '146', '133', '148', '135', '150'];
const e = (/** @type {string} */ k) => `2033-E|${k}`;

test('C2-2d1-1 : aucun compte du cadre, plaquette à 0 : cases simples justes à 0 ; 117, 128, 152, 137 à prouver ; effectifs et CVAE hors lot ; plaquette absente : aucune juste', () => {
  const c = run(journal([OUV]));
  for (const k of SIMPLES) { assert.equal(c[e(k)].appli, 0, k); assert.equal(c[e(k)].statut, 'juste', k); }
  assert.equal(c[e('117')].statut, 'a-prouver');
  assert.match(c[e('117')].raison, /exonérations de CFE/);
  for (const k of ['128', '152', '137']) { assert.equal(c[e(k)].statut, 'juste', k); assert.equal(c[e(k)].appli, 0, k); } // 128 : zéro prouvé (aucun compte 72) depuis le lot chelsy-c2-zero
  for (const k of ['023', '020', '022', '026']) assert.equal(c[e(k)].statut, 'a-prouver', k); // 376 : à zéro prouvé depuis le lot C2-2c6
  assert.equal(VA.length, 22);
  const sans = run(journal([OUV]), null);
  for (const k of VA) assert.notEqual(sans[e(k)].statut, 'juste', k);
});

test('C2-2d1-2 : honoraires, frais bancaires, dons courants prouvés : 125 = somme arrondie, juste si la plaquette est égale ; écart sinon', () => {
  const j = journal([OUV, E('622600', 167340), E('627800', 35443), E('623800', 100000)]); // inventé
  const c = run(j, plaquette({ [e('125')]: 3028 }));
  assert.equal(c[e('125')].appli, 3028); assert.equal(c[e('125')].statut, 'juste');
  assert.equal(c[e('152')].statut, 'ecart'); assert.equal(c[e('152')].appli, 3028); // 128 à zéro prouvé (lot chelsy-c2-zero) : 152 calculée
  assert.equal(run(j)[e('125')].statut, 'ecart');
});

test('C2-2d1-3 : loyer 613 : 146 sans valeur, 125 calculée sans lui et à prouver ; taxe 635 : 133 sans valeur ; 655 : 148 juste à 0', () => {
  const c = run(journal([OUV, E('613200', 298800), E('622600', 100000), E('635400', 24000), E('655000', 50000)]), plaquette({ [e('125')]: 1000 })); // inventé
  assert.equal(c[e('146')].appli, null); assert.equal(c[e('146')].statut, 'a-prouver'); assert.match(c[e('146')].raison, /6 mois/);
  assert.equal(c[e('125')].appli, 1000); assert.equal(c[e('125')].statut, 'a-prouver');
  assert.equal(c[e('133')].appli, null); assert.equal(c[e('133')].statut, 'a-prouver');
  assert.equal(c[e('148')].statut, 'juste'); assert.equal(c[e('148')].appli, 0);
});

test('C2-2d1-4 : comptes de nature à prouver : chaque case de la colonne 3 à prouver, sans valeur où le plan le dit ; aucun compte compté deux fois', () => {
  const cas = [['657000', E, ['119', '150', '148'], ['119', '150', '148']], ['757000', P, ['119', '150', '115'], ['119', '150', '115']], ['775000', P, ['119', '150', '113', '153'], ['119', '150']],
    ['675000', E, ['119', '150'], ['119', '150']], ['771400', P, ['113', '153'], []], ['758000', P, ['115', '113', '153'], []], ['747000', P, ['113'], []], ['721000', P, ['143'], ['143']], ['681100', E, ['135'], ['135']]]; // inventé
  for (const [n, f, marquees, nulles] of /** @type {any[]} */ (cas)) {
    const c = run(journal([OUV, f(n, 10000)]));
    for (const k of marquees) assert.equal(c[e(k)].statut, 'a-prouver', `${n} ${k}`);
    for (const k of nulles) assert.equal(c[e(k)].appli, null, `${n} ${k}`);
  }
  const t = centimesValeurAjoutee({ '657000': { debit: 100, credit: 0 }, '757000': { debit: 0, credit: 100 }, '747000': { debit: 0, credit: 100 } }, LIASSE_IS.valeur_ajoutee); // inventé
  for (const k of ['115', '148', '113', '119', '150']) assert.equal(t.cases[k], 0, k);
  assert.deepEqual(casesValeurAjoutee('623800', LIASSE_IS.valeur_ajoutee), ['125']);
  const st = centimesValeurAjoutee({ '603100': { debit: 0, credit: 500 } }, LIASSE_IS.valeur_ajoutee); // inventé
  assert.equal(st.cases['111'], 500); assert.equal(st.cases['145'], 0);
});

test('C2-2d1-5 : compte à prouver (balance, statut du journal, alternative) et compte 60-65 / 70-75 sans règle : cases et totaux à prouver', () => {
  const a = run(journal([OUV, E('606300', 10000, 'a-prouver')]));
  assert.equal(a[e('121')].statut, 'a-prouver'); assert.equal(a[e('125')].statut, 'juste');
  const s = run(journal([OUV], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: ['757000'] }] }));
  for (const k of ['115', '119', '150']) assert.equal(s[e(k)].statut, 'a-prouver', k);
  const alt = run(journal([OUV]), plaquette({}), { ...CFG, comptes_a_prouver: { '627000': 'nature' }, alternatives: { '627000': ['657000'] } });
  for (const k of ['125', '148', '119']) assert.equal(alt[e(k)].statut, 'a-prouver', k);
  for (const n of ['600000', '610000', '700000', '650000']) {
    const h = run(journal([OUV, E(n, 10000)]));
    for (const k of SIMPLES) assert.equal(h[e(k)].statut, 'a-prouver', `${n} ${k}`);
  }
  const ex = run(journal([OUV, E('641000', 10000), E('661100', 10000)])); // inventé
  for (const k of SIMPLES) assert.equal(ex[e(k)].statut, 'juste', k);
});

test('C2-2d1-6 : compte à prouver vu seulement par la valeur ajoutée (603, ligne de stock) : cause globale « sans case connue » gardée ; compte 79 : cadre à prouver', () => {
  const r = casesEntite({ an: AN, cfg: CFG, journal: journal([OUV], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: ['603000'] }] }), liasse: plaquette({}), regles: LIASSE_IS });
  assert.ok(r.causes_globales.some((x) => /comptes cités sans case/.test(x)));
  const b = casesEntite({ an: AN, cfg: CFG, journal: journal([OUV, E('603000', 10000, 'a-prouver')]), liasse: plaquette({}), regles: LIASSE_IS });
  assert.ok(b.causes_globales.some((x) => /603000 à prouver sans case connue/.test(x)));
  const t = run(journal([OUV, P('791000', 10000)]));
  for (const k of SIMPLES) assert.equal(t[e(k)].statut, 'a-prouver', k);
});
