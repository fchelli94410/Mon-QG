// 05/12 : lire_piece_jointe répondait « Outlook a répondu 400 (pièces jointes) » sur tous les mails depuis le 04/12.
// Cause : contentId demandé dans $select sur la liste des pièces jointes ; Graph le refuse (propriété de fileAttachment seulement).
// Le faux Graph ci-dessous refuse comme le vrai tout $select qui nomme une propriété inconnue du type attachment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listerPJ } from '../api/_pj.js';

const BASE = new Set(['id', 'name', 'size', 'contentType', 'isInline', 'lastModifiedDateTime']);
const json = (x, status = 200) => ({ ok: status < 400, status, json: async () => x });

test('liste des pièces jointes : seulement des champs connus de Graph, contentId lu à part pour les petites images', async () => {
  const appels = [];
  global.fetch = async (url) => {
    const u = decodeURIComponent(String(url)); appels.push(u);
    const sel = /\/attachments\?\$select=([^&]+)/.exec(u);
    if (sel) {
      if (sel[1].split(',').some((c) => !BASE.has(c))) return json({ error: { code: 'BadRequest' } }, 400);
      return json({ value: [
        { '@odata.type': '#microsoft.graph.fileAttachment', id: 'P', name: 'plaquette.pdf', size: 900000, contentType: 'application/pdf', isInline: false },
        { '@odata.type': '#microsoft.graph.fileAttachment', id: 'L', name: 'image001.png', size: 4000, contentType: 'image/png', isInline: true }
      ] });
    }
    if (/\/attachments\/L$/.test(u)) return json({ id: 'L', contentId: '<image001.png@01DC>' });
    return json({}, 404);
  };
  const l = await listerPJ('jeton', 'M1');
  assert.deepEqual(l.map((x) => x.nom), ['plaquette.pdf', 'image001.png']);
  assert.equal(l[0].cid, undefined);
  assert.equal(l[1].cid, 'image001.png@01DC');
  assert.ok(!appels.some((u) => /\/attachments\/P$/.test(u)), 'le gros PDF n’est pas téléchargé pour rien');
});
