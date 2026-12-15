// D173 (15/12/2026, Franck : « tes questions sont trop vagues ») : la question « ce mail concerne-t-il ce dossier ? »
// dit qui écrit, quand, et le début du texte lu dans le mail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeLien } from '../api/_question_lien.js';

test('D173 : la question de lien dit qui, quand et de quoi parle le mail', () => {
  const s = resumeLien({ ligne: { source: 'mail_recu', personnes: 'Comptable Exemple <c@exemple.fr>, x@y.fr', quand: '2026-12-08T09:30:00Z', texte: 'Pièces jointes : a.pdf\nBonjour,\nvoici le code pour activer votre espace professionnel.' }, score: 0.6, pourquoi: 'personne' });
  assert.match(s, /^Mail de Comptable Exemple <c@exemple\.fr> du 08\/12 : « Bonjour, voici le code/);
  assert.doesNotMatch(s, /%|Pièces jointes/);
  assert.ok(s.length <= 160);
  assert.match(resumeLien({ ligne: { source: 'mail_envoye', personnes: 'a@b.fr', texte: '' } }), /^Mail envoyé par toi\. Oui/);
});
