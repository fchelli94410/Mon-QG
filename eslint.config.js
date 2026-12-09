// 04/12 (bonne pratique 3.7) : vérification automatique du code. Seulement les règles qui trouvent de vrais bugs
// (variable inconnue, clé en double, code jamais atteint…), pas de règles de style : lancé par `npm test`.
import globals from 'globals';
export default [
  { ignores: ['node_modules/**', 'public/vendor/**', '**/*.min.js', '.claude/**'] },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser, ...globals.serviceworker } },
    rules: {
      'no-undef': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-duplicate-case': 'error', 'no-unreachable': 'error',
      'no-const-assign': 'error', 'no-self-assign': 'error', 'no-dupe-else-if': 'error', 'no-func-assign': 'error', 'no-import-assign': 'error',
      'no-unsafe-finally': 'error', 'no-unsafe-negation': 'error', 'use-isnan': 'error', 'valid-typeof': 'error', 'no-redeclare': 'error',
      'no-cond-assign': ['error', 'except-parens'], 'no-compare-neg-zero': 'error', 'getter-return': 'error'
    }
  }
];
