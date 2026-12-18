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

test('PLAN-RECONSTRUCTION étape 0 : le connecteur n’annonce ni n’accepte aucun outil d’écriture compta', async () => {
  const { TOOLS_CONNECTEUR, OUTILS_COMPTA_RETIRES } = await import('../api/mcp.js');
  const noms = TOOLS_CONNECTEUR.map((t) => t.name);
  for (const n of ['ajouter_charge_lmnp', 'ajouter_recette_lmnp', 'corriger_ligne_lmnp', 'maj_report_lmnp', 'noter_chiffre', 'noter_bilan', 'noter_tva', 'decider_lmnp', 'decider_gestion']) {
    assert.ok(OUTILS_COMPTA_RETIRES.includes(n), n + ' dans la liste des outils retirés');
    assert.ok(!noms.includes(n), n + ' n’est plus annoncé');
  }
  assert.ok(!noms.some((n) => /^(ajouter|corriger|noter|maj|decider)_.*(lmnp|gestion|chiffre|bilan|tva)/.test(n)), 'aucun nouvel outil d’écriture compta');
  assert.ok(noms.includes('ma_journee') && noms.includes('lire_en_premier'), 'les autres outils restent');
});
