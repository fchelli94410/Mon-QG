// 26/11 : un lien de mail ouvre le mail dans Outlook classique du PC (EntryID), jamais Outlook web (MAI1, 08/12).
import test from 'node:test';
import assert from 'node:assert/strict';
import { idDuLien, lienPC, entryIdHex, entryIdLocal, pageOuvrir } from '../api/_outlookpc.js';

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

// Vrais id (forme seulement, aucun contenu) : l'EntryID attendu est celui qu'Outlook du PC donne pour ce mail.
const REST = 'AAMkADFhMjFmNTkyLTc0OGQtNGJjNi1hNDYzLTc1OTFiOTdmMzQ4OABGAAAAAAAHK835-36qQ7UPuWWkz343BwCJKPLUCwo5Q6o7n5MkAfgjAAAAAAEMAACJKPLUCwo5Q6o7n5MkAfgjAAUJKAFnAAA=';
const ENTRY = '00000000072BCDF9FF7EAA43B50FB965A4CF7E3707008928F2D40B0A3943AA3B9F932401F82300000000010C00008928F2D40B0A3943AA3B9F932401F8230005092801670000';
const IMMUABLE = 'AAkALgAAAAAAHYQDEapmEc2byACqAC-EWg0AiSjy1AsKOUOqO5_TJAH4IwAFCShGiAAA';

test('EntryID lu dans l’id, sans appel à Microsoft', async () => {
  assert.equal(entryIdLocal(REST), ENTRY);
  assert.equal(entryIdLocal(IMMUABLE), null);
  assert.equal(await entryIdHex('AT', REST, async () => { throw new Error('pas d’appel'); }), ENTRY);
  assert.equal(await entryIdHex(null, REST), ENTRY);
});

test('id immuable (cartes) : le mail est relu sans l’en-tête ImmutableId, qui renvoie l’id classique', async () => {
  const appels = [];
  // Graph renvoie l'id immuable tel quel (vu le 26/11) ; la recherche par n° du message donne l'id classique
  const f = async (url, o) => { appels.push([url, o.headers]); return { ok: true, json: async () => (/\$filter=/.test(url) ? { value: [{ id: IMMUABLE }, { id: REST }] } : { id: IMMUABLE, internetMessageId: "<a'b@x>" }) }; };
  assert.equal(await entryIdHex('AT', IMMUABLE, f), ENTRY);
  assert.match(appels[0][0], /\/me\/messages\/.+\?\$select=id,internetMessageId$/);
  assert.match(appels[1][0], /internetMessageId eq '%3Ca''b%40x%3E'/);
  assert.equal(appels[0][1].Prefer, undefined);
  // si Graph renvoie directement l'id classique : pas de recherche
  const g = async () => ({ ok: true, json: async () => ({ id: REST }) });
  assert.equal(await entryIdHex('AT', IMMUABLE, g), ENTRY);
  assert.equal(await entryIdHex('AT', IMMUABLE, async () => ({ ok: false, status: 403, text: async () => 'non' })), null);
  assert.equal(await entryIdHex(null, IMMUABLE), null);
});

test('page : lance outlook:, gros bouton, jamais de lien web (MAI1)', () => {
  const p = pageOuvrir('00ABCD', 'Objet inventé');
  assert.match(p, /location\.href=o/);
  assert.match(p, /href="outlook:00ABCD"/);
  assert.ok(!/Ouvrir sur le web|outlook.office/.test(p));
  assert.match(p, /#F6F5F1/);
});
