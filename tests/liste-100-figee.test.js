// D313 (15/12/2026) : docs/LISTE-100.md est figée sur ordre de Franck. Au 15/12 18 h 46 elle compte 51 points numérotés
// (1 à 51) ; un point de plus n'est accepté que si sa ligne porte « ordre Franck » et une date (jj/mm). Test bloquant.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const MAX_POINTS = 51;
const lignes = fs.readFileSync(new URL('../docs/LISTE-100.md', import.meta.url), 'utf8').split('\n');
const points = lignes.map((l) => /^(\d+)\.\s/.exec(l)).map((m, i) => (m ? { n: Number(m[1]), ligne: lignes[i] } : null)).filter((x) => !!x);

test('LISTE-100 : numéros uniques, sans trou', () => {
  const ns = points.map((p) => p.n);
  assert.equal(new Set(ns).size, ns.length, 'numéro de point en double');
  assert.deepEqual(ns, ns.map((_, i) => i + 1), 'numérotation de 1 à N sans trou');
});

test('LISTE-100 : aucun point ajouté après le 15/12 sans « ordre Franck » daté', () => {
  const ajoutes = points.filter((p) => p.n > MAX_POINTS && !/ordre Franck[^\n]{0,40}\b\d{1,2}\/\d{1,2}\b/i.test(p.ligne));
  assert.deepEqual(ajoutes.map((p) => p.n), [], 'liste figée : un nouveau point exige « ordre Franck » + date sur sa ligne');
});
