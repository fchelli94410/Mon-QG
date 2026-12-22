// Lot FCI-B2-3-3a-5 (22/12/2026, découpé du lot B2-3-3a-2) : lecteur « rapport-conventions » enregistré (lecteur à clé = dénomination),
// entrée documents « conventions » de l'entité ; annuelsControles compte les documents non contrôlés (horsControle).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { LECTEURS, annuelsControles } from '../api/_compta_faits_documents.js';

test('B28-3 : lecteur « rapport-conventions » à clé (dénomination), année = année des phrases', () => {
  const L = LECTEURS['rapport-conventions'];
  assert.equal(L.cle({ denomination: 'ALPHA BETA' }), 'ALPHA BETA');
  assert.equal(L.couvre({ annee: '2030' }, 2030), true); assert.equal(L.annee({ annee: '2030' }), '2030');
});


test('B28-14 : entrée « conventions » de l\'entité (sans famille de banque) ; horsControle = documents écartés + manquants + non lus', async () => {
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const e = C.entites.FCI.documents.find((x) => x.lecteur === 'rapport-conventions');
  assert.ok(e); assert.deepEqual(e.familles, []); assert.ok(new RegExp(e.motif).test('2030-12-31 - Rapport special conventions - 1 - FCI.pdf'));
  const L = LECTEURS['rapport-conventions'];
  const jeu = (plus) => ({ jeuActif: async (nom) => (nom === `documents-fci-${e.id}` ? { cle: 'jeu:c', valeur: { version_code: L.version, docs: [{ doc: 'doc:a', a_prouver: [], annee: '2030', texte_sha: 's' }, { doc: 'doc:b', a_prouver: ['x'], annee: null, texte_sha: 's' }], ...plus } } : null),
    faitsDuDoc: async () => [] });
  const de = async (plus) => (await annuelsControles(2030, 'FCI', jeu(plus))).find((x) => x.id === e.id);
  const a = await de({});
  assert.equal(a.docs.length, 1); assert.equal(a.horsControle, 1);
  assert.equal((await de({ manquants: [{ id: 'm' }], non_lus: [{ id: 'n' }], hors_motif: [{ id: 'h' }] })).horsControle, 4);
  assert.equal(e.listerTout, true);
});
