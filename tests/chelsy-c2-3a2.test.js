// Lot C2-3a2 : cause possible de l'écart 350 (60 % du don), sortie « impot » (IS toujours à prouver, compte d'IS lu), reliquats C2-3a1
// (plan refaire-zero/chelsy/plan-c2-3a2.md relu « pro »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { donEtImpot } from '../compta/faits/corrections-fiscales.js';
import { casesEntite, statutImpot } from '../compta/faits/liasse-entite.js';
import { rangerLiasseEntite, chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { LIASSE_IS } from '../api/_config.js';

const JE = createRequire(import.meta.url)('../config/journal-entites.json');
const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: { don: { charge: '623800' }, is: { compte: '444000' } } };
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve', a_prouver = 0) => ({ debit, credit, solde: debit - credit, statut, a_prouver });
const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0), '444000': b(500, 500, 'a-prouver', 1) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
const L = (/** @type {string} */ motif, /** @type {any} */ k, /** @type {any} */ c) => ({ motif, case: k, centimes: c, raison: 'r' });
const plaq = (/** @type {Record<string, any>} */ v) => ({ cases: Object.fromEntries(Object.entries(v).map(([k, c]) => [`2033-B|${k}`, { etat: 'imprime', centimes: c }])), a_prouver: [] });
const run = (/** @type {any[]} */ lignes, /** @type {any} */ liasse = null, /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: CFG, journal: JOURNAL, liasse, regles: LIASSE_IS, corrections: { lignes }, ...o });
const POSSIBLE = /écart égal, à l'euro, à 60 % du don .*cause possible, non prouvée/;

test('C2-3a2-1 : cause possible : plaquette = appli + 60 % du don (don au seuil fixe compris) ; sinon texte générique ; statut toujours a-prouver', () => {
  const base = [L('sci-n1', '350', 30000), L('reduction-mecenat', '350', 0), L('don', '330', 100000)];
  const x = run(base, plaq({ 350: 90000 })).cases['2033-B|350'];
  assert.equal(x.appli, 300); assert.match(x.raison, POSSIBLE); assert.equal(x.statut, 'a-prouver');
  const seuil = [L('sci-n1', '350', 30000), L('don', '330', 2000000)];
  assert.match(run(seuil, plaq({ 350: 1230000 })).cases['2033-B|350'].raison, POSSIBLE);
  const generique = (/** @type {any[]} */ ls, /** @type {any} */ p) => { const c = run(ls, p).cases['2033-B|350']; assert.doesNotMatch(c.raison, POSSIBLE); assert.equal(c.statut, 'a-prouver'); };
  generique(base, plaq({ 350: 89900 }));                                                             // autre écart
  generique(base, plaq({ 350: 24000 }));                                                             // plaquette < appli
  generique([L('sci-n1', '350', 30000), L('don', '330', 2000500)], plaq({ 350: 1230300 }));         // au-delà du seuil fixe
  generique([L('sci-n1', '350', 30000), L('don', '330', 101)], plaq({ 350: 30100 }));               // 60 % non entier de centimes
  generique([...base, L('don', '330', 100000)], plaq({ 350: 90000 }));                              // deux lignes don
  generique([L('sci-n1', '350', null), L('don', '330', 100000)], plaq({ 350: 90000 }));             // appli null
  generique(base, { cases: { '2033-B|350': { etat: 'illisible', centimes: null } }, a_prouver: [] }); // plaquette illisible
  assert.doesNotMatch(run(base, plaq({ 330: 100000 + 60000 })).cases['2033-B|330'].raison, POSSIBLE); // 330 : jamais ce texte
});

test('C2-3a2-2 : impot : centimes null, a-prouver ; raison selon 352 / 354 ; compte d\'IS lu, absent, journal absent, config sans od.is', () => {
  const r = run([]);
  assert.deepEqual([r.impot.centimes, r.impot.statut], [null, 'a-prouver']); assert.match(r.impot.raison, /résultat fiscal à prouver/);
  assert.deepEqual(r.impot.compte_444, { compte: '444000', centimes: 0, statut: 'a-prouver', raison: '1 ligne(s) à prouver au compte' });
  const juste = { '2033-B|352': { statut: 'juste' }, '2033-B|354': { statut: 'juste' } };
  assert.match(statutImpot(juste, CFG, JOURNAL).raison, /impôt jamais juste tant que/); assert.equal(statutImpot(juste, CFG, JOURNAL).centimes, null);
  assert.match(statutImpot({ ...juste, '2033-B|354': { statut: 'a-prouver' } }, CFG, JOURNAL).raison, /résultat fiscal à prouver/);
  const ok = run([], null, { journal: { ...JOURNAL, balance: { ...JOURNAL.balance, '444000': b(0, 0) } } });
  assert.deepEqual([ok.impot.compte_444.statut, ok.impot.compte_444.raison], ['prouve', null]);
  assert.match(run([], null, { journal: { ...JOURNAL, balance: { '512000': b(1, 0) } } }).impot.compte_444.raison, /compte absent du journal/);
  assert.equal(run([], null, { journal: null }).impot.compte_444.raison, 'journal absent');
  assert.equal(run([], null, { journal: { ...JOURNAL, balance: { ...JOURNAL.balance, '444000': b(0, 700) } } }).impot.compte_444.centimes, -700, 'solde = débit − crédit');
  assert.match(run([], null, { cfg: { ...CFG, od: {} } }).impot.compte_444.raison, /non réglé en config/);
  const E = JE.entites.CHELSY;
  assert.ok(Object.values(E.contreparties).includes(E.od.is.compte), 'compte d\'IS de la config = contrepartie d\'une règle de banque');
});

test('C2-3a2-3 : réduction : balance vide = null ; sans don chiffré = raison courte', () => {
  const red = (/** @type {any} */ j) => donEtImpot(CFG, j).filter((l) => l.motif === 'reduction-mecenat');
  assert.deepEqual(red({ balance: {}, statuts: [], ecritures: [] }).map((l) => [l.centimes, l.raison]), [[null, 'balance du journal vide : réduction mécénat non lue']]);
  assert.doesNotMatch(red({ balance: { '512000': b(1, 0) }, statuts: [], ecritures: [] })[0].raison, /imputation/);
});

test('C2-3a2-4 : serveur : enPlus.impot rendu (euros du compte d\'IS), périmé marqué ; ancien jeu sans impot : null + raison', async () => {
  const faits = creerFaits(stockageMemoire()), t = new Date('2026-01-02T00:00:00Z');
  const kj = cleJeu('journal-chelsy', AN, JOURNAL);
  await faits.ajouter([[kj, JOURNAL], [cleFin('journal-chelsy', AN, t), { jeu: kj }]]);
  assert.equal((await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') })).ok, true);
  const c = await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits);
  assert.deepEqual([c.enPlus.impot.statut, c.enPlus.impot.euros, c.enPlus.impot.compte_444.euros, 'perime' in c.enPlus.impot], ['a-prouver', null, 0, false]);
  const j2 = { ...JOURNAL, statuts: [{ quoi: 'x', statut: 'prouve' }] }, k2 = cleJeu('journal-chelsy', AN, j2);
  await faits.ajouter([[k2, j2], [cleFin('journal-chelsy', AN, new Date('2026-01-04T00:00:00Z')), { jeu: k2 }]]);
  const per = (await chercherLiasseEntite(AN, 'CHELSY', {}, '', faits)).enPlus.impot;
  assert.deepEqual([per.perime, per.montants, per.partiel], [true, null, null]); // lot is-cadre-c-1 : montants d'un jeu périmé jamais rendus
  const f2 = creerFaits(stockageMemoire()), vieux = { version_code: 'liasse-entite-5', sources: { journal: null, liasse: null }, cases: {}, compteur: {} }, kv = cleJeu('liasse-appli-chelsy', AN, vieux);
  await f2.ajouter([[kv, vieux], [cleFin('liasse-appli-chelsy', AN, t), { jeu: kv }]]);
  const o = await chercherLiasseEntite(AN, 'CHELSY', {}, '', f2);
  assert.equal(o.enPlus.impot.statut, null); assert.match(o.enPlus.impot.raison, /autre version : liasse-entite-5/);
});
