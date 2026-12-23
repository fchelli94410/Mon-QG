// Texte des scans du portable dans la mémoire (04/12/2026) : lot déposé par pc/scans-vers-qg.py → lignes de la mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionMots, elementsDuLot, ligneScan, importerScans, TEXTE_MAX } from '../api/_scans.js';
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
      lire: async (q) => { lus.push(q); return decodeURIComponent(q).includes('titre=in.("b.pdf"') ? [{ id: 'fichier:B', titre: 'b.pdf', meta: { dossier: 'A' } }, { id: 'fichier:X', titre: 'b.pdf', meta: { dossier: 'Autre' } }] : []; },
      ecrire: async (l) => { ecrits.push(...l); return l.length; } });
    assert.deepEqual(st, { lots: 1, textes: 1, sans_fichier: 1, en_attente: 1 }); // audit 2 (G2) : fichier inconnu mis de côté dans un lot « reste »
  } finally { globalThis.fetch = vraiFetch; }
  assert.equal(lus.length, 1, 'C116 (M3) : une seule requête pour le lot');
  assert.match(decodeURIComponent(lus[0]), /titre=in\.\("b\.pdf","inconnu\.pdf"\)&/);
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
// restait vrai et memoire.yml rappelait la mémoire 25 fois (17,5 min à chaque passage, 8 passages par jour).
// Faux OneDrive commun : des lots par nom, contenu réécrit par PUT, renommés par PATCH, « reste » créés par PUT sur un chemin.
function fauxOneDrive(lots) {
  const d = { lots: new Map(Object.entries(lots).map(([nom, c], i) => ['L' + i, { nom, c }])) };
  d.fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes(':/children')) return new Response(JSON.stringify({ value: [...d.lots].map(([id, x]) => ({ id, name: x.nom, file: {} })) }));
    const m = u.match(/\/items\/(L\d+)(\/content)?$/);
    if (m && m[2] && !o.method) return new Response(JSON.stringify(d.lots.get(m[1]).c));
    if (m && m[2] && o.method === 'PUT') { d.lots.get(m[1]).c = JSON.parse(o.body); return new Response('{}'); }
    if (m && o.method === 'PATCH') { d.lots.get(m[1]).nom = JSON.parse(o.body).name; return new Response('{}'); }
    const r = u.match(/vers-qg\/(lot-[^/:]*-reste\.json):\/content$/);
    if (r && o.method === 'PUT') { d.lots.set('L' + d.lots.size, { nom: r[1], c: JSON.parse(o.body) }); return new Response('{}'); }
    return new Response('', { status: 500 });
  };
  return d;
}
// Faux Supabase : fichiers connus doc-N.pdf du dossier « Dossier » (sauf N % 5 = 4, inconnus) ; chaque requête coûte 1 s.
const nomsDe = (q) => [...decodeURIComponent(new URLSearchParams(q.split('?')[1]).get('titre')).matchAll(/doc-(\d+)\.pdf/g)].map((x) => Number(x[1]));
const connus = (q) => nomsDe(q).filter((n) => n % 5 !== 4).map((n) => ({ id: 'fichier:' + n, titre: `doc-${n}.pdf`, meta: { dossier: 'Dossier' } }));
const texte = (i) => ({ chemin: `Dossier/doc-${i}.pdf`, texte: `Texte inventé numéro ${i} assez long pour compter` });

test('C116 : un lot plus long qu’un passage finit en 3 passages, par paquets de 50, sans jamais repartir du début ni rien oublier', async () => {
  const N = 1300; // 26 paquets de 50 ; 4 paquets par appel (1 s par requête, 5 s par appel) ; 3 appels au plus par passage
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: Array.from({ length: N }, (_, i) => texte(i)) } });
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  let t = 0; const cherches = [], ecrits = []; let requetes = 0;
  const o = { at: 'T', fin: 5000, jour: '2026-12-13', ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; },
    lire: async (q) => { t += 1000; requetes++; cherches.push(...nomsDe(q)); return connus(q); } };
  const lot = () => od.lots.get('L0'), passages = [];
  try {
    globalThis.fetch = /** @type {any} */ (od.fetch); Date.now = () => t;
    for (let p = 1; p <= 10 && !lot().nom.startsWith('fait - '); p++) {
      const appels = [];
      for (let i = 0; i < 3; i++) { t = 0; const st = await importerScans(o); appels.push(st); if (!st.suite) break; }
      passages.push({ appels: appels.length, restants: lot().c.elements.length, fait: lot().nom.startsWith('fait - ') });
    }
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
  assert.deepEqual(passages, [{ appels: 3, restants: 700, fait: false }, { appels: 3, restants: 100, fait: false }, { appels: 1, restants: 100, fait: true }],
    'fini au 3e passage ; chaque passage reprend où le précédent s’est arrêté ; 3 appels au plus par passage');
  assert.equal(requetes, 26, 'une requête par paquet de 50 textes (M3), pas une par texte');
  assert.deepEqual(cherches, Array.from({ length: N }, (_, i) => i), 'chaque texte cherché une seule fois, dans l’ordre : aucun recommencement');
  assert.deepEqual(ecrits, Array.from({ length: N }, (_, i) => i).filter((i) => i % 5 !== 4).map((i) => 'fichier:' + i), 'chaque texte trouvé écrit une seule fois');
  const reste = [...od.lots.values()].find((x) => x.nom === 'lot-1-reste.json');
  assert.equal(reste.c.elements.length, N / 5, 'fichiers inconnus de tous les morceaux mis de côté, rien d’oublié');
  assert.equal(reste.c.vu, '2026-12-13');
});

test('C116 : un « reste » de 30 inconnus n’affame pas un nouveau lot, ne fait jamais rappeler la mémoire, et n’est relu qu’une fois par jour', async () => {
  const od = fauxOneDrive({
    'lot-1-reste.json': { version: 1, depuis: '2026-12-10', elements: Array.from({ length: 30 }, (_, i) => texte(5 * i + 4)) },
    'lot-2.json': { version: 1, elements: Array.from({ length: 5 }, (_, i) => texte(1000 + i * 5)) }
  });
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  let t = 0; const ordre = [];
  const o = { at: 'T', fin: 5000, jour: '2026-12-13', ecrire: async (l) => l.length,
    lire: async (q) => { t += 1000; ordre.push(nomsDe(q).length); return connus(q); } };
  try {
    globalThis.fetch = /** @type {any} */ (od.fetch); Date.now = () => t;
    t = 0; const st1 = await importerScans(o);
    assert.ok(!st1.suite, 'passage sans retard : 1 seul appel');
    assert.equal(st1.lots, 1); assert.equal(st1.textes, 5);
    assert.deepEqual(ordre, [5, 30], 'le nouveau lot d’abord, le « reste » ensuite (une requête chacun)');
    assert.equal(od.lots.get('L0').c.vu, '2026-12-13');
    t = 0; const st2 = await importerScans(o);
    assert.ok(!st2.suite); assert.deepEqual(ordre, [5, 30], 'même jour : le « reste » n’est pas relu');
    t = 4500; od.lots.get('L0').c.vu = '2026-12-12'; const st3 = await importerScans(o);
    assert.ok(!st3.suite, 'plus le temps de lire le « reste » : la mémoire n’est pas rappelée pour lui');
    t = 0; const st4 = await importerScans({ ...o, jour: '2026-12-14' });
    assert.ok(!st4.suite); assert.deepEqual(ordre, [5, 30, 30], 'relu le lendemain');
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
});

test('C116 : même si la 1re recherche dépasse le temps restant, un appel lit au moins un paquet (le lot avance toujours)', async () => {
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: Array.from({ length: 60 }, (_, i) => texte(i)) } });
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  try {
    let t = 6900; globalThis.fetch = /** @type {any} */ (od.fetch); Date.now = () => t; // fin à 10 000 : 3,1 s restantes, la base met 5 s
    const st = await importerScans({ at: 'T', fin: 10000, jour: '2026-12-13', lire: async (q) => { t += 5000; return connus(q); }, ecrire: async (l) => l.length });
    assert.equal(st.morceaux, 1); assert.equal(st.textes, 40); assert.ok(st.suite);
    assert.equal(od.lots.get('L0').c.elements.length, 10);
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
});

test('C116 (F6) : un texte « poison » qui fait rater la recherche est mis de côté au 3e échec ; les autres textes avancent', async () => {
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: [texte(0), { chemin: 'Dossier/poison.pdf', texte: 'Texte inventé qui fait planter la base' }, texte(1), texte(2)] } });
  const vraiFetch = globalThis.fetch, vraiNow = Date.now;
  const ecrits = [];
  const o = { at: 'T', fin: 60000, jour: '2026-12-13', ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; },
    lire: async (q) => { if (decodeURIComponent(q).includes('poison')) throw new Error('requête refusée'); return connus(q); } };
  try {
    globalThis.fetch = /** @type {any} */ (od.fetch); Date.now = () => 0;
    const st1 = await importerScans(o);
    assert.ok(st1.suite && /base illisible/.test(st1.erreur));
    assert.deepEqual(ecrits, ['fichier:0'], 'le texte avant le poison est écrit');
    assert.deepEqual(od.lots.get('L0').c.elements.map((e) => [e.chemin, e.echecs || 0]), [['Dossier/poison.pdf', 1], ['Dossier/doc-1.pdf', 0], ['Dossier/doc-2.pdf', 0]]);
    await importerScans(o);
    const st3 = await importerScans(o);
    assert.ok(!st3.suite); assert.equal(st3.lots, 1);
    assert.deepEqual(ecrits, ['fichier:0', 'fichier:1', 'fichier:2']);
    const reste = [...od.lots.values()].find((x) => x.nom === 'lot-1-reste.json');
    assert.deepEqual(reste.c.elements.map((e) => [e.chemin, e.echecs]), [['Dossier/poison.pdf', 3]], 'mis de côté avec ses échecs, cherché de nouveau le lendemain (lot scans-garder-1)');
  } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
});

const avecFaux = async (od, t0, fn) => {
  const vraiFetch = globalThis.fetch, vraiNow = Date.now; const h = { t: t0 };
  try { globalThis.fetch = /** @type {any} */ (od.fetch); Date.now = () => h.t; return await fn(h); } finally { globalThis.fetch = vraiFetch; Date.now = vraiNow; }
};
test('scans-garder-1 : un texte à trois échecs (base trop lente) est cherché de nouveau le lendemain et rangé', async () => {
  const od = fauxOneDrive({ 'lot-1-reste.json': { version: 1, depuis: '2026-12-10', vu: '2026-12-12', elements: [{ ...texte(0), echecs: 3 }, { ...texte(1), echecs: 3 }] } });
  const ecrits = [];
  const st = await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', lire: async (q) => connus(q), ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; } }));
  assert.deepEqual(ecrits, ['fichier:0', 'fichier:1']); assert.equal(st.textes, 2);
  assert.equal(od.lots.get('L0').nom, 'fait - lot-1-reste.json', '« reste » vide : fait');
});

test('scans-garder-1 : dans un « reste », une recherche ratée garde ce texte pour demain, sans arrêter les autres ni les autres lots', async () => {
  const od = fauxOneDrive({
    'lot-1-reste.json': { version: 1, depuis: '2026-11-01', vu: '2026-12-12', elements: [{ chemin: 'Dossier/lent.pdf', texte: 'Texte inventé dont la recherche est trop lente' }, texte(1), texte(4)] },
    'lot-2-reste.json': { version: 1, depuis: '2026-12-11', vu: '2026-12-12', elements: [texte(2)] }
  });
  const ecrits = []; let n = 0;
  const o = { at: 'T', fin: 60000, jour: '2026-12-13', ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; },
    lire: async (q) => { n++; if (decodeURIComponent(q).includes('lent.pdf')) throw new Error('mémoire 500 57014'); return connus(q); } };
  const st = await avecFaux(od, 0, () => importerScans(o));
  assert.deepEqual(ecrits, ['fichier:1', 'fichier:2']);
  assert.match(st.erreur, /recherche ratée .*57014.*gardé pour demain/); assert.ok(!st.suite); assert.equal(st.en_attente, 2);
  const c = od.lots.get('L0');
  assert.equal(c.nom, 'lot-1-reste.json', 'jamais « fait » avec des textes en attente, même après 30 jours');
  assert.deepEqual(c.c.elements.map((e) => e.chemin), ['Dossier/lent.pdf', 'Dossier/doc-4.pdf']); assert.equal(c.c.vu, '2026-12-13');
  const avant = n; await avecFaux(od, 0, () => importerScans(o));
  assert.equal(n, avant, 'même jour : pas relu, pas de boucle');
});

test('scans-garder-1 : un « reste » coupé par le temps après un échec garde tous ses textes et reprend au passage suivant', async () => {
  const lent = (i) => ({ chemin: `Dossier/lent-${i}.pdf`, texte: `Texte inventé trop lent numéro ${i} à chercher` });
  const od = fauxOneDrive({ 'lot-1-reste.json': { version: 1, depuis: '2026-12-10', vu: '2026-12-12', elements: [lent(1), lent(2), lent(3), texte(1)] } });
  const ecrits = [], essais = [];
  const o = { at: 'T', fin: 20000, jour: '2026-12-13', ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; } };
  const passage = () => avecFaux(od, 0, (h) => importerScans({ ...o, lire: async (q) => { h.t += 8000; const u = decodeURIComponent(q); essais.push(...(u.match(/lent-\d/g) || [])); if (u.includes('lent-')) throw new Error('mémoire 500 57014'); return connus(q); } }));
  const tous = () => { const c = od.lots.get('L0').c; return [...(c.elements || []), ...(c.restes || [])].map((e) => e.chemin).sort(); };
  const st1 = await passage(); assert.ok(!st1.suite); assert.equal(st1.morceaux, 1);
  assert.equal(tous().length, 4, 'rien de perdu à la coupure'); assert.equal(od.lots.get('L0').c.vu, undefined);
  for (let p = 0; p < 4; p++) await passage();
  assert.deepEqual(ecrits, ['fichier:1'], 'le texte sain derrière les lents est rangé');
  assert.deepEqual(tous(), ['Dossier/lent-1.pdf', 'Dossier/lent-2.pdf', 'Dossier/lent-3.pdf']);
  assert.equal(od.lots.get('L0').nom, 'lot-1-reste.json');
});

test('scans-garder-1 : le journal du robot Mémoire montre les textes en attente', () => {
  // 22/12, journaux-filtre-3 : mêmes compteurs, passés par `compteurs` de scripts/public.jq (nombres et oui/non seulement)
  assert.match(readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8'), /\.scans \| compteurs\(\["lots", "textes", "sans_fichier", "pas_cherches", "en_attente", "suite"\]\)/);
});

test('C116 : memoire.yml garde ses 8 passages par jour, mais chacun court (3 rappels, 11 min au plus) ; OneDrive au plus 1/3 du temps', () => {
  const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const y = lire('.github/workflows/memoire.yml');
  assert.ok(y.includes("- cron: '7 0-21/3 * * *'"), '8 passages par jour, inchangés');
  assert.equal(Number(y.match(/for i in \$\(seq 1 (\d+)\); do/)[1]), 3);
  const synchro = y.slice(y.indexOf('  synchro:'), y.indexOf('  ecran-t6:'));
  assert.equal(Number(synchro.match(/timeout-minutes: (\d+)/)[1]), 13); // 23/12 : + 2 min pour garder les causes ; 22/12 : + 1 min pour l'étape « la base accepte-t-elle les écritures ? »
  assert.ok(!/curl -sS -H "Authorization: bearer/.test(y), 'jeton GitHub demandé avec --max-time 15');
  assert.match(synchro, /if: failure\(\) \|\| cancelled\(\)[\s\S]*quoi=alerte/, 'alerte aussi si le passage est coupé');
  assert.match(lire('api/_souvenirs.js'), /p === 'onedrive' && parties\.includes\('mails'\) \? Math\.min\(fin, Date\.now\(\) \+ budgetMs \/ 3\)/, 'les mails gardent au moins 2/3 du temps');
});

// ---------- Lot scans-recherche-1 (23/12/2026) : recherche par l'index des mots, titre exact juge ----------
test('scans-recherche-1 : condition de mots d’un nom (accents, espaces, caractères spéciaux, échappement)', () => {
  assert.equal(conditionMots('Relevé  de\u00a0août 2025.pdf'), 'tsv.phfts(french)."Releve de aout 2025.pdf"');
  assert.equal(conditionMots('Relevé.pdf'.normalize('NFD')), conditionMots('Relevé.pdf'.normalize('NFC')));
  assert.equal(conditionMots('Bail œuvre – 2024 lot-3.pdf'), 'tsv.plfts(french)."Bail 2024 lot-3.pdf"', 'caractère spécial : seulement les mots ASCII');
  assert.equal(conditionMots('Facture €.pdf'), 'tsv.plfts(french)."Facture"');
  assert.equal(conditionMots('\ufeffscan 12.pdf'), 'tsv.plfts(french)."12.pdf"', 'marque invisible gardée par la base');
  assert.equal(conditionMots('note … ~_v2.docx'), 'tsv.plfts(french)."note"', 'mot en « ~ » découpé autrement par la base');
  assert.equal(conditionMots('note ~_v2.docx'), 'tsv.phfts(french)."note ~_v2.docx"');
  assert.equal(conditionMots('a "b", (c) d\\e l’an.pdf'), null, 'rien de cherchable hors du mot spécial');
  assert.equal(conditionMots('L\'avis "neuf", (c) d\\e.pdf'), 'tsv.phfts(french)."L\'avis \\"neuf\\", (c) d\\\\e.pdf"');
});
test('scans-recherche-1 : nom sans mot cherchable = null ; petit mot collé à une extension = cherchable', () => {
  for (const n of ['Le', 'Le.', 'Et des', 'Pour vous', 'Avec vous', 'Notre', 'POUR VOUS ….pdf', '–', '1️⃣.pdf', '', null, 'Eues', '&#39;', 'Facture 5\ud800.pdf']) assert.equal(conditionMots(/** @type {any} */ (n)), null, String(n));
  for (const n of ['Le.pdf', 'Notre.pdf', 'Bail', 'Lot 3', 'DSC.jpg']) assert.ok(conditionMots(n), n);
});
test('scans-recherche-1 : chaque requête porte les mots ET le titre exact, dans la limite d’adresse', async () => {
  const longs = Array.from({ length: 50 }, (_, i) => ({ chemin: `Dossier/${'é "mot" '.repeat(12)}doc-${i}.pdf`, texte: `Texte inventé numéro ${i} assez long pour compter` }));
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: longs } });
  const q = []; await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', lire: async (x) => { q.push(x); return []; }, ecrire: async (l) => l.length }));
  assert.ok(q.length > 1); const vus = [];
  for (const x of q) {
    const p = new URLSearchParams(x.split('?')[1]); vus.push(...nomsDe(x));
    assert.ok(x.length < 6400, 'adresse bornée : ' + x.length); assert.equal(p.get('source'), 'eq.document'); assert.ok(p.get('titre'));
    assert.match(String(p.get('or')), /^\(tsv\.phfts\(french\)\."e \\"mot\\".*"\)$/);
  }
  assert.deepEqual([...new Set(vus)].sort((a, b) => a - b), longs.map((_, i) => i), 'aucun nom oublié');
});
test('scans-recherche-1 : une condition de mots par nom du paquet, « & » et « # » encodés ; un demi-caractère ne bloque pas l’import', async () => {
  const noms = ['a & b 1.pdf', 'c #2.pdf', 'doc-3.pdf', 'Relevé 4.pdf', 'Facture 5\ud800.pdf'];
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: noms.map((n) => ({ chemin: 'Dossier/' + n, texte: 'Texte inventé assez long pour compter' })) } });
  const q = [], ecrits = []; const st = await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', lire: async (x) => { q.push(x); return connus(x); }, ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; } }));
  assert.equal(q.length, 1); assert.deepEqual(ecrits, ['fichier:3']); assert.equal(st.pas_cherches, 1); assert.equal(st.sans_fichier, 3);
  assert.equal(new URLSearchParams(q[0].split('?')[1]).get('or'), '(' + noms.slice(0, 4).map(conditionMots).join(',') + ')');
});
test('scans-recherche-1 : même nom dans un autre dossier = absent, jamais rangé ailleurs', async () => {
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: [{ chemin: 'Autre/doc-1.pdf', texte: 'Texte inventé assez long pour compter' }] } });
  const ecrits = []; const st = await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', lire: async (x) => connus(x), ecrire: async (l) => { ecrits.push(...l); return l.length; } }));
  assert.equal(ecrits.length, 0); assert.equal(st.sans_fichier, 1); assert.equal(st.en_attente, 1);
});
test('scans-recherche-1 : nom sans mot cherchable gardé sans requête, compté à part, sans rappel ; les autres avancent', async () => {
  const muet = { chemin: 'Dossier/Pour vous', texte: 'Texte inventé sans mot cherchable dans le nom' };
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: [muet, texte(1), texte(4)] }, 'lot-2.json': { version: 1, elements: [muet] }, 'lot-3-reste.json': { version: 1, depuis: '2026-12-10', vu: '2026-12-12', elements: [muet] } });
  const ecrits = [], q = [];
  const st = await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', lire: async (x) => { q.push(x); return connus(x); }, ecrire: async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; } }));
  assert.equal(q.length, 1, 'aucune requête pour un lot sans nom cherchable'); assert.ok(!decodeURIComponent(q[0]).includes('Pour vous') && !q[0].includes('null'));
  assert.deepEqual(ecrits, ['fichier:1']); assert.equal(st.sans_fichier, 1); assert.equal(st.pas_cherches, 3); assert.equal(st.en_attente, 4);
  assert.ok(!st.suite && !st.erreur);
  const gardes = [...od.lots.values()].filter((l) => !l.nom.startsWith('fait - ')).flatMap((l) => l.c.elements.map((e) => e.chemin)).sort();
  assert.deepEqual(gardes, ['Dossier/Pour vous', 'Dossier/Pour vous', 'Dossier/Pour vous', 'Dossier/doc-4.pdf']);
});
test('scans-recherche-1 : réponse au plafond de 1 000 lignes = refaite nom par nom ; un seul nom au plafond = gardé et dit', async () => {
  const plein = (x) => Array.from({ length: 1000 }, (_, i) => ({ id: 'fichier:x' + i, titre: 'doc-' + nomsDe(x)[0] + '.pdf', meta: { dossier: 'D' + i } }));
  const od = fauxOneDrive({ 'lot-1.json': { version: 1, elements: [texte(0), texte(1)] } });
  const ecrits = []; const ecrire = async (l) => { ecrits.push(...l.map((x) => x.id)); return l.length; };
  await avecFaux(od, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', ecrire, lire: async (x) => (new Set(nomsDe(x)).size > 1 ? plein(x) : connus(x)) }));
  assert.deepEqual(ecrits, ['fichier:0', 'fichier:1']);
  const od2 = fauxOneDrive({ 'lot-1-reste.json': { version: 1, depuis: '2026-12-10', vu: '2026-12-12', elements: [texte(1)] } });
  const st = await avecFaux(od2, 0, () => importerScans({ at: 'T', fin: 60000, jour: '2026-12-13', ecrire, lire: async (x) => plein(x) }));
  assert.match(st.erreur, /plafond.*gardé pour demain/); assert.deepEqual(od2.lots.get('L0').c.elements.map((e) => e.chemin), ['Dossier/doc-1.pdf']);
});
