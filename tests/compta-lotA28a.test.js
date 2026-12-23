// Lot A28a (action 28 : dotations en jours réels). Tests écrits AVANT le code. Données inventées (aucun montant réel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dotationTheorique } from '../api/_compta_plan_amortissement.js';
import { dotationsJours, dotationsSur, VERSION_DOTATIONS } from '../compta/preuves/dotations-jours.js';
import { finLmnpBase, signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { configLue } from './aide-reglages-prives.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').dotations, IMMOS = configLue('lmnp.json').immobilisations;
const L = (/** @type {any} */ x) => ({ numero: 'A1', compte: '218400', bien: 'b1', debut: '2020-01-01', designation: 'Zorglub', valeur: 1000, duree: 10, amortDebut: 500, dotation: 100, amortFin: 600, ...x });
/** ligne entrée dans l'exercice, 100,03 sur 5 ans au 24/07/2025 : 8,82 en jours réels, 8,73 au cabinet (360 j) */
const N = (/** @type {any} */ x) => L({ numero: 'N1', debut: '2025-07-24', valeur: 100.03, duree: 5, amortDebut: 0, dotation: 8.73, ...x });
const I = (/** @type {any[]} */ ...lignes) => ({ au: '2025-12-31', terrains: [{ compte: '211000', bien: 'b1', valeur: 700 }], lignes });
const A = (/** @type {any} */ x) => ({ cle: 'f1', source: 'fec', compte: '218400', date: '2025-07-24', montant: 10003, terrain: false, statut: 'prouvee', raisons: [], plan: { statut: 'sourcee', duree_ans: 5 }, ...x });
const M = [{ numero: 'N1', date: '2025-07-24', source: 'annonce en ligne du 24/07' }];
const d = (/** @type {any} */ immos, /** @type {any[]} */ acq = [], /** @type {any} */ mes = [], an = 2025) => dotationsJours({ an, immos, acquisitions: { acquisitions: acq, controle: [] }, misesEnService: mes });
const un = (/** @type {any} */ r) => r.lignes[0];

test('A28a-1 : une seule fonction ; jours réels, un seul arrondi ; base 360 inchangée', () => {
  const l = N({});
  assert.equal(dotationTheorique(l, 2025), 873);
  assert.equal(dotationTheorique(l, 2025, { joursReels: true }), 882); // 883 avec l'annuité arrondie d'abord
  const j = (/** @type {string} */ debut, /** @type {number} */ an) => dotationTheorique(L({ debut, valeur: 10000, duree: 5 }), an, { joursReels: true });
  assert.equal(j('2025-01-01', 2025), 200000); assert.equal(j('2025-12-31', 2025), 548);
  assert.equal(j('2028-12-31', 2028), 546); assert.equal(j('2028-02-29', 2028), 167760); // 168219 avec 365
  assert.equal(j('2026-01-01', 2025), 0); assert.equal(j('2025-02-30', 2025), null);
  assert.equal(dotationTheorique(L({ debut: 'x' }), 2025, { joursReels: true }), null);
});

test('A28a-2 : bien d’avant l’exercice égal au cabinet, base à prouver, jamais prouvé', () => {
  const r = d(I(L({})));
  assert.equal(un(r).dotation, 10000); assert.equal(un(r).statut, 'egal-cabinet'); assert.equal(un(r).cause, null);
  assert.deepEqual(r.sommes, { prouve: 0, egal_cabinet: 10000, a_prouver: 0, total: 10000 });
});

test('A28a-3 : déjà fini = 0 ; fin de durée dans l’exercice = reste, pas l’annuité', () => {
  const r = d(I(L({ amortDebut: 1000, dotation: 0 }), L({ numero: 'A2', amortDebut: 969.5, dotation: 30.5 })));
  assert.deepEqual(r.lignes.map((x) => x.dotation), [0, 3050]);
  assert.ok(r.lignes.every((x) => x.statut === 'egal-cabinet'));
});

test('A28a-4 : achat non prouvé : calculé pour comparer, à prouver, raisons de l’achat reprises, cause « jours »', () => {
  const r = d(I(N({})), [A({ statut: 'a-prouver', raisons: ['paiement-absent'] })]);
  assert.equal(un(r).dotation, 882); assert.equal(un(r).ecart, 9); assert.equal(un(r).cause, 'jours'); assert.equal(un(r).statut, 'a-prouver');
  assert.ok(un(r).raisons.includes('achat-non-prouve')); assert.deepEqual(un(r).achat_raisons, ['paiement-absent']);
  assert.deepEqual(r.sommes, { prouve: 0, egal_cabinet: 0, a_prouver: 882, total: 882 });
});

test('A28a-5 : 1er janvier de l’exercice : égal au cabinet mais à prouver, aucun écart de jours', () => {
  const r = d(I(L({ debut: '2025-01-01', amortDebut: 0 })), [A({ date: '2025-01-01', montant: 100000, plan: { statut: 'sourcee', duree_ans: 10 } })]);
  assert.equal(un(r).ecart, 0); assert.equal(un(r).cause, null); assert.equal(un(r).statut, 'a-prouver');
  assert.deepEqual(un(r).raisons, ['mise-en-service-a-prouver']);
});

test('A28a-6 : achat, mise en service et durée prouvés = seul cas « prouvé »', () => {
  const r = d(I(N({})), [A({})], M);
  assert.equal(un(r).statut, 'prouvee'); assert.deepEqual(un(r).raisons, []); assert.equal(r.sommes.prouve, 882);
  assert.deepEqual(un(d(I(N({})), [A({})])).raisons, ['mise-en-service-a-prouver']);
  for (const plan of [{ statut: 'a-prouver', duree_ans: 5 }, { statut: 'sourcee', duree_ans: 3 }, undefined]) assert.deepEqual(un(d(I(N({})), [A({ plan })], M)).raisons, ['duree-non-sourcee']);
});

test('A28a-7 : mise en service déclarée : date différente nommée ; sans source, en double ou avant l’achat = refusée', () => {
  const r = d(I(N({})), [A({})], [{ ...M[0], date: '2025-08-01' }]);
  assert.equal(un(r).dotation, 839); assert.equal(un(r).cause, 'mise-en-service'); assert.equal(un(r).debut_retenu, '2025-08-01');
  for (const m of [[{ ...M[0], source: ' ' }], [M[0], M[0]], [{ ...M[0], date: '2025-07-23' }], [{ ...M[0], date: '2025-02-30' }], null, 'x']) {
    const x = un(d(I(N({})), [A({})], m)); assert.equal(x.statut, 'a-prouver'); assert.equal(x.dotation, 882);
  }
  const apres = un(d(I(N({})), [A({})], [{ ...M[0], date: '2026-03-01' }])); assert.equal(apres.dotation, 0);
});

test('A28a-8 : rapprochement compte + date + montant, unique des deux côtés', () => {
  const deux = d(I(N({}), N({ numero: 'N2' })), [A({}), A({ cle: 'f2' })], M);
  assert.ok(deux.lignes.every((x) => x.raisons.includes('achat-non-relie') && x.statut === 'a-prouver'));
  // un seul côté en double : non relié aussi ; l'achat en trop est listé
  const a2 = d(I(N({})), [A({}), A({ cle: 'f2' })], M); assert.ok(un(a2).raisons.includes('achat-non-relie'));
  assert.deepEqual(a2.anomalies, [{ raison: 'achat-sans-ligne', cle: 'f2', compte: '218400' }]);
  const l2 = d(I(N({}), N({ numero: 'N2' })), [A({})], [...M, { ...M[0], numero: 'N2' }]);
  assert.ok(l2.lignes.every((x) => x.raisons.includes('achat-non-relie') && x.statut === 'a-prouver'));
  const r = d(I(N({})), [A({ montant: 10004 })], M);
  assert.ok(un(r).raisons.includes('achat-non-relie'));
  assert.deepEqual(r.anomalies.map((x) => x.raison).sort(), ['achat-sans-ligne', 'ligne-sans-achat']);
  assert.ok(un(d(I(N({})), [A({ source: 'banque' })], M)).raisons.includes('achat-non-relie'));
  assert.deepEqual(d(I(L({})), [A({ terrain: true, compte: '211000' })]).anomalies, []); // terrain à part
  assert.deepEqual(d(I(L({})), [A({ montant: -10003 })]).anomalies, []); // crédit : pas un achat
});

test('A28a-9 : écart qui ne vient pas des jours = inexpliqué, dans « à prouver », même pour un bien ancien', () => {
  const r = d(I(L({ dotation: 90 }), N({ dotation: 9.99 })), [A({})], M);
  assert.deepEqual(r.lignes.map((x) => [x.cause, x.statut]), [['inexplique', 'a-prouver'], ['inexplique', 'a-prouver']]);
  assert.equal(r.sommes.a_prouver, 10882); assert.equal(r.sommes.egal_cabinet, 0);
});

test('A28a-10 : ligne illisible, date impossible ou future, numéro en double : sans montant, total absent, jamais partiel', () => {
  for (const [x, raison] of /** @type {[any, string][]} */ ([[{ valeur: 'x' }, 'ligne-illisible'], [{ valeur: -5 }, 'ligne-illisible'], [{ duree: 0 }, 'ligne-illisible'], [{ debut: '2025-07-24' }, 'ligne-illisible'], [{ compte: '211000' }, 'ligne-illisible'], [{ amortDebut: -1 }, 'ligne-illisible'],
    [{ amortDebut: 1001 }, 'ligne-illisible'], [{ dotation: null }, 'ligne-illisible'], [{ debut: '2025-02-30' }, 'date-impossible'], [{ debut: null }, 'date-impossible'], [{ debut: '2026-01-01' }, 'debut-apres-exercice'], [{ numero: '' }, 'numero-absent-ou-double']])) {
    const r = d(I(L({ numero: 'Z' }), L(x)));
    assert.equal(r.lignes[1].dotation, null, raison); assert.deepEqual(r.lignes[1].raisons, [raison]);
    assert.deepEqual(r.sommes, { prouve: 0, egal_cabinet: 10000, a_prouver: null, total: null });
  }
  const r = d(I(L({}), L({}))); assert.ok(r.lignes.every((x) => x.dotation === null && x.raisons[0] === 'numero-absent-ou-double'));
  assert.equal(d(I(L({}), /** @type {any} */ (null))).sommes.total, null);
});

test('A28a-11 : libellés identiques distingués par leur numéro ; terrains listés, non amortis', () => {
  const r = d(I(L({}), L({ numero: 'A2' })));
  assert.deepEqual(r.lignes.map((x) => x.numero), ['A1', 'A2']); assert.equal(r.sommes.total, 20000);
  assert.deepEqual(r.terrains, [{ compte: '211000', bien: 'b1', valeur: 70000, dotation: 0 }]);
  assert.ok(r.limites.some((x) => /sortie/.test(x)));
});

test('A28a-12 : tableau absent ou d’un autre exercice ; acquisitions absentes, en erreur ou sans contrôle passé', () => {
  for (const [i, raison] of /** @type {[any, string][]} */ ([[null, 'tableau-absent'], [{ au: '2024-12-31', lignes: [L({})] }, 'tableau-autre-exercice'], [{ au: '2025-06-30', lignes: [L({})] }, 'tableau-autre-exercice'], [{ au: '2025-12-31', lignes: [] }, 'tableau-absent']])) {
    const r = d(i); assert.deepEqual(r.raisons, [raison]); assert.deepEqual(r.sommes, { prouve: null, egal_cabinet: null, a_prouver: null, total: null });
  }
  for (const ac of [null, { erreur: 'x' }, { acquisitions: [A({})] }, { acquisitions: [A({})], controle: ['manquement'] }]) {
    const r = dotationsJours({ an: 2025, immos: I(N({}), L({})), acquisitions: ac, misesEnService: M });
    assert.deepEqual(un(r).raisons, ['acquisitions-absentes']); assert.equal(r.lignes[1].statut, 'egal-cabinet'); assert.deepEqual(r.anomalies, []);
  }
});

test('A28a-13 : exercice bissextile : 366 jours, 29 février et 31 décembre', () => {
  const i = (/** @type {string} */ debut) => ({ ...I(N({ debut, valeur: 10000 })), au: '2028-12-31' });
  assert.equal(un(d(i('2028-02-29'), [], [], 2028)).dotation, 167760); assert.equal(un(d(i('2028-12-31'), [], [], 2028)).dotation, 546);
});

test('A28a-14 : panne à part ; raisons et version de la config = celles du code', () => {
  assert.match(dotationsSur(/** @type {any} */ (new Proxy({}, { get() { throw new Error('boum'); } }))).erreur, /boum/);
  assert.equal(CFG.version, VERSION_DOTATIONS);
  const code = fs.readFileSync(new URL('../compta/preuves/dotations-jours.js', import.meta.url), 'utf8');
  const utilisees = new Set([...code.matchAll(/R\('([a-z-]+)'\)/g)].map((m) => m[1]));
  assert.deepEqual([...utilisees].sort(), Object.keys(CFG.raisons).sort());
});

test('A28a-15 : vrai tableau du cabinet : aucun écart sans cause, aucun montant dit prouvé, une ligne par immobilisation', () => {
  const an = Number(IMMOS.au.slice(0, 4)), r = dotationsJours({ an, immos: IMMOS, acquisitions: null, misesEnService: [] });
  assert.equal(r.lignes.length, IMMOS.lignes.length);
  assert.ok(r.lignes.every((x) => x.cause !== 'inexplique' && x.dotation != null));
  assert.equal(r.sommes.prouve, 0);
  assert.equal(r.lignes.filter((x) => x.debut < `${an}-01-01`).reduce((s, x) => s + x.dotation, 0), r.sommes.egal_cabinet);
});

test('A28a-16 : rangé dans fin_lmnp, version suivie par l’empreinte des sources', async () => {
  const fx = creerFaits(stockageMemoire()), e = { fx, an: 2025, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [] };
  const r = await finLmnpBase(e);
  assert.equal(r.dotations.version, VERSION_DOTATIONS); assert.ok(r.sources.versions.includes(VERSION_DOTATIONS));
  assert.equal(await signatureFinLmnp({ fx, an: 2025, precA: null }), r.sources_sha);
  const p = await finLmnpBase({ ...e, dotationsDe: () => ({ erreur: 'dotations en panne : boum' }) });
  assert.ok(p.erreurs.includes('dotations en panne : boum')); assert.ok(p.ouverture);
});

test('A28a-17 : l’année qui suit l’entrée, le reste part du cumul déposé (360 jours), jamais d’un cumul refait en jours (lot 51i)', () => {
  // valeur 100,03 sur 1 an, entrée le 24/07/2024 : 43,62 en 360 jours (déposé), 44,00 en jours réels
  const l = N({ debut: '2024-07-24', duree: 1, amortDebut: 43.62, dotation: 56.41 }), r = d(I(l));
  assert.notEqual(dotationTheorique(l, 2024, { joursReels: true }), 4362, 'exemple utile : les deux cumuls diffèrent');
  assert.equal(un(r).dotation, 10003 - 4362);
});

test('A28a-18 : la dotation déposée reste rendue telle quelle à côté de celle en jours, avec leur écart (lot 51i)', () => {
  const r = d(I(N({})));
  assert.deepEqual([un(r).dotation, un(r).cabinet, un(r).ecart], [882, 873, 9]);
  assert.equal(r.cabinet, 873, 'total déposé');
});
