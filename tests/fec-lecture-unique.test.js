// Fusion du 06/12/2026 (L7, L14 avec DC4) : les FEC du LMNP sont lus UNE fois, avant la liasse ; l'écart N/N-1 se calcule après,
// sans relire ; chaque alerte de lecture va une seule fois dans sourcesNonLues. Année close : grand livre gardé, pas recherché deux fois.
import test from 'node:test';
import { donneeBrute, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireFECsLMNP, ecartN1Apres, GL_CLOS } from '../api/_lmnp_sources.js';

async function avec(fetch, f) {
  const f0 = globalThis.fetch, w = console.warn; console.warn = () => {};
  globalThis.fetch = fetch;
  try { return await f(); } finally { globalThis.fetch = f0; console.warn = w; }
}
const item = (name) => ({ name, file: {}, parentReference: { path: '/drive/root:/LMNP' }, webUrl: 'https://x/' + name, lastModifiedDateTime: '2026-06-01T00:00:00Z' });
const FEC25 = donneeBrute('lmnp-fec-2025.txt');
const GL25 = 'Compte 606100 EAU ELECTRICITE\nTotal compte 606100 2 977,32 0,00';

// Faux OneDrive : FEC 2025 et grand livre 2025 présents ; compte les recherches du grand livre
function faux(compteur) {
  return async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/search(')) {
      if (/livre 2025/.test(u)) { compteur.gl++; return Response.json({ value: [item('Grand livre 2025 LMNP.txt')] }); }
      if (/FEC 2025/.test(u)) return Response.json({ value: [item('FEC 2025 LMNP.txt')] });
      return Response.json({ value: [] });
    }
    if (u.includes('FEC 2025 LMNP.txt')) return new Response(FEC25);
    if (u.includes('Grand livre 2025 LMNP.txt')) return new Response(GL25);
    return new Response('', { status: 404 });
  };
}

testD('une seule lecture : FEC N et grand livre N lus ; alertes de lecture une seule fois dans sourcesNonLues', () => {
  const c = { gl: 0 };
  return avec(faux(c), async () => {
    GL_CLOS.clear();
    const sources = [];
    const r = await lireFECsLMNP('t', 2025, sources);
    assert.ok(r.fecAn); assert.equal(r.fecPrec, null);
    assert.equal(r.grandLivre.nom, 'Grand livre 2025 LMNP.txt');
    assert.deepEqual(sources, []);
    assert.ok(c.gl >= 1);
  });
});

test('panne OneDrive : chaque alerte une seule fois ; ecartN1Apres ne relit rien et n’ajoute aucune alerte', () => avec(async (url) => {
  if (decodeURIComponent(String(url)).includes('/search(')) return new Response('', { status: 503 });
  return new Response('', { status: 404 });
}, async () => {
  const sources = [];
  const r = await lireFECsLMNP('t', 2025, sources);
  assert.equal(sources.length, 2);
  assert.equal(new Set(sources).size, sources.length, 'pas d’alerte en double');
  let appels = 0;
  const f0 = globalThis.fetch; globalThis.fetch = async () => { appels++; return new Response('', { status: 500 }); };
  try {
    const liasse = { b: {}, points: [], controles: [] };
    ecartN1Apres(liasse, r, 2025);
    assert.equal(appels, 0, 'aucune lecture après la liasse');
    assert.equal(sources.length, 2, 'aucune alerte ajoutée après la liasse');
  } finally { globalThis.fetch = f0; }
}));

test('chiffresLMNP : une seule lecture des FEC, avant la liasse ; écart N-1 après ; aucune alerte FEC poussée à part', () => {
  const src = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  const corps = src.slice(src.indexOf('export async function chiffresLMNP'));
  assert.equal((corps.match(/lireFECs\w*\(/g) || []).length, 1);
  const lecture = corps.indexOf('lireFECsLMNP('), liasse = corps.indexOf('liasseLMNP(ch'), n1 = corps.indexOf('ecartN1Apres(');
  assert.ok(lecture > 0 && lecture < liasse && liasse < n1);
  assert.doesNotMatch(corps, /fecAlertes|push\(\.\.\.r?\.?alertes\)/);
  for (const v of ['fecPrec', 'fecAn', 'notesFEC']) assert.equal((corps.match(new RegExp(`\\{[^{}]*\\b${v}\\b[^{}]*\\}\\s*=[^=>]`, 'g')) || []).length, 1, `${v} déclaré une fois`);
});

testD('année close : grand livre gardé en cache, pas recherché une 2e fois ; année en cours : recherché à chaque fois', () => {
  const c = { gl: 0 };
  return avec(faux(c), async () => {
    GL_CLOS.clear();
    await lireFECsLMNP('t', 2025, [], { close: true });
    const apres1 = c.gl;
    assert.ok(apres1 >= 1);
    const r = await lireFECsLMNP('t', 2025, [], { close: true });
    assert.equal(c.gl, apres1, 'pas de nouvelle recherche du grand livre');
    assert.equal(r.grandLivre.texte, GL25);
    await lireFECsLMNP('t', 2025, []);
    assert.ok(c.gl > apres1, 'année non close : relu');
    GL_CLOS.clear();
  });
});
