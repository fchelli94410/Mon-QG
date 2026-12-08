// Plan de tests agenda § 4 — consigne du connecteur Claude (api/mcp.js, réponse à « initialize »).
// CLA1 (G55) : 3 lignes au plus ET le lien du mail ou du document dont Claude parle (jamais Outlook web).
// RET4 (G52) : plus de consigne « un document rédigé est aussi rangé en brouillon Outlook » ; la fiche du dossier le garde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const texte = fs.readFileSync(new URL('../api/mcp.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ligne = texte.split('\n').find((l) => /^\s*instructions:\s*`/.test(l));
const consigne = String(ligne || '');

test('CLA1 : la consigne du connecteur demande 3 lignes au plus et le lien du mail ou du document', () => {
  assert.ok(consigne, 'consigne « instructions » trouvée dans api/mcp.js');
  assert.match(consigne, /3 lignes au plus/);
  assert.match(consigne, /avec le lien du mail ou du document dont tu parles/);
  assert.match(consigne, /jamais un lien Outlook web/);
  assert.match(consigne, /lien_pc/);
  assert.match(consigne, /op=ouvrirmail/);
});

test('CLA1 : memoire et ma_journee donnent le lien qui ouvre l’appli (op=ouvrirmail), jamais Outlook web', async () => {
  const notes = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(notes, /lien = Outlook web/);
  assert.match(notes, /donne lien_pc \(il ouvre le mail dans l'appli/);
  const { courteTache } = await import('../api/_coeur/claude.js');
  const id = 'AAMkAGI2TG93AAA' + 'x'.repeat(20);
  const web = courteTache({ id: 't1', titre: 'Répondre au plombier', mail_lien: 'https://outlook.office365.com/owa/?ItemID=' + id + '&exvsurl=1' });
  assert.match(web.mail, /\/api\/home\?op=ouvrirmail&id=AAMkAGI2TG93AAA/, 'tâche liée à un mail : lien qui ouvre l’appli');
  assert.doesNotMatch(web.mail, /outlook\.office/);
  const parId = courteTache({ id: 't2', titre: 'Lire le devis', source_id: 'outlook:' + id });
  assert.match(parId.mail, /op=ouvrirmail/, 'tâche venue de Notion avec seulement l’id du mail');
  assert.equal(courteTache({ id: 't3', titre: 'Sans mail' }).mail, undefined);
});

test('RET4 : plus de consigne « document rédigé rangé en brouillon Outlook » ; la fiche du dossier garde le document', () => {
  assert.doesNotMatch(consigne, /brouillon Outlook/i);
  assert.doesNotMatch(consigne, /jamais le perdre/i);
  assert.doesNotMatch(consigne, /brouillon_mail/);
  assert.match(consigne, /maj_dossier \(l'info dans la fiche du dossier, le texte du document dans references\)/, 'le document reste dans la fiche');
});
