// La banque juge (COL5, lot 1, 05/12/2026) : chaque débit des 4 déclarations a un statut ; un « à justifier » de plus de
// 45 jours bloque la feuille de contrôle. docs/SPECIFICATIONS-COMPTA.md, docs/PLAN-TESTS-COMPTA.md § 4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerBanque, STATUTS_BANQUE, DELAI_JUSTIFIER } from '../api/_banque_juge.js';

const now = Date.parse('2026-12-05T12:00:00Z');

test('délai : 45 jours, statuts connus', () => {
  assert.equal(DELAI_JUSTIFIER, 45);
  assert.deepEqual([...STATUTS_BANQUE].sort(), ['décidé', 'justifié', 'sans facture', 'à justifier', 'à confirmer (taux estimé)', 'à vérifier (contrôle non lu)'].sort());
});

test('bornes 45 / 46 jours : seul le débit de plus de 45 jours bloque', () => {
  const r = jugerBanque([
    { cle: 'a', date: '2026-10-21', montant: 10, statut: 'à justifier' }, // 45 jours pile : pas encore en retard
    { cle: 'b', date: '2026-10-20', montant: 20, statut: 'à justifier' }, // 46 jours : en retard
    { cle: 'c', date: '2026-01-02', montant: 30, statut: 'justifié', justif: 'LMNP26/Arles/2026-01-02 - Facture - 30,00 EUR - Arles.pdf' } // justifié = avec son papier (V3)
  ], now);
  assert.equal(r.total, 3);
  assert.equal(r.parStatut['à justifier'], 2);
  assert.deepEqual(r.enRetard.map((x) => x.cle), ['b']);
  assert.equal(r.bloquant, true);
});

test('un débit sans statut ou avec un statut inconnu ou une date illisible n’est jamais « bon » : il bloque', () => {
  const r = jugerBanque([{ cle: 'x', date: '2026-11-30', montant: 5 }, { cle: 'y', date: '2026-11-30', montant: 5, statut: 'bizarre' }, { cle: 'z', date: 'illisible', montant: 5, statut: 'à justifier' }], now);
  assert.deepEqual(r.sansStatut.map((x) => x.cle), ['x', 'y']);
  assert.deepEqual(r.enRetard.map((x) => x.cle), ['z'], 'date illisible = traité comme en retard');
  assert.equal(r.bloquant, true);
});

test('crédits ignorés ; tout justifié, décidé ou sans facture → rien de bloquant ; liste vide → rien de bloquant', () => {
  const r = jugerBanque([
    { cle: 'p', date: '2026-01-01', montant: 1, statut: 'décidé' },
    { cle: 'q', date: '2026-01-01', montant: 1, statut: 'sans facture' },
    { cle: 'r', date: '2026-01-01', montant: 1, sens: 'credit' }
  ], now);
  assert.equal(r.total, 2);
  assert.equal(r.bloquant, false);
  assert.deepEqual(jugerBanque([], now), { total: 0, parStatut: { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 }, enRetard: [], sansStatut: [], sansPapier: [], etat: 'ok', bloquant: false });
  assert.deepEqual(jugerBanque(null, now).total, 0);
});

// V3 (06/12) : « justifié » sans papier ni décision datée = à justifier ; banque attendue sans aucune ligne = contrôle impossible
test('« justifié » posé sans papier ni décision datée est compté à justifier ; avec papier ou décision datée il reste justifié', () => {
  const r = jugerBanque([
    { cle: 'a', date: '2026-01-02', montant: 30, statut: 'justifié' },
    { cle: 'b', date: '2026-01-02', montant: 30, statut: 'justifié', justifs: ['f1.pdf', 'f2.pdf'] },
    { cle: 'c', date: '2026-01-02', montant: 30, statut: 'justifié', raison: 'sans facture (péage)', decide_le: '2026-02-01' },
    { cle: 'd', date: '2026-01-02', montant: 30, statut: 'justifié', raison: 'dit à l’oral' }
  ], now);
  assert.equal(r.parStatut['justifié'], 2);
  assert.deepEqual(r.sansPapier.map((x) => x.cle), ['a', 'd']);
  assert.deepEqual(r.enRetard.map((x) => x.cle), ['a', 'd']);
  assert.equal(r.bloquant, true);
});

test('banque attendue sans aucun débit lu : « contrôle impossible », jamais vert ; non attendue : rien', () => {
  for (const l of [[], null, [{ cle: 'r', date: '2026-01-01', montant: 1, sens: 'credit' }]]) {
    const r = jugerBanque(l, now, { attendue: true });
    assert.equal(r.etat, 'contrôle impossible');
    assert.equal(r.bloquant, true);
  }
  assert.equal(jugerBanque([], now).bloquant, false);
});
