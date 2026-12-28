// Lot pme-ca-libere-1 (28/12/2026), choix pme-ca-libere : taux réduit d'IS, chiffre d'affaires de la société seule, durée de l'exercice et
// capital libéré quand le solde est repris des comptes N-1 approuvés ; le groupe reste toujours à prouver. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { conditionsPme, RAISON_GROUPE } from '../compta/faits/pme.js';
import { cadreC } from '../compta/faits/cadre-c.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';
import { centimesFiscaux } from '../api/_fiscalite.js';

const regles = createRequire(import.meta.url)('../config/liasse_is.json');
const AN = 2025, AP = 'a-prouver', SEUIL = centimesFiscaux('impotSocietes', 'chiffreAffairesMax');
const ASSOCIES = [{ forme: 'physique', nom: 'Jean DUPONT', parts: 98 }, { forme: 'morale', nom: 'SARL EXEMPLE', parts: 2 }]; // inventé
const piece = (o = {}) => ({ capital: 700000, parts: 100, associes: ASSOCIES, ...o }); // inventé
const jur = (/** @type {any} */ o = {}) => ({ version_code: VERSIONS.jur, attestation: piece(o.a), statuts: piece({ droits_egaux: 'oui', periode_civile: 'oui', ...o.s }), a_prouver: [], ...o.j });
const cpt = (/** @type {number} */ solde, statut = 'prouve') => ({ debit: Math.max(0, solde), credit: Math.max(0, -solde), solde, statut, a_prouver: 0 });
const journal = (/** @type {any} */ o = {}) => ({ balance: { 101300: cpt(-700000, REPRIS), ...o.balance }, ecritures: o.ecritures || [{ origine: 'ouverture', lignes: [{ compte: '101300', debit: 0, credit: 700000 }] }], controles: { ok: true }, statuts: [] }); // inventé
const cases = (/** @type {any} */ o = {}) => ({ '2033-A|120': { statut: REPRIS, appli: 7000 }, ...Object.fromEntries(['210', '214', '218', '230'].map((k) => [`2033-B|${k}`, { statut: 'juste', appli: 0 }])), ...o }); // inventé
const run = (/** @type {any} */ o = {}) => conditionsPme({ an: AN, cases: cases(o.cases), centimes: { 210: 0, 214: 0, 218: 0, 230: 0, ...o.c }, jur: jur(o.jur), journal: journal(o.journal), ...o.e });

test('pme-ca-1 : pièces lues, capital repris des comptes N-1, ventes justes : chiffre d\'affaires, capital et détention lus, douze mois ; groupe et global à prouver', () => {
  const r = run(), c = r.conditions;
  assert.deepEqual([c.ca.statut, c.libere.statut, c.detention.statut, c.groupe.statut, r.statut], ['lue', 'lue', 'lue', AP, AP], JSON.stringify(c));
  assert.deepEqual([r.duree, r.duree_raison], [{ mois: 12 }, null]);
  assert.match(c.ca.source, /société seule/); assert.match(c.libere.source, /repris des comptes de l'exercice précédent approuvés/);
  const p = run({ cases: { '2033-A|120': { statut: 'juste', appli: 7000 } }, journal: { balance: { 101300: cpt(-700000) } } }).conditions.libere; // inventé
  assert.equal(p.statut, 'lue'); assert.doesNotMatch(p.source, /repris/);
});
test('pme-ca-2 : pièces absentes : tout à prouver, durée non lue, pièces nommées', () => {
  const r = run({ jur: { j: { attestation: null, statuts: null, a_prouver: ['attestation non rangée'] } } });
  for (const x of Object.values(r.conditions)) assert.equal(x.statut, AP);
  assert.equal(r.duree, null); assert.match(String(r.duree_raison), /attestation non rangée/); assert.match(String(r.conditions.ca.raison), /attestation non rangée/);
  assert.equal(run({ e: { jur: null, journal: null } }).conditions.ca.statut, AP);
});
test('pme-ca-3 : au seuil exact = lue ; un centime de plus = non remplie ; les trois cases s\'ajoutent', () => {
  assert.equal(run({ c: { 218: SEUIL } }).conditions.ca.statut, 'lue');
  const r = run({ c: { 218: SEUIL + 1 } }); assert.equal(r.conditions.ca.statut, 'non-remplie'); assert.equal(r.statut, 'non-remplie');
  assert.equal(run({ c: { 210: 1, 214: SEUIL - 1, 218: 1 } }).conditions.ca.statut, 'non-remplie');
});
test('pme-ca-4 : sous le seuil, au-dessus avec les autres produits : à prouver', () => {
  const c = run({ c: { 218: SEUIL, 230: 1 } }).conditions.ca; assert.equal(c.statut, AP); assert.match(String(c.raison), /230/);
  assert.equal(run({ c: { 218: SEUIL - 1, 230: 1 } }).conditions.ca.statut, 'lue');
});
test('pme-ca-5 : une des quatre cases non juste, absente, négative ou sans centimes : à prouver, case nommée, même au-dessus du seuil', () => {
  for (const k of ['210', '214', '218', '230']) {
    for (const st of [AP, REPRIS, 'ecart', 'illisible']) { const c = run({ cases: { [`2033-B|${k}`]: { statut: st, appli: 0 } }, c: { 210: SEUIL + 1 } }).conditions.ca; assert.equal(c.statut, AP, `${k} ${st}`); assert.match(String(c.raison), new RegExp(`${k} non juste`)); }
    assert.match(String(run({ cases: { [`2033-B|${k}`]: undefined } }).conditions.ca.raison), new RegExp(`${k} non juste`));
    assert.match(String(run({ c: { [k]: -1 } }).conditions.ca.raison), new RegExp(`${k} négative`));
    assert.match(String(run({ c: { [k]: undefined } }).conditions.ca.raison), new RegExp(`${k} sans montant`));
  }
  assert.equal(run({ e: { centimes: null } }).conditions.ca.statut, AP);
});
test('pme-ca-6 : durée non lue (statuts sans année civile, pas d\'à-nouveaux) : ni lue ni non remplie, durée nulle', () => {
  for (const o of [{ jur: { s: { periode_civile: 'non' } } }, { journal: { ecritures: [] } }]) for (const v of [0, SEUIL + 1]) {
    const r = run({ ...o, c: { 218: v } }); assert.equal(r.conditions.ca.statut, AP); assert.match(String(r.conditions.ca.raison), /durée de l'exercice non lue/); assert.equal(r.duree, null);
  }
});
test('pme-ca-7 : exercice hors des années vérifiées : chiffre d\'affaires à prouver, réglage nommé', () => {
  for (const an of [2019, undefined]) { const c = run({ e: { an } }).conditions.ca; assert.equal(c.statut, AP); assert.match(String(c.raison), /impotSocietes\.annees/); }
});
test('pme-ca-8 : capital repris différent de l\'attestation, d\'un euro ou d\'un centime : à prouver', () => {
  assert.equal(run({ cases: { '2033-A|120': { statut: REPRIS, appli: 7001 } } }).conditions.libere.statut, AP); // inventé
  assert.equal(run({ journal: { balance: { 101300: cpt(-700001, REPRIS) } } }).conditions.libere.statut, AP); // inventé
  for (const st of [AP, 'ecart', 'illisible']) assert.equal(run({ cases: { '2033-A|120': { statut: st, appli: 7000 } } }).conditions.libere.statut, AP); // inventé
  assert.equal(run({ journal: { balance: { 101300: cpt(-700000, AP) } } }).conditions.libere.statut, AP); // inventé
  assert.equal(run({ jur: { s: { capital: 800000 } } }).conditions.libere.statut, AP); // inventé
});
test('pme-ca-9 : mouvement de l\'exercice sur le capital, même tout prouvé : à prouver', () => {
  const o = { cases: { '2033-A|120': { statut: 'juste', appli: 7000 } }, journal: { balance: { 101300: cpt(-700000) }, ecritures: [{ origine: 'ouverture', lignes: [] }, { origine: 'banque', lignes: [{ compte: '101300', debit: 0, credit: 5 }] }] } }; // inventé
  const c = run(o).conditions.libere; assert.equal(c.statut, AP); assert.match(String(c.raison), /mouvement/);
  o.journal.ecritures[1].lignes[0].compte = '512000'; assert.equal(run(o).conditions.libere.statut, 'lue');
});
test('pme-ca-10 : compte de capital non appelé ou non versé repris des comptes N-1 : à prouver', () => {
  for (const n of ['109000', '101100', '101200', '456100', '456200']) for (const s of [0, 500]) assert.equal(run({ journal: { balance: { [n]: cpt(s, REPRIS) } } }).conditions.libere.statut, AP, `${n} ${s}`); // inventé
});
test('pme-ca-11 : aucun titre au journal ne prouve rien : groupe toujours à prouver, pièce nommée', () => {
  const g = run().conditions.groupe; assert.equal(g.raison, RAISON_GROUPE);
  assert.match(g.raison, /liées ou partenaires, intégrées fiscalement ou non/); assert.match(g.raison, /option d'intégration/); assert.match(g.raison, /capital ou des votes/); assert.match(g.raison, /agissant de concert/); assert.match(g.source, /481538/);
});
test('pme-ca-12 : cadre C : durée lue = plus de réserve de douze mois ; cases sans montant et réserve de groupe gardées ; chiffre d\'affaires non rempli = taux normal', () => {
  const c = { '2033-B|370': { statut: 'juste', appli: 1000 }, '2065|C1-15': { statut: AP, imprime: 0 }, '2065|C1-normal': { statut: AP, imprime: 1000 } }; // inventé
  const go = (/** @type {any} */ pme) => cadreC({ an: AN, cases: c, global: [], pme, duree: pme.duree });
  const a = go(run()), sans = go({ ...run(), duree: null });
  assert.equal(a.cases['2065|C1-15'].appli, null); assert.equal(a.cases['2065|C1-15'].statut, AP);
  assert.ok(a.montants.taux_reduit && a.montants.taux_normal);
  assert.equal(a.montants.reserves.length, 1); assert.match(a.montants.reserves[0], /groupe/); assert.equal(sans.montants.reserves.length, 2);
  const n = go(run({ c: { 218: SEUIL + 1 } }));
  assert.deepEqual([n.cases['2065|C1-15'].appli, n.cases['2065|C1-normal'].appli, n.cases['2065|C1-normal'].statut], [0, 1000, AP]);
  assert.match(n.montants.reserves.join(), /intégration fiscale/);
});
test('pme-ca-13 : branchement : casesEntite passe l\'exercice, les centimes et la durée ; aucune case du cadre C ni impôt établi de plus', () => {
  const liasse = { cases: Object.fromEntries(['2033-A|120', ...['210', '214', '218', '230'].map((k) => `2033-B|${k}`)].map((k) => [k, { etat: 'imprime', centimes: k === '2033-A|120' ? 700000 : k === '2033-B|218' ? 1000 : 0 }])) }; // inventé
  const balance = { 101300: cpt(-700000, REPRIS), 512000: cpt(701000), 706000: cpt(-1000) }; // inventé
  const j = { balance, statuts: [], ecritures: journal().ecritures, controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'b', date: `${AN}-12-31`, egal: true }] } };
  const go = (/** @type {any} */ jeu) => casesEntite({ an: AN, cfg: { comptes: { b: '512000' } }, journal: /** @type {any} */ (j), liasse: /** @type {any} */ (liasse), regles, jur: jeu });
  const r = go(jur()), p = r.impot.pme;
  assert.equal(r.cases['2033-B|218'].statut, 'juste', r.cases['2033-B|218'].raison); assert.equal(r.cases['2033-A|120'].statut, REPRIS);
  assert.deepEqual([p.conditions.ca.statut, p.conditions.libere.statut, p.duree], ['lue', 'lue', { mois: 12 }], JSON.stringify(p.conditions));
  assert.equal(r.impot.statut, AP); assert.ok(!JSON.stringify(r.impot.partiel || r.impot.montants).includes('durée non lue'));
  const s = go(null); for (const k of Object.keys(r.cases)) assert.equal(r.cases[k].statut, s.cases[k].statut, k);
});
test('pme-ca-14 : branchement : les centimes du journal jugent le seuil (un centime au-dessus, case juste à l\'euro)', () => {
  const liasse = { cases: Object.fromEntries(['2033-A|120', ...['210', '214', '218', '230'].map((k) => `2033-B|${k}`)].map((k) => [k, { etat: 'imprime', centimes: k === '2033-A|120' ? 700000 : k === '2033-B|218' ? SEUIL : 0 }])) }; // inventé
  const balance = { 101300: cpt(-700000, REPRIS), 512000: cpt(700001 + SEUIL), 706000: cpt(-(SEUIL + 1)) }; // inventé
  const j = { balance, statuts: [], ecritures: journal().ecritures, controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'b', date: `${AN}-12-31`, egal: true }] } };
  const r = casesEntite({ an: AN, cfg: { comptes: { b: '512000' } }, journal: /** @type {any} */ (j), liasse: /** @type {any} */ (liasse), regles, jur: jur() });
  assert.equal(r.cases['2033-B|218'].statut, 'juste', r.cases['2033-B|218'].raison); assert.equal(r.impot.pme.conditions.ca.statut, 'non-remplie');
});
