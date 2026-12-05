// Récupération seule (COL7, lot 1, 05/12/2026) : pour chaque source (robots, tri des mails), la date du dernier passage
// RÉUSSI est gardée et affichée, même quand le dernier passage a échoué. docs/PLAN-TESTS-COMPTA.md § 4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { voyant, bilanSuivant } from '../api/_lmnp.js';

test('voyant GitHub : la date du dernier passage réussi est donnée même si le dernier a échoué', () => {
  const runs = [
    { status: 'completed', conclusion: 'failure', created_at: '2026-12-08T06:00:00Z', html_url: 'u3' },
    { status: 'completed', conclusion: 'success', created_at: '2026-11-08T06:00:00Z', html_url: 'u2' },
    { status: 'completed', conclusion: 'success', created_at: '2026-10-08T06:00:00Z', html_url: 'u1' }
  ];
  const v = voyant(runs);
  assert.equal(v.etat, 'panne');
  assert.equal(v.reussi, '2026-11-08T06:00:00Z');
  assert.equal(voyant([{ status: 'completed', conclusion: 'failure', created_at: 'x' }]).reussi, null, 'aucun succès connu : null, jamais une fausse date');
  assert.equal(voyant([]).reussi, null);
  assert.equal(voyant([runs[1]]).reussi, '2026-11-08T06:00:00Z');
});

test('bilan d’un site : un passage en erreur ou sans accès garde la date du dernier passage réussi', () => {
  const ok = bilanSuivant(undefined, { ranges: 2, deja: 1 }, '2026-11-08T06:00:00Z');
  assert.equal(ok.reussi, '2026-11-08T06:00:00Z');
  assert.equal(ok.ranges, 2);
  const ko = bilanSuivant(ok, { erreur: 'page changée' }, '2026-12-08T06:00:00Z');
  assert.equal(ko.quand, '2026-12-08T06:00:00Z');
  assert.equal(ko.erreur, 'page changée');
  assert.equal(ko.reussi, '2026-11-08T06:00:00Z', 'le réussi précédent est gardé');
  const sans = bilanSuivant(undefined, { sansAcces: true }, '2026-12-08T06:00:00Z');
  assert.equal(sans.reussi, null, 'sans mot de passe : jamais réussi');
  assert.equal(bilanSuivant(ko, { ranges: 0, deja: 3 }, '2027-01-08T06:00:00Z').reussi, '2027-01-08T06:00:00Z', 'rien de nouveau mais sans erreur = réussi');
  assert.equal(bilanSuivant(ok, { erreur: 'x'.repeat(500) }, 'q').erreur.length, 200);
});
