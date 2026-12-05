// Faille A11 : la loi de finances 2027 est suivie, datée et sourcée ; rien ne s'applique avant sa publication.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suiviLoiFinances } from '../api/_veille.js';
import { FISCALITE } from '../api/_config.js';

const lf = { statut: 'projet', verifieLe: '2026-12-05', prochaineEtape: '2026-12-09', publicationAttendue: '2026-12-31', source: 's',
  mesures: [{ sujet: 'LMNP', texte: 'plafond', statut: 'projet' }] };

test('en discussion, suivi récent : aucune alerte, aucune mesure appliquée', () => {
  const r = suiviLoiFinances(lf, '2026-12-05');
  assert.deepEqual(r.alertes, []);
  assert.equal(r.mesures[0].applicable, false);
});

test('étape passée, publication attendue dépassée, suivi trop ancien : signalés', () => {
  const r = suiviLoiFinances(lf, '2027-01-10');
  assert.equal(r.alertes.length, 3);
  assert.match(r.alertes[0], /Étape du 2026-12-09 passée/);
  assert.match(r.alertes[1], /Journal officiel/);
});

test('publiée : mesures votées appliquées, mesure restée « projet » signalée', () => {
  const r = suiviLoiFinances({ ...lf, statut: 'publiée', mesures: [{ sujet: 'A', texte: '', statut: 'votée' }, { sujet: 'B', texte: '', statut: 'projet' }] }, '2027-01-10');
  assert.deepEqual(r.mesures.map((m) => m.applicable), [true, false]);
  assert.equal(r.alertes.length, 1);
});

test('absente : signalée', () => {
  assert.equal(suiviLoiFinances(undefined, '2026-12-05').absente, true);
});

test('config réelle : loi de finances 2027 datée, sourcée, mesures avec effet pour Franck', () => {
  const l = FISCALITE.loiFinances2027;
  assert.ok(l.source && l.verifieLe && l.prochaineEtape);
  for (const m of l.mesures) assert.ok(m.sujet && m.texte && m.statut && m.effet);
});
