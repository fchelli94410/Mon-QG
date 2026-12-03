import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeEtatLMNP } from '../api/_lmnp.js';

test('resumeEtatLMNP liste exactement les cases manquantes, à vérifier et à classer', () => {
  const d = { an: 2025, maj: '2026-12-03T11:00:00Z', total: { ok: 1, manque: 1, a_verifier: 1 }, biens: [
    { nom: 'Arles', docs: [{ nom: 'Facture EDF', ou: 'mail', cases: [{ periode: '2025-03', libelle: 'Mars', etat: 'manque', limite: '2025-04-10' }, { periode: '2025-04', libelle: 'Avril', etat: 'ok' }, { periode: '2025-05', libelle: 'Mai', etat: 'a_verifier' }] }], aClasser: [{ nom: 'x.pdf', dossier: 'd' }], dossiersAbsents: [] }
  ] };
  const r = resumeEtatLMNP(d);
  assert.equal(r.manquants.length, 1);
  assert.equal(r.manquants[0].periode, '2025-03');
  assert.equal(r.a_verifier.length, 1);
  assert.equal(r.a_classer[0].fichier, 'x.pdf');
  assert.equal(r.depuis_cache, false);
});
