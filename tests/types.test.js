// 04/12 (bonne pratique 3.8) : les fichiers de calcul des 4 outils sont contrôlés par TypeScript (npm test lance « tsc »).
// Ce test garde la liste : retirer un fichier de calcul du contrôle doit être un choix visible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../tsconfig.json', import.meta.url), 'utf8'));
test('contrôle des types : fichiers de calcul LMNP, perso, Chelsy Invest et FCI inclus', () => {
  for (const f of ['api/_controles.js', 'api/_perso.js', 'api/_fci.js', 'api/_chelsy.js', 'api/_commun.js', 'api/_config.js']) assert.ok(cfg.include.includes(f), f + ' hors du contrôle des types');
  assert.equal(cfg.compilerOptions.checkJs, true);
  assert.equal(cfg.compilerOptions.noEmit, true);
});
test('contrôle des types : le script de test lance tsc', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.test, /npx tsc -p tsconfig\.json/);
});
