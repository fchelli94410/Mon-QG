// 05/12 (plan de tests compta, étape 5) : exigences T10 (toute mise en ligne passe par la recette) et DOC2 (carte de la
// compta par déclaration), qui n'avaient pas de test. docs/PLAN-TESTS-COMPTA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('T10 : la recette lance npm test avant de pousser sur main, et seulement si main est déjà contenue', () => {
  const r = lire('.github/workflows/recette.yml');
  assert.match(r, /branches: \[recette\]/);
  assert.match(r, /mise-en-ligne:\s*\n\s*needs: tests/);
  assert.match(r, /- run: npm test/);
  assert.match(r, /merge-base --is-ancestor origin\/main HEAD/);
});

// Exception connue (contradiction X8 de docs/DECISIONS.md, 05/12) : la maintenance de nuit publie sur main après ses
// propres tests, sans passer par la recette. Le test empêche tout NOUVEAU robot de le faire ; le lot T10 retirera l'exception.
test('T10 : aucun autre robot ne pousse sur main (sauf l’exception connue X8)', () => {
  const pousseurs = readdirSync(new URL('../.github/workflows/', import.meta.url))
    .filter((f) => /HEAD:main|push origin main/.test(lire(`.github/workflows/${f}`))).sort();
  assert.deepEqual(pousseurs, ['maintenance.yml', 'recette.yml']);
});

test('DOC2 : la carte de la compta donne le chemin de chaque déclaration, de la collecte à la feuille de contrôle', () => {
  const carte = lire('docs/CARTOGRAPHIE.md');
  const i = carte.indexOf('### 4.11 Carte de la compta');
  assert.ok(i > 0, 'section 4.11 absente');
  const s = carte.slice(i, carte.indexOf('\n### ', i + 10));
  for (const d of ['LMNP', 'Foyer', 'FCI et Chelsy']) assert.ok(s.includes(d), `colonne ${d} absente`);
  for (const e of ['Collecte', 'Fiche du papier', 'Banque', 'Calcul', 'Cases', 'Contrôles', 'Feuille de contrôle']) assert.ok(s.includes(`| ${e} |`), `étape ${e} absente`);
});
