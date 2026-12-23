// Revenus fonciers 2044 (05/12, faille A06) : la 2044 refaite ligne par ligne retombe sur celle déposée pour 2025,
// et la répartition du déficit suit la notice (intérêts reportés, 10 700 € sur le revenu global).
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculer2044, declarations2044 } from '../api/_foncier.js';
import { PERSO } from '../api/_config.js';
import { testVraisPerso } from './aide-reglages-prives.js';

testVraisPerso('2044 2025 : F2 et parking de Montévrain → déclaration déposée (15 € en case 4BA)', () => {
  const x = declarations2044(PERSO).find((d) => d.annee === 2025);
  assert.deepEqual(x.erreurs, []);
  assert.deepEqual(x.controles.filter((c) => !c.ok), []);
  assert.deepEqual(x.immeubles.map((i) => [i[215], i[240], i[250], i[263]]), [[8452, 4076, 5226, -850], [1080, 215, 0, 865]]);
  assert.equal(x.cases['4BA'], 15);
  // même montant que la ligne « revenus fonciers » du calcul de l'impôt 2025
  assert.equal(PERSO.annee2025.revenus.find((r) => /fonciers/.test(r.libelle)).montant, x.cases[420]);
});

test('déficit dû aux intérêts : frais sur le revenu global (10 700 € au plus), le reste et les intérêts reportés', () => {
  const x = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 5000, 222: 20, 224: 14000, 250: 8000 } }], deficitsAnterieurs: [], travauxEnergie: 0 }); // 07/12 (relecture F2) : 0 dit, jamais supposé
  assert.deepEqual([x.cases[436], x.cases[437], x.cases[438], x.cases['4BC'], x.cases['4BB']], [10700, 3320, 3000, 10700, 6320]);
});

test('déficit sans excès d’intérêts : lignes 441 et 442 ; déficits d’avant imputés du plus ancien', () => {
  const x = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 10000, 222: 20, 224: 13980, 250: 1000 } }], deficitsAnterieurs: [], travauxEnergie: 0 }); // 07/12 (relecture F2) : 0 dit, jamais supposé
  assert.deepEqual([x.cases[420], x.cases['4BC'], x.cases['4BB']], [-5000, 5000, 0]);
  const b = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 3000, 222: 20, 250: 0 } }], deficitsAnterieurs: [{ annee: 2024, montant: 500 }, { annee: 2022, montant: 4000 }] });
  assert.deepEqual(b.report450.map((r) => [r.annee, r.impute, r.reste]), [[2022, 2980, 1020], [2024, 0, 500]]);
  assert.equal(b.cases['4BD'], 4500);
});

test('ligne obligatoire absente, montant illisible, forfait faux : signalés, jamais un zéro caché', () => {
  const x = calculer2044({ immeubles: [{ nom: 'B', lignes: { 211: 'x', 222: 30 } }] });
  assert.ok(x.erreurs.some((e) => /ligne 250 non remplie/.test(e)));
  assert.ok(x.erreurs.some((e) => /ligne 211 illisible/.test(e)));
  assert.ok(x.erreurs.some((e) => /ligne 222/.test(e)));
  assert.ok(x.points.some((p) => /Déficits d’avant/.test(p.titre)));
  assert.deepEqual(calculer2044(null).erreurs, ['2044 : aucun immeuble']);
});
