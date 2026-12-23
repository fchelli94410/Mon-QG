// Lot A22b (action 22) : une case non prouvée dit toujours sa raison ; une case chiffrée non nulle est « prouvee » ou « a-prouver ».
// Fiche : docs/lancements/LOT-A22b.json. Données INVENTÉES (dépôt public) : aucun montant réel, année inventée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liasse2033B, PRODUITS, CHARGES, ORDRE_STATUTS } from '../compta/preuves/liasse.js';
import { raisonsDesCases, compterStatuts, COMPOSANTES_2033B } from '../compta/preuves/liasse-raisons.js';
import { fusionnerLiasse } from '../compta/preuves/liasse-entiere.js';
import { createRequire } from 'node:module';

const c = (/** @type {string} */ k, /** @type {string} */ statut, /** @type {any} */ v = 0, /** @type {any} */ o = {}) => ({ formulaire: '2033-B', case: k, cabinet: v, juge: v, prouve_centimes: 0, fec_centimes: 0, statut, causes: [], nb_causes: 0, ...o });
const R = [{ cause: 'raison déjà écrite' }];
const un = (/** @type {any[]} */ cs, /** @type {string} */ k, /** @type {any} */ e = { statut_b: 'lu-cabinet' }) => /** @type {any} */ (raisonsDesCases(cs, e).find((x) => x.case === k));
const txt = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ y) => y.cause).join(' | ');

test('A22b-1 : totaux du compte de résultat : toutes les composantes non prouvées, en groupes', () => {
  const x = un([c('232', 'a-prouver', 900), c('218', 'a-prouver', 900, { causes: R, nb_causes: 1 }), c('210', 'lu-cabinet', 0, { causes: R }), c('214', 'prouvee'), c('230', 'a-prouver', 0, { causes: R })], '232'); // inventé
  assert.equal(txt(x), 'calculée à partir d’autres cases, pas encore prouvées (à prouver : 218, 230 ; lues sur les papiers du cabinet seulement : 210 ; sans compte au FEC : 222, 224, 226)');
  assert.equal(x.nb_causes, 1); assert.equal(x.statut, 'a-prouver');
  assert.deepEqual([COMPOSANTES_2033B[232], COMPOSANTES_2033B[264]], [PRODUITS, CHARGES]);
  const y = un([c('310', 'a-prouver', -5), c('232', 'a-prouver', 9), c('264', 'a-prouver', 14), c('294', 'a-prouver', 1)], '310'); // inventé
  assert.match(txt(y), /à prouver : 232, 264, 294 ; sans compte au FEC : 280, 290, 300, 306/);
  assert.match(txt(un([c('270', 'a-prouver', -5), c('232', 'prouvee', 9), c('264', 'a-prouver', 14)], '270')), /\(à prouver : 264\)/); // inventé
});

test('A22b-2 : 312, 314, 318, 350 : copie de 310, dotation, annexe, stock de l\'état 39 C cité tant qu\'il n\'est pas prouvé', () => {
  const b = ['310', '312', '314', '318', '350', '254'].map((k) => c(k, 'a-prouver', 3)).concat(c('342', 'lu-cabinet', 0, { causes: R })); // inventé
  assert.match(txt(un(b, '312')), /\(à prouver : 310\)$/); assert.match(txt(un(b, '314')), /\(à prouver : 310\)$/);
  for (const s of ['lu-cabinet', 'a-prouver', undefined]) for (const k of ['318', '350']) assert.match(txt(un(b, k, { statut_b: s })), /à prouver : 310, 254.*état 39 C\) non prouvé/, `${k} ${s}`);
  assert.match(txt(un(b, '350')), /seulement : 342/); assert.doesNotMatch(txt(un(b, '318', { statut_b: 'prouvee' })), /39 C/);
  assert.match(txt(un(b, '318', null)), /39 C/);
  const deficit = b.map((x) => (x.case === '310' ? { ...x, cabinet: -3, juge: -3 } : x)); // inventé
  assert.doesNotMatch(txt(un(deficit, '318')), /39 C/, '318 en déficit : le stock ne compte pas'); assert.match(txt(un(deficit, '350')), /39 C/);
});

test('A22b-3 : résultat fiscal à 0 mais à prouver : 352, 354, 370, 372', () => {
  const b = [...COMPOSANTES_2033B[352], '352', '354', '360', '370', '372'].map((k) => c(k, k === '360' ? 'lu-cabinet' : 'a-prouver'));
  for (const k of ['352', '354']) assert.match(txt(un(b, k)), /310, 316, 318, 322, 324, 330, 342, 350/);
  for (const k of ['370', '372']) assert.match(txt(un(b, k)), /à prouver : 352, 354 ; lues sur les papiers du cabinet seulement : 360/);
});

test('A22b-4 : défaut propre du total dit en premier, jamais masqué', () => {
  /** @type {[string, any, RegExp][]} */ const cas = [['illisible', { juge: null }, /^case illisible ou absente sur la liasse déposée \| calculée/], ['juge-a-verifier', {}, /^dépôt de cette version de la liasse non prouvé \| calculée/],
    ['correspondance-a-verifier', { juge: 8 }, /^montant de la liasse déposée différent du calcul \| calculée/], ['correspondance-a-verifier', {}, /^un compte du FEC n’est classé dans aucune case \| calculée/], ['illisible', {}, /^une annexe ou une case dont elle dépend n’est pas lue sur la liasse déposée \| calculée/], ['hors-lot', {}, /^case hors de la tenue/]];
  for (const [s, o, re] of cas) { const x = un([c('270', s, 5, o), c('232', 'a-prouver', 9)], '270'); assert.match(txt(x), re, s); assert.equal(x.statut, s, 'statut plus fort gardé'); assert.ok(!('statut_detail' in x)); } // inventé
});

test('A22b-5 : case chiffrée non nulle = à prouver, ancien statut et causes gardés ; 0 et textes inchangés', () => {
  const l = (/** @type {string} */ f, /** @type {string} */ k, /** @type {string} */ s, /** @type {any} */ v, /** @type {any} */ o = {}) => c(k, s, v, { formulaire: f, causes: R, nb_causes: 1, ...o });
  const xs = [l('2033-C', '422', 'lu-cabinet', 7), l('2033-C', '430', 'ouverture-n-1', 7), l('2033-A', '195', 'controle-different', 7, { juge: 9 }), l('39C', '39C-A', 'lu-cabinet', 100), l('2031', '9', 'lu-cabinet', null, { juge: 4 }), l('2033-B', '242', 'a-corriger', 7), l('2033-B', '244', 'explique', -7)]; // inventé
  for (const [i, y] of raisonsDesCases(xs).entries()) assert.deepEqual(y, { ...xs[i], statut: 'a-prouver', statut_detail: xs[i].statut });
  const pas = [l('2033-C', '422', 'lu-cabinet', 0), l('2033-C', '430', 'ouverture-n-1', 0), l('2031', 'siret', 'lu-cabinet', null, { juge: '000' }), l('2031', 'exercice-clos', 'lu-cabinet', '31122031'), l('2033-B', '218', 'prouvee', 7), l('2033-B', '242', 'a-prouver', 7), l('2033-B', '294', 'illisible', 7, { juge: null })]; // inventé
  assert.deepEqual(raisonsDesCases(pas), pas);
});

test('A22b-6 : raison générale pour une case inconnue ou sans composante retrouvée ; « prouvée » sans cause inchangée ; liste vide', () => {
  const g = 'aucune raison écrite par le calcul : à prouver';
  assert.equal(txt(un([c('028', 'a-prouver', 5, { formulaire: '2033-A' })], '028')), g); assert.equal(txt(un([c('997', 'lu-cabinet')], '997')), g);
  assert.equal(txt(un([c('312', 'a-prouver', 5), c('310', 'prouvee', 5)], '312')), g); // inventé
  assert.equal(txt(un([c('028', 'illisible', 5, { formulaire: '2033-A', juge: null, causes: undefined })], '028')), 'case illisible ou absente sur la liasse déposée');
  const p = [c('218', 'prouvee', 5)]; assert.deepEqual(raisonsDesCases(p), p); assert.deepEqual(raisonsDesCases([]), []);
});

test('A22b-7 : par le vrai calcul : montants, ordre et « prouvées » identiques ; aucune case non prouvée sans raison ; compteurs refaits', () => {
  const REGLES = createRequire(import.meta.url)('../config/liasse_is.json').resultat;
  const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ cle: compte, compte, journal: 'OD', date: '2031-06-30', debit, credit, libelle: 'X' });
  const l = liasse2033B({ an: 2031, fec: [E('706000', 0, 100000), E('606000', 60000, 0), E('681100', 70000, 0)], ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: REGLES, sources: {} }); // inventé
  assert.ok(l.cases.some((/** @type {any} */ x) => !x.causes.length && x.statut !== 'prouvee'), 'le défaut existe avant');
  const avant = structuredClone(l), autres = [c('422', 'lu-cabinet', 7, { formulaire: '2033-C', causes: R })]; // inventé
  const f = fusionnerLiasse(l, { cases: autres }, { ok: false }), chiffres = (/** @type {any[]} */ xs) => xs.map((x) => [x.formulaire, x.case, x.cabinet, x.juge, x.prouve_centimes, x.fec_centimes, x.statut === 'prouvee']);
  assert.deepEqual(chiffres(f.cases), chiffres([...avant.cases, ...autres]));
  for (const x of f.cases) assert.ok(x.statut === 'prouvee' || (x.causes.length > 0 && x.nb_causes >= 1 || x.formulaire === '2033-C'), x.case);
  assert.deepEqual(f.compte, compterStatuts(f.cases)); assert.equal(Object.values(f.compte).reduce((/** @type {number} */ a, /** @type {any} */ b) => a + b, 0), f.cases.length);
  assert.equal(f.compte['a-prouver'], 1); assert.equal(Object.values(f.compte_2033b).reduce((/** @type {number} */ a, /** @type {any} */ b) => a + b, 0), avant.cases.length);
  assert.deepEqual(Object.keys(f.compte), ORDRE_STATUTS); assert.deepEqual(f.etat39c, avant.etat39c);
});

test('A22b-8 : composantes = celles du calcul (liasse.js) ; aucune année écrite ; sociétés à l\'IS non touchées', () => {
  const src = readFileSync(new URL('../compta/preuves/liasse.js', import.meta.url), 'utf8');
  assert.ok(src.includes("tot('270', ['232'], ['264']); tot('310', ['232', '280', '290'], ['264', '294', '300', '306']);"));
  assert.ok(src.includes("st[k] = [s310, ...['316', '318', '322', '324', '330', '342', '350']"));
  assert.ok(src.includes("[s310, s254, ardStatut, annexe(fis && fis.deduire)]")); assert.ok(src.includes("[pire(st['352']), pire(st['354']), pire(st['360'])]"));
  assert.doesNotMatch(readFileSync(new URL('../compta/preuves/liasse-raisons.js', import.meta.url), 'utf8'), /\b202\d\b/);
  assert.doesNotMatch(readFileSync(new URL('../api/_compta_liasse_entite.js', import.meta.url), 'utf8'), /fusionnerLiasse/);
});
