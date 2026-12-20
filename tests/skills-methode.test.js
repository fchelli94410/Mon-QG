// Méthode de code (Franck, 20/12/2026) : fabrication-appli et Superpowers installés dans le dépôt, et imposés par CLAUDE.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('CLAUDE.md impose de charger fabrication-appli avant tout travail', () => {
  const c = lire('CLAUDE.md');
  assert.ok(c.includes("Avant tout travail, charger le skill fabrication-appli (Skill tool) et l'appliquer, en particulier : comparer la vitesse avant de coder, lire une fois = ranger en base, ne relire que le nouveau."));
  assert.ok(c.includes('fabrication-appli gagne sur quoi construire'));
});

test('skill fabrication-appli présent, déclenché sur tout travail de code, avec « lu une fois = rangé en base »', () => {
  const f = '.claude/skills/fabrication-appli/SKILL.md';
  assert.ok(existsSync(new URL('../' + f, import.meta.url)), f + ' absent');
  const s = lire(f);
  assert.match(s, /^---\nname: "?fabrication-appli"?\n/);
  assert.match(s.split('\n---')[0], /tout travail de code sur Mon QG/);
  assert.match(s, /Lu une fois = rangé en base/);
  assert.match(s, /un seul module « lire puis ranger »/);
  assert.match(s, /PLAN-RECONSTRUCTION\.md/);
});

test('skills Superpowers présents avec leur licence', () => {
  for (const n of ['using-superpowers', 'brainstorming', 'writing-plans', 'test-driven-development',
    'systematic-debugging', 'requesting-code-review', 'verification-before-completion']) {
    assert.ok(existsSync(new URL(`../.claude/skills/${n}/SKILL.md`, import.meta.url)), n + ' absent');
  }
  assert.match(lire('.claude/skills/superpowers/LICENSE'), /MIT License/);
});
