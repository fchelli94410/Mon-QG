// Texte des scans du portable dans la mémoire (04/12/2026) : lot déposé par pc/scans-vers-qg.py → lignes de la mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { elementsDuLot, ligneScan, importerScans, TEXTE_MAX } from '../api/_scans.js';
import { fichierTechnique } from '../api/_souvenirs.js';
import { readFileSync } from 'node:fs';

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

// C116 (13/12/2026) : un lot de scans trop gros pour un appel était relu EN ENTIER à l'appel suivant, jamais fini : « suite »
// restait vrai et memoire.yml rappelait la mémoire 25 fois (17,5 min à chaque passage, 8 passages par jour). Simulation : un lot
// de 25 textes (dont 5 de fichiers inconnus), 4 textes lus par appel, 3 appels au plus par passage (memoire.yml) : il finit en
// 3 passages, chaque texte n'est cherché qu'une fois (aucun recommencement), et chaque passage reprend où le précédent s'est arrêté.
test('C116 : un lot plus long qu’un passage finit en 3 passages, sans jamais repartir du début ni rien oublier', async () => {
  const N = 25;
  let contenu = { version: 1, elements: Array.from({ length: N }, (_, i) => ({ chemin: `Dossier/doc-${i}.pdf`, texte: `Texte inventé numéro ${i} assez long pour compter` })) };
  let nom = 'lot-1.json', reste = null;
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  let t = 0;
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes(':/children')) return new Response(JSON.stringify({ value: [{ id: 'L1', name: nom, file: {} }] }));
    if (u.endsWith('/items/L1/content') && !o.method) return new Response(JSON.stringify(contenu));
    if (u.endsWith('/items/L1/content') && o.method === 'PUT') { contenu = JSON.parse(o.body); return new Response('{}'); }
    if (u.includes('lot-1-reste.json') && o.method === 'PUT') { reste = JSON.parse(o.body); return new Response('{}'); }
    if (u.endsWith('/items/L1') && o.method === 'PATCH') { nom = JSON.parse(o.body).name; return new Response('{}'); }
    return new Response('', { status: 500 });
  });
  const cherches = [], ecrits = [];
  const o = { at: 'T', fin: 5000, jour: '2026-12-13', ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; },
    lire: async (q) => { t += 1000; const n = Number(decodeURIComponent(q).match(/doc-(\d+)\.pdf/)[1]); cherches.push(n); return n % 5 === 4 ? [] : [{ id: 'fichier:' + n }]; } };
  const passages = [];
  try {
    Date.now = () => t;
    for (let p = 1; p <= 10 && !nom.startsWith('fait - '); p++) {
      const appels = [];
      for (let i = 0; i < 3; i++) { t = 0; const st = await importerScans(o); appels.push(st); if (!st.suite) break; }
      passages.push({ appels, restants: contenu.elements.length, fait: nom.startsWith('fait - ') });
    }
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
  assert.equal(passages.length, 3, 'fini au 3e passage');
  assert.deepEqual(passages.map((x) => x.appels.length), [3, 3, 1], '3 appels au plus par passage');
  assert.deepEqual(passages.map((x) => x.restants), [N - 12, N - 24, N - 24], 'chaque passage reprend où le précédent s’est arrêté');
  assert.ok(passages[2].fait && nom === 'fait - lot-1.json', 'lot marqué « fait » à la fin');
  assert.deepEqual(cherches, Array.from({ length: N }, (_, i) => i), 'chaque texte cherché une seule fois, dans l’ordre : aucun recommencement');
  assert.deepEqual(ecrits, Array.from({ length: N }, (_, i) => i).filter((i) => i % 5 !== 4).map((i) => 'fichier:' + i), 'chaque texte trouvé écrit une seule fois');
  assert.deepEqual(reste.elements.map((e) => e.chemin), ['Dossier/doc-4.pdf', 'Dossier/doc-9.pdf', 'Dossier/doc-14.pdf', 'Dossier/doc-19.pdf', 'Dossier/doc-24.pdf'], 'fichiers inconnus de tous les morceaux mis de côté, rien d’oublié');
  const dernier = passages[2].appels[0];
  assert.equal(dernier.lots, 1); assert.equal(dernier.sans_fichier, 5); assert.ok(!dernier.suite);
});

test('C116 : même si la 1re recherche dépasse le temps restant, un appel lit au moins un texte (le lot avance toujours)', async () => {
  let contenu = { version: 1, elements: [{ chemin: 'A/b.pdf', texte: 'Texte inventé numéro un assez long' }, { chemin: 'A/c.pdf', texte: 'Texte inventé numéro deux assez long' }] };
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    if (String(url).includes(':/children')) return new Response(JSON.stringify({ value: [{ id: 'L1', name: 'lot-1.json', file: {} }] }));
    if (String(url).endsWith('/items/L1/content') && !o.method) return new Response(JSON.stringify(contenu));
    if (String(url).endsWith('/items/L1/content') && o.method === 'PUT') { contenu = JSON.parse(o.body); return new Response('{}'); }
    return new Response('', { status: 500 });
  });
  try {
    let t = 6900; Date.now = () => t; // fin à 10 000 : 3,1 s restantes, et la base met 5 s à répondre
    const st = await importerScans({ at: 'T', fin: 10000, jour: '2026-12-13', lire: async () => { t += 5000; return [{ id: 'fichier:B' }]; }, ecrire: async (l) => l.length });
    assert.equal(st.morceaux, 1); assert.equal(st.textes, 1); assert.ok(st.suite);
    assert.deepEqual(contenu.elements.map((e) => e.chemin), ['A/c.pdf']);
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
});

test('C116 : memoire.yml garde ses 8 passages par jour, mais chacun court (3 rappels, 8 min au plus) ; OneDrive au plus 1/3 du temps', () => {
  const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const y = lire('.github/workflows/memoire.yml');
  assert.ok(y.includes("- cron: '7 0-21/3 * * *'"), '8 passages par jour, inchangés');
  assert.equal(Number(y.match(/for i in \$\(seq 1 (\d+)\); do/)[1]), 3);
  const synchro = y.slice(y.indexOf('  synchro:'), y.indexOf('  ecran-t6:'));
  assert.equal(Number(synchro.match(/timeout-minutes: (\d+)/)[1]), 8);
  assert.match(lire('api/_souvenirs.js'), /p === 'onedrive' && parties\.includes\('mails'\) \? Math\.min\(fin, Date\.now\(\) \+ budgetMs \/ 3\)/, 'les mails gardent au moins 2/3 du temps');
});
