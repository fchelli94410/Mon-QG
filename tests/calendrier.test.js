// Faille A12 : dates limites calculées par la règle, vérifiées contre les dates publiées ; rappel des échéances proches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateLiasse, dateSoldeIS, feries, echeances } from '../api/_calendrier.js';
import { CALENDRIER, PERSO } from '../api/_config.js';

test('date limite des liasses : égale aux dates publiées par impots.gouv (2025 et 2026 : 20 mai)', () => {
  assert.equal(dateLiasse(2025), '2025-05-20');
  assert.equal(dateLiasse(2026), '2026-05-20');
  // 05/12 (R3, spécifications RT1) : les 15 jours du dépôt en ligne ne comptent que publiés par la DGFiP (2025, 2026 et 2027 : oui)
  assert.equal(dateLiasse(2027), '2027-05-19'); // action 75 (22/12/2026) : impots.gouv.fr/professionnel/calendrier-fiscal/2027-05
  assert.equal(dateLiasse(2027, { enLigne: false }), '2027-05-04'); // 1er mai un samedi : lundi 3, mardi 4
  assert.equal(dateLiasse(2028), dateLiasse(2028, { enLigne: false }), 'année pas publiée : date légale, sans les 15 jours');
});

test('R3 : solde d’IS (2572) le 15 mai, reporté au jour ouvré suivant (2027 : samedi 15, lundi 17 de Pentecôte → mardi 18)', () => {
  assert.equal(dateSoldeIS(2027), '2027-05-18');
  assert.equal(dateSoldeIS(2026), '2026-05-15'); // vendredi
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
    // 06/12 (T12) : une ligne « sans objet » ou « à confirmer » peut n'avoir aucune date, mais porte sa raison
    assert.ok(e.source && e.quoi && (e.date || e.regle || (['sans objet', 'à confirmer'].includes(e.applicabilite) && e.raison)), e.id);
    assert.equal(typeof e.confirmee, 'boolean', e.id);
  }
  const r = echeances(CALENDRIER, '2026-12-05', { perso: PERSO });
  assert.deepEqual(r.sansDate, []);
  assert.ok(r.echeances.some((e) => e.id === 'liasse-lmnp-2026' && e.date === '2027-05-19' && e.confirmee && !e.estimee));
  assert.ok(r.echeances.some((e) => e.id === 'solde-is-2026' && e.date === '2027-05-18'));
  assert.ok(r.echeances.every((e) => e.estimee === !e.confirmee), 'une date non publiée porte « estimée »');
});
