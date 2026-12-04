// 04/12 (bonne pratique 3.8) : tout le code serveur (api/) est contrôlé par TypeScript (npm test lance « tsc »).
// Ce test garde la portée : réduire le contrôle doit être un choix visible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../tsconfig.json', import.meta.url), 'utf8'));
test('contrôle des types : tout le code serveur inclus, rien d\'exclu', () => {
  assert.deepEqual(cfg.include, ['api/**/*.js']);
  assert.equal(cfg.exclude, undefined);
  assert.equal(cfg.compilerOptions.checkJs, true);
  assert.equal(cfg.compilerOptions.strict, true, 'mode strict');
  // seules 2 règles du mode strict restent coupées, avec leur raison écrite dans tsconfig.json
  for (const k of ['strictNullChecks', 'strictFunctionTypes', 'strictBindCallApply', 'noImplicitThis', 'alwaysStrict']) assert.notEqual(cfg.compilerOptions[k], false, k + ' coupé');
  assert.equal(cfg.compilerOptions.noEmit, true);
});
test('contrôle des types : le script de test lance tsc', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.test, /npx tsc -p tsconfig\.json/);
});
