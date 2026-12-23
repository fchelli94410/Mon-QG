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

test('SEC4 : champ sensible rempli seulement avec une valeur du coffre de Windows, jamais une valeur écrite dans le code', () => {
  for (const c of [{ type: 'password' }, { name: 'otp' }, { id: 'code-sms' }, { autocomplete: 'username' }, { placeholder: 'Mot de passe' }, { label: 'Identifiant' }]) assert.equal(saisieInterdite(c), true, JSON.stringify(c));
  assert.equal(saisieInterdite({ type: 'search', name: 'q' }), false);
  // DC20 : le robot des factures remplit un champ seulement avec ce qu'il lit dans le coffre (pc/coffre.mjs) ou un code
  // TOTP calculé depuis le coffre (pc/totp.mjs) ; aucune autre façon de taper (type, clavier, pressSequentially)
  const src = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  const remplis = [...src.matchAll(/\.fill\(([^)]*)\)/g)].map((m) => m[1].trim());
  assert.ok(remplis.length >= 2, 'les saisies sont lues');
  for (const v of remplis) assert.ok(['acces.identifiant', 'acces.motDePasse', 'codeTotp', 'codeSms', 'codeM'].includes(v), `valeur saisie non permise : ${v}`);
  assert.doesNotMatch(src, /\.type\(|keyboard\.|pressSequentially|\.fill\(\s*['"`]/);
  assert.match(src, /const numero = caseNumero\(s, Object\.keys\(SITES\)\);[^\n]*\n\s*let acces = bon\(lireCoffre\(s\.id\)\) \|\| \(numero \? bon\(lireCoffre\(numero\)\) : null\)/, "D198 : accès lu seulement dans le coffre (fiche du site ou n°, de la forme d’identifiant voulue)");
  assert.match(src, /const secret = champCode && !codeParSms\(texte\) \? lireCoffre\(s\.id, true\) : null/);
  assert.match(src, /const codeTotp = totp\(secret\.motDePasse\)/);
  // 14/12/2026 (Franck) : code SMS lu sur le PC dans les notifications de Lien avec Windows (pc/sms-pc.mjs), jamais écrit en dur
  assert.match(src, /const codeSms = await attendreCodeSms\(new RegExp\(s\.sms, 'i'\)/);
  // D200 (15/12/2026) : code envoyé par mail (Abritel) lu dans Outlook du PC (pc/code-mail.mjs), jamais écrit en dur
  assert.match(src, /const codeM = await attendreCodeMail\(new RegExp\(s\.codeMail, 'i'\)/);
  // et jamais un secret écrit en dur dans le code du PC
  for (const f of ['factures.mjs', 'coffre.mjs', 'seance.mjs', 'sites.mjs', 'totp.mjs', 'sites-factures.json']) {
    const t = readFileSync(new URL(`../pc/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(t, /(motDePasse|password|mdp|secret|totp)\s*[:=]\s*['"`][^'"`\s]{4,}['"`]/i, `${f} : secret écrit en dur`);
  }
  assert.match(src, /unEssai\(\)/);
  assert.match(src, /bilanSeance\(/);
});
