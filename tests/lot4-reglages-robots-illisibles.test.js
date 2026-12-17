// D429 (lot 4 de l'audit « outil pro », écart B3) : si les réglages des robots (config/fraicheur.json) sont illisibles ou vides,
// aucun robot n'est suivi : l'écran « À jour au » le dit en rouge (panne), jamais un écran sans retard. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fraicheur, REGLES_FRAICHEUR } from '../api/_compta_fraicheur.js';
const pointage = { maj: '2031-03-10T10:00:00Z', releves: [{ compte: 'Banque A', mois: '2031-02' }] };
const M = Date.parse('2031-03-11T10:00:00Z');
const ligne = (r) => r.groupes.flatMap((g) => g.lignes).find((l) => l.nom === 'Suivi des robots');

test('BLOQUANT D429 : réglages illisibles = ligne rouge « Suivi des robots », comptée en retard, pas grisée', () => {
  const r = fraicheur({ pointage, runs: {}, regles: { robots: [], illisible: 'Unexpected token' }, maintenant: M });
  const l = ligne(r);
  assert.ok(l && l.retard && !l.robot);
  assert.match(l.action, /illisibles : Unexpected token/);
  assert.ok(r.retards >= 1);
});

test('BLOQUANT D429 : réglages vides = même ligne rouge ; réglages présents = pas de ligne', () => {
  assert.match(ligne(fraicheur({ pointage, runs: {}, regles: {}, maintenant: M })).action, /vides/);
  assert.equal(ligne(fraicheur({ pointage, runs: { 'x.yml': [] }, regles: { robots: [{ workflow: 'x.yml', nom: 'X', groupe: 'Calculs', maxHeures: 30 }] }, maintenant: M })), undefined);
});

test('BLOQUANT D429 : les vrais réglages se lisent et suivent au moins un robot', () => {
  assert.equal(REGLES_FRAICHEUR.illisible, undefined);
  assert.ok(Array.isArray(REGLES_FRAICHEUR.robots) && REGLES_FRAICHEUR.robots.length > 0);
});
