// Matrice exigence → code → test (docs/MATRICE-EXIGENCES.md, v2 du 05/12) : chaque ligne a un numéro unique, un état connu, et ne
// cite que des tests et des fichiers de code qui existent ; mêmes numéros que le cahier des charges compta (exigence DOC3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lignes = readFileSync(new URL('../docs/MATRICE-EXIGENCES.md', import.meta.url), 'utf8').split('\n')
  .filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('matrice : au moins 20 exigences, numéros uniques, états connus', () => {
  assert.ok(lignes.length >= 70);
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

test('matrice : mêmes exigences que le cahier des charges compta (ni oubli, ni exigence inventée)', () => {
  const cdc = readFileSync(new URL('../docs/CAHIER-DES-CHARGES-COMPTA.md', import.meta.url), 'utf8').split('\n')
    .filter((l) => /^\| [A-Z]+\d+ \|/.test(l) && l.split('|').length >= 11).map((l) => l.split('|')[1].trim());
  assert.ok(cdc.length >= 70, 'les exigences du cahier des charges sont lues');
  assert.deepEqual([...lignes.map((l) => l[0])].sort(), [...cdc].sort());
});

test('matrice : chaque fichier de code cité existe ; une exigence « fait » cite son code', () => {
  for (const l of lignes) {
    const code = (l[5] || '').split(',').map((x) => x.trim()).filter(Boolean);
    for (const f of code) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `${l[0]} : ${f} n'existe pas`);
    if (l[2] === 'fait') assert.ok(code.length, `${l[0]} est « fait » sans fichier de code cité`);
  }
});
