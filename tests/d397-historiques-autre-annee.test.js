// D397 (17/12/2026) : un historique annuel de plateforme daté d'une autre année que les entrées jugées (Abritel 2019-2025
// « tous biens », Cleerz 2025, Airbnb 2025 rangés dans les dossiers) ne bloque jamais l'année : il n'est ni lu ni « non lu ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';

const entree = { compte: 'bunq Arles', date: '2026-07-08', libelle: 'Virement divers', montant: 10, sens: 'credit' };
const vieux = [
  '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/Abritel - rapports annuels/2019 - Abritel - Rapport annuel transmis aux impots - Tous biens.pdf',
  '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP25/Courbevoie/2025 - Cleerz - Rapport annuel - Courbevoie.pdf'
];

test('D397 : historiques d’autres années : ni lus ni « non lus », jamais bloquants pour 2026', () => {
  const r = jugerEntreesLMNP({ entrees: [entree], versements: vieux, historiques: Object.fromEntries(vieux.map((v) => [v, 'illisible'])), auj: '2026-12-17' });
  assert.deepEqual(r.historiquesNonLus, []);
  assert.equal(r.historiquesAutresAnnees.length, 2, 'dits à part, sans bloquer');
  assert.ok(r.historiquesAutresAnnees.every((x) => /ne bloque pas/.test(x)));
});

test('D397 : un historique de l’année des entrées illisible reste « non lu » (bloquant)', () => {
  const v = '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP26/Courbevoie/2026 - Cleerz - Rapport annuel - Courbevoie.pdf';
  const r = jugerEntreesLMNP({ entrees: [{ ...entree, compte: 'bunq Courbevoie' }], versements: [v], historiques: { [v]: 'ligne sans rien' }, auj: '2026-12-17' });
  assert.equal(r.historiquesNonLus.length, 1);
  assert.equal(r.bloquant, true);
});

test('D397 relecture : une année qui a des entrées (janvier N+1, décembre N-1) reste bloquée par son historique non lu', () => {
  const v = '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP25/Courbevoie/2025 - Cleerz - Rapport annuel - Courbevoie.pdf';
  const r = jugerEntreesLMNP({ entrees: [{ ...entree, compte: 'bunq Courbevoie' }, { ...entree, compte: 'bunq Courbevoie', date: '2025-12-30' }], versements: [v], historiques: { [v]: 'ligne sans rien' }, auj: '2026-12-17' });
  assert.equal(r.historiquesNonLus.length, 1);
  assert.deepEqual(r.historiquesAutresAnnees, []);
});
