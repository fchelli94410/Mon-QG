// Audit 2 du 04/12/2026 (chaîne des documents : mails → pièces jointes → OneDrive → scans → mémoire → recherche).
// Cause commune : une lecture partielle ou un échec était pris pour un succès (élément marqué « fait », curseur avancé,
// « 0 trouvé »). Un test par écart (G1-G3, M1-M3, F1-F4), puis un test de famille : pour chaque point d'entrée, une panne
// injectée (503 ou exception) → rien marqué fait, curseur inchangé (ou ligne mise de côté), erreur dite.
// Sans réseau : Outlook, OneDrive, Notion et la base (PostgREST) sont simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.SUPABASE_URL = 'https://faux.supabase.local';
process.env.SUPABASE_SERVICE_KEY = 'cle';
const S = await import('../api/_souvenirs.js');
const { importerScans, elementsDuLot, ligneScan } = await import('../api/_scans.js');
const { syncOneDrive, reecrireRefus, garderRefus } = await import('../api/_memoire_onedrive.js');
const { envoisATraiter, suivreEnvois } = await import('../api/_tri_envois.js');
const { retenirSansCollecte, cleCollecte } = await import('../api/_tri.js');
const { rangerMailsLMNP } = await import('../api/_lmnp_mails.js');
const { cocherDocuments } = await import('../api/_dossiers.js');
const { sourceCarte } = await import('../api/_chercher.js');

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
const avecFetch = async (faux, fn) => { const vrai = globalThis.fetch; globalThis.fetch = /** @type {any} */ (faux); try { return await fn(); } finally { globalThis.fetch = vrai; } };
const idsDe = (u) => ((/id=in\.\(([^)]*)\)/.exec(u) || [])[1] || '').split(',').map((x) => x.replace(/^"|"$/g, ''));

// Base simulée : qg_memoire (upsert par colonnes, refus de certains ids) et qg_etat. panne = toutes les requêtes en 503.
function memoire({ refuser = new Set(), panne = false } = {}) {
  const base = new Map(), etat = /** @type {any} */ ({});
  const fetch = async (u, o = {}) => {
    if (panne) return json({ message: 'Service Unavailable' }, 503);
    if (u.includes('/rest/v1/qg_etat?select')) { const k = decodeURIComponent(u.split('cle=eq.')[1]); return json(etat[k] ? [{ valeur: etat[k], maj: 'x' }] : []); }
    if (u.includes('/rest/v1/qg_etat?on_conflict')) { for (const r of JSON.parse(o.body)) etat[r.cle] = r.valeur; return new Response('', { status: 201 }); }
    if (u.includes('/rest/v1/qg_memoire?on_conflict')) {
      const cols = u.split('columns=')[1].split(',');
      const rows = JSON.parse(o.body);
      if (rows.some((r) => refuser.has(r.id))) return json({ code: '22P05', message: 'unsupported Unicode escape sequence' }, 400);
      for (const r of rows) { const v = { ...(base.get(r.id) || {}) }; for (const c of cols) v[c] = r[c]; base.set(r.id, v); }
      return new Response('', { status: 201 });
    }
    if (u.includes('/rest/v1/qg_memoire?select=id,texte,meta')) return json(idsDe(u).filter((id) => base.has(id) && (base.get(id).meta || {}).ocr).map((id) => ({ id, ...base.get(id) })));
    if (u.includes('/rest/v1/qg_memoire') && o.method === 'DELETE') return new Response('', { status: 204 });
    return null;
  };
  return { base, etat, fetch };
}
// Graph simulé pour les lots de scans
function lots({ liste, contenus = {}, patch = 200, put = 200, page2 = null }) {
  const appels = /** @type {{ url: string, m: string, corps: any }[]} */ ([]);
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url)); const m = o.method || 'GET';
    appels.push({ url: u, m, corps: o.body || null });
    if (u.includes('page2')) return json({ value: page2 });
    if (u.includes(':/children')) return json({ value: liste, ...(page2 ? { '@odata.nextLink': 'https://graph.microsoft.com/v1.0/page2' } : {}) });
    if (m === 'PATCH') return json({}, patch);
    if (m === 'PUT') return json({}, put);
    for (const [id, c] of Object.entries(contenus)) if (u.endsWith(`/items/${id}/content`)) return typeof c === 'number' ? json({}, c) : new Response(typeof c === 'string' ? c : JSON.stringify(c));
    return json({}, 404);
  };
  return { fetch, appels, patchs: () => appels.filter((a) => a.m === 'PATCH').map((a) => JSON.parse(a.corps).name), puts: () => appels.filter((a) => a.m === 'PUT') };
}
const DEUX = { elements: [{ chemin: '01 - Immobilier/Arles/Bail Arles.pdf', texte: 'Bail meublé n° contrat 778899 loyer 650 euros' }, { chemin: '02 - Pro/21.FCI/Attestation.pdf', texte: 'Attestation URSSAF FCI vigilance 2025 numéro 4455' }] };
const importer = (o) => importerScans({ at: 'T', fin: Date.now() + 20000, ecrire: async (l) => l.length, ...o });

// ---------- G1 : collecte partielle ----------
function boiteLMNP({ ko = (u) => u.includes('Document 3') } = {}) {
  const recu = new Date(Date.now() - 2 * 86400000).toISOString();
  const mails = Array.from({ length: 22 }, (_, i) => ({ id: 'M' + i, subject: 'Document ' + i, internetMessageId: `<m${i}@x>`, hasAttachments: true, isRead: true, receivedDateTime: recu,
    from: { emailAddress: { address: `contact${i}@cabinet-exemple.fr`, name: 'Cabinet ' + i } }, bodyPreview: 'ci-joint' }));
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/rest/v1/')) return o.method === 'POST' ? new Response('', { status: 201 }) : json([]);
    if (u.includes('?$select=body')) return json({ body: { content: 'ci-joint le document' } });
    if (u.includes('/attachments?$select=id,name,size,contentType,isInline')) return json({ value: [{ '@odata.type': '#microsoft.graph.fileAttachment', id: 'a', name: 'piece.pdf', size: 10, contentType: 'application/pdf', isInline: false }] });
    if (u.endsWith('/$value')) return new Response(Buffer.from('%PDF-1.4 abc'));
    if (u.includes('?$select=id,name,size,webUrl,file')) return json({}, 404);
    if (o.method === 'PUT') return ko(u) ? json({ error: 'busy' }, 503) : json({ id: 'I', name: 'x.pdf', webUrl: 'w', size: 10 });
    return json({}, 404);
  };
  return { mails, fetch };
}
test('G1 : collecte partielle (plafond de 20, envoi raté) → les mails non collectés restent dans la boîte, même si la collecte a tourné', async () => {
  const { mails, fetch } = boiteLMNP();
  const etat = /** @type {any} */ ({});
  const r = await avecFetch(fetch, () => rangerMailsLMNP('T', mails, etat, { debutTri: Date.now() }));
  assert.ok(r.echecs.length >= 1, 'l’envoi raté est dit');
  const pasCollectes = mails.filter((m) => !etat.lmnpFaits.includes(cleCollecte(m))).map((m) => m.id);
  assert.ok(pasCollectes.includes('M3') && pasCollectes.includes('M20') && pasCollectes.includes('M21'), pasCollectes.join(','));
  const moves = mails.map((m) => ({ id: m.id, vers: 'ARCHIVE' }));
  const g = retenirSansCollecte(moves, mails, etat.lmnpFaits, Date.now());
  assert.equal(g.retenus, pasCollectes.length);
  assert.ok(!g.moves.some((mv) => pasCollectes.includes(mv.id)));
  const src = lire('api/_tri.js');
  assert.doesNotMatch(src, /collecteFaite/, 'plus de garde « seulement si la collecte n’a pas tourné »');
  assert.match(src, /\n {2}const rs = retenirSansCollecte\(moves, inbox, L\.etat\.lmnpFaits \|\| \[\], debut\);/);
});

// ---------- G2 / F4 / G3 / F3 : lots des scans ----------
test('G2 : base illisible pendant l’import → lot gardé, rien écrit, erreur dite', async () => {
  const g = lots({ liste: [{ id: 'L1', name: 'lot-20261205-020000-001.json', file: {} }], contenus: { L1: DEUX } });
  const ecrits = [];
  const st = await avecFetch(g.fetch, () => importer({ lire: async () => { throw new Error('mémoire 503 Service Unavailable'); }, ecrire: async (l) => { ecrits.push(...l); return l.length; } }));
  assert.deepEqual(g.patchs(), []);
  assert.equal(ecrits.length, 0);
  assert.equal(st.lots, 0);
  assert.match(st.erreur, /base illisible.*503.*lot gardé/);
});
test('G2 : fichier pas (encore) en base → textes mis de côté dans un lot « reste », relu ensuite, écrit dès que le fichier arrive', async () => {
  const g = lots({ liste: [{ id: 'L1', name: 'lot-20261205-020000-001.json', file: {} }], contenus: { L1: DEUX } });
  const st = await avecFetch(g.fetch, () => importer({ lire: async () => [], jour: '2026-12-05' }));
  assert.deepEqual(st, { lots: 1, textes: 0, sans_fichier: 2, en_attente: 2 });
  const [put] = g.puts();
  assert.ok(put.url.endsWith('vers-qg/lot-20261205-020000-001-reste.json:/content'));
  const reste = JSON.parse(put.corps);
  assert.equal(reste.depuis, '2026-12-05');
  assert.deepEqual(reste.elements.map((e) => e.chemin), DEUX.elements.map((e) => e.chemin));
  assert.deepEqual(g.patchs(), ['fait - lot-20261205-020000-001.json'], 'le lot d’origine est fait : ses textes sont à l’abri');
  // passage suivant : toujours pas en base → le lot « reste » est réécrit sur place, pas renommé
  const g2 = lots({ liste: [{ id: 'R', name: 'lot-20261205-020000-001-reste.json', file: {} }], contenus: { R: reste } });
  const st2 = await avecFetch(g2.fetch, () => importer({ lire: async () => [], jour: '2026-12-06' }));
  assert.equal(st2.en_attente, 2); assert.equal(st2.lots, 0);
  assert.ok(g2.puts()[0].url.endsWith('/items/R/content'));
  assert.equal(JSON.parse(g2.puts()[0].corps).depuis, '2026-12-05', 'la date de départ est gardée');
  assert.deepEqual(g2.patchs(), []);
  // le fichier arrive en base → texte écrit, lot « reste » fait
  const ecrits = [];
  const g3 = lots({ liste: [{ id: 'R', name: 'lot-20261205-020000-001-reste.json', file: {} }], contenus: { R: reste } });
  const st3 = await avecFetch(g3.fetch, () => importer({ lire: async () => [{ id: 'fichier:B', titre: 'Bail Arles.pdf', meta: { dossier: '01 - Immobilier/Arles' } }, { id: 'fichier:A', titre: 'Attestation.pdf', meta: { dossier: '02 - Pro/21.FCI' } }] /* C116 : une requête pour tout le paquet */, ecrire: async (l) => { ecrits.push(...l); return l.length; }, jour: '2026-12-07' }));
  assert.equal(st3.textes, 2);
  assert.match(ecrits[1].texte, /4455/);
  assert.deepEqual(g3.patchs(), ['fait - lot-20261205-020000-001-reste.json']);
  // au-delà de 30 jours sans fichier : gardé en attente, jamais renommé « fait » (lot scans-garder-1, 22/12/2026)
  const g4 = lots({ liste: [{ id: 'R', name: 'lot-20261205-020000-001-reste.json', file: {} }], contenus: { R: reste } });
  const st4 = await avecFetch(g4.fetch, () => importer({ lire: async () => [], jour: '2027-02-01' }));
  assert.equal(st4.en_attente, 2); assert.equal(st4.lots, 0);
  assert.deepEqual(g4.patchs(), []);
  assert.deepEqual(JSON.parse(g4.puts()[0].corps).elements.map((e) => e.chemin), DEUX.elements.map((e) => e.chemin), 'textes gardés');
});
test('F4 : lot qui n’est pas du JSON valide → pas renommé, erreur dite', async () => {
  const g = lots({ liste: [{ id: 'L9', name: 'lot-9.json', file: {} }], contenus: { L9: '{"version":1,"elements":[{"chemin":"A/b.pdf","texte":"tronq' } });
  const st = await avecFetch(g.fetch, () => importer({ lire: async () => [{ id: 'x' }] }));
  assert.deepEqual(g.patchs(), []);
  assert.match(st.erreur, /pas du JSON, lot gardé/);
});
test('G3 : plus de 200 fichiers dans vers-qg → la page suivante est lue, le nouveau lot est importé', async () => {
  const faits = Array.from({ length: 200 }, (_, i) => ({ id: 'F' + i, name: `fait - lot-2026${String(i).padStart(4, '0')}-001.json`, file: {} }));
  const g = lots({ liste: faits, page2: [{ id: 'NEUF', name: 'lot-20270601-020000-001.json', file: {} }], contenus: { NEUF: { elements: [{ chemin: 'A/b.pdf', texte: 'texte du scan assez long pour être gardé' }] } } });
  const st = await avecFetch(g.fetch, () => importer({ lire: async () => [{ id: 'fichier:B', titre: 'b.pdf', meta: { dossier: 'A' } }] }));
  assert.ok(g.appels.some((a) => a.url.includes('page2')));
  assert.equal(st.lots, 1); assert.equal(st.textes, 1);
  assert.deepEqual(g.patchs(), ['fait - lot-20270601-020000-001.json']);
});
test('F3 : un nom contenant « .. » est gardé ; seul un dossier « .. » est refusé', () => {
  const texte = 'Note de frais restaurant client 45,00 EUR TTC';
  assert.deepEqual(elementsDuLot({ elements: [{ chemin: '04 - Quotidien/Note de frais...pdf', texte }, { chemin: 'Relevé 01..2025.pdf', texte }] }).map((e) => e.nom), ['Note de frais...pdf', 'Relevé 01..2025.pdf']);
  assert.deepEqual(elementsDuLot({ elements: [{ chemin: 'A/../B/x.pdf', texte }, { chemin: '../x.pdf', texte }] }), []);
});

// ---------- M1 : texte OCR gardé à la resynchro OneDrive ----------
test('M1 : le texte lu dans un scan survit à la resynchro OneDrive (meta.ocr_texte)', async () => {
  const mem = memoire();
  const item = { id: 'A1', name: 'Bail Arles.pdf', file: {}, parentReference: { path: '/drive/root:/01 - Immobilier/Arles' }, webUrl: 'w', lastModifiedDateTime: '2026-11-01T10:00:00Z', size: 1000 };
  const graph = async (url) => { const u = decodeURIComponent(String(url)); return (await mem.fetch(u, {})) || (u.includes('/delta') ? json({ value: [item], '@odata.deltaLink': 'https://graph/delta?token=APRES' }) : json({}, 404)); };
  const fetch = async (url, o = {}) => { const u = decodeURIComponent(String(url)); return (await mem.fetch(u, o)) || graph(url); };
  await avecFetch(fetch, async () => {
    await S.ecrire([S.ligneFichier(item)]);
    await S.ecrire([ligneScan(mem.base.get('fichier:A1'), { dossier: '01 - Immobilier/Arles', nom: 'Bail Arles.pdf', texte: 'Bail meublé contrat 778899' }, '2026-12-05')]);
    await S.indexerFichier(item); // fichier rangé à nouveau (ranger_piece_jointe)
    assert.match(mem.base.get('fichier:A1').texte, /778899/);
    await syncOneDrive(Date.now() + 4000, {}, { jeton: async () => 'AT' }); // delta qui renvoie l'élément
  });
  const l = mem.base.get('fichier:A1');
  assert.match(l.texte, /^01 - Immobilier\/Arles\/Bail Arles\.pdf\n.*778899/s);
  assert.equal(l.meta.ocr, '2026-12-05');
  assert.equal(l.meta.ocr_texte, 'Bail meublé contrat 778899');
  assert.equal(l.meta.dossier, '01 - Immobilier/Arles');
});

// ---------- M2 : la garde société/bien voit le dossier ----------
test('M2 : les deux chemins qui cochent les documents attendus passent le dossier du fichier', () => {
  const chemin = '02 - Activités Professionnelles/22.Chelsy Invest/Social/Attestation Urssaf 2025.pdf';
  const fiche = { documents: [{ libelle: 'Attestation Urssaf', mots: ['attestation', 'urssaf'], recu: false, depuis: '' }], histo: [] };
  assert.deepEqual(cocherDocuments(fiche, [{ nom: 'Attestation Urssaf 2025.pdf', dossier: chemin, quand: '2026-12-04' }], '2026-12-04', 'Dossier prêt FCI').coches, []);
  const fiche2 = { documents: [{ libelle: 'Attestation Urssaf FCI', mots: ['attestation', 'urssaf'], recu: false, depuis: '' }], histo: [] };
  assert.deepEqual(cocherDocuments(fiche2, [{ nom: 'Attestation Urssaf 2025.pdf', dossier: '02 - Pro/21.FCI/Social/Attestation Urssaf 2025.pdf', quand: '2026-12-04' }]).coches, ['Attestation Urssaf FCI']);
  assert.match(lire('api/_dossiers.js'), /chemins\.map\(\(c\) => \(\{ nom: String\(c\)\.split\('\/'\)\.pop\(\), dossier: String\(c\), quand: aujourdhui \}\)\)/);
  assert.match(lire('api/_tri.js'), /\(\{ nom: x\.titre, dossier: \(x\.infos \|\| \{\}\)\.dossier \|\| '', quand: x\.quand \}\)/);
});

// ---------- M3 : un dossier de la carte en erreur ----------
const carte = (ko) => async (url) => {
  const u = decodeURIComponent(String(url));
  if (u.includes('CARTE.md')) return new Response('## FCI\n- OneDrive : 02 - Pro/21.FCI → Bilans, Social\n');
  if (u.includes('21.FCI/Bilans:/search')) return ko ? json({ error: 'x' }, 500) : json({ value: [] });
  return json({ value: [] });
};
test('M3 : un dossier de CARTE.md en erreur est nommé dans « erreur » (plus de « 0 trouvé » muet)', async () => {
  const r = await avecFetch(carte(true), () => sourceCarte('AT', ['bilans social FCI']));
  assert.deepEqual(r.dossiers, ['02 - Pro/21.FCI/Bilans', '02 - Pro/21.FCI/Social']);
  assert.equal(r.trouve, 0);
  assert.match(r.erreur, /pas fouillé.*02 - Pro\/21\.FCI\/Bilans \(Microsoft a répondu 500\)/);
  assert.ok(!r.erreur.includes('Social'));
  const ok = await avecFetch(carte(false), () => sourceCarte('AT', ['bilans social FCI']));
  assert.equal(ok.erreur, undefined);
});

// ---------- F1 : ligne refusée, curseur delta avancé ----------
test('F1 : une ligne refusée par la base est mise de côté (a_reecrire) et réécrite au passage suivant', async () => {
  const refuser = new Set(['fichier:BAD']);
  const mem = memoire({ refuser });
  const delta = { value: [{ id: 'OK1', name: 'Relevé.pdf', file: {}, parentReference: { path: '/drive/root:/LMNP25/Arles' } }, { id: 'BAD', name: 'Taxe foncière 2025.pdf', file: {}, parentReference: { path: '/drive/root:/LMNP25/Arles' } }], '@odata.deltaLink': 'https://graph/delta?token=APRES' };
  const fetch = async (url, o = {}) => { const u = decodeURIComponent(String(url)); return (await mem.fetch(u, o)) || (u.includes('/me/drive/root/delta') ? json(delta) : json({}, 404)); };
  const stats = /** @type {any} */ ({});
  await avecFetch(fetch, async () => {
    const essais = await reecrireRefus();
    await syncOneDrive(Date.now() + 4000, stats, { jeton: async () => 'AT' });
    await garderRefus(essais, stats);
  });
  assert.equal(mem.etat.onedrive.delta, 'https://graph/delta?token=APRES');
  assert.ok(mem.base.has('fichier:OK1') && !mem.base.has('fichier:BAD'));
  assert.deepEqual(mem.etat.a_reecrire.l.map((x) => [x.l.id, x.n]), [['fichier:BAD', 1]]);
  assert.equal(stats.a_reecrire, 1);
  refuser.clear(); // la cause est réglée : la ligne passe au début de la synchro suivante
  await avecFetch(fetch, async () => { const essais = await reecrireRefus(); await garderRefus(essais, {}); });
  assert.equal(mem.base.get('fichier:BAD').titre, 'Taxe foncière 2025.pdf');
  assert.deepEqual(mem.etat.a_reecrire.l, []);
  assert.match(lire('api/_souvenirs.js'), /const essais = await reecrireRefus\(\);[\s\S]{0,1500}await garderRefus\(essais, stats\)/);
});

// ---------- F2 : envoi de la même seconde que le 20e ----------
test('F2 : le 21e envoi, de la même seconde que le 20e, est classé au passage suivant', () => {
  const t0 = Date.parse('2026-12-04T08:00:00Z');
  const env = Array.from({ length: 21 }, (_, i) => ({ id: 'e' + (i + 1), sentDateTime: new Date(t0 + Math.min(i, 19) * 60000).toISOString().replace('.000', ''), toRecipients: [{}] }));
  const a = envoisATraiter(env, '2026-12-04T07:00:00Z');
  assert.equal(a.neufs.length, 20);
  assert.deepEqual(a.ids, ['e20']);
  const b = envoisATraiter(env, a.jusqua, 20, a.ids);
  assert.deepEqual(b.neufs.map((m) => m.id), ['e21']);
  assert.deepEqual(b.ids.sort(), ['e20', 'e21'], 'ids de la même seconde cumulés');
  assert.deepEqual(envoisATraiter(env, b.jusqua, 20, b.ids).neufs, []);
  assert.match(lire('api/_tri_envois.js'), /sentDateTime ge \$\{depuis\.toISOString\(\)\}/);
});

// ---------- Famille : chaque point d'entrée, une panne injectée ----------
// Points d'entrée qui marquent fait / avancent un curseur / renomment « fait » / comptent après une boucle qui peut échouer.
test('famille : panne injectée à chaque point d’entrée → rien marqué fait, curseur inchangé, erreur dite', async (t) => {
  const lot = [{ id: 'L1', name: 'lot-1.json', file: {} }];
  await t.test('importerScans : contenu du lot en 503', async () => {
    const g = lots({ liste: lot, contenus: { L1: 503 } });
    const st = await avecFetch(g.fetch, () => importer({ lire: async () => [{ id: 'fichier:X' }] }));
    assert.deepEqual(g.patchs(), []); assert.equal(st.lots, 0); assert.match(st.erreur, /illisible \(503\)/);
  });
  await t.test('importerScans : liste des lots en 503 (page 2)', async () => {
    const vrai = lots({ liste: lot, contenus: { L1: DEUX }, page2: [] });
    const g = { ...vrai, fetch: async (url, o) => (String(url).includes('page2') ? json({}, 503) : vrai.fetch(url, o)) };
    await assert.rejects(avecFetch(g.fetch, () => importer({ lire: async () => [] })), /illisibles \(503\)/);
    assert.deepEqual(vrai.patchs(), []);
  });
  await t.test('importerScans : recherche du fichier en base qui lève', async () => {
    const g = lots({ liste: lot, contenus: { L1: DEUX } });
    const st = await avecFetch(g.fetch, () => importer({ lire: async () => { throw new Error('503'); } }));
    assert.deepEqual(g.patchs(), []); assert.match(st.erreur, /base illisible/);
  });
  await t.test('importerScans : écriture en base qui lève', async () => {
    const g = lots({ liste: lot, contenus: { L1: DEUX } });
    const st = await avecFetch(g.fetch, () => importer({ lire: async () => [{ id: 'fichier:X', titre: 'Bail Arles.pdf', meta: { dossier: '01 - Immobilier/Arles' } }], ecrire: async () => { throw new Error('mémoire 503'); } }));
    assert.deepEqual(g.patchs(), []); assert.match(st.erreur, /écriture refusée/);
  });
  await t.test('importerScans : lot « reste » pas enregistré (PUT 503)', async () => {
    const g = lots({ liste: lot, contenus: { L1: DEUX }, put: 503 });
    const st = await avecFetch(g.fetch, () => importer({ lire: async () => [] }));
    assert.deepEqual(g.patchs(), []); assert.equal(st.lots, 0); assert.match(st.erreur, /pas mis de côté \(503\)/);
  });
  await t.test('importerScans : renommage « fait » en 503 → pas compté fait', async () => {
    const g = lots({ liste: lot, contenus: { L1: DEUX }, patch: 503 });
    const st = await avecFetch(g.fetch, () => importer({ lire: async () => [{ id: 'fichier:X' }] }));
    assert.equal(st.lots, 0); assert.match(st.erreur, /pas renommé \(503\)/);
  });
  await t.test('syncOneDrive : page delta en 503 → curseur inchangé, erreur', async () => {
    const mem = memoire(); mem.etat.onedrive = { suite: null, delta: 'https://graph/delta?token=AVANT' };
    const fetch = async (url, o = {}) => (await mem.fetch(decodeURIComponent(String(url)), o)) || json({ error: 'busy' }, 503);
    await assert.rejects(avecFetch(fetch, () => syncOneDrive(Date.now() + 4000, {}, { jeton: async () => 'AT' })), /Microsoft 503/);
    assert.deepEqual(mem.etat.onedrive, { suite: null, delta: 'https://graph/delta?token=AVANT' });
  });
  await t.test('syncOneDrive : base en 503 → curseur inchangé, erreur', async () => {
    const mem = memoire({ panne: true });
    const fetch = async (url, o = {}) => (String(url).includes('/rest/v1/') ? mem.fetch(String(url), o) : json({ value: [{ id: 'A', name: 'a.pdf', file: {}, parentReference: { path: '/drive/root:/X' } }], '@odata.deltaLink': 'https://graph/delta?token=APRES' }));
    await assert.rejects(avecFetch(fetch, () => syncOneDrive(Date.now() + 4000, {}, { jeton: async () => 'AT' })), /mémoire 503/);
    assert.deepEqual(mem.etat, {});
  });
  await t.test('suivreEnvois : envois après le curseur en 503 → curseur inchangé, erreur', async () => {
    const vieux = process.env.COEUR_SANS_PONT; process.env.COEUR_SANS_PONT = '1';
    const etat = { envoisJusqua: '2026-12-04T07:00:00Z', envoisIds: ['e0'] };
    const fetch = async (url) => {
      const u = decodeURIComponent(String(url));
      if (u.includes('api.notion.com')) return json({ results: [], has_more: false });
      if (u.includes('sentDateTime ge')) return json({ error: { message: 'busy' } }, 503);
      return json({ value: [] });
    };
    try {
      const r = /** @type {any} */ (await avecFetch(fetch, () => suivreEnvois('AT', etat, [], Date.now())));
      assert.match(r.erreur, /envois illisibles/);
    } finally { if (vieux === undefined) delete process.env.COEUR_SANS_PONT; else process.env.COEUR_SANS_PONT = vieux; }
    assert.deepEqual(etat, { envoisJusqua: '2026-12-04T07:00:00Z', envoisIds: ['e0'] });
  });
  await t.test('sourceCarte : un dossier de la carte en 500 → erreur', async () => {
    const r = await avecFetch(carte(true), () => sourceCarte('AT', ['bilans social FCI']));
    assert.match(r.erreur, /21\.FCI\/Bilans/);
  });
  await t.test('rangerMailsLMNP + rangement : envoi OneDrive en 503 → mail pas marqué collecté, gardé dans la boîte', async () => {
    const { mails, fetch } = boiteLMNP({ ko: () => true });
    const etat = /** @type {any} */ ({});
    const r = await avecFetch(fetch, () => rangerMailsLMNP('T', mails.slice(0, 2), etat, { debutTri: Date.now() }));
    assert.equal(r.echecs.length, 2);
    assert.deepEqual(etat.lmnpFaits, []);
    assert.equal(retenirSansCollecte(mails.slice(0, 2).map((m) => ({ id: m.id, vers: 'X' })), mails, etat.lmnpFaits).retenus, 2);
  });
  await t.test('tri des mails (étapes sans simulation complète) : contrôles du code', () => {
    const src = lire('api/_tri.js');
    assert.match(src, /suivreDocumentsDossiers\(fiches\)\.then\(\(\) => true\)\.catch\(\(e\) => \{ console\.warn\('fiches documents', e\.message\); return false; \}\)/, 'fiches documents ratées : gardées pour le passage suivant');
    assert.match(src, /if \(\(await verifierDocumentsDossiers\(chercherFichiers, L\.etat, \{ budget: 20 \}\)\)\.tourFini\) L\.etat\.docsLe = debut;/, 'documents attendus : noté fait après le tour complet (audit 3)');
    assert.match(src, /rates\.set\(m\.id, \+new Date\(m\.receivedDateTime\)\); const k = moves\.findIndex/, 'tâche du mail pas créée : mail gardé');
    assert.match(src, /const bornes = \[\.\.\.\[\.\.\.rates\.values\(\)\]\.map\(\(t\) => t - 1\), \.\.\.\(c\.jusqua \? \[Date\.parse\(c\.jusqua\)\] : \[\]\)\];\s*L\.etat\.classeJusqua = bornes\.length \? new Date\(Math\.min\(\.\.\.bornes\)\)\.toISOString\(\)/, 'curseur des mails classés : avant le mail raté (MAI4 : ou avant le 1er mail pas encore lu par le secours)');
    assert.match(lire('api/_souvenirs.js'), /refsDeFiche\(l\.meta\.notion_id\)\.catch\(\(\) => null\); if \(r !== null\) l\.refs = r;/, 'références de fiche illisibles : pas effacées');
    assert.match(lire('api/_tri_envois.js'), /if \(bloquants\.length\) return \{ ajoutees, recues, relancees, \.\.\.misDeCote, erreur:/, 'attente pas créée : curseur des envois inchangé (sauf envoi mis de côté, audit 3)');
  });
});
