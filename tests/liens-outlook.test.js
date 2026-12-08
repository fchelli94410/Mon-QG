// MAI1 (plan de tests) : un mail s'ouvre dans l'appli Outlook, jamais dans Outlook web. iPhone : ms-outlook://…restID=…
// avec le repli ms-outlook:// et les mots à chercher ; PC Windows : outlook:EntryID. Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pageOuvrir, ouvrirMail, lienIphone, REPLI_IPHONE, REPLI_BUREAU } from '../api/_outlookpc.js';
import { lienOuvrirMail } from '../public/jour.js';

const ID = 'AAMkAGI2TG93AAA-BBB_CCC=';
const OWA = 'https://outlook.office365.com/owa/?ItemID=AAMkAGI2TG93AAA%2FBBB%2BCCC%3D&exvsurl=1&viewmodel=ReadMessageItem';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15';
const WEB = /https?:\/\/[^"'\s]*outlook\.(office|office365|live)\.com/i;
const q = (o) => new URLSearchParams(o);
// faux Graph : l'objet du mail ; recherche par numéro de message
const graphe = (appels = []) => async (url) => { appels.push(url); return { ok: true, json: async () => (/\$filter=/.test(url) ? { value: [{ id: ID, subject: 'Votre devis inventé' }] } : { id: ID, subject: 'Votre devis inventé' }) }; };

test('MAI1 : iPhone → appli Outlook sur le mail (restID), repli « Ouvrir Outlook » et mots à chercher ; 0 lien web', async () => {
  const appels = [];
  const r = await ouvrirMail(q({ id: ID }), { ua: IPHONE, at: 'AT', appel: graphe(appels) });
  assert.ok(r.page.includes('href="' + lienIphone(ID) + '"'), 'bouton vers le mail dans l’appli');
  assert.match(r.page, /href="ms-outlook:\/\/">Ouvrir Outlook</);
  assert.match(r.page, /cherche dans Outlook : « Votre devis inventé »/);
  assert.ok(!WEB.test(r.page), 'aucun lien Outlook web');
  assert.ok(!/Prefer|ImmutableId/.test(JSON.stringify(appels)));
  assert.equal(REPLI_IPHONE, 'ms-outlook://');
});

test('MAI1 : numéro de message (<…@…>) → recherche dans Outlook puis même page ; entrée fausse refusée', async () => {
  const appels = [];
  const r = await ouvrirMail(q({ msgid: '<abc123@exemple.test>' }), { ua: IPHONE, at: 'AT', appel: graphe(appels) });
  assert.match(appels[0], /internetMessageId eq '%3Cabc123%40exemple\.test%3E'/);
  assert.match(r.page, /restID=AAMkAGI2TG93AAA-BBB_CCC%3D/);
  assert.deepEqual(await ouvrirMail(q({ id: 'court' })), { statut: 400 });
  assert.deepEqual(await ouvrirMail(q({ msgid: 'pas un numéro' })), { statut: 400 });
  // sans Outlook connecté : seulement l'appli et les mots, jamais le web
  const s = await ouvrirMail(q({ msgid: '<abc123@exemple.test>' }), { ua: IPHONE, at: null });
  assert.ok(!WEB.test(s.page) && /ms-outlook:\/\//.test(s.page));
});

test('MAI1 : PC Windows → Outlook du bureau (outlook:EntryID) ; sans EntryID, page sans lien web', async () => {
  const REST = 'AAMkADFhMjFmNTkyLTc0OGQtNGJjNi1hNDYzLTc1OTFiOTdmMzQ4OABGAAAAAAAHK835-36qQ7UPuWWkz343BwCJKPLUCwo5Q6o7n5MkAfgjAAAAAAEMAACJKPLUCwo5Q6o7n5MkAfgjAAUJKAFnAAA=';
  const r = await ouvrirMail(q({ id: REST }), { ua: PC, at: null });
  assert.match(r.page, /href="outlook:00000000072BCDF9/);
  assert.ok(!WEB.test(r.page));
  const p = pageOuvrir(null, 'Objet inventé');
  assert.match(p, /<a class="b" href="outlook:inbox">Ouvrir Outlook</, 'toujours un gros bouton, même sans lien précis');
  assert.ok(!/ms-outlook/.test(p), 'jamais ms-outlook:// sur un ordinateur');
  assert.match(p, /cherche dans Outlook : « Objet inventé »/);
  assert.match(p, /var o="";/); assert.ok(p.includes('if(o)setTimeout'),'lancement seulement s’il y a un lien');
});

test('MAI1 écran : lienOuvrirMail ne renvoie jamais Outlook web', () => {
  assert.equal(lienOuvrirMail(OWA, IPHONE), 'ms-outlook://emails/message/open?restID=' + encodeURIComponent(ID));
  assert.equal(lienOuvrirMail('https://exemple.test/sans-id', IPHONE), 'ms-outlook://');
  assert.equal(lienOuvrirMail(OWA, PC), '/api/home?op=ouvrirmail&id=' + encodeURIComponent(ID));
  assert.equal(lienOuvrirMail('https://exemple.test/sans-id', PC), null, 'PC sans id : message « cherche-le dans Outlook »');
  const m = 'https://mon-qg.vercel.app/api/home?op=ouvrirmail&msgid=%3Ca%40b%3E';
  assert.equal(lienOuvrirMail(m, IPHONE), m);
  for (const ua of [IPHONE, PC]) for (const l of [OWA, 'x', '', m]) assert.ok(!WEB.test(String(lienOuvrirMail(l, ua) || '')));
  // plus aucun « Ouvrir sur le web » ni lien vers Outlook web dans le code des pages
  const code = fs.readFileSync(new URL('../api/_outlookpc.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../public/jour.js', import.meta.url), 'utf8');
  assert.ok(!/Ouvrir sur le web/.test(code));
});

test('MAI1 (relecture) : un Mac reçoit la page de l’ordinateur (outlook:), jamais ms-outlook:// ; PC sans EntryID : bouton « Ouvrir Outlook »', async () => {
  const REST = 'AAMkADFhMjFmNTkyLTc0OGQtNGJjNi1hNDYzLTc1OTFiOTdmMzQ4OABGAAAAAAAHK835-36qQ7UPuWWkz343BwCJKPLUCwo5Q6o7n5MkAfgjAAAAAAEMAACJKPLUCwo5Q6o7n5MkAfgjAAUJKAFnAAA=';
  const mac = await ouvrirMail(q({ id: REST }), { ua: MAC, at: null });
  assert.match(mac.page, /href="outlook:00000000072BCDF9/);
  assert.ok(!/ms-outlook/.test(mac.page));
  const sans = await ouvrirMail(q({ msgid: '<abc123@exemple.test>' }), { ua: PC, at: null });
  assert.ok(sans.page.includes('href="' + REPLI_BUREAU + '"'), 'gros bouton Outlook du bureau');
  assert.ok(!/ms-outlook|outlook.office/.test(sans.page));
  const iphone = await ouvrirMail(q({ msgid: '<abc123@exemple.test>' }), { ua: IPHONE, at: null });
  assert.ok(iphone.page.includes('href="ms-outlook://"'), 'iPhone : repli ms-outlook://');
});
