// Matrice exigences → tests (docs/MATRICE-EXIGENCES.md) : chaque ligne a un numéro unique, un état connu, et ne cite que des tests qui existent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lignes = readFileSync(new URL('../docs/MATRICE-EXIGENCES.md', import.meta.url), 'utf8').split('\n')
  .filter((l) => /^\| [A-Z]\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('matrice : au moins 20 exigences, numéros uniques, états connus', () => {
  assert.ok(lignes.length >= 20);
  assert.equal(new Set(lignes.map((l) => l[0])).size, lignes.length);
  for (const l of lignes) assert.ok(['fait', 'partiel', 'manque'].includes(l[2]), `${l[0]} : état « ${l[2]} »`);
});

test('matrice : chaque test cité existe ; « fait » et « partiel » en citent au moins un', () => {
  for (const l of lignes) {
    const cites = l[3].split(',').map((x) => x.trim()).filter(Boolean);
    for (const f of cites) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `${l[0]} : ${f} n'existe pas`);
    if (l[2] !== 'manque') assert.ok(cites.length, `${l[0]} est « ${l[2]} » sans aucun test cité`);
    else assert.equal(cites.length, 0, `${l[0]} est « manque » mais cite un test`);
  }
});

test('matrice : un « manque » ou « partiel » a toujours un test d\'acceptation à écrire', () => {
  for (const l of lignes) if (l[2] !== 'fait') assert.ok(l[4].length > 3, `${l[0]} : pas de test d'acceptation`);
});
