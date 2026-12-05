// Texte des scans du portable dans la mémoire (04/12/2026) : lot déposé par pc/scans-vers-qg.py → lignes de la mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { elementsDuLot, ligneScan, importerScans, TEXTE_MAX } from '../api/_scans.js';
import { fichierTechnique } from '../api/_souvenirs.js';

test('lot : chemin coupé en dossier + nom, texte nettoyé, éléments vides ou hors OneDrive ignorés', () => {
  const l = elementsDuLot({ version: 1, elements: [
    { chemin: '01 - Immobilier\\11.LMNP\\bail.pdf', texte: 'Bail meublé   entre\n\n\nM. Chelli et le locataire' },
    { chemin: 'C:/Users/fchelli/Desktop/x.pdf', texte: 'texte assez long pour passer le filtre' },
    { chemin: '../secret.pdf', texte: 'texte assez long pour passer le filtre' },
    { chemin: 'a.pdf', texte: '  court ' },
    { texte: 'pas de chemin du tout mais du texte' },
    { chemin: 'racine.pdf', texte: 'un document posé à la racine de OneDrive' }
  ] });
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { dossier: '01 - Immobilier/11.LMNP', nom: 'bail.pdf', texte: 'Bail meublé entre\nM. Chelli et le locataire' });
  assert.equal(l[1].dossier, '');
  assert.deepEqual(elementsDuLot(null), []);
});

test('ligne écrite : chemin en tête, texte coupé, meta gardée + date de lecture, source « document » (colonne NOT NULL), rien d’autre écrasé', () => {
  const el = { dossier: 'd', nom: 'n.pdf', texte: 'x'.repeat(TEXTE_MAX + 50) };
  const l = ligneScan({ id: 'fichier:1', meta: { dossier: 'd', taille_ko: 3 } }, el, '2026-12-04');
  assert.deepEqual(Object.keys(l).sort(), ['id', 'meta', 'source', 'texte']);
  assert.equal(l.source, 'document'); // audit 04/12 (H2) : sans source, la base refusait toutes les lignes
  assert.ok(l.texte.startsWith('d/n.pdf\nxxx'));
  assert.equal(l.texte.length, TEXTE_MAX);
  assert.deepEqual(l.meta, { dossier: 'd', taille_ko: 3, ocr: '2026-12-04', ocr_texte: 'x'.repeat(TEXTE_MAX - 1) + '…' }); // audit 2 (M1) : texte gardé pour la resynchro
});

test('les lots eux-mêmes ne sont pas mis en mémoire comme documents', () => {
  assert.equal(fichierTechnique({ name: 'lot-1.json', parentReference: { path: '/drive/root:/00 - Claude/Index documents/vers-qg' } }), true);
  assert.equal(fichierTechnique({ name: 'bail.pdf', parentReference: { path: '/drive/root:/01 - Immobilier' } }), false);
});

test('import : texte recopié dans la ligne du fichier trouvé, lot renommé « fait - », fichier inconnu compté', async () => {
  const appels = [];
  const vraiFetch = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    appels.push([String(url), o.method || 'GET', o.body || null]);
    if (String(url).includes(':/children')) return new Response(JSON.stringify({ value: [{ id: 'L1', name: 'lot-20261205-020000-001.json', file: {} }, { id: 'L0', name: 'fait - lot-ancien.json', file: {} }] }));
    if (String(url).endsWith('/items/L1/content')) return new Response(JSON.stringify({ version: 1, elements: [{ chemin: 'A/b.pdf', texte: 'Contrat n° 5037839052 signé' }, { chemin: 'A/inconnu.pdf', texte: 'texte suffisamment long ici' }] }));
    if (o.method === 'PATCH' || o.method === 'PUT') return new Response('{}');
    return new Response('', { status: 500 });
  });
  const lus = [], ecrits = [];
  try {
    const st = await importerScans({ at: 'T', fin: Date.now() + 30000, jour: '2026-12-05',
      lire: async (q) => { lus.push(q); return decodeURIComponent(q).includes('titre=in.("b.pdf"') ? [{ id: 'fichier:B', meta: { dossier: 'A' } }] : []; },
      ecrire: async (l) => { ecrits.push(...l); return l.length; } });
    assert.deepEqual(st, { lots: 1, textes: 1, sans_fichier: 1, en_attente: 1 }); // audit 2 (G2) : fichier inconnu mis de côté dans un lot « reste »
  } finally { globalThis.fetch = vraiFetch; }
  assert.match(decodeURIComponent(lus[0]), /meta->>dossier=in\.\("A"\)&/);
  assert.match(lus[0], /id=gte\.fichier:/);
  assert.equal(ecrits[0].id, 'fichier:B');
  assert.match(ecrits[0].texte, /5037839052/);
  const patch = appels.find((a) => a[1] === 'PATCH');
  assert.ok(patch && patch[0].endsWith('/items/L1'));
  assert.deepEqual(JSON.parse(patch[2]), { name: 'fait - lot-20261205-020000-001.json' });
  assert.ok(!appels.some((a) => a[0].includes('/items/L0')), 'un lot déjà lu n’est pas relu');
  assert.ok(!appels.some((a) => a[1] === 'DELETE'), 'rien n’est supprimé');
  const reste = appels.find((a) => a[1] === 'PUT');
  assert.ok(reste && decodeURIComponent(reste[0]).includes('vers-qg/lot-20261205-020000-001-reste.json'));
  assert.deepEqual(JSON.parse(reste[2]).elements.map((e) => e.chemin), ['A/inconnu.pdf']);
});

test('import : pas encore de dossier de lots = rien à faire, sans erreur', async () => {
  const vraiFetch = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => new Response('', { status: 404 }));
  try { assert.deepEqual(await importerScans({ at: 'T', fin: Date.now() + 9000, lire: async () => [], ecrire: async () => 0 }), { lots: 0 }); }
  finally { globalThis.fetch = vraiFetch; }
});
