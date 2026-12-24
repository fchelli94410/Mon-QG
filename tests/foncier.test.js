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
  const b = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 3000, 222: 20, 250: 0 } }], deficitsAnterieurs: [{ annee: 2024, montant: 500 }, { annee: 2022, montant: 4000 }] }, 2025);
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

// Lot FON-1 (23/12/2026) : CGI art. 156, I, 3° : report sur les revenus fonciers des dix années suivantes ; 2044, cadre 450 : lignes N-10 à N
const avecDeficits = (/** @type {any} */ deficitsAnterieurs, /** @type {any} */ annee = 2031, net = 2980) => /** @type {any} */ (calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: net + 20, 222: 20, 250: 0 } }], deficitsAnterieurs }, annee));
const cadre = (/** @type {any} */ x) => x.report450.map((/** @type {any} */ r) => [r.annee, r.impute, r.reste]);

test('déficit foncier d\'avant : imputable encore en N-10, perdu en N-11, avec ou sans bénéfice', () => {
  const dix = avecDeficits([{ annee: 2021, montant: 700 }]);
  assert.deepEqual([cadre(dix), dix.cases[451], dix.cases['4BD']], [[[2021, 700, 0]], 700, 700]);
  const onze = avecDeficits([{ annee: 2020, montant: 700 }]);
  assert.deepEqual([cadre(onze), onze.cases[451], onze.cases['4BD'], onze.cases['4BA']], [[], 0, 0, 2980]);
  assert.match(onze.points.find((/** @type {any} */ p) => /perdus/.test(p.titre)).detail, /2020 : 700 €/);
  const deux = avecDeficits([{ annee: 2022, montant: 3500 }, { annee: 2020, montant: 9000 }]); // N-11 ne prend pas la place de N-9
  assert.deepEqual([cadre(deux), deux.cases['4BD']], [[[2022, 2980, 520]], 3500]);
  const perte = avecDeficits([{ annee: 2020, montant: 700 }, { annee: 2030, montant: 60 }], 2031, -100); // rien à imputer : perdu aussi
  assert.deepEqual([cadre(perte), perte.cases['4BD']], [[[2030, 0, 60]], 60]);
  const double = avecDeficits([{ annee: 2030, montant: 100 }, { annee: 2030, montant: 50 }]); assert.equal(double.cases['4BD'], 150);
});

test('déficit foncier de N-10 pas entièrement imputé : reste montré, dit perdu l\'année suivante', () => {
  const x = avecDeficits([{ annee: 2021, montant: 5000 }]), dit = (/** @type {any} */ y) => y.points.some((/** @type {any} */ p) => /dernière année/.test(p.titre));
  assert.deepEqual(cadre(x), [[2021, 2980, 2020]]); assert.ok(dit(x));
  assert.ok(!dit(avecDeficits([{ annee: 2021, montant: 500 }])) && !dit(avecDeficits([{ annee: 2022, montant: 5000 }])));
});

test('déficit foncier d\'avant douteux (année ou montant) : 451 et 4BD inconnues, rien d\'imputé ; déjà perdu : son montant ne compte plus', () => {
  for (const d of [{ montant: 700 }, { annee: null, montant: 700 }, { annee: 'x', montant: 700 }, { annee: 21, montant: 700 }, { annee: 0, montant: 700 }, { annee: 2031, montant: 700 }, { annee: 2032, montant: 700 }, { annee: 2025, montant: -4000 }, { annee: 2025, montant: 'x' }, { annee: 2025 }, null]) {
    const x = avecDeficits([d, { annee: 2030, montant: 60 }]);
    assert.deepEqual([x.cases[451], x.cases['4BD'], x.report450, x.cases['4BA']], [null, null, [], 2980], JSON.stringify(d));
    assert.ok(x.points.some((/** @type {any} */ p) => /illisibles/.test(p.titre)), JSON.stringify(d));
  }
  for (const annee of [undefined, null, 'x']) { const x = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 3000, 222: 20, 250: 0 } }], deficitsAnterieurs: [{ annee: 2030, montant: 60 }] }, /** @type {any} */ (annee)); assert.deepEqual([x.cases[451], x.report450], [null, []]); assert.ok(x.points.some((p) => /année de la déclaration/.test(p.detail))); }
  assert.equal(calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 3000, 222: 20, 250: 0 } }], deficitsAnterieurs: [] }).cases[451], 0); // aucun déficit : 0 dit, l'année ne sert pas
  for (const montant of ['x', undefined, 0]) { const x = avecDeficits([{ annee: 2020, montant }, { annee: 2030, montant: 60 }]); assert.equal(x.cases['4BD'], 60); assert.equal(x.points.some((/** @type {any} */ p) => /perdus/.test(p.titre)), montant !== 0); }
});

test('2044 des réglages : l\'année de la clé est donnée au calcul', () => {
  const [x] = declarations2044({ annee2031: { d2044: { immeubles: [{ nom: 'A', lignes: { 211: 3000, 222: 20, 250: 0 } }], deficitsAnterieurs: [{ annee: 2020, montant: 700 }, { annee: 2021, montant: 60 }] } } });
  assert.deepEqual([x.annee, x.cases['4BD'], cadre(x)], [2031, 60, [[2021, 60, 0]]]);
});
