import test from 'node:test';
import assert from 'node:assert/strict';
import { correspond, filtrerConstats, peutPoserQuestion, ajouterEntree, entreesDepuisFiches, empreinte, NON_MASQUABLES } from '../api/_reglees.js';

const c0 = { code: 'recu_sans_preuve', bien: 'Courbevoie', document: 'Cleerz', periode: '2025-02', montant: 1243.56 }; // inventé
test('correspond : statut inconnu refusé, "regle" et "clos" acceptés, "ouvert" refusé', () => {
  const e = { empreinte: empreinte(c0), mots: [] };
  assert.equal(correspond(c0, { ...e, statut: 'regle' }), true);
  assert.equal(correspond(c0, { ...e, statut: 'clos' }), true);
  assert.equal(correspond(c0, { ...e }), true);
  assert.equal(correspond(c0, { ...e, statut: 'ouvert' }), false);
  assert.equal(correspond(c0, null), false);
});
test('correspond par mots : tous les mots exigés, un seul manquant = non', () => {
  const e = { mots: ['cleerz', '124356'] };
  assert.equal(correspond({ document: 'Cleerz', detail: 'facture 124356' }, e), true);
  assert.equal(correspond({ document: 'Cleerz', detail: 'facture 999' }, e), false);
});
test('filtrerConstats : même sujet réglé mais autre période = affiché + rouvert avec raison', () => {
  const reg = [{ id: 'r1', empreinte: empreinte(c0), statut: 'regle' }];
  const autre = { ...c0, periode: '2025-03' };
  const r = filtrerConstats([autre], reg);
  assert.equal(r.affiches.length, 1); assert.equal(r.masques.length, 0); assert.equal(r.rouverts.length, 1);
  assert.match(r.rouverts[0].raison, /autre période/);
});
test('filtrerConstats : même sujet, même période, autre montant = rouvert « autre montant »', () => {
  const reg = [{ id: 'r1', empreinte: empreinte(c0), statut: 'regle' }];
  const r = filtrerConstats([{ ...c0, montant: 1000 }], reg);
  assert.equal(r.rouverts.length, 1); assert.match(r.rouverts[0].raison, /autre montant/);
});
test('filtrerConstats : constat identique = masqué ; constats non masquables toujours affichés', () => {
  const reg = [{ id: 'r1', empreinte: empreinte(c0), statut: 'regle' }];
  assert.equal(filtrerConstats([c0], reg).masques.length, 1);
  const nm = { code: [...NON_MASQUABLES][0], bien: 'Courbevoie', document: 'Cleerz', periode: '2025-02', montant: 1243.56 }; // inventé
  assert.equal(filtrerConstats([nm], [{ id: 'x', empreinte: empreinte(nm), statut: 'regle' }]).affiches.length, 1);
});
test('peutPoserQuestion : question déjà tranchée = ne pas poser', () => {
  const reg = [{ id: 'r', mots: ['cleerz', '124356'], date: '2026-11-26', preuve: 'p', statut: 'regle' }];
  assert.equal(peutPoserQuestion({ texte: 'Cleerz 124356 compté deux fois ?' }, reg).poser, false);
  assert.equal(peutPoserQuestion({ texte: 'Autre sujet' }, reg).poser, true);
  assert.equal(peutPoserQuestion({ texte: 'Cleerz 124356' }, []).poser, true);
});
test('ajouterEntree : doublon par mots sans empreinte détecté, nouvelle entrée ajoutée', () => {
  const e = { sujet: 's', mots: ['a', 'b'], date: '2026-12-03', preuve: 'p' };
  const r1 = ajouterEntree([], e); assert.ok(r1.ajoute);
  const r2 = ajouterEntree(r1.registre, e); assert.ok(r2.doublon); assert.equal(r2.registre.length, 1);
  const r3 = ajouterEntree(r1.registre, { ...e, mots: ['a', 'c'] }); assert.equal(r3.registre.length, 2);
});
test('entreesDepuisFiches : montant gardé tel qu\'écrit ; doublons de montants dédoublonnés ; ligne sans RÉGLÉ ignorée', () => {
  const fiches = [{ titre: 'Fiche', fiche: { ou: '03/12 RÉGLÉ Cleerz 1243,56', histo: ['04/12 RÉGLÉ Cleerz 1243,56', '05/12 à faire Truc 500'] } }]; // inventé
  const r = entreesDepuisFiches(fiches, { annee: 2026 });
  assert.equal(r.length, 1); assert.deepEqual(r[0].mots, ['1243,56']); assert.equal(r[0].date, '2026-12-03'); // inventé
});
