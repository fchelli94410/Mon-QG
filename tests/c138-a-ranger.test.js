// C138 (2) : un mail de « À ranger » reste tant que sa tâche, sa relance ou son échéance est ouverte (docs/DECISIONS-AGENDA.md C138)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { affaireOuverte } from '../api/_coeur/regles.js';

const m = { id: 'AAMk1', conversationId: 'conv-1' };
test('C138 : affaire ouverte = le mail reste dans « À ranger »', () => {
  assert.equal(affaireOuverte(m, { mailsTache: new Set(), relances: [] }), false, 'rien d’ouvert : il se range');
  assert.equal(affaireOuverte(m, { mailsTache: new Set(['AAMk1']), relances: [] }), true, 'tâche ouverte du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-1' }] }), true, 'relance de la même conversation');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', genre: 'echeance', source_id: 'echeance:outlook:AAMk1' }] }), true, 'échéance née du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'close', conversation_id: 'conv-1' }] }), false, 'relance close : le mail se range');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-2' }] }), false, 'autre conversation');
  assert.equal(affaireOuverte({ id: 'x', conversationId: null }, { relances: [{ statut: 'ouverte', conversation_id: null }] }), false, 'pas de conversation : pas de faux lien');
  assert.equal(affaireOuverte(m, { relances: null }), true, 'lecture ratée : rien n’est rangé à l’aveugle');
});
test('C138 : le tri de « À ranger » passe par affaireOuverte', () => {
  const s = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(s, /if \(m\.aRanger && \(resteDansBoite\([^)]*\) \|\| affaireOuverte\(m, \{ mailsTache: avecTache, relances: affaires \}\)\)\) continue;/);
  assert.match(s, /base\.lire\('qg_relances', \{ statut: 'ouverte' \}\)/);
  assert.ok(s.indexOf('if (m.aRanger && affaireOuverte(') > 0 && s.indexOf('if (m.aRanger && affaireOuverte(') < s.indexOf('if (!m.deArchive && estConnexion(m)'), 'vérifié avant la corbeille (pub, connexion)');
  assert.match(s, /startsWith\('mail:'\)\) avecTache\.add/, 'tâche « Répondre à » (mail:) comptée');
});
