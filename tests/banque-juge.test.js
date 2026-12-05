// La banque juge (COL5, lot 1, 05/12/2026) : chaque débit des 4 déclarations a un statut ; un « à justifier » de plus de
// 45 jours bloque la feuille de contrôle. docs/SPECIFICATIONS-COMPTA.md, docs/PLAN-TESTS-COMPTA.md § 4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerBanque, STATUTS_BANQUE, DELAI_JUSTIFIER } from '../api/_banque_juge.js';

const now = Date.parse('2026-12-05T12:00:00Z');

test('délai : 45 jours, statuts connus', () => {
  assert.equal(DELAI_JUSTIFIER, 45);
  assert.deepEqual([...STATUTS_BANQUE].sort(), ['décidé', 'justifié', 'sans facture', 'à justifier'].sort());
});

test('bornes 45 / 46 jours : seul le débit de plus de 45 jours bloque', () => {
  const r = jugerBanque([
    { cle: 'a', date: '2026-10-21', montant: 10, statut: 'à justifier' }, // 45 jours pile : pas encore en retard
    { cle: 'b', date: '2026-10-20', montant: 20, statut: 'à justifier' }, // 46 jours : en retard
    { cle: 'c', date: '2026-01-02', montant: 30, statut: 'justifié' }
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
  assert.deepEqual(jugerBanque([], now), { total: 0, parStatut: { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 }, enRetard: [], sansStatut: [], bloquant: false });
  assert.deepEqual(jugerBanque(null, now).total, 0);
});
