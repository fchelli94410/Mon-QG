// SEC4 : règles d'une séance de collecte sur les sites (pc/seance.mjs, utilisé par pc/factures.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unEssai, saisieInterdite, bilanSeance } from '../pc/seance.mjs';

test('SEC4 : une séance qui laisse une session ouverte la liste dans son bilan', () => {
  const b = bilanSeance({ redsfr: { nom: 'RED by SFR', ouverte: true }, orange: { nom: 'Orange / Sosh', ouverte: true, fermee: true } });
  assert.deepEqual(b.resteesOuvertes, ['RED by SFR']);
  assert.match(b.texte, /RED by SFR : restée ouverte/);
  assert.match(b.texte, /Orange \/ Sosh : fermée/);
});

test('SEC4 : site déconnecté = « reconnexion », jamais « restée ouverte »', () => {
  const b = bilanSeance({ orange: { nom: 'Orange / Sosh', ouverte: false, erreur: 'reconnexion : Franck doit relancer « node pc/factures.mjs --connecter »' } });
  assert.deepEqual(b.reconnexions, ['Orange / Sosh']);
  assert.deepEqual(b.resteesOuvertes, []);
});

test('SEC4 : un seul essai de connexion par site et par séance', () => {
  const essai = unEssai();
  assert.equal(essai('redsfr'), true);
  assert.equal(essai('redsfr'), false);
  assert.equal(essai('orange'), true);
});

test('SEC4 : aucun mot de passe, code ou identifiant saisi par le robot', () => {
  for (const c of [{ type: 'password' }, { name: 'otp' }, { id: 'code-sms' }, { autocomplete: 'username' }, { placeholder: 'Mot de passe' }, { label: 'Identifiant' }]) assert.equal(saisieInterdite(c), true, JSON.stringify(c));
  assert.equal(saisieInterdite({ type: 'search', name: 'q' }), false);
  // le robot des factures ne remplit jamais aucun champ
  const src = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\.fill\(|\.type\(|keyboard\.type|pressSequentially/);
  assert.match(src, /unEssai\(\)/);
  assert.match(src, /bilanSeance\(/);
});
