// Lot total-classe-1 (24/12/2026) : un « Total Classe n » n'est jamais le total d'un compte, et un compte dont le total manque avant lui
// est refusé, jamais perdu. Textes inventés, de la forme imprimée par le logiciel du cabinet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireGrandLivre, VERSIONS } from '../compta/faits/pieces-entite.js';

const nb = (/** @type {number} */ c) => { const [e, d] = (Math.abs(c) / 100).toFixed(2).split('.'); return (c < 0 ? '-' : '') + e.replace(/\B(?=(\d{3})+$)/g, ' ') + ',' + d; };
/** ligne de montants : débit finit en colonne 80, crédit en 100, solde en 120 ; null = case vide @param {string} debut @param {(number | null)[]} m */
const ligne = (debut, [d, c, s]) => { let l = debut; for (const [x, fin] of /** @type {[number | null, number][]} */ ([[d, 80], [c, 100], [s, 120]])) if (x !== null) l = l.padEnd(fin - nb(x).length) + nb(x); return l; };
const R = ' '.repeat(50);
const total = (/** @type {(number | null)[]} */ m) => ligne(`${R}Total`, m), classe = (/** @type {(number | null)[]} */ m, mot = 'Classe') => ligne(`${R}Total ${mot} 5`, m);
const compte = (/** @type {string} */ n, suite = false) => `Compte ${n}                  BANQUE INVENTEE${suite ? ' (Suite)' : ''}`;
const ecr = (/** @type {(number | null)[]} */ m) => ligne('05/01/2025 X1          BR    Operation inventee', m);
const PAGE = '\n ENTETE INVENTE\n';
const lire = (/** @type {string[]} */ ...l) => lireGrandLivre(l.join('\n'));
const vus = (/** @type {ReturnType<typeof lireGrandLivre>} */ g) => g.comptes.map((c) => [c.compte, c.debit, c.credit, c.solde]);
const X = [compte('512001'), ecr([5000, null, 5000]), ecr([null, 2000, 3000]), total([5000, 2000, 3000])];
const Y = [compte('606000'), ecr([700, null, 700]), ecr([null, 100, 600]), total([700, 100, 600])];
const ABSENT = (/** @type {string} */ n) => [`total du compte ${n} absent avant le total de classe`];
const raisons = (/** @type {ReturnType<typeof lireGrandLivre>} */ g) => g.refus.map((r) => r.raison);

for (const [nom, m] of /** @type {[string, (number | null)[]][]} */ ([['deux', [9000, null, 9000]], ['trois', [9000, 1000, 8000]]])) {
  test(`page finie par un compte, « (Suite) » puis total de classe à ${nom} montants : un seul total du compte, aucun refus`, () => {
    const g = lire(...X, PAGE, compte('512001', true), classe(m), ...Y);
    assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000], ['606000', 700, 100, 600]]);
    assert.deepEqual(raisons(g), []);
  });
}

test('page finie au milieu d’un compte : son total, lu après la suite, est gardé et le total de classe ignoré', () => {
  const g = lire(...X.slice(0, 2), PAGE, compte('512001', true), ...X.slice(2), classe([9000, 1000, 8000]), ...Y);
  assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000], ['606000', 700, 100, 600]]);
  assert.deepEqual(raisons(g), []);
});

test('total du compte absent avant le total de classe : refusé, jamais pris dans la classe ni perdu', () => {
  for (const mot of ['Classe', 'classe', 'CLASSE']) {
    const g = lire(...X.slice(0, 3), classe([5000, 2000, 3000], mot), ...Y);
    assert.deepEqual(vus(g), [['606000', 700, 100, 600]]);
    assert.deepEqual(raisons(g), ABSENT('512001'));
  }
});

test('suite qui porte une écriture datée, ou un montant sans date, sans nouveau total : refusée', () => {
  for (const l of [ecr([100, null, 3100]), ligne('      Centralisation Mars', [100, null, 3100])]) {
    const g = lire(...X, PAGE, compte('512001', true), l, classe([9000, 1000, 8000]));
    assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000]]);
    assert.deepEqual(raisons(g), ABSENT('512001'));
  }
});

test('compte de trois pages : écritures sur la deuxième, troisième vide ; ou compte réimprimé puis suite vide : refusé, jamais en silence', () => {
  for (const ouvre of [compte('512001', true), compte('512001')]) {
    const g = lire(...X, PAGE, ouvre, ecr([100, null, 3100]), PAGE, compte('512001', true), classe([9000, 1000, 8000]));
    assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000]]);
    assert.deepEqual(raisons(g), ABSENT('512001'));
  }
  assert.deepEqual(raisons(lire(...X, PAGE, compte('512001'), PAGE, compte('512001', true), classe([9000, 1000, 8000]))), ABSENT('512001'));
  assert.deepEqual(raisons(lire(...X, PAGE, compte('512001', true), PAGE, compte('512001', true), classe([9000, 1000, 8000]))), [], 'deux suites vides : total déjà compté');
});

test('suite avec une ligne datée sans montant : refusée ; « ( Suite ) » lu comme « (Suite) » ; deux totaux de classe : un seul refus', () => {
  assert.deepEqual(raisons(lire(...X, PAGE, compte('512001', true), '05/01/2025 X1          BR    Operation inventee', classe([9000, 1000, 8000]))), ABSENT('512001'));
  assert.deepEqual(raisons(lire(...X, PAGE, 'Compte 512001                  BANQUE INVENTEE ( Suite )', classe([9000, 1000, 8000]))), []);
  assert.deepEqual(raisons(lire(...X.slice(0, 3), classe([9000, 1000, 8000]), classe([100, null, 100]), ...Y)), ABSENT('512001'));
});

test('total du compte déjà refusé en bas de page, puis suite et total de classe : un seul refus, celui du total', () => {
  const g = lire(...X.slice(0, 3), total([5000, 2000, 1]), PAGE, compte('512001', true), classe([9000, 1000, 8000]));
  assert.deepEqual(vus(g), []);
  assert.equal(g.refus.length, 1);
  assert.match(g.refus[0].raison, /^total du compte 512001 : solde imprimé/);
});

test('suite d’un autre compte que le dernier total, puis total de classe : refusée ; même chose sans « (Suite) »', () => {
  for (const suite of [true, false]) {
    const g = lire(...X, PAGE, compte(suite ? '512002' : '512001', suite), classe([9000, 1000, 8000]));
    assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000]]);
    assert.deepEqual(raisons(g), ABSENT(suite ? '512002' : '512001'));
  }
});

test('compte à un seul côté : sens toujours lu grâce aux colonnes d’un total de classe à trois montants', () => {
  const g = lire(compte('164000'), total([null, 4000, -4000]), classe([9000, 4000, 5000]));
  assert.deepEqual(vus(g), [['164000', 0, 4000, -4000]]);
  assert.deepEqual(raisons(g), []);
});

test('« Total Classe » dans un libellé de compte ou d’écriture : sans effet', () => {
  const g = lire('Compte 512001                  Total Classe inventee', ligne('05/01/2025 X1          BR    Total Classe 5', [5000, null, 5000]), ...X.slice(2));
  assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000]]);
  assert.deepEqual(raisons(g), []);
});

test('compte imprimé deux fois avec deux vrais totaux : les deux gardés ; version du lecteur gardée', () => {
  const g = lire(...X, ...X, classe([9000, 1000, 8000]));
  assert.deepEqual(vus(g), [['512001', 5000, 2000, 3000], ['512001', 5000, 2000, 3000]]);
  assert.deepEqual(raisons(g), []);
  assert.equal(VERSIONS.gl, 'gl-entite-v4');
});
