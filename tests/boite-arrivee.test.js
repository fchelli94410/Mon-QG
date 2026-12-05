// Boîte d'arrivée (COL4, lot 1, 05/12/2026) : une réponse de Franck sur un fichier est retenue pour son fournisseur ;
// les fichiers suivants du même fournisseur ne sont plus demandés. docs/SPECIFICATIONS-COMPTA.md § 2.4, docs/PLAN-TESTS-COMPTA.md § 4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normFournisseur, cleFournisseur, classerParRegle, regleDepuisDecision, ageBoite } from '../api/_boite_arrivee.js';

const DOCS = [{ id: 'elec' }, { id: 'internet' }];

test('fournisseur normalisé : accents, majuscules, forme juridique et ponctuation retirés ; trop court = rien', () => {
  assert.equal(normFournisseur('ÉLECTRICITÉ de France SA'), 'electricite de france');
  assert.equal(normFournisseur('Orange S.A.'), 'orange');
  assert.equal(normFournisseur('OHM Énergie SAS'), 'ohm energie');
  assert.equal(normFournisseur('  '), null);
  assert.equal(normFournisseur('SA'), null);
  assert.equal(normFournisseur(null), null);
  assert.equal(cleFournisseur('arles', 'OHM Énergie'), 'four|arles|ohm energie');
  assert.equal(cleFournisseur('arles/../x', 'OHM'), null, 'groupe illisible : pas de clé');
});

test('réponse de Franck → règle apprise pour le fournisseur, dans le bien choisi', () => {
  assert.deepEqual(regleDepuisDecision('fic|A1', 'arles|elec', { fournisseur: 'OHM Énergie' }), { cle: 'four|arles|ohm energie', valeur: 'elec' });
  assert.deepEqual(regleDepuisDecision('fic|A1', 'ignore', { fournisseur: 'Publicité Leroy', bien: 'arles' }), { cle: 'four|arles|publicite leroy', valeur: 'ignore' });
  assert.equal(regleDepuisDecision('fic|A1', 'ignore', { fournisseur: 'Publicité Leroy' }), null, 'ignore sans bien connu : rien appris');
  assert.equal(regleDepuisDecision('fic|A1', 'arles|elec', { fournisseur: '' }), null, 'sans fournisseur : rien appris');
  assert.equal(regleDepuisDecision('fic|A1', 'arles|elec', null), null);
  assert.equal(regleDepuisDecision('doc|arles|elec|2026-01', 'sansobjet', { fournisseur: 'OHM' }), null, 'seules les réponses sur un fichier apprennent');
});

test('fichier suivant du même fournisseur, même bien, période lue → rangé par la règle, marqué parRegle', () => {
  const dec = { 'four|arles|ohm energie': 'elec' };
  const r = classerParRegle({ id: 'B2', nom: 'scan.pdf' }, { fournisseur: 'OHM ENERGIE SAS', periode: '2026-03' }, 'arles', dec, DOCS);
  assert.equal(r.pour, 'elec'); assert.equal(r.parRegle, true); assert.equal(r.parFiche, true); assert.deepEqual(r.pFiche, { d: { an: 2026, mois: 3 }, p: { annee: 2026, mois: 3, trimestre: 1 } });
});

test('prudence : sans période, autre bien, document inconnu ou fichier déjà classé → inchangé', () => {
  const dec = { 'four|arles|ohm energie': 'elec' };
  const f = { id: 'B2', nom: 'scan.pdf' };
  assert.equal(classerParRegle(f, { fournisseur: 'OHM', periode: null }, 'arles', { 'four|arles|ohm': 'elec' }, DOCS), f, 'sans période : reste à classer');
  assert.equal(classerParRegle(f, { fournisseur: 'OHM Energie', periode: '2026-03' }, 'courbevoie', dec, DOCS), f, 'autre bien');
  assert.equal(classerParRegle(f, { fournisseur: 'OHM Energie', periode: '2026-03' }, 'arles', { 'four|arles|ohm energie': 'disparu' }, DOCS), f, 'document plus attendu');
  const deja = { ...f, pour: 'internet' };
  assert.equal(classerParRegle(deja, { fournisseur: 'OHM Energie', periode: '2026-03' }, 'arles', dec, DOCS), deja, 'le choix de Franck sur ce fichier gagne');
  assert.equal(classerParRegle(f, undefined, 'arles', dec, DOCS), f, 'sans fiche');
  assert.equal(classerParRegle(f, { fournisseur: 'OHM Energie', periode: '2026-03' }, 'arles', {}, DOCS), f, 'aucune règle : comme avant (chiffres 2025 inchangés)');
});

test('règle « pas pour la compta » : le fichier suivant est écarté, pas redemandé', () => {
  const r = classerParRegle({ id: 'C3' }, { fournisseur: 'Publicité Leroy' }, 'arles', { 'four|arles|publicite leroy': 'ignore' }, DOCS);
  assert.equal(r.ignoreParRegle, true);
});

test('âge de la boîte : plus de 7 jours = alerte mineure, plus de 30 = Ligne d’arrivée bloquée ; date illisible à part', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const a = ageBoite([{ modifie: '2026-12-04T10:00:00Z' }, { modifie: '2026-11-25T10:00:00Z' }, { modifie: '2026-10-01T10:00:00Z' }, { modifie: 'illisible' }], now);
  assert.deepEqual(a, { total: 4, plus7: 2, plus30: 1, sansDate: 1, plusVieux: '2026-10-01' });
  assert.deepEqual(ageBoite([], now), { total: 0, plus7: 0, plus30: 0, sansDate: 0, plusVieux: null });
});

test('COL4 : « doublon » classe ce fichier seul, sans rien apprendre pour le fournisseur', async () => {
  const { decisionValide } = await import('../api/_lmnp.js');
  const { regleDepuisDecision } = await import('../api/_boite_arrivee.js');
  assert.ok(decisionValide('fic|01ABCDEF2345', 'doublon'));
  assert.equal(regleDepuisDecision('fic|01ABCDEF2345', 'doublon', { fournisseur: 'EDF', bien: 'arles' }), null);
});

test('COL4 : « nouveau papier à suivre » accepté dans les 2 outils (ce fichier seul, rien appris)', async () => {
  const { decisionValide } = await import('../api/_lmnp.js');
  const { decisionGestionValide } = await import('../api/_gestion.js');
  const { regleDepuisDecision } = await import('../api/_boite_arrivee.js');
  assert.equal(decisionValide('fic|ABC123', 'suivre'), true);
  assert.equal(decisionGestionValide('fic|ABC123', 'suivre'), true);
  assert.equal(regleDepuisDecision('fic|ABC123', 'suivre', { fournisseur: 'EDF', bien: 'havre' }), null);
});
