// 16/12/2026 : sauvegarde du 16/12 refusée (« tables/qg_memoire.csv : secret trouvé » ×8). Deux causes reproduites :
// 1) masquage en un seul passage (« code 56789 56789 » gardait un code) ; 2) texte JSON relu texte par texte
// (« code\n1234 » écrit en JSON n'était pas masqué). Règle : ce que la relecture lit d'un texte masqué ne contient plus de secret.
import test from 'node:test';
import assert from 'node:assert/strict';
import { masquerTexte, masquerObjet, secretsRestants } from '../api/_secret.js';

const textesJson = (m) => { let j = null; try { j = JSON.parse(m); } catch { return [m]; } const t = []; (function f(x, p = 0) { if (typeof x === 'string') t.push(x); else if (x && typeof x === 'object' && p < 12) for (const [k, y] of Object.entries(x)) { t.push(k); f(y, p + 1); } })(j); return t; };

test('masquage stable : un texte masqué relu ne contient plus de secret', () => {
  for (const t of ['code 56789 56789 sms 1234 =', 'code 4970 1012 3456 7890 \n', 'pin : code clé \n password', '= mot de passe code cb clé abc \n abc', 'password = " secret mot de passe " le \n 56789']) {
    assert.deepEqual(secretsRestants(masquerTexte(t).texte).bloquants, [], t);
  }
});

test('texte JSON : chaque texte masqué à part, comme la relecture le lit', () => {
  for (const champ of [JSON.stringify({ q: '. code \n 1234', r: 'code' }), JSON.stringify([{ role: 'u', texte: 'x1y2 - code \n 1234' }]), JSON.stringify({ r: 'code \n identifiant 56789' })]) {
    const m = masquerObjet({ c: champ }).c;
    for (const x of textesJson(m)) assert.deepEqual(secretsRestants(x).bloquants, [], `${champ} → ${x}`);
  }
  const sansRien = '{ "a" : "bonjour" }';
  assert.equal(masquerObjet({ c: sansRien }).c, sansRien, 'sans secret : texte JSON gardé tel quel');
});

test('masquage stable sur 20 000 textes tirés au hasard (mots de secrets mêlés)', () => {
  const mots = ['mot de passe', 'code', ':', '=', 'est', 'mdp', 'password', '1234', '56789', 'abc', 'x1y2', '•••', '-', 'sms', 'pin', 'secret', 'cb', '4970 1012 3456 7890', ',', '.', '\n', '"', 'identifiant', 'clé', 'le', 'de', '?'];
  let graine = 7; const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const phrase = () => Array.from({ length: 1 + Math.floor(hasard() * 8) }, () => mots[Math.floor(hasard() * mots.length)]).join(' ');
  for (let i = 0; i < 20000; i++) {
    const t = phrase();
    assert.deepEqual(secretsRestants(masquerTexte(t).texte).bloquants, [], t);
    const champ = JSON.stringify({ q: phrase(), r: [phrase()] });
    for (const x of textesJson(masquerObjet({ c: champ }).c)) assert.deepEqual(secretsRestants(x).bloquants, [], champ);
  }
});

test('relecture D292 : un JSON avec un secret reste un JSON lisible', () => {
  const m = masquerObjet('{"a":"digicode 4512B"}');
  assert.doesNotThrow(() => JSON.parse(m));
  assert.doesNotMatch(m, /4512/);
});
