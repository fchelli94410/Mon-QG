// Cases d'une année sur l'autre (05/12, faille A08) : l'oubli Pinel (7JW) de 2025 doit être trouvé tout seul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparerCases, comparaisons, casesEnVigueur } from '../api/_comparer_cases.js';
import { PERSO } from '../api/_config.js';
import { testVraisPerso } from './aide-reglages-prives.js';

testVraisPerso('2024 → 2025 : 5GG n’est plus signalé par son nom (les cases de déficit glissent) ; 7JW, 5RO, 5RP, 0VA ont leur cause écrite', () => {
  const c = comparaisons(PERSO).find((x) => x.annee === 2025);
  const aVoir = c.aVoir.map((x) => x.case);
  assert.ok(!aVoir.includes('5GG') && !c.disparues.some((x) => x.case === '5GG'), '5GG de 2024 = 5GF de 2025, pas une case disparue');
  // 08/12 (n° 5) : la déclaration corrective du 30/11/2026 (lue sur impots.gouv) porte 5GE 14 219 et 5GF 7 718 = plus rien à voir
  assert.deepEqual(c.aVoir, [], 'déclaration 2025 en vigueur (corrective) = attendu, case par case');
  assert.ok(!c.disparues.some((x) => x.case === '7JW'), '7JW remis par la corrective du 30/11/2026');
  for (const k of ['5RO', '5RP', '0VA']) assert.ok(c.disparues.some((x) => x.case === k && x.explication), k);
  // la déclaration DÉPOSÉE (sans corrective) garde ses deux écarts : le contrôle les aurait trouvés
  const { corrective, ...deposee } = PERSO.annee2025.cases2042; assert.ok(corrective);
  const sans = { ...PERSO, annee2025: { ...PERSO.annee2025, cases2042: deposee } };
  const d = comparaisons(sans).find((x) => x.annee === 2025);
  assert.deepEqual(d.aVoir.map((x) => [x.case, x.avant, x.apres]), [['5GE', 14219, null], ['5GF', 7718, 7841]]);
  assert.ok(!aVoir.includes('DSCA') && !aVoir.includes('DSEA'), 'cause écrite : réforme de la DRI');
  assert.ok(c.variations.some((x) => x.case === '4BA'));
});

test('une cause écrite fait taire l’alerte ; nouvelle case et montant très différent montrés', () => {
  const c = comparerCases({ cases: { '7JW': 4340, '1GB': 100, '4BA': 10 } }, { cases: { '1GB': 300, '4BA': 12, '6DE': 5 }, expliquees: { '7JW': 'fin de la période Pinel' } });
  assert.equal(c.ok, true);
  assert.deepEqual(c.nouvelles.map((x) => x.case), ['6DE']);
  assert.deepEqual(c.variations.map((x) => x.case), ['1GB']);
  assert.equal(comparerCases(undefined, { cases: {} }).absent, true);
});

// 06/12 : cases 5GA à 5GJ comparées par année d'origine du déficit (5GA = N-10 … 5GJ = N-1), pas par nom
test('déficits LMNP : 5GG en 2024 → 5GF en 2025 (même déficit de 2020) = pas d’alerte', () => {
  const c = comparerCases({ cases: { '5GF': 14219, '5GG': 7718 } }, { cases: { '5GE': 14219, '5GF': 7718 } }, { an: 2025 });
  assert.equal(c.ok, true);
  assert.deepEqual([...c.disparues, ...c.nouvelles, ...c.variations], []);
});

test('déficits LMNP : un vrai écart = alerte (déficit disparu, déficit qui grossit) ; bénéfice et nouveau déficit de N-1 pris en compte', () => {
  const c = comparerCases({ cases: { '5GF': 14219, '5GG': 7718 } }, { cases: { '5GF': 7841 } }, { an: 2025 });
  assert.equal(c.ok, false);
  assert.deepEqual(c.aVoir.map((x) => [x.case, x.avant, x.apres]), [['5GE', 14219, null], ['5GF', 7718, 7841]]);
  assert.match(c.aVoir[0].texte, /Déficit LMNP de 2019 : 14 219 € attendus en 5GE \(5GF en 2024\), absent en 2025/);
  assert.match(c.aVoir[1].texte, /ne grossit jamais/);
  // bénéfice LMNP de 2024 (5NA) : efface d'abord le plus ancien ; déficit 2024 (5NY) attendu en 5GJ
  assert.equal(comparerCases({ cases: { '5GF': 14219, '5GG': 7718, '5NA': 14219 } }, { cases: { '5GF': 7718, '5NA': 0 } }, { an: 2025 }).ok, true);
  const n = comparerCases({ cases: { '5NY': 500 } }, { cases: { '5NY': 0 } }, { an: 2025 });
  assert.deepEqual(n.aVoir.map((x) => x.case), ['5GJ']);
  // déficit de plus de dix ans : sort normalement ; cause écrite : fait taire l'alerte
  assert.equal(comparerCases({ cases: { '5GA': 100 } }, { cases: {} }, { an: 2025 }).ok, true);
  assert.equal(comparerCases({ cases: { '5GG': 7718 } }, { cases: {}, expliquees: { '5GF': 'utilisé' } }, { an: 2025 }).ok, true);
});

testVraisPerso('08/12 (n° 5) : cases en vigueur = déposée remplacée par la corrective ; sans corrective = déposée', () => {
  assert.deepEqual(casesEnVigueur({ cases: { '5GF': 7841, '1GB': 1 }, corrective: { cases: { '5GE': 14219, '5GF': 7718 } } }), { '5GF': 7718, '1GB': 1, '5GE': 14219 });
  assert.deepEqual(casesEnVigueur({ cases: { '1GB': 1 } }), { '1GB': 1 });
  assert.deepEqual(casesEnVigueur(undefined), {});
  assert.equal(PERSO.annee2025.cases2042.cases['5GF'], 7841, 'la déposée reste écrite telle quelle (l’avis s’y rapporte)');
});
