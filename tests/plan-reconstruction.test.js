// Plan de reconstruction compta (ordre de Franck du 18/12/2026) : toute consigne lue par une session cite le plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('PLAN-RECONSTRUCTION : le plan existe et les consignes (CLAUDE.md, lire_en_premier, skills) le citent', () => {
  assert.ok(existsSync(new URL('../docs/PLAN-RECONSTRUCTION.md', import.meta.url)));
  for (const f of ['CLAUDE.md', 'api/_regles.js', '.claude/skills/fabrication-appli/SKILL.md', '.claude/skills/maintenance-mon-qg/SKILL.md',
    'docs/CAHIER-DES-CHARGES-COMPTA.md', 'docs/DECISIONS.md']) {
    assert.match(lire(f), /PLAN-RECONSTRUCTION\.md/, f + ' doit citer docs/PLAN-RECONSTRUCTION.md');
  }
});

test('PLAN-RECONSTRUCTION : aucun montant au centime dans le plan (dépôt public)', () => {
  assert.doesNotMatch(lire('docs/PLAN-RECONSTRUCTION.md'), /\d,\d\d\s*€/);
});
