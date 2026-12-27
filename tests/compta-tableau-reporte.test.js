// Lot tableau-report-1 : tableau des immobilisations de début N repris du tableau au 31/12/N-1, contrôlé contre l'ouverture N.
// Tests écrits AVANT le code. Données inventées (aucun montant réel) ; numéros de compte du plan comptable déjà au dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tableauReporte, VERSION_TABLEAU_REPORTE } from '../compta/preuves/tableau-reporte.js';
import { dotationsJours } from '../compta/preuves/dotations-jours.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').tableau_reporte;
const L = (/** @type {any} */ x) => ({ numero: 'A1', compte: '218400', bien: 'b1', debut: '2020-01-01', designation: 'Zorglub', valeur: 1000, duree: 10, amortDebut: 500, dotation: 100, amortFin: 600, ...x });
const I = (/** @type {any[]} */ lignes, /** @type {any} */ x = {}) => ({ au: '2025-12-31', terrains: [{ compte: '211000', bien: 'b1', valeur: 700 }], lignes, ...x });
const O = (/** @type {any[]} */ lignes, /** @type {any} */ x = {}) => ({ exercice_clos: 2025, date: '2026-01-01', statut: 'egal-depose', lignes, ...x });
const D = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit = 0) => ({ compte, debit, credit, date: '2026-01-01' });
/** ouverture juste pour une ligne L({}) et le terrain */
const OK = () => [D('218400', 100000), D('281840', 0, 60000), D('211000', 70000), D('512000', 5000), D('108000', 0, 115000)];
const r = (/** @type {any} */ immos, /** @type {any} */ ouverture, /** @type {any} */ x = {}) => tableauReporte({ an: 2026, immos, ouverture, sorties: [], ...x });
const codes = (/** @type {any} */ x) => x.raisons.map((/** @type {any} */ y) => y.code);

test('TR1-1 : cas courant : repris, amortissements de début = fin N-1, dotation null, centimes, jamais prouvé', () => {
  const x = r(I([L({}), L({ numero: 'A2', amortDebut: 1000, dotation: 0, amortFin: 1000 })]), O([D('218400', 200000), D('281840', 0, 160000), D('211000', 70000)]));
  assert.equal(x.version, VERSION_TABLEAU_REPORTE); assert.equal(x.an, 2026); assert.equal(x.date, '2026-01-01');
  assert.equal(x.statut, 'repris'); assert.deepEqual(x.raisons, []);
  assert.deepEqual(x.lignes[0], { numero: 'A1', compte: '218400', bien: 'b1', designation: 'Zorglub', debut: '2020-01-01', duree: 10, valeur_centimes: 100000, amort_debut_centimes: 60000, dotation: null, statut: 'repris' });
  assert.equal(x.lignes[1].amort_debut_centimes, 100000); // déjà entièrement amortie : gardée, reste 0
  assert.deepEqual(x.terrains, [{ compte: '211000', bien: 'b1', valeur_centimes: 70000, dotation: 0, statut: 'repris' }]);
  assert.deepEqual([...new Set([...x.lignes, ...x.terrains].map((/** @type {any} */ y) => y.statut))], ['repris']); assert.ok(!/"prouvee?"/.test(JSON.stringify(x))); assert.ok(x.limites.includes('repris-non-prouve') && x.limites.includes('controle-par-compte'));
  assert.equal(typeof x.sources.immos_sha, 'string'); assert.equal(x.sources.immos_sha.length, 64); assert.equal(x.sources.ouverture_sha.length, 64);
});

test('TR1-2 : bien entré en N-1 reporté comme les autres, date de début gardée', () => {
  const x = r(I([L({ numero: 'N1', debut: '2025-07-24', amortDebut: 0, dotation: 50, amortFin: 50 })]), O([D('218400', 100000), D('281840', 0, 5000), D('211000', 70000)]));
  assert.equal(x.statut, 'repris'); assert.equal(x.lignes[0].debut, '2025-07-24'); assert.equal(x.lignes[0].amort_debut_centimes, 5000);
});

test('TR1-3 : sorties N-1 lues : aucune ligne retirée, limite écrite ; non lues : autre limite', () => {
  const s = [{ bien: 'b1', date: '2025-03-05', statut: 'a-prouver', raison: 'ancienne-valeur-non-identifiee', ancienne_valeur: null }];
  const x = r(I([L({})]), O(OK()), { sorties: s });
  assert.equal(x.lignes.length, 1); assert.ok(x.limites.includes('sorties-n-1-non-deduites'));
  assert.deepEqual(x.sorties_n_1, [{ bien: 'b1', date: '2025-03-05', statut: 'a-prouver' }]);
  const y = r(I([L({})]), O(OK()), { sorties: null });
  assert.ok(y.limites.includes('sorties-n-1-non-lues')); assert.equal(y.lignes.length, 1);
  assert.ok(!r(I([L({})]), O(OK())).limites.some((/** @type {string} */ c) => c.startsWith('sorties')));
});

test('TR1-4 : tableau absent ou d’un autre exercice : refus, aucune ligne', () => {
  for (const [immos, code] of [[null, 'tableau-absent'], [I([]), 'tableau-absent'], [I([L({})], { au: '2024-12-31' }), 'tableau-pas-n-1'], [I([L({})], { au: '2026-12-31' }), 'tableau-pas-n-1']]) {
    const x = r(immos, O(OK()));
    assert.equal(x.statut, 'refuse'); assert.deepEqual(codes(x), [code]); assert.deepEqual(x.lignes, []); assert.deepEqual(x.terrains, []);
  }
});

test('TR1-5 : ouverture absente, illisible, d’un autre exercice ou pas égale au bilan déposé : refus', () => {
  const t = I([L({})]);
  assert.deepEqual(codes(r(t, null)), ['ouverture-absente']); assert.deepEqual(codes(r(t, O([]))), ['ouverture-absente']);
  assert.ok(codes(r(t, O(OK(), { exercice_clos: 2024 }))).includes('ouverture-pas-n'));
  assert.ok(codes(r(t, O(OK(), { date: '2025-01-01' }))).includes('ouverture-pas-n'));
  for (const st of ['ecart', 'a-prouver', undefined]) assert.ok(codes(r(t, O(OK(), { statut: st }))).includes('ouverture-non-egale'));
  assert.ok(codes(r(t, O([...OK(), { compte: '218400', debit: 1.5, credit: 0 }]))).includes('ouverture-illisible'));
  assert.ok(codes(r(t, O([...OK(), { debit: 1, credit: 0 }]))).includes('ouverture-illisible'));
  assert.deepEqual(r(t, null).lignes, []);
});

test('TR1-6 : un centime d’écart, un sens contraire, un compte manquant : refus entier avec le compte', () => {
  const t = I([L({})]);
  const un = r(t, O([D('218400', 100001), D('281840', 0, 60000), D('211000', 70000)]));
  assert.equal(un.statut, 'refuse'); assert.deepEqual(un.raisons, [{ code: 'compte-different-ouverture', compte: '218400' }]); assert.deepEqual(un.lignes, []);
  assert.deepEqual(r(t, O([D('218400', 100000), D('281840', 60000), D('211000', 70000)])).raisons, [{ code: 'compte-different-ouverture', compte: '281840' }]); // sens contraire
  assert.deepEqual(r(t, O([D('218400', 0, 100000), D('281840', 0, 60000), D('211000', 70000)])).raisons, [{ code: 'compte-different-ouverture', compte: '218400' }]);
  assert.deepEqual(r(t, O([D('218400', 100000), D('281840', 0, 60000)])).raisons, [{ code: 'compte-different-ouverture', compte: '211000' }]); // terrain absent
  assert.deepEqual(r(t, O([...OK(), D('218410', 5000)])).raisons, [{ code: 'compte-different-ouverture', compte: '218410' }]); // compte de l'ouverture sans ligne
  assert.deepEqual(r(t, O([D('218400', 100000), D('211000', 70000)])).raisons, [{ code: 'compte-different-ouverture', compte: '281840' }]); // cumul absent
});

test('TR1-7 : comptes en chaîne exacte, paires du plan comptable, doubles et autres comptes de classe 2', () => {
  assert.deepEqual(r(I([L({ compte: '2184' })]), O(OK())).raisons.filter((/** @type {any} */ y) => y.code === 'compte-sans-paire'), [{ code: 'compte-sans-paire', compte: '2184' }]);
  assert.deepEqual(r(I([L({ compte: 218400 })]), O(OK())).raisons.filter((/** @type {any} */ y) => y.code === 'compte-sans-paire').length, 1); // nombre ≠ chaîne
  assert.deepEqual(r(I([L({})], { terrains: [{ compte: '211999', bien: 'b1', valeur: 700 }] }), O(OK())).raisons.filter((/** @type {any} */ y) => y.code === 'compte-sans-paire'), [{ code: 'compte-sans-paire', compte: '211999' }]);
  assert.deepEqual(codes(r(I([L({})]), O([...OK(), D('218400', 0)]))), ['compte-double-ouverture']);
  for (const c of ['205', '231', '271', '291', '219', '289']) assert.deepEqual(r(I([L({})]), O([...OK(), D(c, 100)])).raisons, [{ code: 'compte-classe-2-non-traite', compte: c }]);
});

test('TR1-8 : lignes incohérentes : refus', () => {
  const t = (/** @type {any} */ x) => codes(r(I([L(x)]), O(OK())));
  assert.ok(t({ amortFin: 601 }).includes('ligne-illisible')); // début + dotation ≠ fin
  assert.ok(t({ amortDebut: 1000, dotation: 100, amortFin: 1100 }).includes('ligne-illisible')); // cumul > valeur
  assert.ok(t({ valeur: 0 }).includes('ligne-illisible')); assert.ok(t({ valeur: -5 }).includes('ligne-illisible'));
  assert.ok(t({ valeur: '1000' }).includes('ligne-illisible')); assert.ok(t({ duree: 0 }).includes('ligne-illisible')); assert.ok(t({ duree: 'x' }).includes('ligne-illisible'));
  assert.ok(t({ valeur: 1000.001 }).includes('ligne-illisible')); // pas un nombre entier de centimes
  assert.ok(t({ debut: '2020-02-30' }).includes('date-impossible')); assert.ok(t({ debut: null }).includes('date-impossible'));
  assert.ok(t({ debut: '2026-01-01' }).includes('debut-apres-exercice'));
  assert.ok(t({ debut: '2025-01-01', amortDebut: 10, dotation: 590, amortFin: 600 }).includes('ligne-illisible')); // cumul au début d'un bien entré en N-1
  assert.ok(t({ compte: '211000' }).includes('ligne-illisible')); // terrain parmi les biens amortis
  assert.ok(t({ numero: '' }).includes('numero-absent-ou-double'));
  assert.ok(codes(r(I([L({}), L({ amortDebut: 0, dotation: 0, amortFin: 0 })]), O(OK()))).includes('numero-absent-ou-double'));
  for (const v of [0, -1, 'x', 700.001]) assert.ok(codes(r(I([L({})], { terrains: [{ compte: '211000', bien: 'b1', valeur: v }] }), O(OK()))).includes('ligne-illisible'));
  assert.deepEqual(r(I([L({ valeur: 0 })]), O(OK())).lignes, []);
});

test('TR1-9 : résultat refusé tel quel par dotationsJours (aucune dotation avant le lot des dotations)', () => {
  const x = r(I([L({})]), O(OK()));
  const d = dotationsJours({ an: 2026, immos: x, acquisitions: { acquisitions: [], controle: [] }, misesEnService: [] });
  assert.deepEqual(d.raisons, ['tableau-autre-exercice']); assert.equal(d.sommes.total, null);
  const e = dotationsJours({ an: 2026, immos: { ...x, au: '2026-12-31' }, acquisitions: { acquisitions: [], controle: [] }, misesEnService: [] });
  assert.equal(e.sommes.total, null); // lignes sans valeur en euros ni dotation : illisibles
});

test('TR1-10 : raisons et limites en liste fermée (config ↔ code), entrées jamais modifiées', () => {
  const src = fs.readFileSync(new URL('../compta/preuves/tableau-reporte.js', import.meta.url), 'utf8');
  const rs = [...src.matchAll(/R\('([a-z0-9-]+)'\)/g)].map((m) => m[1]), ls = [...src.matchAll(/LIM\('([a-z0-9-]+)'\)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(rs)].sort(), Object.keys(CFG.raisons).sort());
  assert.deepEqual([...new Set(ls)].sort(), Object.keys(CFG.limites).sort());
  assert.equal(CFG.version, VERSION_TABLEAU_REPORTE);
  const t = I([L({})]), o = O(OK()), avant = JSON.stringify([t, o]);
  r(t, o); assert.equal(JSON.stringify([t, o]), avant);
  assert.doesNotThrow(() => tableauReporte(/** @type {any} */ ({ an: 2026 })));
  assert.equal(tableauReporte(/** @type {any} */ ({ an: 2026, immos: 'x', ouverture: 5 })).statut, 'refuse');
});

test('TR1-11 (lot dotations-report-1) : débit ou crédit absent ou négatif, compte non numérique, an non entier, sorties illisibles', () => {
  const t = I([L({})]);
  assert.ok(codes(r(t, O([...OK(), { compte: '218410' }]))).includes('ouverture-illisible')); // absent, jamais lu comme 0
  assert.ok(codes(r(t, O([...OK(), { compte: '108000', debit: 0 }]))).includes('ouverture-illisible'));
  assert.ok(codes(r(t, O([...OK(), D('218410', -5, -5)]))).includes('ouverture-illisible'));
  assert.ok(codes(r(t, O([...OK(), D(' 218410', 0)]))).includes('ouverture-illisible'));
  assert.ok(codes(tableauReporte({ an: /** @type {any} */ ('2026'), immos: t, ouverture: O(OK()), sorties: [] })).includes('an-illisible'));
  const x = r(t, O(OK()), { sorties: [null, 5] });
  assert.equal(x.statut, 'repris'); assert.ok(x.limites.includes('sorties-n-1-non-lues')); assert.deepEqual(x.sorties_n_1, []);
});

test('TR1-12 (relecture lot dotations-report-1) : compte auxiliaire alphanumérique hors classe 2 accepté, classe 2 non numérique refusée, sortie sans date = non lue', () => {
  const t = I([L({})]);
  assert.ok(!codes(r(t, O([...OK(), D('401ABC', 0, 0)]))).includes('ouverture-illisible'));
  assert.ok(codes(r(t, O([...OK(), D('21841O', 0)]))).includes('ouverture-illisible'));
  const x = r(t, O(OK()), { sorties: [{}] });
  assert.ok(x.limites.includes('sorties-n-1-non-lues')); assert.deepEqual(x.sorties_n_1, []);
});
