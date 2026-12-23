import test from 'node:test';
import assert from 'node:assert/strict';
import { empreinte, normaliserEntree, filtrerConstats, peutPoserQuestion, ajouterEntree, correspond } from '../api/_reglees.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const E = (o = {}) => ({ sujet: 'Cleerz 2025 compté deux fois', date: '2026-11-26', preuve: 'grand livre Fideliance 25/11', ...o });
const constat = { code: 'recu_sans_preuve', bien: 'Courbevoie', document: 'Cleerz', periode: '2025-02', montant: 1243.56 }; // inventé

test('empreinte : insensible aux accents, à la casse et au format du montant', () => {
  assert.equal(empreinte({ bien: 'Montévrain', code: 'x', montant: '1 243,56'.replace(' ', '') }), empreinte({ bien: 'montevrain', code: 'X', montant: 1243.56 })); // inventé
});
test('entrée sans preuve, sans date ou sans empreinte = refusée (rien de réglé sans trace)', () => {
  assert.ok(normaliserEntree({ sujet: 'x', date: '2026-12-03', empreinte: 'a' }).erreurs.includes('preuve absente (document, décision écrite ou fiche)'));
  assert.ok(normaliserEntree(E({ date: '03/12' })).erreurs.length);
  assert.ok(normaliserEntree(E()).erreurs.includes('ni empreinte ni mots-clés'));
});
test('un point réglé (même empreinte) ne ressort pas, et on sait pourquoi', () => {
  const reg = [normaliserEntree(E({ empreinte: empreinte(constat) })).entree];
  const r = filtrerConstats([constat], reg);
  assert.equal(r.affiches.length, 0);
  assert.equal(r.masques[0].regle, reg[0].id);
});
test('montant ou période différents : le constat réapparaît avec la raison', () => {
  const reg = [normaliserEntree(E({ empreinte: empreinte(constat) })).entree];
  const autre = { ...constat, montant: 1900.94 }; // inventé
  const r = filtrerConstats([autre], reg);
  assert.equal(r.affiches.length, 1);
  assert.match(r.rouverts[0].raison, /autre montant/);
  const autreMois = { ...constat, periode: '2025-03' };
  assert.match(filtrerConstats([autreMois], reg).rouverts[0].raison, /autre période/);
});
test('les erreurs d\'intégrité ne sont jamais masquées', () => {
  const c = { code: 'total_faux', bien: '', document: '', periode: '' };
  const reg = [normaliserEntree(E({ empreinte: empreinte(c) })).entree];
  assert.equal(filtrerConstats([c], reg).affiches.length, 1);
});
test('règle par mots-clés (ex. fiche Notion « RÉGLÉ »)', () => {
  const reg = [normaliserEntree(E({ mots: ['chauffe-eau', 'le havre'] })).entree];
  assert.ok(correspond({ detail: 'Chauffe-eau amorti deux fois', bien: 'Le Havre' }, reg[0]));
  assert.ok(!correspond({ detail: 'Chauffe-eau', bien: 'Arles' }, reg[0]));
});
test('question déjà tranchée : on ne la pose pas', () => {
  const reg = [normaliserEntree(E({ mots: ['report', '24 031'], sujet: 'Report 2026 fixé à 24 031 €' })).entree];
  const r = peutPoserQuestion({ texte: 'Le report 2026 est-il bien 24 031 ?' }, reg);
  assert.equal(r.poser, false); assert.match(r.raison, /déjà tranché/);
  assert.equal(peutPoserQuestion({ texte: 'Organisation des comptes bunq ?' }, reg).poser, true);
});
test('ajout sans doublon, rien n\'est jamais supprimé', () => {
  let r = ajouterEntree([], E({ empreinte: 'a|b|c|d|' }));
  assert.ok(r.ajoute);
  r = ajouterEntree(r.registre, E({ empreinte: 'a|b|c|d|' }));
  assert.ok(r.doublon); assert.equal(r.registre.length, 1);
  r = ajouterEntree(r.registre, { sujet: 'sans preuve' });
  assert.ok(r.erreurs); assert.equal(r.registre.length, 1);
});

testVraisLmnp('question déjà tranchée : jamais posée', async () => {
  const { peutPoserQuestion, REGLES_INITIALES } = await import('../api/_reglees.js');
  const r = peutPoserQuestion({ texte: 'Report 2026 des amortissements : 23 361 € ?' }, REGLES_INITIALES);
  assert.equal(r.poser, false);
  assert.equal(peutPoserQuestion({ texte: 'Nouvelle facture plombier Arles mars' }, REGLES_INITIALES).poser, true);
});

test('registre depuis les fiches Notion : seules les lignes RÉGLÉ avec un montant entrent', async () => {
  const { entreesDepuisFiches, peutPoserQuestion } = await import('../api/_reglees.js');
  const fiches = [{ titre: 'Outils Gestion LMNP', fiche: { ou: 'RÉGLÉ 03/12 : report fixé à 24 031 € (liasse corrigée)', histo: ['03/12 03/12 RÉGLÉ : Cleerz 1 243,56 passé deux fois', '26/11 décision : on attend Fideliance', '26/11 RÉGLÉ : sans montant'] } }]; // inventé
  const r = entreesDepuisFiches(fiches, { annee: 2026 });
  assert.equal(r.length, 2);
  assert.equal(r[0].date, '2026-12-03');
  assert.equal(peutPoserQuestion({ texte: 'Le report 24 031 € est-il bon ?' }, r).poser, false);
  assert.equal(peutPoserQuestion({ texte: 'Le report 24 000 € est-il bon ?' }, r).poser, true);
  assert.deepEqual(entreesDepuisFiches([], {}), []);
});
