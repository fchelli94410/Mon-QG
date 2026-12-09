// C79 (09/12/2026, IND1) : la police des brouillons Outlook est lue dans config/organisation.json › police, jamais écrite
// dans le code. Même HTML qu'avant avec un réglage « Nom 12 » ; aucune police imposée si rien n'est réglé.
// La police de l'exemple ci-dessous est une valeur de test (le dossier tests/ est hors IND1), pas lue dans les réglages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { policeBrouillon, htmlBrouillon, nomPolice, attrPolice, enHtml as enHtmlRelance, POLICE_BROUILLON } from '../api/_coeur/relanceBrouillon.js';
import { enHtml } from '../api/_direct.js';
import { createDraft } from '../api/_ms.js';
import { descBrouillon } from '../api/_outils_notes.js';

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
  assert.equal(outil.description, descBrouillon());
  if (nomPolice()) assert.match(outil.description, new RegExp(`toujours en ${nomPolice()}\\.`));
});

test('C79 relecture (F7) : description de brouillon_mail cohérente, avec ou sans police réglée', () => {
  assert.match(descBrouillon(EXEMPLE), /, toujours en Century Gothic 12\. Jamais envoyé/);
  assert.match(descBrouillon(EXEMPLE), /Microsoft 365 \(qui ne garde pas la police\)\./);
  const sans = descBrouillon('');
  assert.doesNotMatch(sans, /police/i, 'aucune phrase sur la police quand rien n’est réglé');
  assert.match(sans, /dans l'Outlook de .+\. Jamais envoyé/);
  assert.match(sans, /connecteur Microsoft 365\. Réponse/);
});

test('C79 relecture (F9) : createDraft en réponse à un mail (repondreA) garde le même bloc en tête du corps', async () => {
  const vrai = globalThis.fetch;
  /** @type {any[]} */
  const appels = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ o = {}) => {
    appels.push({ url, o });
    if (/createReply$/.test(url)) return { ok: true, status: 201, json: async () => ({ id: 'r1', body: { content: '<html><head></head><body><div>Historique</div></body></html>' } }) };
    return { ok: true, status: 200, json: async () => ({ id: 'r1', subject: 'RE: S', webLink: 'https://exemple.invalid/r1' }) };
  });
  let r;
  try { r = await createDraft('jeton-' + 'faux', { repondreA: 'm1', texte: 'Merci\nà bientôt' }); } finally { globalThis.fetch = vrai; }
  assert.equal(r.brouillonId, 'r1');
  assert.ok(appels.some((x) => /\/messages\/m1\/createReply$/.test(x.url) && x.o.method === 'POST'));
  const patch = appels.find((x) => x.o.method === 'PATCH');
  const attendu = `<html><head></head><body>${htmlBrouillon('Merci\nà bientôt')}<div>Historique</div></body></html>`;
  assert.equal(JSON.parse(patch.o.body).body.content, attendu);
  if (ORGA.police === EXEMPLE) {
    assert.equal(JSON.parse(patch.o.body).body.content, `<html><head></head><body>${avant('Merci\nà bientôt')}<div>Historique</div></body></html>`, 'rendu de l’utilisateur inchangé');
  }
});

test('C79 relecture (M2, F3, F4) : réglage mal écrit = jamais d’erreur muette ; le réglage « Nom 12 » ne change pas', () => {
  /** @type {string[]} */
  let avis = [];
  const note = (/** @type {string} */ m) => { avis.push(m); };
  const pol = (/** @type {string} */ x) => { avis = []; return policeBrouillon(x, note); };
  // réglage de l'exemple : exactement le même style qu'avant, sans avertissement
  assert.equal(pol(EXEMPLE).style, "font-family:'Century Gothic',sans-serif;font-size:12pt"); assert.deepEqual(avis, []);
  for (const t of TEXTES) assert.equal(htmlBrouillon(t, pol(EXEMPLE)), avant(t));
  // 12pt et 12 pt
  for (const x of ['Century Gothic 12pt', 'Century Gothic 12 pt', 'Century Gothic 12PT', '  Century Gothic 12  ']) {
    assert.deepEqual(pol(x), policeBrouillon(EXEMPLE, note), x); assert.deepEqual(avis, [], x);
    assert.equal(htmlBrouillon('a', pol(x)), avant('a'), x);
  }
  assert.equal(pol('Ma-Police 11,5').style, "font-family:'Ma-Police',sans-serif;font-size:11.5pt");
  // sans taille : la famille seule, sans font-size, sans avertissement
  assert.deepEqual(pol('Century Gothic'), { famille: 'Century Gothic', taille: '', style: "font-family:'Century Gothic',sans-serif" }); assert.deepEqual(avis, []);
  assert.equal(nomPolice(pol('Century Gothic')), 'Century Gothic');
  assert.doesNotMatch(htmlBrouillon('a', pol('Century Gothic')), /font-size/);
  // apostrophe, &#, guillemets, balises, points-virgules : aucune police et un avertissement (sans la valeur)
  for (const x of ["Century Goth'ic 12", 'Century &#39; 12', 'Arial; color:red 12', 'x"><script> 12', 'Ma Police (test) 11']) {
    assert.deepEqual(pol(x), { famille: '', taille: '', style: '' }, x);
    assert.equal(avis.length, 1, x); assert.ok(!avis[0].includes(x.split(' ')[0]), 'la valeur n’est pas écrite dans l’avertissement');
  }
  // taille 0 et 999 : la famille seule et un avertissement
  for (const x of ['Century Gothic 0', 'Century Gothic 999', 'Century Gothic 5', 'Century Gothic 73']) {
    assert.deepEqual(pol(x), { famille: 'Century Gothic', taille: '', style: "font-family:'Century Gothic',sans-serif" }, x);
    assert.equal(avis.length, 1, x);
  }
  for (const x of ['Century Gothic 6', 'Century Gothic 72']) { assert.ok(pol(x).taille, x); assert.deepEqual(avis, [], x); }
  // illisible : aucune police et un avertissement ; vide : rien, sans avertissement
  for (const x of ['12', '12pt', '---', '!!!']) { assert.equal(pol(x).style, '', x); assert.equal(avis.length, 1, x); }
  for (const x of ['', '   ', undefined]) { assert.equal(pol(/** @type {any} */ (x)).style, ''); assert.deepEqual(avis, []); }
});

test('C79 relecture : l’avertissement par défaut n’est écrit qu’une fois par processus', async () => {
  const { policeBrouillon: pb } = await import(`../api/_coeur/relanceBrouillon.js?une-fois=${Date.now()}`);
  const vrai = console.warn;
  /** @type {any[]} */
  const vus = [];
  console.warn = (/** @type {any[]} */ ...a) => { vus.push(a.join(' ')); };
  try { pb('12'); pb("Goth'ic 12"); pb('Arial 999'); } finally { console.warn = vrai; }
  assert.equal(vus.length, 1);
  assert.ok(!/Goth|Arial/.test(vus[0]));
});
