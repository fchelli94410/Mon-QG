// 05/12 (plan de tests compta, étape 5) : exigences T10 (toute mise en ligne passe par la recette) et DOC2 (carte de la
// compta par déclaration), qui n'avaient pas de test. docs/PLAN-TESTS-COMPTA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('T10 : la recette lance npm test avant de pousser sur main, et seulement si main est déjà contenue', () => {
  const r = lire('.github/workflows/recette.yml');
  assert.match(r, /branches: \[recette\]/);
  assert.match(r, /mise-en-ligne:\s*\n\s*needs: \[tests, ecrans\]/);
  assert.match(r, /- run: npm test/);
  assert.match(r, /merge-base --is-ancestor origin\/main HEAD/);
});

// 05/12 (lot 4, T10) : contradiction X8 levée : la maintenance de nuit passe aussi par la recette. Seule la recette pousse sur main.
test('T10 : seule la recette pousse sur main ; la maintenance de nuit passe par la recette', () => {
  const pousseurs = readdirSync(new URL('../.github/workflows/', import.meta.url))
    .filter((f) => /HEAD:main|push origin main/.test(lire(`.github/workflows/${f}`))).sort();
  assert.deepEqual(pousseurs, ['recette.yml']);
  const m = lire('.github/workflows/maintenance.yml');
  assert.match(m, /git push origin HEAD:recette/);
  assert.match(m, /gh workflow run recette\.yml --ref recette/);
});

test('DOC2 : la carte de la compta donne le chemin de chaque déclaration, de la collecte à la feuille de contrôle', () => {
  const carte = lire('docs/CARTOGRAPHIE.md');
  const i = carte.indexOf('### 4.11 Carte de la compta');
  assert.ok(i > 0, 'section 4.11 absente');
  const s = carte.slice(i, carte.indexOf('\n### ', i + 10));
  for (const d of ['LMNP', 'Foyer', 'FCI et Chelsy']) assert.ok(s.includes(d), `colonne ${d} absente`);
  for (const e of ['Collecte', 'Fiche du papier', 'Banque', 'Calcul', 'Cases', 'Contrôles', 'Feuille de contrôle']) assert.ok(s.includes(`| ${e} |`), `étape ${e} absente`);
});

// D201 (15/12/2026) : un run de recette teste le commit qui l'a lancé ; une poussée forcée sur recette effaçait un lot
// arrivé pendant les tests (lot D198 perdu vers 2 h 30). Aucun robot ne force recette ni main.
test('D201 : aucun robot ne pousse en force sur recette ou main', () => {
  for (const f of readdirSync(new URL('../.github/workflows/', import.meta.url))) {
    const y = lire(`.github/workflows/${f}`);
    assert.doesNotMatch(y, /git push[^\n]*(?:\s-f\b|--force|\s\+HEAD)[^\n]*HEAD:(?:recette|main)/, f);
  }
  assert.match(lire('.github/workflows/recette.yml'), /git push origin HEAD:recette \|\| echo/);
});

// D201 (15/12/2026) : playwright dans le package.json de l'appli rendait les tests d'écran actifs sur la recette GitHub,
// qui n'avait pas de Chromium (depuis le 22/12 la tâche « ecrans » l'installe, scripts/tests-ecran.mjs) : tests bloqués jusqu'à la limite de 15 min, lot annulé deux fois. Le navigateur du robot du PC
// vit dans pc/package.json (installé par pc/lancer-ranger.bat s'il manque).
test('D201 : playwright seulement dans pc/package.json, jamais dans le package.json de l’appli', () => {
  const racine = JSON.parse(lire('package.json'));
  assert.ok(!racine.dependencies?.playwright && !racine.devDependencies?.playwright, 'playwright hors du package.json racine');
  assert.ok(JSON.parse(lire('pc/package.json')).dependencies.playwright, 'pc/package.json porte playwright');
  assert.match(lire('pc/lancer-ranger.bat'), /if not exist pc\\node_modules\\playwright/);
});
