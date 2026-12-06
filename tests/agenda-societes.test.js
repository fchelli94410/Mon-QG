// T12 (Agenda 2, 06/12/2026) : chaque obligation de FCI et de Chelsy a une échéance datée, ou une ligne « sans objet » /
// « à confirmer » motivée ; périodicité de TVA inconnue = alerte (bloquante après le 15/01) ; acomptes d'IS seulement si l'IS
// de référence dépasse 3 000 € ; chaque échéance a sa source et dit si elle est confirmée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echeances } from '../api/_calendrier.js';
import { SEUIL_ACOMPTES_IS } from '../api/_agenda_societes.js';
import { CALENDRIER, PERSO } from '../api/_config.js';

const ob = CALENDRIER.obligationsSocietes;
const avec = (fci, chelsy = {}) => ({ FCI: fci, Chelsy: chelsy });
const regle = (id) => CALENDRIER.echeances.filter((e) => e.id === id);

/** Obligations (société × obligation) sans échéance datée ni ligne « sans objet » / « à confirmer » motivée. */
function obligationsOrphelines(cal, r) {
  const lignes = [...r.echeances, ...r.sansObjet, ...r.aConfirmer];
  const couvre = (s, o) => lignes.some((e) => e.obligation === o && (e.qui || []).includes(s) && (e.date || e.raison));
  return cal.obligationsSocietes.societes.flatMap((s) => cal.obligationsSocietes.liste.filter((o) => !couvre(s, o)).map((o) => `${s}:${o}`));
}

test('T12 : chaque obligation de FCI et de Chelsy a une échéance ou un « sans objet » motivé', () => {
  assert.ok(ob.liste.length >= 14 && ob.societes.includes('FCI') && ob.societes.includes('Chelsy'));
  const r = echeances(CALENDRIER, '2026-12-06', { perso: PERSO });
  assert.deepEqual(obligationsOrphelines(CALENDRIER, r), []);
  assert.deepEqual(r.sansDate, []);
  for (const e of [...r.sansObjet, ...r.aConfirmer]) assert.ok(e.raison && e.condition, `${e.id} : condition et raison`);
});

test('T12 : une obligation retirée du calendrier rend le contrôle rouge', () => {
  const cal = { ...CALENDRIER, echeances: CALENDRIER.echeances.filter((e) => !(e.obligation === 'das2' && e.qui.includes('Chelsy'))) };
  assert.deepEqual(obligationsOrphelines(cal, echeances(cal, '2026-12-06')), ['Chelsy:das2']);
  const sansRaison = { ...CALENDRIER, echeances: CALENDRIER.echeances.map((e) => (e.id === 'greffe-chelsy-2026' ? { ...e, raison: '' } : e)) };
  const r = echeances(sansRaison, '2026-12-06');
  assert.ok(r.sansDate.includes('greffe-chelsy-2026'), 'un « sans objet » sans raison est une échéance sans date');
});

test('T12 : périodicité de TVA de FCI inconnue → alerte, bloquante après le 15/01/2027, aucune date inventée', () => {
  const cal = { echeances: regle('tva-fci-2027') };
  const avant = echeances(cal, '2027-01-15', { societes: avec({ tva: { periodicite: null } }) });
  assert.equal(avant.alertes.length, 1);
  assert.equal(avant.alertes[0].bloquante, false);
  assert.match(avant.alertes[0].quoi, /espace professionnel/);
  const apres = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: null } }) });
  assert.equal(apres.alertes[0].bloquante, true);
  assert.ok(apres.aRappeler.some((a) => a.alerte && a.bloquante), 'l’alerte est rappelée');
  assert.deepEqual(apres.echeances, []);
  assert.deepEqual(apres.aConfirmer.map((e) => e.id), ['tva-fci-2027']);
  // la config réelle : périodicité encore inconnue
  assert.equal(echeances(CALENDRIER, '2027-01-16').alertes.find((a) => a.id === 'tva-fci-2027-periodicite')?.bloquante, true);
});

test('T12 : périodicité connue → dates de TVA (estimées) et plus d’alerte', () => {
  const cal = { echeances: regle('tva-fci-2027') };
  const m = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'mensuelle' } }) });
  assert.equal(m.alertes.length, 0);
  assert.equal(m.echeances.length, 12);
  assert.ok(m.echeances.every((e) => e.estimee && e.source && e.id.endsWith('-2027')));
  assert.equal(m.echeances.find((e) => e.id === 'tva-fci-05-2027').date, '2027-05-18'); // 15 mai samedi, 17 Pentecôte
  const t = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'trimestrielle' } }) });
  assert.deepEqual(t.echeances.map((e) => e.date), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  const a = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'annuelle' } }) });
  assert.deepEqual(a.echeances.map((e) => e.date), ['2027-05-04', '2027-07-15', '2027-12-15']);
});

test('T12 : acomptes d’IS absents si l’IS de référence ne dépasse pas 3 000 €, présents au-delà, alerte si inconnu', () => {
  const cal = { echeances: regle('acomptes-is-fci-2027') };
  const zero = echeances(cal, '2027-01-02', { societes: avec({ annee2025: { fiscal: { impot: 0 } } }) });
  assert.deepEqual(zero.echeances, []);
  assert.match(zero.sansObjet[0].raison, /IS 2025 de FCI = 0 €/);
  const seuil = echeances(cal, '2027-01-02', { societes: avec({ annee2025: { fiscal: { impot: SEUIL_ACOMPTES_IS } } }) });
  assert.deepEqual(seuil.echeances, []);
  const plus = echeances(cal, '2027-01-02', { societes: avec({ annee2025: { fiscal: { impot: 5000 } } }) });
  assert.deepEqual(plus.echeances.map((e) => e.date), ['2027-03-15', '2027-06-15', '2027-09-15', '2027-12-15']);
  const inconnu = echeances(cal, '2027-01-02', { societes: avec({}) });
  assert.equal(inconnu.alertes.length, 1);
  assert.deepEqual(inconnu.echeances, []);
  // config réelle : IS 2025 de FCI et de Chelsy = 0 € → pas d'acompte en 2027
  const reel = echeances(CALENDRIER, '2027-01-02');
  assert.ok(!reel.echeances.some((e) => e.obligation === 'acomptesIS'));
  assert.deepEqual(reel.sansObjet.filter((e) => e.obligation === 'acomptesIS').map((e) => e.id), ['acomptes-is-fci-2027', 'acomptes-is-chelsy-2027']);
});

test('T12 : chaque échéance (développée) a une source et dit si elle est confirmée ou estimée', () => {
  const r = echeances(CALENDRIER, '2026-12-06', { perso: PERSO, societes: avec({ tva: { periodicite: 'mensuelle' }, annee2025: { fiscal: { impot: 9000 } } }) });
  for (const e of r.echeances) {
    assert.ok(e.source, `${e.id} : source`);
    assert.equal(e.estimee, !e.confirmee, e.id);
  }
  for (const e of [...r.sansObjet, ...r.aConfirmer]) assert.ok(e.source, `${e.id} : source`);
  for (const e of CALENDRIER.echeances.filter((x) => x.obligation)) assert.ok(ob.liste.includes(e.obligation), `${e.id} : obligation connue`);
});
