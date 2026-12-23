import test from 'node:test';
import assert from 'node:assert/strict';
import { urlContenu, texteDe } from '../api/_compta.js';

test('fichier avec dossier : téléchargé par son chemin complet (accents et espaces encodés)', () => {
  const u = urlContenu({ nom: 'LMNP plaquette 2025.PDF', dossier: '01 - Immobilier/11.LMNP/Comptabilité' });
  assert.ok(u.includes('/me/drive/root:/01%20-%20Immobilier/11.LMNP/Comptabilit%C3%A9/LMNP%20plaquette%202025.PDF:/content'));
});
test('fichier venu de l\'index sans dossier : téléchargé par son lien, jamais « à la racine » (cause du 404 du 03/12)', () => {
  const lien = 'https://exemple-my.sharepoint.com/personal/x/Documents/01/LMNP plaquette.PDF';
  const u = urlContenu({ nom: 'LMNP plaquette.PDF', dossier: '', lien });
  assert.ok(u.includes('/shares/u!' + Buffer.from(lien).toString('base64url') + '/driveItem/content'));
  assert.ok(!u.includes('/root:/'));
});
test('texteDe : un 404 reste une erreur claire (jamais « introuvable » silencieux)', async () => {
  const f0 = globalThis.fetch; globalThis.fetch = async () => ({ ok: false, status: 404 });
  try { await assert.rejects(() => texteDe('t', { nom: 'a.txt', dossier: 'd', modifie: 'x' + Math.random() }), /OneDrive a répondu 404/); } finally { globalThis.fetch = f0; }
});
test('texteDe : lit un fichier texte reçu par le lien', async () => {
  const f0 = globalThis.fetch; let vu = '';
  globalThis.fetch = async (u) => { vu = u; return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('Compte 408100 FACTURES NON PARVENUES 1 128,00') }; }; // inventé
  try { const t = await texteDe('t', { nom: 'gl.txt', dossier: '', lien: 'https://x/y/gl.txt', modifie: 'm' + Math.random() }); assert.match(t, /408100/); assert.match(vu, /\/shares\/u!/); } finally { globalThis.fetch = f0; }
});
