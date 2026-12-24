// Lot A26j-9 (étape 26, morceau 8) : phrases vraies et lisibles des cases de la liasse. Tout est inventé ; affichage seulement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { liasseEntiere, fusionnerLiasse, etatRangee } from '../compta/preuves/liasse-entiere.js';
import { raisonsDesCases, causesBilan, causesImmo, SANS_ECRITURE } from '../compta/preuves/liasse-raisons.js';
import { naturesDuFec, completerLiasse, enClair } from '../compta/preuves/liasse-natures.js';
const CFG = createRequire(import.meta.url)('../config/liasse_is.json'), N0 = naturesDuFec([], 2031, ['AN']);
const LU0 = '0 lu au FEC et sur la liasse du cabinet seulement : aucune source indépendante (relevés, pièces, papiers du gérant) ne dit 0';
const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD') => ({ cle: compte + journal, compte, journal, date: journal === 'AN' ? '2031-01-01' : '2031-06-30', debit, credit, libelle: 'X', libelle_compte: compte });
const FEC = [E('211000', 900000, 0, 'AN'), E('213000', 800000, 0, 'AN'), E('108000', 0, 1700000, 'AN'), E('606000', 9000, 0), E('108000', 0, 9000)]; // inventé
const A = ['Avances 064                         066', 'Disponibilités 084            086', 'Charges constatées 092            094'].join('\n'), C = 'Terrains 510         512          514        516\nConstructions 520         522          524        526';
const lancer = (/** @type {any} */ pages, /** @type {any[]} */ fec = FEC) => {
  const l = /** @type {any} */ (liasse2033B({ an: 2031, fec, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, sources: {} }));
  const ent = liasseEntiere({ an: 2031, fec, journauxOuverture: ['AN'], regles: CFG, b: l, pages, prec39c: null, accuseOk: true });
  return fusionnerLiasse(l, ent, { ok: false });
};
const cas = (/** @type {any} */ f, /** @type {string} */ k, fm = '2033-A') => f.cases.find((/** @type {any} */ x) => x.formulaire === fm && x.case === k);
const txt = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ c) => c.cause).join(' | ');

test('A26j9-1 : case à 0, rangée lue et vide : la phrase dit d\'où vient le 0, statut inchangé', () => {
  const f = lancer({ '2033-A': A, '2033-C': C });
  for (const k of ['066', '086', '094']) { assert.equal(txt(cas(f, k)), LU0, k); assert.equal(cas(f, k).statut, 'a-prouver'); }
  for (const k of ['510', '512', '514', '520', '522']) assert.match(txt(cas(f, k, '2033-C')), new RegExp(`(^| \\| )${LU0.replace(/[()]/g, '\\$&')}`), k);
  assert.doesNotMatch(JSON.stringify(f.cases), /ne s.amortit pas|rangée de la liasse déposée/); assert.notEqual(LU0, SANS_ECRITURE.cause);
});

test('A26j9-2 : rangée qui porte un montant, ou pas lue ; jamais « l\'an dernier » sur la 2033-C', () => {
  const f = lancer({ '2033-A': A.replace('086', '086      500'), '2033-C': C.replace('512 ', '512   700') }); // inventé
  assert.match(txt(cas(f, '086')), /^0 au FEC du cabinet, mais cette rangée porte un montant sur la liasse du cabinet \(cette année ou l’an dernier\)/);
  assert.match(txt(cas(f, '510', '2033-C')), /(^| \| )0 au FEC du cabinet, mais cette rangée porte un montant sur la liasse du cabinet(?! \()/);
  for (const p of [null, { '2033-A': 'Avances 064 x9 066', '2033-C': '' }]) for (const [k, fm] of [['066', '2033-A'], ['510', '2033-C']]) assert.match(txt(cas(lancer(p), k, fm)), /0 au FEC du cabinet ; rangée pas lue en entier sur la liasse du cabinet/);
});

test('A26j9-3 : état d\'une rangée : montant gagne sur illisible ; passif : année ou année d\'avant', () => {
  const R = [['1', '2']], e = (/** @type {any} */ cases, /** @type {any} */ plus = {}) => etatRangee({ cases, illisibles: [], suites: {}, ...plus }, R, '1');
  assert.deepEqual([e({ 1: 0, 2: 0 }), e({ 1: 0 }), e({ 2: 4 }), e({}), e({ 1: 0, 2: 0 }, { suites: { 1: [0, 3] } }), e({ 1: 0, 2: 0 }, { illisibles: ['2'] })], ['vide', 'non-lue', 'montant', 'non-lue', 'montant', 'non-lue']);
  const p = (/** @type {any} */ cases, /** @type {any} */ n1, illisibles = []) => etatRangee({ cases, n1, illisibles }, null, '164');
  assert.deepEqual([p({ 164: 0 }, {}), p({ 164: 0 }, { 164: 5 }), p({ 164: 5 }, {}), p({}, {}), p({ 164: 0 }, {}, /** @type {any} */ (['164']))], ['vide', 'montant', 'montant', 'non-lue', 'non-lue']);
});

test('A26j9-4 : ordre des raisons d\'une case à 0 : touchés, FEC incomplet, hors rangée, montant, pas lue, 0 lu', () => {
  const b = (/** @type {any} */ x) => causesBilan({ montant: 0, comptes: [], touches: [], fec: {}, complet: true, natures: N0, ...x })[0].cause, i = (/** @type {any} */ x) => causesImmo({ montant: 0, colonne: 0, amort: true, touches: [], complet: true, natures: N0, ...x })[0].cause;
  assert.match(b({ touches: ['401000'], complet: false, rangee: 'montant' }), /^0 calculé sur les écritures du cabinet \(comptes 401000\)/); assert.match(b({ complet: false, rangee: 'montant' }), /^0 non établi : FEC de l’exercice incomplet/);
  assert.match(i({ hors: true, rangee: 'vide' }), /^0 non établi : un compte d’immobilisation ou d’amortissement n’a de place dans aucune rangée$/); assert.match(i({ hors: true, complet: false }), /FEC de l’exercice incomplet/);
  assert.equal(i({ rangee: 'vide' }), LU0); assert.match(i({}), /pas lue en entier/);
  const f = lancer({ '2033-A': A, '2033-C': C }, [...FEC, E('216000', 500, 0), E('108000', 0, 500)]); // inventé
  assert.match(txt(cas(f, '510', '2033-C')), /(^| \| )0 non établi : un compte d’immobilisation/);
});

const x294 = (/** @type {any[]} */ causes, /** @type {any} */ plus = {}) => ({ formulaire: '2033-B', case: '294', cabinet: 90, juge: 90, fec_centimes: 9000, prouve_centimes: 1000, statut: 'a-prouver', prets: [{ pret: 'p', ecart: 12 }, { pret: 'q' }], causes, nb_causes: causes.length, ...plus }); // inventé
const ec = (/** @type {string} */ pret, /** @type {number} */ montant, /** @type {any} */ plus = {}) => ({ compte: '661100', ecriture: `e${montant}`, libelle: `L${montant}`, pret, statut: 'a-corriger', cause: `prêt ${pret} : pause ignorée`, montant, ...plus });

test('A26j9-5 : même raison répétée pour un prêt : une seule fois, nombre et somme dits, détail gardé', () => {
  const x = x294([ec('p', 300), ec('q', 50), ec('p', -100), ec('q', 70), ec('p', 5, { statut: 'a-prouver' }), ec('p', 6, { cause: 'autre' }), ec('p', 7, { compte: '661200' })]), gele = structuredClone(x), [y] = raisonsDesCases([x]); // inventé
  assert.deepEqual(x, gele, 'entrée jamais modifiée');
  assert.deepEqual(y.causes.map((/** @type {any} */ c) => c.cause), ['prouvé à ce jour : 10,00 € sur 90,00 € ; le reste est listé ci-dessous (5 raisons, toutes écrites)',
    'prêt p : pause ignorée (raison commune à 2 écritures du cabinet, 2,00 € en tout : l’écart vaut pour l’ensemble de l’année, pas pour chacune)', 'prêt q : pause ignorée (raison commune à 2 écritures du cabinet, 1,20 € en tout)', 'prêt p : pause ignorée', 'autre', 'prêt p : pause ignorée']);
  assert.deepEqual(y.causes[1].ecritures, [{ ecriture: 'e300', libelle: 'L300', montant: 300 }, { ecriture: 'e-100', libelle: 'L-100', montant: -100 }]); assert.equal(y.causes[1].montant, 200); assert.equal(y.causes[1].ecriture, undefined); // inventé
  assert.equal(y.nb_causes, 5); assert.deepEqual([y.cabinet, y.juge, y.statut, y.fec_centimes, y.prouve_centimes], [90, 90, 'a-prouver', 9000, 1000]);
});

test('A26j9-6 : liste coupée : « parmi celles écrites ici » ; sans prêt, prouvée ou mal formée : inchangée', () => {
  const [y] = raisonsDesCases([x294([ec('p', 1), ec('p', 2)], { nb_causes: 40 })]);
  assert.match(y.causes[1].cause, /commune à 2 écritures du cabinet parmi celles écrites ici, 0,03 € en tout/); assert.equal(y.nb_causes, 39); assert.match(y.causes[0].cause, /\(39 raisons, les 1 premières écrites\)|\(39 raisons, la première écrite\)/);
  const sans = [{ compte: '1', ecriture: 'a', cause: 'z', statut: 'a-prouver', montant: 1 }, { compte: '1', ecriture: 'b', cause: 'z', statut: 'a-prouver', montant: 2 }], libre = { ...x294(sans), prouve_centimes: 0 }; // inventé
  assert.deepEqual(raisonsDesCases([libre]), [libre]); const pr = { ...x294([ec('p', 1), ec('p', 2)]), statut: 'prouvee' }; assert.deepEqual(raisonsDesCases([pr]), [pr]);
  assert.doesNotThrow(() => raisonsDesCases([x294([null, 'x', { pret: 'p' }, { pret: 'p' }], { prets: null })]));
});

const IC = (/** @type {any} */ plus = {}) => ({ total_lu: 2500, fec: 0, ecart: 2500, complet: true, manquants: [], prets: [{ pret: 'p', montant: 2500 }], ...plus }); // inventé
const avec = (/** @type {any} */ courus, /** @type {any} */ x = x294([ec('p', 1)])) => completerLiasse({ cases: [x], fin_lmnp: null, limite_39c: null, interets_courus: courus }, { fec: [], an: 2031, journauxOuverture: ['AN'], regles: CFG }).cases[0];

test('A26j9-7 : intérêts courus au 31 décembre : dits, jamais ajoutés ; rien quand il n\'y a rien de sûr à dire', () => {
  const y = avec(IC()); assert.match(txt(y), /intérêts courus au 31 décembre : 25,00 € calculés au prorata des jours et de la part du bien d’après les tableaux de prêt, 0,00 € au cabinet \(comptes 1648 et 1688\) ; ni prouvés ni ajoutés au montant de cette case ; l’effet sur l’année demande aussi les intérêts courus de l’an dernier$/);
  assert.deepEqual([y.cabinet, y.statut, y.prouve_centimes], [90, 'a-prouver', 1000]);
  assert.match(txt(avec(IC({ complet: false, manquants: ['m', 'n'] }))), /; total incomplet, à prouver aussi : m, n ;/); assert.match(txt(avec(IC({ complet: false }))), /; total incomplet ;/);
  assert.match(txt(avec(IC({ ecart: 0, fec: 2500, complet: false, manquants: ['m'] }))), /égalité provisoire/); // inventé
  for (const c of [null, undefined, { erreur: 'x' }, IC({ ecart: 0, fec: 2500 }), IC({ fec: null, ecart: null }), IC({ total_lu: null, ecart: null, prets: [] }), IC({ total_lu: 1.5 }), IC({ manquants: null, prets: null }), 'x']) assert.doesNotMatch(txt(avec(c)), /courus/); // inventé
  assert.doesNotMatch(txt(avec(IC(), { ...x294([ec('p', 1)]), statut: 'prouvee' })), /courus/);
});

test('A26j9-8 : mots internes enlevés par une liste fermée ; reste mot pour mot ; parenthèses équilibrées', () => {
  /** @type {[string, string][]} */ const cs = [['écart ; lot A-19b (22/12/2031) : à prouver : solde rond (détail hors dépôt : dossier/a.md)', 'écart ; à prouver : solde rond'],
    ['part non prouvée en base (config quotesParts › un-bien : sans fraction ni taux entre 0 et 1 : à prouver par une pièce (surfaces, bail)) : non déduite', 'part non prouvée en base (sans fraction ni taux entre 0 et 1 : à prouver par une pièce (surfaces, bail)) : non déduite'],
    ['non prouvée (config quotesParts › un-bien) : z', 'non prouvée : z'], ['inscrits (compta/ecarts-acceptes.json)', 'inscrits'], ['aucune pièce (étape 5, un-fichier.md) (source : CGI art. 39, 1)', 'aucune pièce (source : CGI art. 39, 1)'],
    ['lot 12 vendu (acte du 03/04/2031), CGI art. 39 (1)', 'lot 12 vendu (acte du 03/04/2031), CGI art. 39 (1)']];
  for (const [a, b] of cs) { assert.equal(enClair(a), b); assert.equal(enClair(b), b, 'deux fois = une fois'); assert.equal((b.match(/\(/g) || []).length, (b.match(/\)/g) || []).length); }
  assert.equal(txt(avec(null, x294([ec('p', 1, { cause: cs[0][0] })]))).split(' | ')[0], cs[0][1]);
  assert.doesNotThrow(() => avec(null, { ...x294([]), causes: [null, { cause: 3 }, {}] })); assert.deepEqual(completerLiasse({ cases: [{ formulaire: '2033-A', case: '1', statut: 'prouvee' }] }, { fec: [], an: 2031, journauxOuverture: [], regles: CFG }).cases, [{ formulaire: '2033-A', case: '1', statut: 'prouvee' }]);
});
