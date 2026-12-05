// Audit des failles (docs/AUDIT-FAILLES.md) : références uniques, classes connues, exigence existante dans la matrice,
// une faille fermée cite le test qui la bloque (et ce test existe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { lireFailles } from '../scripts/compteur-failles.mjs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const failles = lireFailles(lire('docs/AUDIT-FAILLES.md'));
const exigences = new Set(lire('docs/MATRICE-EXIGENCES.md').split('\n').filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map((l) => l.split('|')[1].trim()));
const CLASSES = ['fonction absente', 'chiffre non contrôlé', 'règle non sourcée', 'test périmé', 'reprise non testée'];

test('failles : références uniques, classes et états connus', () => {
  assert.ok(failles.length >= 16);
  assert.equal(new Set(failles.map((f) => f.ref)).size, failles.length);
  for (const f of failles) {
    assert.ok(CLASSES.includes(f.classe), `${f.ref} : classe « ${f.classe} »`);
    assert.ok(['ouverte', 'fermée'].includes(f.etat), `${f.ref} : état « ${f.etat} »`);
  }
});

test('failles : chaque faille est reliée à une exigence de la matrice', () => {
  for (const f of failles) assert.ok(exigences.has(f.exigence), `${f.ref} : exigence « ${f.exigence} » absente de la matrice`);
});

test('failles : une faille fermée cite le test qui la bloque, et ce test existe', () => {
  for (const f of failles.filter((x) => x.etat === 'fermée')) {
    assert.ok(/^tests\//.test(f.preuve), `${f.ref} : fermée sans test cité`);
    assert.ok(existsSync(new URL(`../${f.preuve.split(/[ ,]/)[0]}`, import.meta.url)), `${f.ref} : ${f.preuve} n'existe pas`);
  }
});
