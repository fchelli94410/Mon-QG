// Plan de reconstruction compta (ordre de Franck du 18/12/2026) : toute consigne lue par une session cite le plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('PLAN-RECONSTRUCTION : le plan existe et les consignes (CLAUDE.md, lire_en_premier, skills) le citent', () => {
  assert.ok(existsSync(new URL('../docs/PLAN-RECONSTRUCTION.md', import.meta.url)));
  for (const f of ['CLAUDE.md', 'api/_regles.js', '.claude/skills/fabrication-appli/SKILL.md', '.claude/skills/maintenance-mon-qg/SKILL.md',
    'docs/CAHIER-DES-CHARGES-COMPTA.md', 'docs/DECISIONS.md']) {
    assert.match(lire(f), /PLAN-RECONSTRUCTION\.md/, f + ' doit citer docs/PLAN-RECONSTRUCTION.md');
  }
});

test('PLAN-RECONSTRUCTION : aucun montant au centime dans le plan ni dans son journal (dépôt public)', () => {
  for (const f of ['docs/PLAN-RECONSTRUCTION.md', 'docs/PLAN-RECONSTRUCTION-AVANCEMENT.md']) {
    assert.doesNotMatch(lire(f), /\d,\d\d\s*€/, f);
  }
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

test('PLAN-RECONSTRUCTION règle 13 : bandeau « non prouvés » sur chaque page, sauf liste d’exceptions avec leur raison', () => {
  // écrans sans aucun ancien chiffre compta ; un nouvel écran doit porter le bandeau ou être ajouté ici avec sa raison
  const sans = { 'a-toi': 'liste de gestes', 'compta-reglages': 'réglages', 'ecarts-constates': 'écarts relevés, jamais un total', 'grand-livre': 'journal refait de zéro ; « brouillon » et chaque ligne sans preuve sont dits, aucun ancien chiffre', index: 'journée', justificatifs: 'paiements lus en banque, aucun total des comptes', 'lmnp-pieces-recherche': 'papiers', notifications: 'messages', 'papiers-a-valider': 'papiers', 'sans-justificatif': 'chiffres du journal, prouvés et sans justificatif séparés', siri: 'voix', 'valider-annee': 'journal refait de zéro ; « brouillon » et lignes sans preuve dits, aucun montant des comptes', sites: 'connexions', suivi: 'compteurs' };
  const pages = readdirSync(new URL('../public/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)), avec = pages.filter((f) => !(f in sans));
  for (const f of ['compta', 'lmnp', 'gestion', 'perso', 'comptes', 'societe']) assert.ok(avec.includes(f), f);
  for (const f of avec) {
    const h = lire(`public/${f}.html`);
    assert.doesNotMatch(h, /<div id="bandeau-reconstruction"[^>]*(display:\s*none|hidden)|#bandeau-reconstruction/, f + ' : bandeau caché');
    assert.match(h, /<div id="bandeau-reconstruction" role="alert"[^>]*>Anciens chiffres, non prouvés[^<]*<\/div>/, f + '.html');
    if (h.includes('<div id="app"')) assert.ok(h.indexOf('id="bandeau-reconstruction"') < h.indexOf('<div id="app"'), f + ' : bandeau en haut, hors de la partie redessinée');
  }
});

test('anciens chiffres des sociétés : aucune coche verte sur un contrôle qui ne prouve rien ; un fait lu ou signé la garde', async () => {
  for (const f of ['societe', 'liasse-is', 'feuille', 'apres-depot']) {
    const coches = lire(`public/${f}.js`).split('\n').filter((l) => !l.trim().startsWith('//')).flatMap((l) => l.match(/✅[^`'<$]*/g) || []).map((x) => x.trim());
    assert.deepEqual(coches.filter((x) => !/^✅ (Signée le|Décision (lue|notée)|Dépôt constaté)/.test(x)), [], f + '.js');
  }
  assert.doesNotMatch(lire('public/societe.js'), /Points vérifiés|' fait'/);
  for (const e of ['chelsy', 'fci']) assert.doesNotMatch(lire(`config/${e}.json`), /"titre": "[^"]*(vérifié|prouvé)/i, e);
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
