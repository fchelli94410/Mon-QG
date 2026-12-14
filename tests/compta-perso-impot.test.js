// D123 (lot P1, choix de Franck du 14/12/2026 10 h 22 sur la carte) : chiffre du haut de la page Perso = impôt sur le revenu.
// Année close = impôt lu sur l'avis ; année en cours = estimation « provisoire » ; source absente = « à vérifier ». Rien deviné.
import test from 'node:test';
import assert from 'node:assert/strict';
import { impotPerso } from '../api/_compta_impot_perso.js';

const P = {
  annee2024: { avis: { impot: 2796, prelevementsSociaux: 413 }, sources: ['Impôts/2025 - Avis impot 2025 sur revenus 2024.pdf'] },
  annee2025: { avis: { impot: 1203 }, pinel: 4340, sources: ['Impôts/Déclarations et avis IR/2026-06-03 - Declaration revenus 2025.pdf', 'Impôts/Déclarations et avis IR/2026 - Avis impot 2026 sur revenus 2025.pdf'],
    cases2042: { corrective: { source: 'Déclaration corrective en ligne (le 30/11/2026)', lueLe: '2026-12-08', cases: { '7JW': 4340, '5GE': 14219 } } } },
  annee2026: {}
};
const etat = { annee: 2026, anneeCloturee: 2025,
  anClos: { controleOk: true, rejoue: { impot: 1203 }, rejoueAvecPinel: { impot: 0 } },
  anEstime: { sansSalaire: { totalAPayer: 865, impotFinal: 0, impotCapitaux: 0, prelevementsSociaux: 865, revenuImposable: 10688 }, aCompleter: ['Revenus financiers 2026 : à compléter, comptés 0 € dans l’estimation.'], conseil: 'Ne pas te rémunérer en 2026 : à faire confirmer.' } };

test('année close : impôt lu sur l\'avis, source = le fichier de l\'avis', () => {
  const r = impotPerso({ an: 2024, perso: P, etat });
  assert.equal(r.statut, 'lu');
  assert.equal(r.montant, 2796);
  assert.deepEqual(r.ps, { statut: 'lu', montant: 413 }, 'prélèvements sociaux lus sur l’avis, à part');
  assert.match(r.source, /Avis impot 2025 sur revenus 2024/);
  assert.deepEqual(r.aVerifier, []);
});

test('année close avec déclaration corrective : avis corrigé attendu, recalcul dit à part, chiffre lu gardé', () => {
  const r = impotPerso({ an: 2025, perso: P, etat });
  assert.equal(r.statut, 'lu');
  assert.equal(r.montant, 1203);
  assert.ok(r.aVerifier.some((x) => /avis corrigé/i.test(x.texte) && /30\/11\/2026/.test(x.detail)));
  assert.equal(r.corrige && r.corrige.montant, 0, 'recalcul repris de etatPerso().anClos.rejoueAvecPinel (D72), pas recalculé');
  assert.equal(r.ps.statut, 'aVerifier', 'prélèvements sociaux 2025 pas recopiés de l’avis : à vérifier, jamais deviné');
  assert.equal(r.ps.montant, null);
  assert.equal(r.controleOk, true);
  assert.match(r.source, /Avis impot 2026 sur revenus 2025\.pdf$/, 'source = le fichier de l’avis, pas la déclaration (le dossier contient « avis »)');
});

test('année en cours : estimation provisoire, points à vérifier repris de l\'estimation', () => {
  const r = impotPerso({ an: 2026, perso: P, etat });
  assert.equal(r.statut, 'estime');
  assert.equal(r.montant, 0, 'en gros : impôt sur le revenu seul (impotFinal + impotCapitaux), pas totalAPayer (relecture D123, GRAVE)');
  assert.equal(r.detail.impot, 0);
  assert.equal(r.detail.impotCapitaux, 0);
  assert.deepEqual(r.ps, { statut: 'estime', montant: 865 }, 'prélèvements sociaux à part');
  assert.ok(r.aVerifier.length >= 2);
});

test('année sans avis ni estimation : rien deviné, « à vérifier »', () => {
  const r = impotPerso({ an: 2023, perso: { annee2023: {} }, etat });
  assert.equal(r.statut, 'aVerifier');
  assert.equal(r.montant, null);
});

test('écran : carte « Impôt sur le revenu » en haut de l\'Accueil perso, provisoire en cours, lu sur l\'avis en année close', async () => {
  const fs = await import('node:fs');
  const c = fs.readFileSync(new URL('../public/compta-accueil.js', import.meta.url), 'utf8');
  assert.match(c, /Impôt sur le revenu/);
  assert.match(c, /lu sur l’avis d’impôt/);
  assert.match(c, /provisoire/);
});

test('relecture D123 : impôt seul en gros ; prélèvements sociaux sur une ligne à part ; pas de 2e calcul du recalcul Pinel', async () => {
  const fs = await import('node:fs');
  const api = fs.readFileSync(new URL('../api/_compta_impot_perso.js', import.meta.url), 'utf8');
  assert.doesNotMatch(api, /totalAPayer/);
  assert.match(api, /rejoueAvecPinel/);
  const c = fs.readFileSync(new URL('../public/compta-accueil.js', import.meta.url), 'utf8');
  assert.match(c, /Prélèvements sociaux/);
});
