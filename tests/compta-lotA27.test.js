// Action 27 (22/12/2026) : case 195 de la 2033-A (dettes à plus d'un an) lue sur les tableaux de prêt. Cas de la liste contrôlée avant
// le code (hors dépôt : refaire-zero/attendu-a27.md). Tableaux et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dettesPlusUnAn } from '../compta/preuves/prets-plus-un-an.js';
import { liasseEntiere } from '../compta/preuves/liasse-entiere.js';

const AN = 2030, n = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ');
/** ligne LCL : amortissement, intérêts, assurance, frais, échéance, restant, différés, total @param {string} d */
const L = (d, k = 0, i = 0, crd = 0, dif = 0) => `ECH ${d}   ${[k, i, 0, 0, k + i, crd, dif, crd + dif].map(n).join('     ')}`;
/** tableau mensuel LCL : du 13/10/2030 au 13/02/2032, amorti = capital du mois (centimes) @param {(m: number) => number} amorti */
function tableau(amorti, crd0 = 5000000, dates = (/** @type {number} */ m) => `13/${String((9 + m) % 12 + 1).padStart(2, '0')}/${2030 + Math.floor((9 + m) / 12)}`, dif = (/** @type {number} */ _m) => 0) {
  let crd = crd0; const l = [];
  for (let m = 0; m < 17; m++) { crd -= amorti(m); l.push(L(dates(m), amorti(m), 1000, crd, dif(m))); }
  return l.join('\n');
}
const P = [{ id: 'a', comptes: ['164001'] }], T = [{ pret: 'a', lecteur: 'lcl', fichier: 'f' }], lu = (/** @type {string} */ texte) => ({ a: { texte, fichier: 'f', sha256: 's' } });
const D = (/** @type {any} */ e) => dettesPlusUnAn({ an: AN, prets: P, tableaux: T, lus: lu(tableau(() => 10000)), quotesParts: {}, soldes: { 164001: 4970000 }, ...e });

test('27 : prêt mensuel : restant après la dernière échéance de l\'exercice suivant', () => {
  const r = D({});
  assert.deepEqual(r.prets.map((x) => [x.statut, x.montant, x.date]), [['prouvee', 5000000 - 15 * 10000, '2031-12-13']]);
  assert.equal(r.total, 4850000); assert.equal(r.total_lu, 4850000);
});

test('27 : franchise puis 1re échéance amortie en fin d\'exercice suivant ; différés d\'avant la clôture payés dans l\'année', () => {
  assert.equal(D({ lus: lu(tableau((m) => (m < 14 ? 0 : 20000))) }).total, 5000000 - 20000);
  assert.equal(D({ lus: lu(tableau((m) => (m < 4 ? 0 : 10000), 5000000, undefined, (m) => (m < 3 ? 1000 * (m + 1) : 0))) }).total, 5000000 - 11 * 10000);
});

test('27 : tableau en vigueur à la clôture seul lu, même si un autre couvre l\'exercice suivant', () => {
  const T2 = [{ pret: 'a1', pretDe: 'a', lecteur: 'lcl', fichier: 'f1', periode: { au: '2030-11-07' } }, { pret: 'a2', pretDe: 'a', lecteur: 'lcl', fichier: 'f2', periode: { du: '2030-11-08' } }];
  const r = D({ tableaux: T2, lus: { a1: { texte: tableau(() => 90000), fichier: 'f1' }, a2: { texte: tableau(() => 10000), fichier: 'f2' } } });
  assert.equal(r.total, 4850000);
});

test('27 : quote-part : arrondi par prêt ; non prouvée = aucun montant ; taux encore discuté = montant montré mais « à prouver »', () => {
  const q = (/** @type {any} */ taux, plus = {}) => D({ tableaux: [{ ...T[0], quotePart: 'q', ...plus }], quotesParts: { q: { taux } } });
  assert.equal(q(0.3333).total, Math.round(4850000 * 0.3333));
  assert.deepEqual([q(null).total, q(null).prets[0].montant, q(null).prets[0].statut], [null, null, 'a-prouver']);
  const d = q(0.3333, { raison_ecart: 'taux arrondi ou exact' });
  assert.deepEqual([d.total, d.total_lu, d.prets[0].statut], [null, Math.round(4850000 * 0.3333), 'a-prouver']);
});

test('27 : dette née ou changée après la clôture : jamais prouvée (pause, déblocage, différé, amortissement interrompu)', () => {
  const pause = tableau(() => 10000).split('\n').filter((l) => !l.includes('13/06/2031'));
  // la ligne retirée garde l'enchaînement si l'échéance n'a rien amorti
  const p2 = tableau((m) => (m === 8 ? 0 : 10000)).split('\n').filter((l) => !l.includes('13/06/2031')).join('\n');
  assert.equal(D({ lus: lu(pause.join('\n')) }).prets[0].statut, 'illisible');
  assert.match(D({ lus: lu(p2) }).prets[0].cause, /rythme/);
  assert.match(D({ lus: lu(tableau((m) => (m === 8 ? 0 : 10000))) }).prets[0].cause, /interrompu/);
  assert.match(D({ lus: lu(tableau(() => 10000, 5000000, undefined, (m) => (m === 8 ? 500 : 0))) }).prets[0].cause, /différés/);
  const deb = tableau(() => 10000).split('\n'), i = deb.findIndex((l) => l.includes('13/06/2031'));
  const crd = 5000000 - 8 * 10000; // restant avant juin
  const t = [...deb.slice(0, i), `DBL 01/06/2031   ${[0, 0, 0, 0, 0, crd + 70000, 0, crd + 70000].map(n).join('     ')}`, ...Array.from({ length: 9 }, (_, k) => L(`13/${String((5 + k) % 12 + 1).padStart(2, '0')}/${2031 + Math.floor((5 + k) / 12)}`, 10000, 1000, crd + 70000 - 10000 * (k + 1)))].join('\n');
  assert.match(D({ lus: lu(t) }).prets[0].cause, /déblocage/);
  for (const x of [p2, t, tableau((m) => (m === 8 ? 0 : 10000)), tableau(() => 10000, 5000000, undefined, (m) => (m === 8 ? 500 : 0))]) { const r = D({ lus: lu(x) }); assert.deepEqual([r.prets[0].statut, r.prets[0].montant, r.total], ['a-prouver', null, null]); }
});

test('27 bis : intérêts différés ajoutés au capital après la clôture, ou encore dus un an après : « à prouver », aucun total', () => {
  // franchise : différés 10, 20, 30 euros puis 40 euros ajoutés au capital en janvier, remboursement ensuite
  const cap = ["MONTANT DES INTERETS CAPITALISES AU COURS DE LA FRANCHISE : EUR 40,00", ...[1000, 2000, 3000].map((d, m) => L(`13/${10 + m}/2030`, 0, 0, 5000000, d)), L('13/01/2031', 0, 0, 5004000), // inventé
    ...Array.from({ length: 13 }, (_, k) => L(`13/${String((1 + k) % 12 + 1).padStart(2, '0')}/${2031 + Math.floor((1 + k) / 12)}`, 10000, 1000, 5004000 - 10000 * (k + 1)))].join('\n');
  const c = D({ lus: lu(cap) }); assert.deepEqual([c.prets[0].statut, c.prets[0].montant, c.total], ['a-prouver', null, null]); assert.match(c.prets[0].cause, /capitalisés après la clôture/);
  const dus = D({ lus: lu(tableau(() => 10000, 5000000, undefined, () => 2000)) });
  assert.deepEqual([dus.prets[0].statut, dus.prets[0].montant, dus.total], ['a-prouver', null, null]); assert.match(dus.prets[0].cause, /encore dus à la fin de l’exercice suivant/);
});

test('27 : prêt soldé dans l\'année = 0 ; tableau arrêté avant la fin de l\'exercice suivant = illisible ; tableau absent = à prouver', () => {
  const sol = [L('13/11/2030', 10000, 10, 20000), L('13/12/2030', 10000, 10, 10000), L('13/01/2031', 10000, 10, 0)].join('\n');
  assert.deepEqual([D({ lus: lu(sol) }).total, D({ lus: lu(sol) }).prets[0].statut], [0, 'prouvee']);
  const court = tableau(() => 10000).split('\n').slice(0, 10).join('\n');
  assert.deepEqual([D({ lus: lu(court) }).total, D({ lus: lu(court) }).prets[0].statut], [null, 'illisible']);
  assert.deepEqual([D({ tableaux: [] }).total, D({ tableaux: [] }).prets[0].statut], [null, 'a-prouver']);
  assert.equal(D({ prets: [] }).total, null);
});

test('27 : échéance le 31/12 de l\'exercice suivant = un an au plus ; le 1er janvier d\'après = plus d\'un an', () => {
  const fins = (/** @type {number} */ m) => { const d = new Date(Date.UTC(2030, 10 + m, 0)); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };
  assert.deepEqual(D({ lus: lu(tableau(() => 10000, 5000000, fins)) }).prets.map((x) => [x.date, x.montant]), [['2031-12-31', 4850000]]);
  const prem = (/** @type {number} */ m) => `01/${String((9 + m) % 12 + 1).padStart(2, '0')}/${2030 + Math.floor((9 + m) / 12)}`;
  assert.deepEqual(D({ lus: lu(tableau(() => 10000, 5000000, prem)) }).prets.map((x) => [x.date, x.montant]), [['2031-12-01', 4850000]]);
});

test('27 : autre emprunt ou compte courant créditeur au FEC : échéance non lue = à prouver ; intérêts courus et comptes soldés sans effet', () => {
  assert.match(D({ soldes: { 164001: 1, 165000: 500 } }).autres.join(), /165000/); assert.equal(D({ soldes: { 164001: 1, 165000: 500 } }).total, null);
  assert.equal(D({ soldes: { 164001: 1, 455000: 500 } }).total, null);
  assert.equal(D({ soldes: { 164001: 1, 168800: 500, 455000: 0, 455100: -20, 408100: 900 } }).total, 4850000);
});

const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = `${AN}-12-31`) => ({ compte, debit, credit, journal, date, libelle_compte: compte });
const REGLES = createRequire(import.meta.url)('../config/liasse_is.json');
const col = (/** @type {string} */ g, /** @type {number} */ v) => `${g.padEnd(40)}${n(v * 100).slice(0, -3).padStart(20)}${'0'.padStart(20)}`;
const page = (/** @type {number} */ c195, /** @type {number} */ c176) => [`${''.padEnd(48)}Exercice N        Exercice N-1`, col('Emprunts                       156', c176), col('                     Total III 176', c176), `(4)   Dont dettes à plus d'un an   195     ${n(c195 * 100).slice(0, -3)}`].join('\n');
const c195 = (/** @type {any} */ e = {}) => liasseEntiere({ an: AN, fec: [E('108000', 5000000, 0), E('164001', 0, 5000000, 'AN', `${AN}-01-01`)], journauxOuverture: ['AN'], regles: REGLES, b: { cases: [], etat39c: {} }, pages: { '2033-A': page(48500, 49700) }, prec39c: null, accuseOk: true,
  prets: { prets: P, tableaux: T, lus: lu(tableau(() => 10000)), quotesParts: {} }, ...e }).cases.find((/** @type {any} */ x) => x.case === '195');

test('27 : case 195 de la liasse : prouvée si égale au tableau ; écart listé ; plus grande que le total des dettes = contrôle différent', () => {
  const ok = c195(); assert.deepEqual([ok.juge, ok.statut, ok.prouve_centimes, ok.ecart_euros], [48500, 'prouvee', 4850000, 0]);
  const dif = c195({ pages: { '2033-A': page(48000, 49700) } }); assert.deepEqual([dif.statut, dif.ecart_euros, dif.prouve_centimes], ['controle-different', -500, null]);
  const trop = c195({ pages: { '2033-A': page(60000, 49700) } }); assert.equal(trop.statut, 'controle-different'); assert.ok(trop.causes.some((/** @type {any} */ x) => /176/.test(x.cause)));
  const sans = c195({ prets: null }); assert.equal(sans.statut, 'lu-cabinet'); assert.equal(sans.prouve_centimes, undefined);
  const part = c195({ prets: { prets: [...P, { id: 'z', comptes: [] }], tableaux: T, lus: lu(tableau(() => 10000)), quotesParts: {} } });
  assert.deepEqual([part.statut, part.prouve_centimes, part.total_lu_centimes, part.complet], ['a-prouver', null, 4850000, false]);
  assert.ok(part.causes.some((/** @type {any} */ x) => /provisoire/.test(x.cause)));
  assert.equal(part.causes.filter((/** @type {any} */ x) => x.pret).length, 2);
});
