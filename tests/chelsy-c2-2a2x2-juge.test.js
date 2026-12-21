// Lot C2-2a2-x2 : juge de la 2033-D cadres I-B (amortissements dérogatoires) et I-C (780), lecture par position, sur des pages
// inventées qui reprennent la mise en page réelle (colonne « C » à x = 96, numéros 1 à 7 du cadre C à x = 97, ligne TOTAL avec « 322 »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANGEES_2033D } from '../compta/preuves/liasse-pages.js';
import { CADRES_II_IV_VIDES } from './chelsy-c2-2a2y-page.js';
import { juge2033D, lireCadreIB, RANGEES_2033D_IB, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';

const fr = (/** @type {number} */ n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** ligne composée de champs placés à leur colonne x */
const place = (/** @type {[number, string][]} */ champs) => champs.reduce((l, [x, t]) => l.padEnd(x) + t, '');

/**
 * page 2033-D inventée : cadre I-A vide puis I-B / I-C
 * @param {{ v?: Record<string, number|string>, num?: Record<string, string|null>, ancre?: string, ancres?: number, cadreC?: Record<number, string>, ligne681?: string, total?: string }} o
 */
function page({ v = {}, num = {}, ancre = 'NON DÉDUCTIBLES POUR L\'ASSIETTE DE L\'IMPÔT', ancres = 1, cadreC = {}, ligne681 = '', total = '' } = {}) {
  const L = ['DGFiP N° 2033-D 2026', ...[...RANGEES_2033D, ['601', '603', '605', '607']].map((r) => `   Ligne de provision   ${r.join('          ')}`)];
  for (let i = 0; i < ancres; i++) L.push(place([[96, 'C'], [112, ancre]]));
  RANGEES_2033D_IB.forEach(([d, r], n) => {
    if (n === 1) L.push(place([[103, 'Indemnités pour congés à payer,']]));
    /** @type {[number, string][]} */ const ch = [[1, 'Poste'], [36, d], [65, r]];
    if (v[d] !== undefined) ch.splice(2, 0, [48, typeof v[d] === 'number' ? fr(Number(v[d])) : String(v[d])]);
    if (v[r] !== undefined) ch.push([80, typeof v[r] === 'number' ? fr(Number(v[r])) : String(v[r])]);
    const nu = d in num ? num[d] : (n ? String(n) : null);
    if (nu !== null) ch.push([d in num && num[d] === '9x' ? 102 : 97, nu === '9x' ? String(n) : nu]);
    if (cadreC[n]) ch.push([103, cadreC[n]]);
    if (n === 0 && ligne681) ch.push([97, ligne681]);
    L.push(place(ch));
  });
  L.push(total || place([[22, 'TOTAL 770'], [65, '775'], [97, 'Total à reporter ligne 322 du tableau n° 2033-B'], [150, '780']]), CADRES_II_IV_VIDES);
  return L.join('\n');
}
const et = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2033-D|${k}`];

test('C2-2a2-x2-1 : vides ancrées, numéros lus à leur colonne (reprise vide suivie du numéro = 0, régression G1) ; version', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a[23]/);
  const r = lireCadreIB(page());
  assert.equal(r.raison, null);
  assert.deepEqual(r.illisibles, []);
  assert.equal(r.cases['705'], 0);
  const j = juge2033D(page(), { b322: 0 });
  for (const k of [...RANGEES_2033D_IB.flat(), '770', '775', '780']) assert.equal(et(j, k).etat, 'vide-ancre', k);
});

test('C2-2a2-x2-2 : dotation et reprise imprimées + numéro ; 770/775 = Σ et = 602/604 justes', () => {
  const p = page({ v: { '720': 300, '725': 40 }, total: place([[22, 'TOTAL 770'], [40, '300'], [65, '775'], [80, '40'], [97, 'Total à reporter ligne 322 du tableau n° 2033-B'], [150, '780']]) }) // inventé
    .replace(/^(\s+Ligne de provision\s+)600\s+602\s+604\s+606$/m, '$1600          602   300          604   40          606   260'); // inventé
  const j = juge2033D(p);
  assert.equal(et(j, '720').valeur, 300); // inventé
  assert.equal(et(j, '725').valeur, 40); // inventé
  assert.ok(['770 = Σ dotations', '775 = Σ reprises', '770 = 602', '775 = 604'].every((n) => j.controles.some((c) => c.nom === n && c.ok)), JSON.stringify(j.controles.filter((c) => !c.ok)));
});

test('C2-2a2-x2-3 : numéro absent, faux, décalé, ou présent sur 681 = rangée illisible ; deux montants ou montant non lisible = case illisible', () => {
  assert.ok(lireCadreIB(page({ num: { '730': null } })).illisibles.includes('735'));
  assert.ok(lireCadreIB(page({ num: { '730': '5' } })).illisibles.includes('730'));
  assert.ok(lireCadreIB(page({ num: { '730': '9x' } })).illisibles.includes('730'));
  assert.ok(lireCadreIB(page({ ligne681: '1' })).illisibles.includes('681'));
  const deux = lireCadreIB(page({ v: { '740': 12 } }).replace(/^(.*\b740\s+12)/m, '$1   34')); // inventé
  assert.ok(deux.illisibles.includes('740'));
  assert.ok(lireCadreIB(page({ v: { '745': 'abc' } })).illisibles.includes('745'));
});

test('C2-2a2-x2-4 : ancre « NON DÉDUCTIBLES » absente ou en double = 16 cases et 780 vide illisibles', () => {
  for (const o of [{ ancre: 'Ventilation' }, { ancres: 2 }]) {
    const r = lireCadreIB(page(o));
    for (const k of [...RANGEES_2033D_IB.flat(), '780']) assert.ok(r.illisibles.includes(k), k);
    assert.match(String(r.raison), /colonne C/);
  }
});

test('C2-2a2-x2-5 : ligne du cadre C remplie et 780 vide = 780 illisible ; libellé sans chiffre = non remplie ; rangée illisible = 780 vide illisible', () => {
  const rempli = lireCadreIB(page({ cadreC: { 3: 'Congés payés          1 500' } })); // inventé
  assert.ok(rempli.illisibles.includes('780'));
  assert.match(String(rempli.raison), /remplie/);
  assert.deepEqual(lireCadreIB(page({ cadreC: { 1: 'charges sociales et fiscales' } })).illisibles, []);
  const ind = lireCadreIB(page({ num: { '760': null } }));
  assert.ok(ind.illisibles.includes('780'));
  assert.match(String(ind.raison), /indéfinie/);
});

test('C2-2a2-x2-6 : 770 ≠ Σ (les deux variantes) = contrôle faux ; variante sans 681 juste suffit ; 770 ≠ 602 ; 780 ≠ 322 ; 322 non lue = faux', () => {
  const tot = (/** @type {string} */ m770) => place([[22, 'TOTAL 770'], [40, m770], [65, '775'], [97, 'Total à reporter ligne 322 du tableau n° 2033-B'], [150, '780']]);
  const ia = (/** @type {string} */ p, /** @type {string} */ m) => p.replace(/^(\s+Ligne de provision\s+)600\s+602/m, `$1600          602   ${m}`);
  const faux = juge2033D(ia(page({ v: { '710': 300 }, total: tot('310') }), '310')); // inventé
  assert.ok(faux.controles.some((c) => c.nom === '770 = Σ dotations' && !c.ok));
  assert.equal(et(faux, '700').etat, 'illisible');
  const sans681 = juge2033D(ia(page({ v: { '681': 50, '710': 300 }, total: tot('300') }), '300')); // inventé
  assert.ok(sans681.controles.some((c) => c.nom === '770 = Σ dotations' && c.ok));
  const p602 = juge2033D(ia(page({ v: { '710': 300 }, total: tot('300') }), '290')); // inventé
  assert.ok(p602.controles.some((c) => c.nom === '770 = 602' && !c.ok));
  const v780 = page({ total: place([[22, 'TOTAL 770'], [65, '775'], [97, 'Total à reporter ligne 322 du tableau n° 2033-B'], [150, '780'], [160, '45']]) }); // inventé
  assert.ok(juge2033D(v780, { b322: 40 }).controles.some((c) => c.nom === '780 = 322 de la 2033-B' && !c.ok)); // inventé
  assert.equal(et(juge2033D(v780, { b322: 40 }), '780').etat, 'illisible'); // inventé
  assert.ok(juge2033D(v780, { b322: 45 }).controles.some((c) => c.nom === '780 = 322 de la 2033-B' && c.ok)); // inventé
  assert.ok(juge2033D(page(), { b322: null }).controles.some((c) => c.nom === '780 = 322 de la 2033-B' && !c.ok));
  assert.ok(!juge2033D(page()).controles.some((c) => c.nom === '780 = 322 de la 2033-B'));
});

test('C2-2a2-x2-7 : 770 = Σ avec 681 seulement (variante longue) = juste ; code de dotation en double ou code de reprise absent = rangée illisible', () => {
  const tot = place([[22, 'TOTAL 770'], [40, '350'], [65, '775'], [97, 'Total à reporter ligne 322 du tableau n° 2033-B'], [150, '780']]); // inventé
  const p = page({ v: { '681': 50, '710': 300 }, total: tot }).replace(/^(\s+Ligne de provision\s+)600\s+602/m, '$1600          602   350'); // inventé
  assert.ok(juge2033D(p).controles.some((c) => c.nom === '770 = Σ dotations' && c.ok));
  const double = page().replace(/^(.*\b720\b.*)$/m, '$1\n   Autre   720');
  assert.ok(lireCadreIB(double).illisibles.includes('720'));
  const sansRep = page().replace(/\b735\b/, '   ');
  assert.ok(lireCadreIB(sansRep).illisibles.includes('730'));
});
