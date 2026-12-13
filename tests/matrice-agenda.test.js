// Matrice exigence → code → test de l'organisation (docs/MATRICE-EXIGENCES-AGENDA.md, règle RA-4 du plan de tests) :
// les 80 numéros du cahier y sont chacun une fois, états connus, fichiers cités qui existent, « fait » = un test + du code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const lignes = lire('docs/MATRICE-EXIGENCES-AGENDA.md').split(/\r?\n/)
  .filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
// colonnes : n°, exigence, état, tests existants, test d'acceptation, code, réel, prio
const liste = (c) => c.split(',').map((x) => x.trim()).filter(Boolean);
const existe = (f) => existsSync(new URL(`../${f}`, import.meta.url)) && statSync(new URL(`../${f}`, import.meta.url)).isFile(); // un dossier ne compte pas

test('matrice agenda : mêmes numéros que le cahier des charges, chacun une fois', () => {
  const cdc = lire('docs/CAHIER-DES-CHARGES-AGENDA.md').split(/\r?\n/)
    .filter((l) => /^\| [A-Z]+\d+ \|/.test(l) && l.split('|').length >= 11).map((l) => l.split('|')[1].trim());
  assert.equal(cdc.length, 138, 'les 138 exigences du cahier sont lues (10/12 : ECR43 ; DC04 : ECR8 à ECR12 ; DC06 : ECR13, ECR14 ; DC07 : ECR15 à ECR20, AGE5 ; DC08 : IDE1 ; 09/12 : MAI4, MAI5 ; DC09 : ECR21 à ECR42, TAC11 à TAC13 ; DC10 : AGE6 à AGE17 ; découpe de TAC8 : TAC14 à TAC16)');
  assert.equal(new Set(lignes.map((l) => l[0])).size, lignes.length, 'numéro en double');
  assert.deepEqual(lignes.map((l) => l[0]).sort(), [...cdc].sort());
});

test('matrice agenda : états connus, colonne Réel remplie, même priorité que le cahier', () => {
  const prio = Object.fromEntries(lire('docs/CAHIER-DES-CHARGES-AGENDA.md').split(/\r?\n/)
    .filter((l) => /^\| [A-Z]+\d+ \|/.test(l) && l.split('|').length >= 11).map((l) => [l.split('|')[1].trim(), l.split('|')[3].trim()]));
  for (const l of lignes) {
    assert.ok(['fait', 'partiel', 'manque'].includes(l[2]), `${l[0]} : état « ${l[2]} »`);
    assert.ok(l[6].length > 3, `${l[0]} : colonne Réel vide`);
    assert.equal(l[7], prio[l[0]], `${l[0]} : priorité différente du cahier`);
  }
});

test('matrice agenda : chaque test et chaque fichier de code cités existent ; un test cité est un vrai fichier de tests', () => {
  for (const l of lignes) for (const f of [...liste(l[3]), ...liste(l[5])]) assert.ok(existe(f), `${l[0]} : ${f} n'existe pas`);
  // pas un fichier d'aide aux tests (tests/aide-code.js) : seulement tests/*.test.js ou tests/*.mjs (2e relecture du 07/12)
  for (const l of lignes) for (const f of liste(l[3])) assert.match(f, /^tests\/[^/]+\.(test\.js|mjs)$/,`${l[0]} : ${f} n'est pas un fichier de tests`);
});

test('matrice agenda : « fait » = au moins un test et un fichier de code ; sinon un test d’acceptation ; « manque » ne cite aucun test', () => {
  for (const l of lignes) {
    if (l[2] === 'fait') { assert.ok(liste(l[3]).length, `${l[0]} fait sans test`); assert.ok(liste(l[5]).length, `${l[0]} fait sans code`); }
    else assert.ok(l[4].length > 3, `${l[0]} : pas de test d'acceptation`);
    if (l[2] === 'manque') assert.equal(liste(l[3]).length, 0, `${l[0]} est « manque » mais cite un test`);
  }
});

// relecture du 07/12 : une ligne « fait » de la refonte (REL, SEC, QUE, IND ; TAC, ECR, AGE depuis la 2e relecture de DC09) cite un test qui nomme l'exigence, pas un test quelconque
test('matrice agenda : une exigence « fait » de la refonte a un test cité qui porte son numéro', () => {
  for (const l of lignes.filter((x) => x[2] === 'fait' && /^(REL|SEC|QUE|IND|TAC|ECR|AGE)\d+$/.test(x[0]))) {
    assert.ok(liste(l[3]).some((f) => new RegExp(`\\b${l[0]}\\b`).test(lire(f))), `${l[0]} : aucun test cité ne nomme l'exigence`);
  }
});

test('matrice agenda : le total écrit en bas correspond aux lignes', () => {
  const n = (e) => lignes.filter((l) => l[2] === e).length;
  assert.match(lire('docs/MATRICE-EXIGENCES-AGENDA.md'), new RegExp(`Total : ${lignes.length} exigences ; fait ${n('fait')}, partiel ${n('partiel')}, manque ${n('manque')}\\.`));
});
