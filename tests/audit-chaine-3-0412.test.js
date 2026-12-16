// Audit 3 du 04/12/2026 (chaîne des documents). Trois familles d'écarts :
//  1. un élément qui échoue toujours bloquait tout le passage, sans limite d'essais (G-1 ligne refusée seule, M-3 attente refusée) ;
//  2. une erreur transformée en résultat vide puis prise pour « fait » (M-2a recherche en panne, F-1 « déjà rangé » en 429) ;
//  3. un filtre ou un budget qui saute des éléments en silence (M-1 mail joint et extensions, M-2b budget de 20 recherches).
// Sans réseau : Outlook, OneDrive, Notion et la base (PostgREST) sont simulés.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://faux.supabase.local';
process.env.SUPABASE_SERVICE_KEY = 'cle';
process.env.NOTION_TOKEN = process.env.NOTION_TOKEN || 'x';
const S = await import('../api/_souvenirs.js');
const { syncOneDrive, reecrireRefus, garderRefus } = await import('../api/_memoire_onedrive.js');
const { importerScans } = await import('../api/_scans.js');
const { suivreEnvois, compterEssais, ENVOI_ESSAIS_MAX } = await import('../api/_tri_envois.js');
const { verifierDocumentsDossiers } = await import('../api/_dossiers.js');
const { envoyerOneDrive, listerPJ } = await import('../api/_pj.js');
const { rangerMailsLMNP } = await import('../api/_lmnp_mails.js');
const { retenirSansCollecte } = await import('../api/_tri.js');

const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
const avecFetch = async (faux, fn) => { const vrai = globalThis.fetch; globalThis.fetch = /** @type {any} */ (faux); try { return await fn(); } finally { globalThis.fetch = vrai; } };
const avecEnv = async (k, v, fn) => { const vieux = process.env[k]; process.env[k] = v; try { return await fn(); } finally { if (vieux === undefined) delete process.env[k]; else process.env[k] = vieux; } };

// ---------- Famille 1 : élément toujours refusé ----------
// Base simulée : qg_etat + qg_memoire ; la ligne « fichier:F0 » est toujours refusée (400).
function monde(nbFichiers) {
  const etat = /** @type {any} */ ({}), base = new Map();
  const fichiers = Array.from({ length: nbFichiers }, (_, i) => ({ id: 'F' + i, name: i === 0 ? 'refuse.pdf' : 'ok' + i + '.pdf', file: {}, parentReference: { path: '/drive/root:/Docs' }, lastModifiedDateTime: '2026-12-04T10:00:00Z', webUrl: 'w' }));
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/rest/v1/qg_etat?select')) { const k = u.split('cle=eq.')[1]; return json(etat[k] ? [{ valeur: etat[k], maj: 'x' }] : []); }
    if (u.includes('/rest/v1/qg_etat?on_conflict')) { for (const r of JSON.parse(o.body)) etat[r.cle] = r.valeur; return new Response('', { status: 201 }); }
    if (u.includes('/rest/v1/qg_memoire?on_conflict')) { const rows = JSON.parse(o.body); if (rows.some((r) => r.id === 'fichier:F0')) return json({ message: 'refus' }, 400); for (const r of rows) base.set(r.id, r); return new Response('', { status: 201 }); }
    if (u.includes('/rest/v1/qg_memoire?select=id,texte,meta')) return json([]);
    if (u.includes('/root/delta') || u.includes('deltaLink')) return json({ value: fichiers, '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/deltaLink?token=2' });
    return json({}, 404);
  };
  return { etat, base, fetch };
}
const passeOneDrive = async (w) => avecFetch(w.fetch, async () => {
  const stats = /** @type {any} */ ({}); S.REFUS.lignes.clear(); S.REFUS.n = 0;
  const essais = await reecrireRefus();
  await syncOneDrive(Date.now() + 20000, stats, { jeton: async () => 'T' });
  await garderRefus(essais, stats);
  return stats;
});

test('G-1 : une ligne refusée SEULE dans son paquet ne fait plus lever ecrire (mise dans REFUS)', async () => {
  const w = monde(1);
  S.REFUS.lignes.clear(); S.REFUS.n = 0;
  const n = await avecFetch(w.fetch, () => S.ecrire([{ id: 'fichier:F0', source: 'document', titre: 'x' }]));
  assert.equal(n, 0);
  assert.ok(S.REFUS.lignes.has('fichier:F0'));
  assert.equal(S.REFUS.n, 1);
  S.REFUS.lignes.clear(); S.REFUS.n = 0;
});

test('G-1 : synchro OneDrive, page d’un seul fichier refusé → curseur avancé, ligne dans « a_reecrire »', async () => {
  for (const nb of [1, 2]) {
    const w = monde(nb);
    const st = await passeOneDrive(w);
    assert.deepEqual(w.etat.onedrive, { suite: null, delta: 'https://graph.microsoft.com/v1.0/deltaLink?token=2' }, nb + ' fichier(s)');
    assert.equal((w.etat.a_reecrire.l || []).length, 1);
    assert.equal(st.a_reecrire, 1);
    assert.equal(w.base.size, nb - 1, 'les autres fichiers sont écrits');
  }
});

test('G-1 : scans, ligne refusée et mise de côté → lot marqué « fait », mis_de_cote compté ; sans file de refus : lot gardé', async () => {
  const fauxLots = (patchs) => async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/rest/v1/qg_memoire?on_conflict')) return json({ message: 'refus' }, 400);
    if (u.includes(':/children')) return json({ value: [{ id: 'L1', name: 'lot-1.json', file: {} }] });
    if (u.endsWith('/items/L1/content')) return new Response(JSON.stringify({ elements: [{ chemin: 'Docs/refuse.pdf', texte: 'texte lu dans le scan numero 123456' }] }));
    if (o.method === 'PATCH') { patchs.push(u); return json({}); }
    return json({}, 404);
  };
  const o = { at: 'T', fin: Date.now() + 20000, lire: async () => [{ id: 'fichier:F0', titre: 'refuse.pdf', meta: { dossier: 'Docs' } }], ecrire: S.ecrire };
  S.REFUS.lignes.clear();
  const p1 = [];
  const st = /** @type {any} */ (await avecFetch(fauxLots(p1), () => importerScans({ ...o, refus: S.REFUS.lignes })));
  assert.equal(p1.length, 1, 'lot renommé « fait » au 1er passage');
  assert.equal(st.mis_de_cote, 1);
  assert.ok(S.REFUS.lignes.has('fichier:F0'), 'la ligne part dans la file « a_reecrire »');
  S.REFUS.lignes.clear();
  const p2 = [];
  const st2 = /** @type {any} */ (await avecFetch(fauxLots(p2), () => importerScans(o)));
  assert.equal(p2.length, 0); assert.match(String(st2.erreur), /refusée/);
  S.REFUS.lignes.clear(); S.REFUS.n = 0;
});

// Données de l'attente qui ne peut jamais être créée (refus Notion 400 permanent) + 24 envois normaux
function envois() {
  const t0 = Date.parse('2026-12-04T08:00:00Z');
  const env = Array.from({ length: 25 }, (_, i) => ({ id: 'e' + (i + 1), subject: i === 0 ? 'SUJET-REFUSE' : 'Demande ' + (i + 1), sentDateTime: new Date(t0 + i * 60000).toISOString().replace('.000', ''),
    toRecipients: [{ emailAddress: { name: 'Contact ' + i, address: `c${i}@societe${i}.fr` } }], conversationId: 'cv' + i, bodyPreview: 'merci de m’envoyer le document' }));
  const classes = new Set(), crees = [];
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('generativelanguage')) {
      const ids = [...JSON.parse(o.body).contents[0].parts[0].text.matchAll(/id=(\d+) \| à : [^|]+\| objet : ([^|]+)\|/g)]; ids.forEach((m) => classes.add(m[2].trim()));
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(ids.map((m) => ({ id: m[1], attente: true, demande: 'merci de m’envoyer le document', quoi: 'Document', contact: 'X' + m[1], projet: '' }))) }] } }] });
    }
    if (u.includes('api.notion.com') && u.endsWith('/pages') && o.method === 'POST') {
      if (String(o.body).includes('SUJET-REFUSE')) return json({ object: 'error', status: 400, code: 'validation_error', message: 'refus' }, 400);
      const pg = { object: 'page', id: 'p' + crees.length, properties: {} }; crees.push(pg); return json(pg);
    }
    if (u.includes('api.notion.com')) return json({ results: [], has_more: false });
    if (u.includes('sentDateTime ge')) { const d = Date.parse(/sentDateTime ge (\S+)&/.exec(u)[1]); return json({ value: env.filter((m) => Date.parse(m.sentDateTime) >= d).slice(0, 40) }); }
    return json({ value: [] });
  };
  return { fetch, classes };
}

test('M-3 : compterEssais met de côté après le nombre maximal d’essais', () => {
  const etat = /** @type {any} */ ({});
  for (let i = 1; i < ENVOI_ESSAIS_MAX; i++) assert.deepEqual(compterEssais(etat, 'k', ['a']), { bloquants: ['a'], deCote: [] });
  assert.deepEqual(compterEssais(etat, 'k', ['a', 'a']), { bloquants: [], deCote: ['a'] });
  assert.deepEqual(etat.k, {});
});

// ---------- Test de famille : chaque chemin « gardé et réessayé » a une limite d'essais ----------
test('famille 1 : pour chaque chemin de réessai, un élément toujours en échec → curseur avancé au passage N, élément mis de côté, pas de boucle sans fin', async (t) => {
  await t.test('file « a_reecrire » (lignes refusées par la base) : abandon compté au 21e passage', async () => {
    const w = monde(2);
    let st = /** @type {any} */ ({});
    for (let p = 1; p <= 21; p++) {
      st = await passeOneDrive(w);
      assert.ok(w.etat.onedrive && w.etat.onedrive.delta, 'curseur avancé dès le passage ' + p);
      if (p <= 20) assert.equal((w.etat.a_reecrire.l || []).length, 1, 'passage ' + p);
    }
    assert.equal(st.refus_abandonnes, 1, 'mis de côté et dit');
    assert.deepEqual(w.etat.a_reecrire.l, []);
  });
  await t.test('lot de scans : la ligne refusée ne garde pas le lot (passage 1)', async () => {
    const patchs = [];
    const fetch = async (url, o = {}) => {
      const u = decodeURIComponent(String(url));
      if (u.includes('/rest/v1/qg_memoire?on_conflict')) return json({ message: 'refus' }, 400);
      if (u.includes(':/children')) return json({ value: patchs.length ? [] : [{ id: 'L1', name: 'lot-1.json', file: {} }] });
      if (u.endsWith('/items/L1/content')) return new Response(JSON.stringify({ elements: [{ chemin: 'Docs/refuse.pdf', texte: 'texte lu dans le scan numero 123456' }] }));
      if (o.method === 'PATCH') { patchs.push(u); return json({}); }
      return json({}, 404);
    };
    S.REFUS.lignes.clear();
    for (let p = 1; p <= 3; p++) await avecFetch(fetch, () => importerScans({ at: 'T', fin: Date.now() + 20000, lire: async () => [{ id: 'fichier:F0', titre: 'refuse.pdf', meta: { dossier: 'Docs' } }], ecrire: S.ecrire, refus: S.REFUS.lignes }));
    assert.equal(patchs.length, 1, 'lot fait une seule fois, plus relu');
    S.REFUS.lignes.clear(); S.REFUS.n = 0;
  });
  await t.test(`attente d’un envoi toujours refusée : curseur bloqué ${ENVOI_ESSAIS_MAX - 1} passages, avancé au ${ENVOI_ESSAIS_MAX}e, envoi mis de côté`, async () => {
    await avecEnv('COEUR_SANS_PONT', '1', () => avecEnv('GEMINI_API_KEY', 'g', async () => {
      const e = envois();
      const etat = /** @type {any} */ ({ envoisJusqua: '2026-12-04T07:00:00Z', envoisIds: [] });
      const vrai = console.warn; console.warn = () => {};
      try {
        for (let p = 1; p <= ENVOI_ESSAIS_MAX + 1; p++) {
          e.classes.clear();
          const r = /** @type {any} */ (await avecFetch(e.fetch, () => suivreEnvois('AT', etat, [], Date.now())));
          if (p < ENVOI_ESSAIS_MAX) { assert.match(r.erreur, /attente pas créée/); assert.equal(etat.envoisJusqua, '2026-12-04T07:00:00Z', 'passage ' + p); }
          else if (p === ENVOI_ESSAIS_MAX) { assert.equal(r.erreur, undefined); assert.equal(r.mis_de_cote, 1); assert.equal(etat.envoisJusqua, '2026-12-04T08:19:00Z'); }
          else assert.ok(e.classes.has('Demande 21') && !e.classes.has('SUJET-REFUSE'), 'les envois suivants sont enfin classés');
        }
      } finally { console.warn = vrai; }
      assert.deepEqual(etat.envoisMisDeCote.map((x) => x.id), ['e1']);
      assert.equal(etat.envoisEssais, undefined);
    }));
  });
});

// ---------- Famille 2 : erreur ≠ résultat vide ----------
const rt = (s) => ({ rich_text: [{ plain_text: s, text: { content: s } }] });
const fiche = (id, docs) => ({ object: 'page', id, url: 'u', last_edited_time: '2026-12-01T00:00:00Z', properties: {
  'Élément': { title: [{ plain_text: 'Fiche ' + id }] }, 'Détail': rt(docs.map((d) => `☐ ${d} | mots: ${d.toLowerCase()} | depuis 2026-11-01`).join('\n')) } });
function notionFiches(fiches) {
  const ecrits = [];
  const fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.includes('/query')) return json({ results: fiches, has_more: false });
    if (u.includes('/pages/') && o.method === 'PATCH') { ecrits.push(u); return json({ object: 'page', id: 'x', properties: {} }); }
    return json({});
  };
  return { fetch, ecrits };
}
// fiches lues et écrites dans Notion (cœur pas branché pendant l'appel), avertissements tus
const sansWarn = async (fn) => { const v = console.warn, b = process.env.SUPABASE_URL; console.warn = () => {}; delete process.env.SUPABASE_URL; try { return await fn(); } finally { console.warn = v; process.env.SUPABASE_URL = b; } };

test('M-2a : documents attendus, recherche en panne → erreur levée (plus « 0 trouvé » noté fait)', async () => {
  const n = notionFiches([fiche('A', ['doca1', 'doca2'])]);
  const etat = /** @type {any} */ ({});
  await sansWarn(() => assert.rejects(avecFetch(n.fetch, () => verifierDocumentsDossiers(async () => { throw new Error('mémoire 503'); }, etat, { budget: 20 })), /mémoire 503/));
  assert.equal(etat.docsCurseur, undefined, 'curseur pas avancé');
  assert.equal(n.ecrits.length, 0);
});

test('F-1 : vérification « déjà rangé » en 429/503 → rien envoyé (pas de doublon « nom 1.pdf »), erreur', async () => {
  for (const st of [429, 503]) {
    const puts = [];
    const fetch = async (url, o = {}) => {
      const u = decodeURIComponent(String(url));
      if (u.includes('?$select=id,name,size,webUrl,file')) return json({ error: { code: 'activityLimitReached' } }, st);
      if (o.method === 'PUT') { puts.push(u); return json({ id: 'n', name: 'x 1.pdf', size: 12 }); }
      return json({}, 404);
    };
    await assert.rejects(avecFetch(fetch, () => envoyerOneDrive('AT', 'X', '2026-12-01 - Facture.pdf', Buffer.alloc(12))), new RegExp(String(st)));
    assert.equal(puts.length, 0);
  }
  // 404 = vraiment absent : envoyé
  const puts = [];
  const fetch = async (url, o = {}) => { const u = decodeURIComponent(String(url)); if (o.method === 'PUT') { puts.push(u); return json({ id: 'n', name: 'f.pdf', size: 12 }); } return json({}, 404); };
  const r = await avecFetch(fetch, () => envoyerOneDrive('AT', 'X', 'f.pdf', Buffer.alloc(12)));
  assert.equal(r.nom, 'f.pdf'); assert.equal(puts.length, 1);
});

// ---------- Famille 3 : filtre ou budget qui saute en silence ----------
const mailPJ = (pieces, opts = {}) => {
  const m = { id: 'M1', subject: opts.sujet || 'TR: Facture plombier Arles', internetMessageId: '<' + (opts.cle || 'a@b') + '>', hasAttachments: true, receivedDateTime: new Date(Date.now() - 3600e3).toISOString(),
    from: { emailAddress: { address: 'ami@exemple.fr', name: 'Ami' } }, bodyPreview: 'voir la pièce jointe' };
  const puts = [];
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('?$select=body')) return opts.corps ? json({}, opts.corps) : json({ body: { content: /html/.test(String((o.headers || {}).Prefer || '')) ? (opts.html || '') : 'voir la pièce jointe' } });
    if (u.includes('/attachments?$select=id,name,size,contentType,isInline')) return json({ value: pieces });
    if (u.endsWith('/$value')) return new Response(Buffer.alloc(9000, 1));
    if (u.includes('?$select=id,name,size,webUrl,file')) return json({}, 404);
    if (o.method === 'PUT') { puts.push(u); return json({ id: 'x', name: u.split('/').pop(), size: 9000 }); }
    return json({}, 404);
  };
  return { m, fetch, puts };
};

test('M-1 : un mail joint (itemAttachment) est listé et rangé en .eml ; le mail n’est noté collecté qu’après', async () => {
  const pieces = [{ '@odata.type': '#microsoft.graph.itemAttachment', id: 'IA', name: 'Facture plombier', size: 250000, contentType: null, isInline: false }];
  const b = mailPJ(pieces);
  const l = await avecFetch(b.fetch, () => listerPJ('AT', 'M1'));
  assert.deepEqual(l.map((x) => x.nom), ['Facture plombier.eml']);
  const etat = /** @type {any} */ ({});
  const r = await avecFetch(b.fetch, () => rangerMailsLMNP('AT', [b.m], etat));
  assert.equal(r.echecs.length, 0);
  assert.equal(b.puts.length, 1);
  assert.match(b.puts[0], /\.eml:\/content/);
  assert.equal(etat.lmnpFaits.length, 1);
  // téléchargement du mail joint impossible → échec dit, mail pas collecté, gardé dans la boîte
  const c = mailPJ(pieces, { cle: 'c@d' });
  const f404 = async (url, o = {}) => (String(url).endsWith('/$value') ? json({}, 404) : c.fetch(url, o));
  const etat2 = /** @type {any} */ ({});
  const r2 = await avecFetch(f404, () => rangerMailsLMNP('AT', [c.m], etat2));
  assert.equal(r2.echecs.length, 1);
  assert.deepEqual(etat2.lmnpFaits, []);
  assert.equal(retenirSansCollecte([{ id: 'M1', vers: 'Perso' }], [c.m], etat2.lmnpFaits).moves.length, 0);
});

test('M-1 : plus de liste d’extensions (.pptx .eml .rtf .odp .pages .7z rangés) ; logos cités dans le mail toujours écartés (audit 4 : pas les petites photos)', async () => {
  for (const nom of ['Contrat signé.pptx', 'Mail du notaire.eml', 'Etat des lieux.rtf', 'Plan.odp', 'Devis.pages', 'Scans.7z', 'Facture.pdf', 'Sans extension']) {
    const b = mailPJ([{ '@odata.type': '#microsoft.graph.fileAttachment', id: 'A', name: nom, size: 90000, contentType: 'application/octet-stream', isInline: false }], { cle: nom });
    const etat = /** @type {any} */ ({});
    const r = await avecFetch(b.fetch, () => rangerMailsLMNP('AT', [b.m], etat));
    assert.equal(b.puts.length, 1, nom + ' rangé'); assert.equal(r.echecs.length, 0);
  }
  const b = mailPJ([
    { '@odata.type': '#microsoft.graph.fileAttachment', id: 'L', name: 'logo.png', size: 4000, contentType: 'image/png', isInline: true, contentId: 'logo1@x' },
    { '@odata.type': '#microsoft.graph.fileAttachment', id: 'S', name: 'signature.jpg', size: 9000, contentType: 'image/jpeg', isInline: false },
    { '@odata.type': '#microsoft.graph.fileAttachment', id: 'P', name: 'ticket.jpg', size: 400000, contentType: 'image/jpeg', isInline: false }], { cle: 'img', html: '<p>Bonjour</p><img src="cid:logo1@x">' });
  const r = await avecFetch(b.fetch, () => rangerMailsLMNP('AT', [b.m], {}));
  assert.equal(b.puts.length, 2, 'le logo cité dans le mail est écarté ; la petite image jointe (pas citée) et la photo du ticket sont rangées');
  assert.deepEqual(r.ignores.map((x) => x.nom), ['logo.png'], 'le logo écarté est dit');
});

test('M-1 : texte du mail illisible → échec (pas de classement sur l’aperçu), mail pas collecté', async () => {
  const b = mailPJ([{ '@odata.type': '#microsoft.graph.fileAttachment', id: 'A', name: 'Facture.pdf', size: 90000, contentType: 'application/pdf', isInline: false }], { corps: 503, cle: 'corps' });
  const etat = /** @type {any} */ ({});
  const r = await avecFetch(b.fetch, () => rangerMailsLMNP('AT', [b.m], etat));
  assert.equal(r.echecs.length, 1); assert.equal(b.puts.length, 0); assert.deepEqual(etat.lmnpFaits, []);
});

test('M-2b : documents attendus à tour de rôle (20 recherches par passage) : chaque fiche finit vérifiée, tourFini seulement au bout', async () => {
  const fiches = [fiche('A', ['doca1', 'doca2', 'doca3', 'doca4', 'doca5', 'doca6']), fiche('B', ['docb1', 'docb2', 'docb3', 'docb4', 'docb5', 'docb6']),
    fiche('C', ['docc1', 'docc2', 'docc3', 'docc4', 'docc5', 'docc6']), fiche('C2', ['docx1', 'docx2', 'docx3', 'docx4', 'docx5', 'docx6']),
    fiche('D', ['urssaf', 'docd2', 'docd3', 'docd4', 'docd5', 'docd6'])];
  const n = notionFiches(fiches);
  const etat = /** @type {any} */ ({});
  const cherche = [];
  let ouvertes = 0, max = 0; // C162 : 3 recherches à la fois
  const chercherFichiers = async (q) => { cherche.push(q); max = Math.max(max, ++ouvertes); await new Promise((ok) => setTimeout(ok, 1)); ouvertes--; return q === 'urssaf' ? [{ nom: 'Attestation urssaf 2026.pdf', dossier: 'X', quand: '2026-12-02 09:00' }] : []; };
  const tours = [];
  for (let p = 1; p <= 3; p++) {
    const avant = cherche.length;
    const r = await sansWarn(() => avecFetch(n.fetch, () => verifierDocumentsDossiers(chercherFichiers, etat, { budget: 20 })));
    assert.ok(cherche.length - avant <= 20, 'budget respecté');
    tours.push(r.tourFini);
    if (r.tourFini) break;
  }
  assert.deepEqual(tours, [false, true], '18 recherches (3 fiches), puis les 2 dernières : tour fini au 2e passage');
  assert.equal(max, 3, 'trois à la fois, pas plus (C162)');
  assert.ok(cherche.includes('urssaf'), 'la fiche du bas est enfin vérifiée');
  assert.equal(n.ecrits.length, 1, 'le document trouvé est coché');
  assert.equal(etat.docsCurseur, undefined, 'tour fini : le prochain repart du début');
});
