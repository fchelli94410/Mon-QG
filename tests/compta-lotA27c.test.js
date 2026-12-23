// Lot A27c (22/12/2026) : case 195, prêt personnel hors du bilan déposé (déclaré par exercice, règle générale de refus) et part fixée par
// l'acte quand le seul écart écrit est l'arrondi à l'euro du cabinet. Tableaux et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dettesPlusUnAn } from '../compta/preuves/prets-plus-un-an.js';
import { liasseEntiere } from '../compta/preuves/liasse-entiere.js';
import { controlePrets } from '../compta/preuves/prets-bilan.js';
import { pretsPourLiasse } from '../api/_compta_liasse_juge.js';

const req = createRequire(import.meta.url), AN = 2030;
const n = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ');
/** tableau LCL mensuel du 13/10/2030 au 13/02/2032, 100 € amortis par mois : 49 700 dus au 31/12/2030, 48 500 après le 13/12/2031 */
const TAB = Array.from({ length: 17 }, (_, m) => `ECH 13/${String((9 + m) % 12 + 1).padStart(2, '0')}/${2030 + Math.floor((9 + m) / 12)}   ${[10000, 1000, 0, 0, 11000, 5000000 - 10000 * (m + 1), 0, 5000000 - 10000 * (m + 1)].map(n).join('     ')}`).join('\n');
const A = { id: 'a', comptes: ['164001'] }, Z = { id: 'z', comptes: [] }, T = { pret: 'a', lecteur: 'lcl', fichier: 'f' };
const DECL = { pret: 'z', choix: 'c', raison: 'prêt privé absent du bilan déposé' }, CHOIX = [{ id: 'c', source: 'BOI', verdict: 'pro' }];
const BASE = { an: AN, prets: [A, Z], tableaux: [T], lus: { a: { texte: TAB, fichier: 'f', sha256: 's' } }, quotesParts: {}, soldes: { 164001: 4970000, 401000: 0 }, horsBilan: [DECL], choix: CHOIX, case156: 49700, fecComplet: true };
const D = (/** @type {any} */ e = {}) => dettesPlusUnAn({ ...BASE, ...e });
const z = (/** @type {any} */ r) => r.prets.find((/** @type {any} */ x) => x.pret === 'z');
const refuse = (/** @type {any} */ e, /** @type {RegExp} */ motif) => {
  const r = D(e); assert.deepEqual([z(r).statut, z(r).montant, r.total], ['a-prouver', null, null], JSON.stringify(e)); assert.match(z(r).cause, motif);
};

test('27c : prêt déclaré hors bilan : 0, raison et texte dits, total complet des autres prêts', () => {
  const r = D();
  assert.deepEqual([z(r).statut, z(r).montant, z(r).choix, r.total, r.total_lu], ['hors-bilan', 0, 'c', 4850000, 4850000]);
  assert.match(z(r).cause, /prêt privé absent du bilan déposé/); assert.match(z(r).cause, /intérêts.*pas déductibles.*294/);
});

test('27c : exercice sans déclaration : à prouver comme avant', () => {
  for (const h of [undefined, []]) { const r = D({ horsBilan: h }); assert.deepEqual([z(r).statut, z(r).montant, r.total], ['a-prouver', null, null]); assert.match(z(r).cause, /aucun tableau/); }
});

test('27c : règle générale : tout compte 16, 17, 45 ou 467 inconnu, même soldé ou débiteur, refuse la déclaration et est nommé', () => {
  for (const [c, s] of /** @type {[string, number][]} */ ([['164200', 500], ['164200', 0], ['165000', -20], ['174000', 0], ['455000', 0], ['467000', -5]])) refuse({ soldes: { ...BASE.soldes, [c]: s } }, new RegExp(c));
  assert.equal(D({ soldes: { ...BASE.soldes, 164800: 90, 168800: 0 } }).total, 4850000); // intérêts courus : sans effet
});

test('27c : contradictions et sources manquantes : déclaration refusée', () => {
  refuse({ prets: [A, { id: 'z', comptes: ['164009'] }] }, /compte d’emprunt/);
  for (const v of [null, undefined, 49702, 49698]) refuse({ case156: v }, /156/);
  assert.equal(D({ case156: 49701 }).total, 4850000); // un euro d'arrondi admis
  refuse({ fecComplet: false }, /FEC/); refuse({ fecComplet: undefined }, /FEC/); refuse({ soldes: {}, case156: 0 }, /FEC/);
});

test('27c : choix comptable absent, sans source ou pas « pro » : refusé', () => {
  for (const c of [undefined, [], [{ id: 'c', source: 'BOI', verdict: '' }], [{ id: 'c', source: '', verdict: 'pro' }], [{ id: 'd', source: 'BOI', verdict: 'pro' }]]) refuse({ choix: c }, /choix comptable/);
});

test('27c : déclaration mal formée : jamais prise, jamais une panne', () => {
  for (const h of ['z', {}, [null], [{ pret: 'inconnu', choix: 'c', raison: 'r' }]]) assert.equal(z(D({ horsBilan: h })).statut, 'a-prouver');
  refuse({ horsBilan: [{ ...DECL, raison: ' ' }] }, /mal formée/); refuse({ horsBilan: [DECL, DECL] }, /mal formée/);
});

test('27c : tous les prêts hors bilan, ou un autre prêt sans tableau : aucun total', () => {
  const r = D({ prets: [Z], tableaux: [], soldes: { 401000: 5 }, case156: 0 });
  assert.deepEqual([z(r).statut, r.total], ['hors-bilan', null]);
  assert.equal(D({ tableaux: [] }).total, null); assert.equal(D({ lus: { a: { texte: 'illisible', fichier: 'f' } } }).total, null);
});

const Q = { q: { num: 2, den: 7 } }, part = 1420000; // 49 700 × 2/7 = 14 200,00 // inventé
const M = (/** @type {number} */ fec, /** @type {any} */ plus = {}, q = /** @type {any} */ (Q)) => dettesPlusUnAn({ ...BASE, prets: [A], horsBilan: [], quotesParts: q, soldes: { 164001: fec }, tableaux: [{ ...T, quotePart: 'q', raison_ecart: 'arrondi du solde', nature_ecart: 'arrondi', sens_ecart: 'tableau<fec', ...plus }] });

test('27c : part de l’acte et raison « arrondi » retenue par le contrôle de la case 156 : prouvée', () => {
  // solde rond et part non ronde : 48 100 dus à la clôture n'existent pas ici, on déplace la fraction
  const q = { q: { num: 1, den: 3 } }; // 49 700 / 3 = 16 566,67 ; solde du cabinet 16 567,00 // inventé
  const r = M(1656700, {}, q);
  assert.deepEqual([r.prets[0].statut, r.prets[0].montant, r.total], ['prouvee', 1616667, 1616667]);
  assert.equal(M(part).prets[0].statut, 'prouvee'); // écart nul
});

test('27c : raison « arrondi » refusée (borne, sens, solde non rond), autre nature, ancien taux décimal : à prouver', () => {
  const q = { q: { num: 1, den: 3 } };
  for (const f of [1656800, 1656600, 1656699]) assert.deepEqual([M(f, {}, q).prets[0].statut, M(f, {}, q).total], ['a-prouver', null], String(f));
  for (const x of [undefined, 'part', 'constructor']) assert.equal(M(1656700, { nature_ecart: x }, q).total, null);
  assert.equal(M(Math.round(4970000 * 0.3333), {}, { q: { taux: 0.3333 } }).total, null);
});

const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = `${AN}-12-31`) => ({ compte, debit, credit, journal, date, libelle_compte: compte });
const col = (/** @type {string} */ g, /** @type {number} */ v) => `${g.padEnd(40)}${n(v * 100).slice(0, -3).padStart(20)}${'0'.padStart(20)}`;
const page = (/** @type {number} */ c195) => [`${''.padEnd(48)}Exercice N        Exercice N-1`, col('Emprunts                       156', 50000), col('                     Total III 176', 50000), `(4)   Dont dettes à plus d'un an   195   ${n(c195 * 100).slice(0, -3)}`].join('\n');
const liasse = (/** @type {number} */ c195, /** @type {any} */ plus = {}) => liasseEntiere({ an: AN, fec: [E('108000', 5000000, 0), E('164001', 0, 5000000, 'AN', `${AN}-01-01`)], journauxOuverture: ['AN'], regles: req('../config/liasse_is.json'), b: { cases: [], etat39c: {} }, pages: { '2033-A': page(c195) }, prec39c: null, accuseOk: true,
  prets: { prets: [A, Z], tableaux: [T], lus: BASE.lus, quotesParts: {}, horsBilan: [DECL], choix: CHOIX, ...plus } }).cases;
const c195 = (/** @type {any} */ v, /** @type {any} */ plus = {}) => liasse(v, plus).find((/** @type {any} */ x) => x.case === '195');

test('27c : case 195 de la liasse : « hors-bilan » jamais statut de la case ; égale = prouvée ; différente = écart listé et total complet', () => {
  const ok = c195(48500); assert.deepEqual([ok.statut, ok.prouve_centimes, ok.ecart_euros, ok.complet], ['prouvee', 4850000, 0, true]);
  assert.ok(ok.causes.some((/** @type {any} */ x) => x.pret === 'z' && x.statut === 'hors-bilan'));
  const dif = c195(60000); assert.deepEqual([dif.statut, dif.ecart_euros, dif.complet, dif.total_lu_centimes], ['controle-different', 11500, true, 4850000]);
  assert.ok(!dif.causes.some((/** @type {any} */ x) => /provisoire/.test(x.cause)));
  assert.equal(c195(48500, { horsBilan: [] }).statut, 'a-prouver');
});

test('27c : les autres cases ne changent pas', () => {
  // lot A22d : la raison du prêt hors du bilan est dite aussi à la case 156 ; son montant et son statut ne changent pas
  const sauf = (/** @type {any[]} */ l) => l.filter((x) => x.case !== '195').map((x) => (x.case === '156' ? { ...x, causes: null } : x));
  assert.deepEqual(sauf(liasse(48500)), sauf(liasse(48500, { horsBilan: [] })));
  assert.equal(controlePrets({ ...BASE }).find((x) => x.pret === 'z')?.statut, 'a-prouver');
});

test('27c : config : déclaration de 2025 bien formée, choix jugé « pro », aucun autre exercice', () => {
  const e = pretsPourLiasse(2025, null);
  assert.equal(e.horsBilan.length, 1);
  for (const h of e.horsBilan) {
    assert.ok(e.prets.some((/** @type {any} */ p) => p.id === h.pret && !p.comptes.length)); assert.ok(h.raison.length > 20);
    const c = e.choix.find((/** @type {any} */ x) => x.id === h.choix); assert.equal(c.verdict, 'pro'); assert.equal(c.premiere_annee, '2025');
  }
  assert.deepEqual(pretsPourLiasse(2026, null).horsBilan, []);
});
