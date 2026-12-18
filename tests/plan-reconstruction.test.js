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

test('PLAN-RECONSTRUCTION règle 13 : les outils de lecture compta disent « non prouvés » à chaque réponse', async () => {
  const { appeler, AVERTISSEMENT_COMPTA, TOOLS_CONNECTEUR } = await import('../api/mcp.js');
  const faux = { name: 'etat_lmnp', run: async () => ({ total: 1 }) };
  const r = /** @type {any} */ (await appeler(1, faux, { arguments: {} }));
  assert.equal(r.result.structuredContent.avertissement_compta, AVERTISSEMENT_COMPTA);
  const autre = /** @type {any} */ (await appeler(2, { name: 'ma_journee', run: async () => ({}) }, { arguments: {} }));
  assert.equal(autre.result.structuredContent.avertissement_compta, undefined);
  assert.ok(TOOLS_CONNECTEUR.some((t) => t.name === 'etat_lmnp'), 'la lecture reste permise');
});

test('PLAN-RECONSTRUCTION règle 13 : bandeau « non prouvés » sur chaque écran compta', () => {
  for (const f of ['compta', 'lmnp', 'gestion', 'perso']) assert.match(lire(`public/${f}.html`), /id="bandeau-reconstruction"[^>]*>Anciens chiffres, non prouvés/, f + '.html');
});

test('PLAN-RECONSTRUCTION étape 0 : en production, la porte refuse toute écriture compta d’une période (registre, décisions, sociétés)', async () => {
  const { porteEcriture, ecritureComptaCoupee } = await import('../api/_porte.js');
  assert.equal(ecritureComptaCoupee({ VERCEL: '1' }), true);
  assert.equal(ecritureComptaCoupee({}), false);
  await assert.rejects(porteEcriture({ periode: { decl: 'lmnp', an: 2026 }, env: { VERCEL: '1' }, lire: async () => ({ quand: new Date().toISOString() }) }), /Écriture compta coupée/);
  const r = await porteEcriture({ env: { VERCEL: '1' }, lire: async () => ({ quand: new Date().toISOString() }) });
  assert.equal(r.ok, true, 'les écritures hors compta (fiches des pièces) restent permises');
});

test('PLAN-RECONSTRUCTION étape 0 : en production, clôture, déclaration TVA, saisie de déclaration et choix d’un chiffre sont refusés aussi', async () => {
  const PROD = { VERCEL: '1' };
  const rien = async () => { throw new Error('ne doit pas être appelé'); };
  const { cloturer } = await import('../api/_cloture.js');
  await assert.rejects(cloturer({ op: 'x', an: 2025, lire: rien, ecrire: rien, env: PROD }), /Écriture compta coupée/);
  const { importerDeclarationTVA } = await import('../api/_tva_declarations.js');
  await assert.rejects(importerDeclarationTVA(/** @type {any} */ ({}), { lire: rien, ecrire: rien, env: PROD }), /Écriture compta coupée/);
  for (const f of ['api/_ops_compta.js', 'api/_trancher.js']) assert.match(lire(f), /refuserEcritureCompta\(/, f + ' passe par le refus');
});

test('PLAN-RECONSTRUCTION étape 0 : le robot « Chiffres préparés » (anciens chiffres) ne passe plus tout seul', () => {
  const y = readFileSync(new URL('../.github/workflows/chiffres-prets.yml', import.meta.url), 'utf8');
  const on = y.slice(y.indexOf('\non:'), y.indexOf('\npermissions:'));
  assert.doesNotMatch(on, /schedule:|workflow_run:|push:/, 'plus aucun déclencheur automatique');
  assert.match(on, /workflow_dispatch:/);
});
