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
  assert.match(consigne, /jamais Outlook web/);
});

test('RET4 : plus de consigne « document rédigé rangé en brouillon Outlook » ; la fiche du dossier garde le document', () => {
  assert.doesNotMatch(consigne, /brouillon Outlook/i);
  assert.doesNotMatch(consigne, /jamais le perdre/i);
  assert.doesNotMatch(consigne, /brouillon_mail/);
  assert.match(consigne, /maj_dossier \(l'info dans la fiche du dossier, le texte du document dans references\)/, 'le document reste dans la fiche');
});
