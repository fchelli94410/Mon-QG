// Plan de tests agenda § 4 — retraits (RET1 à RET8) sans écran.
// RET8 (C02) : la phrase « dès qu'il est testé » est retirée de api/_regles.js (mise en ligne une fois par lot, par recette).
// RET1 (brief) : pas encore retiré, condition « après AGE4 » non remplie (voir la matrice) ; son test viendra avec lui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('RET8 : phrase « dès qu’il est testé » absente de api/_regles.js, règles toujours 5 au plus', async () => {
  const texte = fs.readFileSync(new URL('../api/_regles.js', import.meta.url), 'utf8');
  assert.doesNotMatch(texte, /dès qu['’]il est test[ée]/i);
  assert.doesNotMatch(texte, /mis en ligne d[èe]s/i);
  const { REGLES } = await import('../api/_regles.js');
  assert.ok(REGLES.length <= 5);
  assert.ok(REGLES.every((r) => !/mets en ligne/.test(r)));
});
