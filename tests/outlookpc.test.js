// 26/11 : un lien de mail ouvre le mail dans Outlook classique du PC (EntryID), le web reste en secours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { idDuLien, lienPC, entryIdHex, pageOuvrir } from '../api/_outlookpc.js';

const OWA = 'https://outlook.office365.com/owa/?ItemID=AAMkAGI2TG93AAA%2FBBB%2BCCC%3D&exvsurl=1&viewmodel=ReadMessageItem';

test('id du mail tiré du lien Outlook web (forme REST)', () => {
  assert.equal(idDuLien(OWA), 'AAMkAGI2TG93AAA-BBB_CCC=');
  assert.equal(idDuLien('AAMkAGI2TG93AAA-BBB_CCC='), 'AAMkAGI2TG93AAA-BBB_CCC=');
  assert.equal(idDuLien('https://www.notion.so/page'), '');
  assert.equal(idDuLien(''), '');
});

test('lien PC = page Mon QG qui ouvre Outlook', () => {
  assert.equal(lienPC(OWA), 'https://mon-qg.vercel.app/api/home?op=ouvrirmail&id=' + encodeURIComponent('AAMkAGI2TG93AAA-BBB_CCC='));
  assert.equal(lienPC(null), null);
});

test('EntryID en hexa via translateExchangeIds, puis secours', async () => {
  const appels = [];
  const ok = async (url, o) => { appels.push([url, o && o.body]); return { ok: true, json: async () => ({ value: [{ targetId: Buffer.from('0123456789abcdef0123456789').toString('base64').replace(/\+/g, '-').replace(/\//g, '_') }] }) }; };
  assert.equal(await entryIdHex('AT', 'ID1', ok), Buffer.from('0123456789abcdef0123456789').toString('hex').toUpperCase());
  assert.match(appels[0][0], /translateExchangeIds$/);
  assert.equal(JSON.parse(appels[0][1]).targetIdType, 'entryId');
  // translate refusé : propriété MAPI PR_ENTRYID
  const secours = async (url) => (/translate/.test(url) ? { ok: false } : { ok: true, json: async () => ({ singleValueExtendedProperties: [{ value: Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').toString('base64') }] }) });
  assert.equal(await entryIdHex('AT', 'ID1', secours), Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').toString('hex').toUpperCase());
  assert.equal(await entryIdHex('AT', 'ID1', async () => ({ ok: false })), null);
});

test('page : lance outlook:, gros bouton et lien web', () => {
  const p = pageOuvrir('00ABCD', OWA);
  assert.match(p, /location\.href=o/);
  assert.match(p, /href="outlook:00ABCD"/);
  assert.match(p, /Ouvrir sur le web/);
  assert.match(p, /#F6F5F1/);
});
