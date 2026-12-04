// 04/12 (bonne pratique 6.6) : limite des essais de mot de passe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apresEchec, bloque, cleEssais, LIMITE } from '../api/_essais.js';

test('10 essais faux en 15 min → bloqué 15 min ; la fenêtre repart ensuite', () => {
  let e = null; const t0 = 1_000_000;
  for (let i = 0; i < LIMITE.essais - 1; i++) e = apresEchec(e, t0 + i * 1000);
  assert.equal(bloque(e, t0 + 10000), false, '9 essais : pas bloqué');
  e = apresEchec(e, t0 + 10000);
  assert.equal(bloque(e, t0 + 11000), true, '10e essai faux : bloqué');
  assert.equal(bloque(e, t0 + 10000 + LIMITE.blocageMs + 1), false, 'débloqué après 15 min');
  assert.equal(apresEchec(e, t0 + LIMITE.fenetreMs + 20000).n, 1, 'nouvelle fenêtre');
});

test('compteur par adresse (un pirate ne bloque pas Franck ailleurs), adresse jamais écrite en clair', () => {
  const a = cleEssais({ headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } });
  const b = cleEssais({ headers: { 'x-forwarded-for': '5.6.7.8' } });
  assert.notEqual(a, b);
  assert.ok(!a.includes('1.2.3.4'));
});
