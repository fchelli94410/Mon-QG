// 04/12 : coupures à 60 s (Vercel) : la réponse part avant, propre et en français ; le contrôle borne chaque étape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { avantCoupure } from '../api/_lib.js';
import { borne } from '../api/_garde.js';

const faux = () => { const r = { statusCode: 0, headers: {}, corps: '', writableEnded: false, headersSent: false };
  r.setHeader = (k, v) => { r.headers[k] = v; }; r.end = (c) => { r.corps = c; r.writableEnded = true; }; return r; };

test('opération trop lente : 503 en français avant la coupure, la suite n’écrit plus rien', async () => {
  const res = faux();
  await avantCoupure(async (req, r) => { await new Promise((ok) => setTimeout(ok, 60)); r.end('trop tard'); }, { ms: 20 })({ url: '/api/home?op=lent' }, res);
  assert.equal(res.statusCode, 503);
  assert.match(JSON.parse(res.corps).message, /trop de temps/);
});

test('opération rapide : réponse normale, pas de 503', async () => {
  const res = faux();
  await avantCoupure(async (req, r) => { r.statusCode = 200; r.end('ok'); }, { ms: 50 })({ url: '/' }, res);
  await new Promise((ok) => setTimeout(ok, 80));
  assert.equal(res.statusCode, 200); assert.equal(res.corps, 'ok');
});

test('contrôle : une étape trop lente est coupée à temps et comptée comme ratée', async () => {
  await assert.rejects(borne(new Promise((ok) => setTimeout(ok, 100)), 20), /trop lent/);
  assert.equal(await borne(Promise.resolve(3), 50), 3);
});

test('C149 : un outil du connecteur trop long rend une réponse lisible ; un outil rapide ou en erreur ne change pas', async () => {
  const { appeler, TROP_LONG } = await import('../api/mcp.js');
  const outil = (run) => ({ name: 'essai', run });
  const lent = await appeler(1, outil(() => new Promise((ok) => setTimeout(() => ok({ a: 1 }), 80))), {}, 20);
  assert.equal(lent.result.isError, true);
  assert.equal(lent.result.content[0].text, TROP_LONG);
  assert.match(TROP_LONG, /vérifie d’abord si c’est fait/);
  const vite = await appeler(2, outil(async () => ({ a: 1 })), {}, 1000);
  assert.equal(vite.result.structuredContent.a, 1);
  const casse = await appeler(3, outil(async () => { throw new Error('non'); }), {}, 1000);
  assert.match(casse.result.content[0].text, /Erreur : non/);
});
