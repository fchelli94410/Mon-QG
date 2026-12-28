// Lot cases-sans-regle-1 (28/12/2026), choix cases-sans-regle : cases des tableaux 2033 sans règle de compte (0 seulement par
// l'absence de tout compte, reports du 2033-C, pièce nommée) et effectifs lus en nombre. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { SANS_REGLE } from '../compta/faits/cases-sans-regle.js';
import { estCalculComptable } from '../scripts/controle-lot.mjs';
import { REPRIS } from '../compta/preuves/reprise-n1.js';

const AN = 2029, AP = 'a-prouver';
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ plus = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] }, ...plus };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] }; // inventé
const od = (/** @type {any[]} */ ...lignes) => ({ source: 'od-x', origine: 'od', lignes });
const paye = (/** @type {string} */ n, v = 1000) => od(L(n, v, 0), L('512000', 0, v));
const plaquette = (/** @type {any} */ o = {}) => ({ cases: Object.fromEntries(LIASSE_CASES.cases.map((c) => { const id = `${c.formulaire}|${c.case}`; return [id, o[id] || { etat: 'imprime', centimes: 0 }]; })), a_prouver: [] });
const run = (/** @type {any} */ j, /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: { ...CFG, ...o.cfg }, journal: j, liasse: plaquette(o.p), regles: LIASSE_IS }).cases;
const A = (/** @type {string} */ k) => `2033-A|${k}`, B = (/** @type {string} */ k) => `2033-B|${k}`, C = (/** @type {string} */ k) => `2033-C|${k}`, E = (/** @type {string} */ k) => `2033-E|${k}`;
const vu = (/** @type {any} */ x) => [x.statut, x.appli];
const ZERO = Object.keys(SANS_REGLE.zero);

// préfixes de la règle écrits en dur : en retirer un du réglage fait échouer csr-0 (un faux 0 ne revient pas sans bruit)
const TIERS = ['40', '41', '42', '43', '44', '45', '46', '47', '48'];
const PREFIXES = { '2033-A|131': [['21', '23'], []], '2033-A|193': [['267', '268', '27'], []], '2033-A|195': [['16', '17', '269', '279', ...TIERS, '50', '519'], []], '2033-A|197': [TIERS, []], '2033-B|259': [['14', '687', '787'], []], '2033-B|260': [['618', '628', '637', '65'], ['655']] };
const EFFECTIFS = ['376', '651', '657', '861'];

test('csr-0 : réglage égal à la règle : préfixes, exclusion, reports, raisons et effectifs', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SANS_REGLE.zero).map(([k, z]) => [k, [z.p, z.sauf || []]])), PREFIXES);
  assert.deepEqual(Object.entries(SANS_REGLE.report).map(([k, r]) => [k, r.de, r.zero_seulement === true, r.p || []]), [['2033-A|184', '2033-C|584', false, []], ['2033-A|182', '2033-C|492', true, ['72']]]);
  assert.deepEqual(Object.keys(SANS_REGLE.raisons).filter((k) => k.startsWith('2033-E|')).sort(), ['020', '022', '023', '024', '026', '117', '128', '160', '186'].map((k) => `2033-E|${k}`));
  assert.deepEqual(SANS_REGLE.effectifs, EFFECTIFS.map((k) => `2033-E|${k}`));
});
test('csr-1 : aucun compte des préfixes : 131, 193, 195, 197, 259, 260 à 0 ; titres seuls et banque créditrice seule ne bloquent rien', () => {
  const c = run(journal([OUV]));
  for (const id of ZERO) assert.deepEqual(vu(c[id]), ['juste', 0], `${id} ${c[id].raison}`);
  assert.deepEqual(vu(run(journal([OUV, paye('613200', 90000)]))[A('195')]), ['juste', 0]); // inventé : découvert
});
test('csr-2 : chaque préfixe, même soldé, cité par un statut, un réglage, une alternative ou par son compte parent : sans montant, une seule raison, compte et pièce nommés', () => {
  for (const id of ZERO) for (const p of SANS_REGLE.zero[id].p) {
    const n = p.padEnd(6, '0');
    const formes = [
      run(journal([OUV, od(L(n, 1000, 0), L(n, 0, 1000))])),
      run(journal([OUV], { statuts: [{ quoi: 'pièce', statut: AP, raison: 'à lire', comptes: [n] }] })),
      run(journal([OUV]), { cfg: { comptes_a_prouver: { 512000: 'doute' }, alternatives: { 512000: [n] } } }),
    ];
    for (const c of formes) {
      assert.deepEqual(vu(c[id]), [AP, null], `${id} ${n}`);
      const r = c[id].raison.split(' ; ').filter((/** @type {string} */ x) => x.includes(SANS_REGLE.zero[id].quoi.split(' ; ')[0]));
      assert.equal(r.length, 1, c[id].raison); assert.match(r[0], new RegExp(n)); assert.ok(c[id].raison.includes(`à lire : ${SANS_REGLE.zero[id].lire}`));
    }
  }
  const c = run(journal([OUV, od(L('401000', 0, 1000), L('455000', 1000, 0))])); // inventé
  assert.match(c[A('195')].raison, /comptes 401000, 455000 : part des dettes/);
  for (const [n, id] of [['200000', A('131')], ['600000', B('260')], ['100000', B('259')]]) assert.equal(run(journal([OUV, paye(n)]))[id].statut, AP, n);
});
test('csr-3 : 260 : un compte 655 seul ne bloque pas ; son parent 650000, 658 et 659 bloquent', () => {
  assert.deepEqual(vu(run(journal([OUV, paye('655000')]))[B('260')]), ['juste', 0]);
  for (const n of ['650000', '658000', '659000', '651000']) assert.deepEqual(vu(run(journal([OUV, paye(n)]))[B('260')]), [AP, null], n);
});
test('csr-4 : cause générale, journal absent : rien de juste ; journal absent : aucun montant', () => {
  const g = run(journal([OUV], { statuts: [{ quoi: 'banque reprise', statut: AP, raison: 'sans relevé', comptes: [] }] }));
  const n = run(null);
  for (const id of [...ZERO, ...Object.keys(SANS_REGLE.report)]) { assert.equal(g[id].statut, AP, id); assert.deepEqual(vu(n[id]), [AP, null], id); }
});
test('csr-5 : sans à-nouveaux : cases à préfixe de bilan et 182 à prouver sans montant ; 260 (charges) inchangée', () => {
  const c = run(journal([od(L('512000', 100000, 0), L('101300', 0, 100000))])); // inventé
  for (const k of ['131', '193', '195', '197', '182']) { assert.deepEqual(vu(c[A(k)]), [AP, null], k); assert.match(c[A(k)].raison, /à-nouveaux absents/); }
  assert.deepEqual(vu(c[B('259')]), [AP, null]); assert.deepEqual(vu(c[B('260')]), ['juste', 0]);
});
test('csr-6 : 184 suit la case 584 : 0 prouvé, ou à prouver avec elle', () => {
  assert.deepEqual(vu(run(journal([OUV]))[A('184')]), ['juste', 0]);
  const c = run(journal([OUV, od(L('512000', 70000, 0), L('261000', 0, 70000))])); // inventé
  assert.equal(c[C('584')].statut, AP); assert.deepEqual(vu(c[A('184')]), [AP, null]); assert.match(c[A('184')].raison, /dépend de 2033-C\|584 à prouver ; à lire : acte ou facture de cession/);
});
test('csr-7 : 182 à 0 seulement sans aucun débit de l\'année sur les immobilisations', () => {
  assert.deepEqual(vu(run(journal([OUV]))[A('182')]), ['juste', 0]);
  const achat = od(L('218300', 1000, 0), L('404000', 0, 1000)); // inventé
  const cas = {
    achat: [achat], acompte: [paye('238000', 300)], livraison: [paye('238000', 300), achat, od(L('404000', 300, 0), L('238000', 0, 300))], // inventé
    avoir: [achat, od(L('404000', 200, 0), L('218300', 0, 200))], pret: [paye('274000')], depot: [paye('275000')], reevaluation: [od(L('213000', 500, 0), L('105000', 0, 500))], centimes: [paye('218300', 40)], negatif: [achat, od(L('218300', -1000, 0), L('404000', 0, -1000))], credit_negatif: [od(L('218300', 0, -1000), L('404000', 0, 1000))], // inventé
  };
  for (const [k, l] of Object.entries(cas)) { const x = run(journal([OUV, ...l]))[A('182')]; assert.deepEqual(vu(x), [AP, null], k); assert.match(x.raison, /à lire : factures ou actes d'acquisition/, k); }
});
test('csr-8 : 182 : compte 72 ou son parent connu, classe 2 en alternative : à prouver ; 492 reprise : 182 reprise, jamais juste', () => {
  for (const n of ['722000', '700000']) assert.deepEqual(vu(run(journal([OUV, od(L('512000', 1000, 0), L(n, 0, 1000))]))[A('182')]), [AP, null], n);
  const alt = run(journal([OUV, od(L('455000', 1000, 0), L('512000', 0, 1000))]), { cfg: { comptes_a_prouver: { 455000: 'doute' }, alternatives: { 455000: ['267000'] } } })[A('182')]; // inventé
  assert.deepEqual(vu(alt), [AP, null]); assert.match(alt.raison, /dépend de 2033-C\|492 à prouver ; à lire : factures ou actes d'acquisition/);
  const j = journal([OUV]); j.balance['261000'].statut = REPRIS;
  const c = run(j); assert.equal(c[C('492')].statut, REPRIS); assert.deepEqual(vu(c[A('182')]), [REPRIS, 0]);
});
test('csr-9 : cadre de la CVAE, 117 et 128 : toujours à prouver sans montant, pièce nommée ; 152 et 137 restent bloquées ; produits financiers sans vente : 022 à prouver', () => {
  for (const c of [run(journal([OUV])), run(journal([OUV, od(L('512000', 1000, 0), L('761000', 0, 1000))])), run(journal([OUV, od(L('512000', 1000, 0), L('722000', 0, 1000))]))]) {
    for (const k of ['020', '022', '023', '024', '026', '160', '186', '117', '128']) { assert.deepEqual(vu(c[E(k)]), [AP, null], k); assert.match(c[E(k)].raison, /à lire : /, k); }
    for (const k of ['152', '137']) { assert.equal(c[E(k)].statut, AP); assert.equal(c[E(k)].appli, null); }
    assert.ok(!Object.values(c).some((x) => /aucune règle de compte pour cette case/.test(x.raison || '')));
  }
});
test('csr-10 : effectifs : vide contrôlé lu 0, juste ; nombre différent : écart sans euros ; à virgule, illisible, absent : non comparés ; 023 vide jamais lue 0', () => {
  const vide = { type: 'nombre', etat: 'vide-ancre', nombre: '0' }, x = (/** @type {any} */ v, j = journal([OUV])) => run(j, { p: { [E('376')]: v, [E('023')]: vide } });
  assert.deepEqual([...vu(x(vide)[E('376')]), x(vide)[E('376')].imprime], ['juste', 0, 0]); assert.equal(x(vide)[E('023')].statut, AP); assert.equal(x(vide)[E('023')].imprime, null);
  const e = x({ etat: 'imprime', nombre: '2' })[E('376')]; assert.equal(e.statut, 'ecart'); assert.equal(e.imprime, 2); assert.doesNotMatch(e.raison, /€/); assert.match(e.raison, /effectif : appli 0, plaquette 2/);
  const v = x({ etat: 'imprime', nombre: '0,5' })[E('376')]; assert.equal(v.statut, 'illisible'); assert.match(v.raison, /virgule/); // inventé
  for (const y of [{ etat: 'illisible' }, { etat: 'vide-ancre' }, { etat: 'illisible', nombre: '0' }, { etat: 'imprime', nombre: 'deux' }]) assert.equal(x(y)[E('376')].statut, 'illisible', JSON.stringify(y));
  for (const k of EFFECTIFS) assert.deepEqual(vu(run(journal([OUV]), { p: { [E(k)]: vide } })[E(k)]), ['juste', 0], k);
  for (const n of ['641000', '431000']) assert.deepEqual(vu(x(vide, journal([OUV, paye(n)]))[E('376')]), [AP, null]);
});
test('csr-11 : 0 prouvé et plaquette non nulle : écart, jamais juste ; case ordinaire à nombre : inchangée', () => {
  const c = run(journal([OUV, paye('622600')]), { p: { [B('260')]: { etat: 'imprime', centimes: 5000 }, [A('050')]: { etat: 'vide-ancre', nombre: '0' } } }); // inventé
  assert.equal(c[B('260')].statut, 'ecart'); assert.equal(c[A('050')].statut, 'illisible');
});
test('csr-12 : réglages et calcul reconnus comme calcul comptable par le contrôle des lots', () => {
  for (const f of ['config/liasse-cases-sans-regle.json', 'compta/faits/cases-sans-regle.js']) assert.equal(estCalculComptable(f), true, f);
});
