// Lot chelsyC2-rf28 : ligne « sci-n » des corrections fiscales chiffrée sur la ligne 28 de la 2072 (résultat fiscal de l'associé),
// motif du PV d'affectation dans les lignes « sci-n1 » (fiche refaire-zero/chelsy/plan-rattachement-sci.md, relue « pro »).
// Données inventées (ids, montants).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';

const AN = 2031;
const CFG = { od: { sci: { produit: '761000', charge: '655000', liste: [{ id: 'a', compte_courant: '455010' }] } } };
const lu = (/** @type {any} */ o = {}) => ({ id: 'a', exercice: `${AN}-12-31`, ir: true, parts: 1, parts_total: 4, resultat_n: 40000, resultat_n1: 80000, affectation_lue: true, rf_associe: 213, raison_rf: null, ...o }); // inventé
const od = { source: 'qp-a', lignes: [{ compte: '455010', debit: 20000, credit: 0, raison: 'rattachement à prouver' }, { compte: '761000', debit: 0, credit: 20000 }] }; // inventé
const J = { sources: { sci: 'k' }, ecritures: [od], statuts: [] };
const run = (/** @type {any} */ x) => correctionsFiscales({ an: AN, cfg: CFG, journal: J, sci: { sci: [x], a_prouver: [] }, sciCle: 'k' }).lignes;
const n = (/** @type {any[]} */ ls) => ls.filter((l) => l.motif === 'sci-n');

test('rf28-1 : la ligne 28 gagne sur le résultat comptable × parts ; × 100, sans prorata', () => {
  const l = n(run(lu()));
  assert.deepEqual(l.map((x) => [x.case, x.centimes]), [['330', 21300]]); // comptable × parts aurait donné 10000
  assert.match(l[0].raison, /ligne 28/); assert.match(l[0].raison, /238 bis K-I/);
});

test('rf28-2 : ligne 28 négative → 350 en valeur absolue ; à 0 → ligne 0 sans case', () => {
  assert.deepEqual(n(run(lu({ rf_associe: -87 }))).map((x) => [x.case, x.centimes]), [['350', 8700]]); // inventé
  assert.deepEqual(n(run(lu({ rf_associe: 0 }))).map((x) => [x.case, x.centimes]), [[null, 0]]);
});

test('rf28-3 : ligne 28 non lue → sans montant avec sa raison, jamais de repli sur le résultat comptable', () => {
  for (const [rf, raison, attendu] of [[null, 'ligne 28 : montant illisible', /ligne 28 : montant illisible/], [null, 'fait d\'une version sans ligne 28', /version sans ligne 28/], [null, null, /résultat fiscal de l'associé non lu/], [12.5, null, /résultat fiscal de l'associé non lu/]]) {
    const l = n(run(lu({ rf_associe: rf, raison_rf: raison })));
    assert.equal(l.length, 1); assert.equal(l[0].case, null); assert.equal(l[0].centimes, null); assert.match(l[0].raison, /** @type {RegExp} */ (attendu));
  }
});

test('rf28-4 : N-1 garde le montant de l\'OD (jamais la ligne 28) et porte le motif du PV avec les années tirées de l\'exercice', () => {
  const l = run(lu()).filter((x) => x.motif === 'sci-n1');
  assert.deepEqual(l.map((x) => [x.case, x.centimes]), [['350', 20000]]);
  assert.match(l[0].raison, new RegExp(`PV de l'AG ${AN} sur les comptes ${AN - 1} de la SCI non lu`));
});

test('rf28-5 : version de la liasse montée', () => { assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-16'); });
