// Garde-fou (06/12/2026) : aucun aiguillage `if (op === …)` de api/home.js (ni de api/_home_ops.js) ne doit se trouver dans un
// commentaire : du code collé derrière un « // » n'existe pas en production (cas de l'op « empreintes » du commit 50ac52c).
// Analyse avec acorn (le vrai découpage JavaScript : chaînes, gabarits et expressions régulières compris).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';

/** Positions de chaque « if (op === » hors commentaire et dans un commentaire */
export function aiguillages(source) {
  const commentaires = [];
  acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, onComment: (bloc, texte, debut, fin) => commentaires.push([debut, fin]) });
  const dans = [], hors = [];
  for (const m of source.matchAll(/if \(\(?op === /g)) (commentaires.some(([d, f]) => m.index >= d && m.index < f) ? dans : hors).push(source.slice(0, m.index).split('\n').length);
  return { dans, hors };
}

test('garde-fou : un aiguillage caché dans un commentaire est détecté', () => {
  const r = aiguillages("const op = 'a';\nif (op === 'a') f(); // ancien if (op === 'b') g();\n/* if (op === 'c') */\nfunction f() {}\nfunction g() {}");
  assert.deepEqual(r, { dans: [2, 3], hors: [2] });
});

for (const f of ['api/home.js', 'api/_home_ops.js']) {
  test(`garde-fou : aucun « if (op === » de ${f} n'est dans un commentaire`, () => {
    const r = aiguillages(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
    assert.deepEqual(r.dans, [], `${f} : aiguillage(s) en commentaire aux lignes ${r.dans.join(', ')}`);
    assert.ok(r.hors.length > 0);
  });
}
