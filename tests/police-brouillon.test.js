// C79 (09/12/2026, IND1) : la police des brouillons Outlook est lue dans config/organisation.json › police, jamais écrite
// dans le code. Même HTML qu'avant avec un réglage « Nom 12 » ; aucune police imposée si rien n'est réglé.
// La police de l'exemple ci-dessous est une valeur de test (le dossier tests/ est hors IND1), pas lue dans les réglages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { policeBrouillon, htmlBrouillon, nomPolice, attrPolice, enHtml as enHtmlRelance, POLICE_BROUILLON } from '../api/_coeur/relanceBrouillon.js';
import { enHtml } from '../api/_direct.js';
import { createDraft } from '../api/_ms.js';

const ORGA = JSON.parse(readFileSync(new URL('../config/organisation.json', import.meta.url), 'utf8'));
const EXEMPLE = 'Century Gothic 12';
// Le code d'avant C79 (api/_direct.js enHtml et api/_ms.js createDraft), recopié tel quel pour comparer la sortie.
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const avant = (t) => `<div style="font-family:'Century Gothic',sans-serif;font-size:12pt">${esc(t).replace(/\n/g, '<br>')}</div><br>`;
const TEXTES = ['Bonjour,\n\nMerci pour votre retour.\nCordialement', 'a < b & c > d', '', 'Ligne seule'];

test('C79 : avec le réglage « Century Gothic 12 », même HTML qu’avant (direct et brouillon Outlook)', () => {
  const p = policeBrouillon(EXEMPLE);
  for (const t of TEXTES) {
    assert.equal(htmlBrouillon(t, p), avant(t));
    assert.equal(enHtml(t, p), avant(t), 'api/_direct.js enHtml');
  }
  assert.equal(nomPolice(p), EXEMPLE);
  // le réglage réel est bien celui qui est appliqué par défaut
  assert.deepEqual(POLICE_BROUILLON, policeBrouillon(ORGA.police));
  for (const t of TEXTES) assert.equal(enHtml(t), htmlBrouillon(t, policeBrouillon(ORGA.police)));
  if (ORGA.police === EXEMPLE) for (const t of TEXTES) assert.equal(enHtml(t), avant(t), 'réglage de l’utilisateur : rendu inchangé');
});

test('C79 : sans réglage, aucune police imposée (pas de police inventée)', () => {
  const vide = policeBrouillon('');
  assert.equal(attrPolice(vide), '');
  assert.equal(nomPolice(vide), '');
  assert.equal(htmlBrouillon('a\nb', vide), '<div>a<br>b</div><br>');
  assert.equal(enHtml('a', vide), '<div>a</div><br>');
  assert.doesNotMatch(enHtmlRelance('a', vide), /font-family/);
  assert.equal(enHtmlRelance('a', vide), '<div class="monqg-reponse">a</div><br>');
  assert.equal(attrPolice(policeBrouillon('x"><script> 12')), '', 'police douteuse : rien');
});

test('C79 : brouillon Outlook (createDraft) et outil brouillon_mail suivent le réglage', async () => {
  const vrai = globalThis.fetch;
  /** @type {any[]} */
  const appels = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ o = {}) => {
    appels.push({ url, o });
    return { ok: true, status: 200, json: async () => ({ id: 'b1', subject: 'S', webLink: 'https://exemple.invalid/b1', value: [] }) };
  });
  try {
    await createDraft('jeton-' + 'faux', { a: 'x@exemple.invalid', sujet: 'S', texte: 'Bonjour\nà tous' });
  } finally { globalThis.fetch = vrai; }
  const post = appels.find((x) => x.o.method === 'POST');
  assert.equal(JSON.parse(post.o.body).body.content, htmlBrouillon('Bonjour\nà tous'));
  if (ORGA.police === EXEMPLE) assert.equal(JSON.parse(post.o.body).body.content, avant('Bonjour\nà tous'));
  const outil = (await import('../api/_outils_notes.js')).OUTILS.find((o) => o.name === 'brouillon_mail');
  assert.ok(outil);
  if (nomPolice()) assert.match(outil.description, new RegExp(`toujours en ${nomPolice()}\\.`));
  else assert.match(outil.description, /dans la police d’Outlook\./);
});
