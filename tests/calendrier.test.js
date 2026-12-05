// Faille A12 : dates limites calculées par la règle, vérifiées contre les dates publiées ; rappel des échéances proches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateLiasse, feries, echeances } from '../api/_calendrier.js';
import { CALENDRIER, PERSO } from '../api/_config.js';

test('date limite des liasses : égale aux dates publiées par impots.gouv (2025 et 2026 : 20 mai)', () => {
  assert.equal(dateLiasse(2025), '2025-05-20');
  assert.equal(dateLiasse(2026), '2026-05-20');
  assert.equal(dateLiasse(2027), '2027-05-19'); // 1er mai un samedi : lundi 3, mardi 4, + 15 jours
});

test('jours fériés mobiles : Ascension et lundi de Pentecôte', () => {
  const f = feries(2027);
  assert.ok(f.has('2027-05-06') && f.has('2027-05-17') && f.has('2027-03-29'));
});

test('états : en retard, proche, à venir, faite ; seuls retard et proche sont rappelés', () => {
  const cal = { echeances: [
    { id: 'a', quoi: 'A', date: '2026-12-01' }, { id: 'b', quoi: 'B', date: '2026-12-20' },
    { id: 'c', quoi: 'C', date: '2027-03-01' }, { id: 'd', quoi: 'D', date: '2026-11-01', fait: '2026-10-30' }] };
  const r = echeances(cal, '2026-12-05');
  assert.deepEqual(r.echeances.map((e) => [e.id, e.etat]), [['d', 'faite'], ['a', 'en retard'], ['b', 'proche'], ['c', 'à venir']]);
  assert.deepEqual(r.aRappeler.map((e) => e.id), ['a', 'b']);
});

test('points du foyer avec échéance repris, sauf ceux réglés', () => {
  const perso = { annee2025: { points: [{ id: 'x', titre: 'X', action: 'relancer', echeance: '2026-12-08' }, { id: 'y', titre: 'Y', action: 'Réglé', echeance: '2026-12-08' }] } };
  assert.deepEqual(echeances({ echeances: [] }, '2026-12-05', { perso }).echeances.map((e) => e.id), ['perso-x']);
});

test('config réelle : chaque échéance a une source, une date ou une règle, et dit si elle est confirmée', () => {
  for (const e of CALENDRIER.echeances) {
    assert.ok(e.source && e.quoi && (e.date || e.regle), e.id);
    assert.equal(typeof e.confirmee, 'boolean', e.id);
  }
  const r = echeances(CALENDRIER, '2026-12-05', { perso: PERSO });
  assert.deepEqual(r.sansDate, []);
  assert.ok(r.echeances.some((e) => e.id === 'liasse-lmnp-2026' && e.date === '2027-05-19' && !e.confirmee));
});
