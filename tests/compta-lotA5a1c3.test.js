// Lot A-5a-1d3 (21/12/2026, remplace le lot A-5a-1c3) : à-nouveaux (action 57). MOYEN et FAIBLE des relectures des lots A-5a-1a et A-5a-1c, FAIBLE de la 2e
// relecture du lot A-5a-1c. Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel ; année inventée.
// (Cas par la liasse de l'an dernier : tests/compta-lotA5a1.test.js, qui porte la page 2033-A inventée.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { aNouveauxLmnp } from '../compta/preuves/a-nouveaux.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json');
const REGLES = req('../config/liasse_is.json');
const AN = 2031; // année inventée
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {any} */ debit, /** @type {any} */ credit, /** @type {any} */ date = `${AN}-01-01`) => ({ cle: `f-${journal}-${compte}-${debit}-${credit}-${date}`, journal, date, compte, libelle: '', debit, credit });
const fait = (/** @type {string} */ compte, /** @type {any} */ debit, /** @type {any} */ credit) => ({ compte_fec: compte, champs: { debit, credit } });
const OUV = [fecL('AN', '218000', 500, 0), fecL('AN', '108000', 0, 500)]; // inventé
const PREC = [fait('218000', 500, 0), fait('108000', 0, 500)]; // inventé
const base = { an: AN, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan };
const ILLISIBLES = [null, undefined, NaN, '100', 1.5];

test('C3 témoin : ouverture identique à la clôture de l\'an dernier = « prouve » 2/2', () => {
  const r = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: PREC });
  assert.equal(r.statut, 'lu-cabinet'); assert.equal(r.compteurs.egaux_centime, 2);
});

test('C3 (MOYEN) : ligne d\'ouverture sans date, mal datée ou hors du 01/01 n\'est jamais écartée en silence', () => {
  for (const date of [undefined, null, '', 'x', `${AN}-13-01`, `01/01/${AN}`, `${AN - 1}-12-31`, `${AN + 1}-01-01`, `${AN}-02-01`]) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, { ...fecL('AN', '218000', 100, 0), date }], fecPrec: PREC }); // inventé
    assert.notEqual(r.statut, 'lu-cabinet', String(date));
    const attendue = /^\d{4}-(0[1-9]|1[0-2])-\d\d$/.test(String(date)) ? 'a-nouveau-date' : 'fec-ligne-non-datee';
    assert.ok(r.raisons.includes(attendue), `${date} : ${r.raisons}`);
    assert.equal(r.comptes.find((/** @type {any} */ c) => c.compte === '218000').ouverture, 600, String(date));
    for (const x of r.raisons) assert.ok(x in CFG.ouverture.raisons, x);
  }
});

test('C3 (MOYEN) : montant illisible d\'une ligne d\'ouverture ou du FEC de l\'an dernier = « montant-illisible », jamais « prouve »', () => {
  for (const v of ILLISIBLES) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', '218000', v, 0)], fecPrec: PREC }); // inventé
    assert.notEqual(r.statut, 'lu-cabinet', String(v)); assert.ok(r.raisons.includes('montant-illisible'), String(v));
    const c = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [...PREC, fait('218000', 0, v)] }); // inventé
    assert.notEqual(c.statut, 'lu-cabinet', String(v)); assert.ok(c.raisons.includes('montant-illisible'), `an dernier ${v}`);
  }
  assert.ok('montant-illisible' in CFG.ouverture.raisons);
});

test('C3 (MOYEN) : compte touché par un montant illisible = « a-prouver » montant-illisible, jamais compté égal', () => {
  for (const v of ILLISIBLES) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', '218000', v, 0)], fecPrec: PREC }); // inventé
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218000');
    assert.equal(c.statut, 'a-prouver', String(v)); assert.equal(c.raison, 'montant-illisible', String(v));
    assert.equal(r.compteurs.egaux_centime, 1, String(v));
    const p = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [...PREC, fait('108000', v, 0)] }); // inventé
    const q = p.comptes.find((/** @type {any} */ x) => x.compte === '108000');
    assert.equal(q.statut, 'a-prouver', `an dernier ${v}`); assert.equal(q.raison, 'montant-illisible');
    assert.equal(p.compteurs.egaux_centime, 1, `an dernier ${v}`);
    const z = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', '411000', v, 0)], fecPrec: PREC }); // inventé
    assert.equal(z.comptes.find((/** @type {any} */ x) => x.compte === '411000')?.raison, 'montant-illisible', `nul ${v}`);
  }
});

test('C3 (FAIBLE, 2e relecture) : compte de l\'an dernier illisible, solde nul, absent de l\'ouverture = ligne « a-prouver » montant-illisible', () => {
  for (const v of ILLISIBLES) {
    for (const pagePrec of [null, undefined]) {
      const r = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [...PREC, fait('455000', v, 0)], pagePrec }); // inventé
      const c = r.comptes.find((/** @type {any} */ x) => x.compte === '455000');
      assert.ok(c, `455000 listé (${v})`); assert.equal(c.statut, 'a-prouver', String(v)); assert.equal(c.raison, 'montant-illisible', String(v));
      assert.equal(r.compteurs.egaux_centime, 2, String(v)); assert.notEqual(r.statut, 'lu-cabinet');
    }
  }
  // sans aucun juge (ni FEC ni liasse de l'an dernier lisibles) : le compte illisible est listé aussi
  const s = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', '455000', NaN, 0)], fecPrec: null, pagePrec: null }); // inventé
  assert.equal(s.comptes.find((/** @type {any} */ x) => x.compte === '455000')?.raison, 'montant-illisible');
});


// relecture du lot A-5a-1c3 (« non ») : lignes du FEC lues brutes (a-nouveaux.js:50) ; case choisie parmi plusieurs (:136, :152) ;
// compte touché par une ligne sans date ou hors du 01/01 compté égal (:103). Lecture commune compta/preuves/ligne-fec.js.
test('C3 (GRAVE) : journal d\'ouverture mal écrit (« an », « AN  », « An ») mélangé aux bonnes lignes = lu comme ouverture, jamais « prouve » faux', () => {
  for (const j of ['an', 'AN  ', 'An', ' an ']) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL(j, '218000', 100, 0), fecL(j, '108000', 0, 100)], fecPrec: PREC }); // inventé
    assert.equal(r.statut, 'ecart', `« ${j} »`); assert.equal(r.comptes.find((/** @type {any} */ c) => c.compte === '218000').ouverture, 600, `« ${j} »`);
    // ouverture écrite en partie avec le code mal écrit, égale à la clôture : prouvée
    const p = aNouveauxLmnp({ ...base, fec: [fecL('AN', '218000', 300, 0), fecL(j, '218000', 200, 0), fecL(j, '108000', 0, 500)], fecPrec: PREC }); // inventé
    assert.equal(p.statut, 'lu-cabinet', `« ${j} »`); assert.equal(p.compteurs.egaux_centime, 2);
  }
  const k = aNouveauxLmnp({ ...base, journauxOuverture: [' an '], fec: OUV, fecPrec: PREC });
  assert.equal(k.statut, 'lu-cabinet', 'config normalisée aussi');
});

test('C3 (GRAVE) : compte, élément ou montant illisible d\'une ligne d\'ouverture = raison, jamais ignoré ni « prouve »', () => {
  for (const c of [' 218000', '218000 ']) {
    const r = aNouveauxLmnp({ ...base, fec: [fecL('AN', c, 500, 0), fecL('AN', '108000', 0, 500)], fecPrec: PREC }); // inventé
    assert.equal(r.statut, 'lu-cabinet', `« ${c} »`);
  }
  for (const c of [null, undefined, '', 'abc', '900000', '5l2000']) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', /** @type {any} */ (c), 100, 0)], fecPrec: PREC }); // inventé
    assert.notEqual(r.statut, 'lu-cabinet', String(c)); assert.ok(r.raisons.includes('compte-illisible'), String(c));
  }
  for (const x of [null, undefined, 7, 'AN']) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, /** @type {any} */ (x)], fecPrec: PREC });
    assert.notEqual(r.statut, 'lu-cabinet', String(x)); assert.ok(r.raisons.includes('ligne-fec-illisible'), String(x));
  }
  for (const k of ['compte-illisible', 'ligne-fec-illisible']) assert.ok(k in CFG.ouverture.raisons, k);
});

test('C3 (MOYEN) : compte touché par une ligne sans date ou hors du 01/01 = « a-prouver » (a-nouveau-date / fec-ligne-non-datee), hors compteurs', () => {
  for (const [date, raison] of [[`${AN}-02-01`, 'a-nouveau-date'], [`${AN - 1}-12-31`, 'a-nouveau-date'], [null, 'fec-ligne-non-datee'], ['x', 'fec-ligne-non-datee']]) {
    // la ligne mal datée garde l'égalité des soldes : le compte n'est quand même jamais compté égal
    const r = aNouveauxLmnp({ ...base, fec: [fecL('AN', '218000', 400, 0), { ...fecL('AN', '218000', 100, 0), date }, fecL('AN', '108000', 0, 500)], fecPrec: PREC }); // inventé
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218000');
    assert.equal(c.statut, 'a-prouver', String(date)); assert.equal(c.raison, raison, String(date));
    assert.equal(r.compteurs.egaux_centime, 1, String(date)); assert.equal(r.compteurs.a_prouver, 1, String(date));
    assert.equal(r.statut, 'a-prouver', String(date));
  }
});

test('C3 : version relevée (relecture du lot A-5a-1c3)', () => {
  assert.equal(CFG.ouverture.version, 'ouverture-8'); // lot A-57
});

// 2e relecture du lot A-5a-1c3 (« non »), corrigée au lot A-5a-1d3.
const egaux = (/** @type {any} */ r) => [...r.comptes, ...r.cases].filter((x) => /^egal-|^juge-par-case$|^lu-cabinet$/.test(x.statut));
test('D3 (GRAVE) : ligne au journal illisible (null, vide, objet…) = « journal-illisible », son compte « a-prouver », jamais « prouve »', () => {
  for (const j of [null, undefined, '', '  ', {}, 7]) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL(/** @type {any} */ (j), '218000', 100, 0)], fecPrec: PREC }), m = JSON.stringify(j) ?? 'undefined'; // inventé
    assert.notEqual(r.statut, 'lu-cabinet', m); assert.ok(r.raisons.includes('journal-illisible'), m);
    const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218000');
    assert.equal(c.statut, 'a-prouver', m); assert.equal(c.raison, 'journal-illisible', m);
    assert.equal(r.compteurs.egaux_centime, 1, m); assert.equal(r.comptes.find((/** @type {any} */ x) => x.compte === '108000').statut, 'lu-cabinet', m);
  }
  // même de montant nul, et même seule (aucune autre ligne d'ouverture lisible) : jamais ignorée en silence
  const z = aNouveauxLmnp({ ...base, fec: [...OUV, fecL(/** @type {any} */ (null), '218000', 0, 0)], fecPrec: PREC }); // inventé
  assert.equal(z.comptes.find((/** @type {any} */ x) => x.compte === '218000').raison, 'journal-illisible');
  const seule = aNouveauxLmnp({ ...base, fec: [fecL(/** @type {any} */ (null), '218000', 500, 0)], fecPrec: PREC }); // inventé
  assert.notEqual(seule.statut, 'lu-cabinet'); assert.ok(seule.raisons.includes('journal-illisible'));
  assert.ok('journal-illisible' in CFG.ouverture.raisons);
});

test('D3 (MOYEN) : faits du FEC de l\'an dernier lus par lireLigneFec : compte_fec trimé, comme la ligne de l\'exercice', () => {
  const r = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [fait(' 218000 ', 500, 0), fait('108000 ', 0, 500)] }); // inventé
  assert.equal(r.source, 'fec-precedent'); assert.equal(r.statut, 'lu-cabinet', JSON.stringify(r.raisons)); assert.equal(r.compteurs.egaux_centime, 2);
});

test('D3 (MOYEN, FAIBLE) : fait de l\'an dernier au compte illisible ou null = raison ; aucun compte ne reste égal, aucune ligne de compte vide', () => {
  for (const [f, raison] of /** @type {[any, string][]} */ ([[fait('101 000', 0, 0), 'compte-illisible'], [fait('51', 5, 0), 'compte-illisible'],
    [fait(/** @type {any} */ (null), 5, 0), 'compte-illisible'], [null, 'ligne-fec-illisible'], [7, 'ligne-fec-illisible']])) {
    const r = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [...PREC, f] }), m = JSON.stringify(f); // inventé
    assert.notEqual(r.statut, 'lu-cabinet', m); assert.ok(r.raisons.includes(raison), `${m} : ${r.raisons}`);
    assert.ok(r.raisons.includes('fec-precedent-illisible'), m); // ce FEC n'est pas pris pour juge
    assert.deepEqual(egaux(r), [], m); assert.equal(r.compteurs.egaux_centime, 0, m);
    assert.ok(r.comptes.length && r.comptes.every((/** @type {any} */ x) => x.statut === 'a-prouver'), m);
    // par la liasse de l'an dernier non plus : le compte touché est inconnu
    const l = aNouveauxLmnp({ ...base, fec: OUV, fecPrec: [...PREC, f], pagePrec: '2033-A-SD' });
    assert.deepEqual(egaux(l), [], `liasse ${m}`);
    assert.ok(!r.comptes.some((/** @type {any} */ x) => x.compte === '' || x.compte === null), m);
  }
});

test('D3 (FAIBLE) : compte illisible d\'une ligne d\'ouverture (« 101 000 ») : aucun compte ne reste « egal-* », tous « a-prouver » compte-illisible', () => {
  for (const c of ['101 000', '51', null, 'abc']) {
    const r = aNouveauxLmnp({ ...base, fec: [...OUV, fecL('AN', /** @type {any} */ (c), 0, 0)], fecPrec: PREC }), m = String(c); // inventé
    assert.ok(r.raisons.includes('compte-illisible'), m); assert.deepEqual(egaux(r), [], m);
    assert.ok(r.comptes.length >= 2 && r.comptes.every((/** @type {any} */ x) => x.statut === 'a-prouver' && x.raison === 'compte-illisible'), m);
    assert.ok(!r.comptes.some((/** @type {any} */ x) => x.compte === '' || x.compte === null), m);
  }
  // élément null dans le FEC de l'exercice : impossible de dire quel compte il touche, même prudence
  const n = aNouveauxLmnp({ ...base, fec: [...OUV, /** @type {any} */ (null)], fecPrec: PREC });
  assert.deepEqual(egaux(n), []); assert.ok(n.comptes.every((/** @type {any} */ x) => x.raison === 'ligne-fec-illisible'));
});
