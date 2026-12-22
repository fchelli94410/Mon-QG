// Lot FCI-32ter-2 : lecture de l'actif 2033-A (compta/preuves/liasse-is-pages.js › lireActif) sur deux mises en page réelles
// d'une plaquette N-1 : (1) net N-1 qui finit par les chiffres d'un code (« 1 098 » en colonne N-1) ; (2) codes empilés dont le
// montant brut est collé au code d'amortissement sur une autre ligne (« 068 » seul, puis « 300 070 »). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireActif, juge2033A } from '../compta/preuves/liasse-is-pages.js';
import { page2033A, V, NET, droite } from './chelsy-c2-pages.js';

test('32ter-2-1 : net N-1 qui finit par un code (colonne N-1) : jamais pris pour ce code', () => {
  const r = lireActif(page2033A(V, { net: NET, netN1: { '096': 1098, '110': 2112 } })); // inventé
  assert.deepEqual(r.illisibles, []);
  assert.equal(r.cases['098'], 0); assert.equal(r.cases['112'], 0); assert.equal(r.cases['096'], 1500); // inventé
  const j = juge2033A(page2033A(V, { net: NET, netN1: { '096': 1098 } })); // inventé
  assert.deepEqual(j.controles.filter((c) => !c.ok).map((c) => c.nom), []);
});

test('32ter-2-2 : code collé à gauche de la colonne Net N : toujours compté (deux fois = illisible)', () => {
  const p = page2033A(V, { net: NET }).split('\n').map((l) => (/^\s+Libellé de la rangée\s+092/.test(l) ? droite(droite('   Libellé de la rangée'.padEnd(83) + '092', '094', 122), '7 098', 150) : l)).join('\n'); // inventé
  assert.ok(lireActif(p).illisibles.includes('096'));
});

const empile = (/** @type {string} */ ligneA) => page2033A({ ...V, '072': 0 }, { net: NET }).split('\n').map((l) => (/^\s+070$/.test(l) ? ligneA : l)).join('\n');

test('32ter-2-3 : codes empilés, brut collé au code d\'amortissement sur sa ligne : brut lu, amortissement vide', () => {
  const r = lireActif(empile(droite(' '.repeat(83), '300 070', 122))); // inventé
  assert.equal(r.cases['068'], 300); assert.equal(r.cases['070'], 0); // inventé
  assert.ok(!r.illisibles.includes('068'));
  const r2 = lireActif(empile(droite(droite(' '.repeat(83), '300 070', 122), '20', 165))); // inventé
  assert.equal(r2.cases['068'], 300); assert.equal(r2.cases['070'], 20); // inventé
});

test('32ter-2-4 : codes empilés : montant sur la ligne du code brut, ou deux montants bruts = illisible (prudence gardée)', () => {
  assert.ok(lireActif(page2033A(V, { montantEmpile: true })).illisibles.includes('068'));
  assert.ok(lireActif(empile(droite(droite(' '.repeat(83), '300 070', 122), '40', 100))).illisibles.includes('068')); // inventé
});

test('32ter-2-5 (relecture) : code brut empilé avec un montant collé devant lui, ou trop loin : illisible, rien jeté en silence', () => {
  const p = empile(droite(' '.repeat(83), '300 070', 122)).split('\n').map((l) => (/^\s+068$/.test(l) ? droite(' '.repeat(60), '999 068', 86) : l)).join('\n'); // inventé
  assert.ok(lireActif(p).illisibles.includes('068'));
  const loin = empile('').split('\n'); const i = loin.findIndex((l) => /^\s+068$/.test(l));
  loin.splice(i + 6, 0, droite(' '.repeat(83), '300 070', 122)); // inventé
  assert.ok(lireActif(loin.join('\n')).illisibles.includes('068'));
});

test('32ter-2-6 (relecture) : ligne sans code d\'actif, montant à gauche et « code » en colonne N-1 : orpheline, page fausse', () => {
  const p = page2033A(V, { net: NET }).split('\n'); const i = p.findIndex((l) => /^\s+Libellé de la rangée\s+084/.test(l));
  p.splice(i, 0, droite(droite('   Ligne parasite', '777', 100), '1 098', 221)); // inventé
  assert.ok(lireActif(p.join('\n')).orphelins > 0);
});
