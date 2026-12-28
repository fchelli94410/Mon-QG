// Lots liasse-cases-d-1 et -2 (28/12/2026), choix cases-d-divers : cases 374, 378, 397, 398, 399, 690 à 693 et 780 du 2033-D (société à l'IS),
// pièce nommée, 397 à 0 seulement sans crédit de l'exercice sur le capital ; « lot suivant » remplacé. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { SANS_REGLE } from '../compta/faits/cases-sans-regle.js';

const AN = 2029, AP = 'a-prouver';
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ plus = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += Number(l.debit) || 0; x.credit += Number(l.credit) || 0; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] }, ...plus };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] }; // inventé
const od = (/** @type {any[]} */ ...lignes) => ({ source: 'od-x', origine: 'od', lignes });
const FRAIS = od(L('613200', 900, 0), L('512000', 0, 900)); // inventé
const plaquette = () => ({ cases: Object.fromEntries(LIASSE_CASES.cases.map((c) => [`${c.formulaire}|${c.case}`, { etat: 'imprime', centimes: 0 }])), a_prouver: [] });
const run = (/** @type {any} */ j, /** @type {any} */ cfg = {}) => casesEntite({ an: AN, cfg: { ...CFG, ...cfg }, journal: j, liasse: plaquette(), regles: LIASSE_IS }).cases;
const D = (/** @type {string} */ k) => `2033-D|${k}`;
const vu = (/** @type {any} */ x) => [x.statut, x.appli];
const RAISONS = ['374', '378', '398', '399', '690', '691', '692', '693', '780'].map(D);
const LIRE = SANS_REGLE.credits[D('397')].lire;

test('cd-0 : réglage égal à la règle : préfixes de 397, raisons, aucune case du fil Recettes changée', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SANS_REGLE.credits).map(([k, c]) => [k, c.p])), { [D('397')]: ['101', '104', '4561', '4562', '4563'] });
  assert.deepEqual(Object.keys(SANS_REGLE.raisons).filter((k) => k.startsWith('2033-D|')).sort(), [...RAISONS].sort());
  for (const k of RAISONS) assert.match(SANS_REGLE.raisons[k], / ; à lire : /, k);
  assert.match(SANS_REGLE.raisons[D('374')], /CA3 ou CA12\) ou, sans déclaration, la preuve du régime de TVA/);
  assert.match(SANS_REGLE.raisons[D('378')], /44566 ou 44586, hors TVA sur immobilisations \(44562\)/);
});
test('cd-1 : aucun crédit de l\'exercice sur le capital : 397 à 0 ; raisons nommées sans montant ; plus aucun « immobilisations, amortissements, provisions : lot suivant »', () => {
  const c = run(journal([OUV, FRAIS]));
  assert.deepEqual(vu(c[D('397')]), ['juste', 0], c[D('397')].raison);
  for (const k of RAISONS) { assert.deepEqual(vu(c[k]), [AP, null], k); assert.equal(c[k].raison, SANS_REGLE.raisons[k]); }
  for (const [k, x] of Object.entries(c)) if (/^2033-[CD]\|/.test(k)) assert.ok(!String(x.raison).includes('immobilisations, amortissements, provisions : lot suivant'), k);
});
test('cd-2 : crédit de l\'exercice sur 101, 104, 4561, 4562, 4563 ou un compte parent : 397 à prouver, sans montant, compte et pièce nommés', () => {
  for (const n of ['101300', '101200', '104100', '456100', '456200', '456300', '100000']) {
    const c = run(journal([OUV, FRAIS, od(L('512000', 5000, 0), L(n, 0, 5000))])); // inventé
    assert.deepEqual(vu(c[D('397')]), [AP, null], n);
    assert.ok(c[D('397')].raison.includes(`compte ${n} : `) && c[D('397')].raison.includes(`à lire : ${LIRE}`), c[D('397')].raison);
  }
});
test('cd-3 : incorporation de réserves, compensation de compte courant, extourne dans l\'exercice : à prouver', () => {
  for (const e of [[od(L('106800', 4000, 0), L('101300', 0, 4000))], [od(L('455000', 4000, 0), L('101300', 0, 4000))], [od(L('512000', 4000, 0), L('101300', 0, 4000)), od(L('512000', 0, 4000), L('101300', 4000, 0))]]) {
    assert.deepEqual(vu(run(journal([OUV, FRAIS, ...e]))[D('397')]), [AP, null]); // inventé
  }
});
test('cd-4 : débit seul du capital (réduction) : 0 ; débit négatif (contre-écriture) : à prouver', () => {
  assert.deepEqual(vu(run(journal([OUV, FRAIS, od(L('101300', 3000, 0), L('512000', 0, 3000))]))[D('397')]), ['juste', 0]); // inventé
  assert.deepEqual(vu(run(journal([OUV, FRAIS, od(L('101300', -3000, 0), L('512000', 3000, 0))]))[D('397')]), [AP, null]); // inventé
});
test('cd-5 : journal sans écriture de l\'exercice, à-nouveaux non marqués, ligne illisible : à prouver, jamais 0', () => {
  const a = run(journal([OUV]))[D('397')];
  assert.deepEqual(vu(a), [AP, null]); assert.match(a.raison, /aucune écriture de l'exercice hors à-nouveaux/);
  assert.deepEqual(vu(run(journal([{ ...OUV, origine: 'od' }, FRAIS]))[D('397')]), [AP, null]);
  const i = run(journal([OUV, FRAIS, od(L('613200', 10, 0), { compte: '512000', debit: 0, credit: 10.5, statut: 'prouve' })]))[D('397')]; // inventé
  assert.deepEqual(vu(i), [AP, null]); assert.match(i.raison, /ligne d'écriture illisible/);
});
test('cd-6 : compte du capital cité par un statut, un réglage à prouver ou une alternative : à prouver', () => {
  assert.deepEqual(vu(run(journal([OUV, FRAIS], { statuts: [{ quoi: 'pièce', statut: AP, raison: 'à lire', comptes: ['456300'] }] }))[D('397')]), [AP, null]);
  assert.deepEqual(vu(run(journal([OUV, FRAIS]), { comptes_a_prouver: { 101300: 'doute' } })[D('397')]), [AP, null]);
  assert.deepEqual(vu(run(journal([OUV, FRAIS]), { alternatives: { 455000: ['104000'] } })[D('397')]), [AP, null]);
});
test('cd-7 : cause générale du journal : 397 jamais juste ; journal absent : aucun montant', () => {
  assert.equal(run(journal([OUV, FRAIS], { statuts: [{ quoi: 'banque reprise', statut: AP, raison: 'sans relevé', comptes: [] }] }))[D('397')].statut, AP);
  const n = run(null);
  for (const k of [D('397'), ...RAISONS]) assert.deepEqual(vu(n[k]), [AP, null], k);
});
