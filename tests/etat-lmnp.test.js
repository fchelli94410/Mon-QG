import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeEtatLMNP } from '../api/_lmnp.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

test('resumeEtatLMNP liste exactement les cases manquantes, à vérifier et à classer', () => {
  const d = { an: 2026, maj: '2026-12-03T11:00:00Z', total: { ok: 1, manque: 1, a_verifier: 1 }, biens: [
    { nom: 'Arles', docs: [{ nom: 'Facture EDF', ou: 'mail', cases: [{ periode: '2025-03', libelle: 'Mars', etat: 'manque', limite: '2025-04-10' }, { periode: '2025-04', libelle: 'Avril', etat: 'ok' }, { periode: '2025-05', libelle: 'Mai', etat: 'a_verifier' }] }], aClasser: [{ nom: 'x.pdf', dossier: 'd' }], dossiersAbsents: [] }
  ] };
  const r = resumeEtatLMNP(d);
  assert.equal(r.manquants.length, 1);
  assert.equal(r.manquants[0].periode, '2025-03');
  assert.equal(r.a_verifier.length, 1);
  assert.equal(r.a_classer[0].fichier, 'x.pdf');
  assert.equal(r.depuis_cache, false);
});

// 04/12 : Franck a dit pendant 1 mois « pas de contrat Cleerz, je l'assume » et Claude le redemandait à chaque discussion,
// car etat_lmnp (ce que Claude lit) listait les cases « introuvable » comme manquantes. Ce test casse si ça revient.
testVraisLmnp('etat_lmnp ne redemande jamais un document tranché par Franck (contrat Cleerz)', () => {
  const doc = (etat) => ({ nom: 'Contrat de gestion Cleerz', ou: 'Cleerz', cases: [{ periode: 'unique', libelle: 'unique', etat }] });
  for (const etat of ['introuvable', 'manque']) {
    const r = resumeEtatLMNP({ an: 2025, biens: [{ nom: 'Courbevoie', docs: [doc(etat)] }] });
    assert.equal(r.manquants.length, 0, etat);
    assert.equal(r.deja_tranche_ne_pas_redemander.length, 1, etat);
    assert.equal(r.total, undefined);
  }
});

test('un point dit réglé à l\'oral (registre) sort des manquants ; un autre document reste demandé', () => {
  const d = { an: 2026, biens: [{ nom: 'Arles', docs: [{ nom: 'Facture EDF', cases: [{ periode: '2026-03', etat: 'manque' }] }, { nom: 'Taxe foncière', cases: [{ periode: '2026', etat: 'manque' }] }] }] };
  const r = resumeEtatLMNP(d, [{ id: 'x', mots: ['facture edf', 'arles'], statut: 'regle' }]);
  assert.deepEqual(r.manquants.map((m) => m.document), ['Taxe foncière']);
  assert.equal(resumeEtatLMNP({ ...d, total: { ok: 0, manque: 2, introuvable: 0 } }, [{ id: 'x', mots: ['facture edf'], statut: 'regle' }]).total.manque, 1); // le total suit la liste
});

test('année close (04/12, documents 2025 redemandés) : rien dans « manquants », tout passe à Claude', () => {
  const doc = { nom: 'Box internet RED by SFR', ou: 'RED', cases: [{ periode: '2025-01', libelle: 'janv.', etat: 'manque' }] };
  const r = resumeEtatLMNP({ an: 2025, total: { ok: 1, manque: 1, introuvable: 0 }, biens: [{ nom: 'Arles', docs: [doc] }] }, []);
  assert.equal(r.manquants.length, 0);
  assert.equal(r.total.manque, 0);
  assert.equal(r.a_clore_par_claude_sans_rien_demander.length, 1);
  assert.match(r.consigne, /NE DEMANDE RIEN/);
  const r26 = resumeEtatLMNP({ an: 2026, biens: [{ nom: 'Arles', docs: [doc] }] }, []);
  assert.equal(r26.manquants.length, 1); // année ouverte : inchangé
});
