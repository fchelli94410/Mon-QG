// 07/12 soir (point 1) : quand les modèles Gemini fixes refusent, les autres modèles gratuits sont LUS chez Google, jamais devinés
import test from 'node:test';
import assert from 'node:assert/strict';
import { gemini, oublierModeles } from '../api/_secours.js';

test('Gemini : modèles fixes saturés → modèle lu dans la liste de Google ; Gemma sans mode JSON', async () => {
  process.env.GEMINI_API_KEY = 'cle-test'; delete process.env.GEMINI_TRI_MODEL; oublierModeles();
  const appels = [];
  const fe = async (url, o = {}) => {
    appels.push(url);
    if (url.includes('/models?')) return { ok: true, json: async () => ({ models: [
      { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-x-flash-tts', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/text-embedding-9', supportedGenerationMethods: ['embedContent'] },
      { name: 'models/gemini-9-flash-latest', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemma-9-it', supportedGenerationMethods: ['generateContent'] }
    ] }) };
    if (url.includes('gemma-9-it')) {
      assert.equal(JSON.parse(o.body).generationConfig.responseMimeType, undefined);
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Voici : {"type_doc":"releve","confiance":0.9}' }] } }] }) };
    }
    return { ok: false, status: 429 };
  };
  const diag = [];
  const g = await gemini('x', 100, diag, fe);
  assert.deepEqual(g, { out: { type_doc: 'releve', confiance: 0.9 }, model: 'gemma-9-it' });
  assert.ok(!appels.some((u) => u.includes('tts') || u.includes('embedding') || u.includes('latest')), 'modèles sans texte et alias jamais appelés');
  assert.equal(appels.filter((u) => u.includes('gemini-3.8-flash')).length, 1, 'un modèle fixe n’est pas réessayé');
  delete process.env.GEMINI_API_KEY; oublierModeles();
});

test('Gemini : liste illisible → null, rien d’inventé', async () => {
  process.env.GEMINI_API_KEY = 'cle-test'; oublierModeles();
  const g = await gemini('x', 100, [], async () => ({ ok: false, status: 429 }));
  assert.equal(g, null);
  delete process.env.GEMINI_API_KEY; oublierModeles();
});

test('fiches : une réponse IA en tableau de plusieurs objets n’est jamais prise pour une fiche ; un seul objet est déballé', async () => {
  const { iaPieces } = await import('../api/_pieces.js');
  const ko = iaPieces({ gemini: async () => ({ out: [{ type_doc: 'a' }, { type_doc: 'b' }], model: 'gemma-9-it' }), claude: async () => null });
  assert.match((await ko('x')).raison, /gemma-9-it réponse non objet/);
  const ok = iaPieces({ gemini: async () => ({ out: [{ type_doc: 'a' }], model: 'gemma-9-it' }), claude: async () => null });
  assert.deepEqual((await ok('x')).out, { type_doc: 'a' });
});
