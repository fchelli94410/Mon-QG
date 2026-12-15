// D211 (Franck, 15/12/2026) : bouton « Poser une question » sur les pages compta, qui ouvre Claude pré-rempli (0 €, sans clé API).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/question-claude.js');
const { contexte, question, lien } = globalThis.QuestionClaude;

test('contexte : entité, onglet et année lus dans l\'adresse ; ce qui est affiché passe avant ; aucune année devinée', () => {
  const c = contexte('/compta', '?e=x1&o=2&an=2031', 'Compta', '  Nom  Année 2031 ▾ ', {});
  assert.deepEqual(c, { page: 'Compta', adresse: '/compta?e=x1&o=2&an=2031', entite: 'x1', onglet: '2', an: 2031, visible: 'Nom Année 2031 ▾' });
  const v = contexte('/lmnp', '?o=manque', 'LMNP', '', { an: 2030, onglet: ' Impôt ' });
  assert.equal(v.an, 2030, 'année du bouton actif, pas celle de l\'adresse');
  assert.equal(v.onglet, 'Impôt', 'onglet affiché, pas celui de l\'adresse');
  assert.equal(contexte('/perso', '', 'Perso', '', {}).an, 0, 'ni écran ni adresse : pas d\'année');
  assert.doesNotMatch(question(contexte('/perso', '', 'Perso', '', {})), /année/);
  assert.equal(contexte('/societe', '?s=abc', '', '', {}).entite, 'abc');
  assert.equal(contexte('/pieces', '', '', '', undefined).page, '/pieces');
});

test('question : donne le contexte et demande l\'outil Mon QG, sans rien deviner', () => {
  const t = question(contexte('/lmnp', '?o=manque&an=2040', 'LMNP', '', {}));
  assert.match(t, /page « LMNP »/);
  assert.match(t, /adresse \/lmnp\?o=manque/);
  assert.match(t, /onglet manque/);
  assert.match(t, /année 2040/);
  assert.match(t, /outil Mon QG/);
  assert.match(t, /ne devine rien/);
  assert.match(t, /Ma question : $/);
});

test('lien : claude.ai/new?q= avec le texte encodé (aucune clé API)', () => {
  const l = lien('a & b ? é');
  assert.equal(l, 'https://claude.ai/new?q=' + encodeURIComponent('a & b ? é'));
  assert.equal(decodeURIComponent(l.split('q=')[1]), 'a & b ? é');
});

test('chaque page compta charge le bouton une fois', () => {
  for (const f of ['compta', 'lmnp', 'gestion', 'perso', 'societe', 'lmnp-pieces-recherche']) {
    const h = readFileSync(new URL(`../public/${f}.html`, import.meta.url), 'utf8');
    assert.equal((h.match(/src="\/question-claude\.js/g) || []).length, 1, f);
  }
});
