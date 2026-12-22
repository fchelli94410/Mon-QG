// Mémoire totale (17/11) : ce qui part dans la base cherchable pour chaque mail, fiche Notion, fichier et discussion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ligneMail, ligneNotion, ligneFichier, ligneDiscussion, memoireActive, SOURCES_DEFAUT } from '../api/_souvenirs.js';

const dossiers = { F1: 'inbox', 'nom:F1': 'Boîte de réception', F2: 'sentitems', 'nom:F2': 'Éléments envoyés', 'nom:F3': 'Sans intérêt', F4: 'deleteditems', 'nom:F4': 'Éléments supprimés' };
const mail = (x) => ({ id: 'AAMk1', subject: 'Facture eau', from: { emailAddress: { name: 'Saur', address: 'factures@saur.example' } }, toRecipients: [{ emailAddress: { name: 'Franck', address: 'moi@example.org' } }], receivedDateTime: '2026-11-10T08:00:00Z', sentDateTime: '2026-11-10T07:59:00Z', parentFolderId: 'F1', body: { content: 'Bonjour,\n\n\nVoici la facture.' }, attachments: [{ name: 'facture-123.pdf' }], webLink: 'https://outlook/x', conversationId: 'CONV', ...x });

test('mail reçu : personnes, pièces jointes, texte et dossier', () => {
  const l = ligneMail(mail(), dossiers);
  assert.equal(l.id, 'mail:AAMk1');
  assert.equal(l.source, 'mail_recu');
  assert.match(l.personnes, /Saur <factures@saur\.example>/);
  assert.match(l.texte, /^Pièces jointes : facture-123\.pdf/);
  assert.match(l.texte, /Voici la facture/);
  assert.equal(l.meta.dossier, 'Boîte de réception');
  assert.deepEqual(l.meta.pieces_jointes, ['facture-123.pdf']);
  assert.equal(l.quand, '2026-11-10T08:00:00Z');
});

test('mail envoyé : rangé comme envoyé, daté de l’envoi', () => {
  const l = ligneMail(mail({ parentFolderId: 'F2' }), dossiers);
  assert.equal(l.source, 'mail_envoye');
  assert.equal(l.quand, '2026-11-10T07:59:00Z');
});

test('pub (« Sans intérêt ») : gardée à part et courte ; mail supprimé marqué', () => {
  const p = ligneMail(mail({ parentFolderId: 'F3', bodyPreview: 'Promo', body: { content: 'x'.repeat(5000) } }), dossiers);
  assert.equal(p.source, 'mail_pub');
  assert.ok(p.texte.length <= 300);
  assert.ok(!SOURCES_DEFAUT.includes('mail_pub'));
  assert.equal(ligneMail(mail({ parentFolderId: 'F4' }), dossiers).meta.supprime, true);
});

test('texte d’un long mail coupé', () => {
  const l = ligneMail(mail({ body: { content: 'mot '.repeat(3000) }, attachments: [] }), dossiers);
  assert.ok(l.texte.length <= 3500);
  assert.ok(l.texte.length > 500);
});

test('mail de plus de 3 ans : début du texte seulement, sujet et lien gardés (25/11, base pleine)', () => {
  const l = ligneMail(mail({ receivedDateTime: '2019-03-01T08:00:00Z', body: { content: 'mot '.repeat(3000) } }), dossiers);
  assert.ok(l.texte.length <= 500);
  assert.match(l.texte, /^Pièces jointes : facture-123\.pdf/);
  assert.equal(l.titre, 'Facture eau');
  assert.equal(l.lien, 'https://outlook/x');
});

const page = (props, x = {}) => ({ id: 'p1', url: 'https://notion/p1', last_edited_time: '2026-11-16T10:00:00.000Z', properties: props, ...x });
const titre = (t) => ({ type: 'title', title: [{ plain_text: t }] });
const texte = (t) => ({ type: 'rich_text', rich_text: [{ plain_text: t }] });
const choix = (t) => ({ type: 'select', select: { name: t } });

test('Notion : fiche de sujet, tâche, journal, relance', () => {
  const f = ligneNotion(page({ 'Élément': titre('Suffren 27'), Type: choix('Projet'), 'Détail': texte('Où on en est : vente le 18/11'), Contact: texte('Sylvain Mirault'), 'Archivé': { type: 'checkbox', checkbox: true } }), 'liste');
  assert.equal(f.source, 'fiche');
  assert.equal(f.id, 'notion:p1');
  assert.match(f.texte, /Détail : Où on en est : vente le 18\/11/);
  assert.equal(f.personnes, 'Sylvain Mirault');
  assert.equal(f.meta.clos, true);
  assert.equal(ligneNotion(page({ 'Élément': titre('Appeler Orange'), Type: choix('Tâche') }), 'liste').source, 'tache');
  const j = ligneNotion(page({ Titre: titre('Décision X'), Type: choix('Décision'), Quand: { type: 'date', date: { start: '2026-11-17' } } }), 'journal');
  assert.equal(j.source, 'journal');
  assert.equal(j.quand, '2026-11-17');
  assert.equal(ligneNotion(page({ Dossier: titre('BRED') }), 'relance').source, 'relance');
});

test('OneDrive : nom et dossier du fichier', () => {
  const l = ligneFichier({ id: 'f9', name: 'Facture Fideliance 00406529.pdf', parentReference: { path: '/drive/root:/LMNP26/Arles' }, lastModifiedDateTime: '2026-11-01T00:00:00Z', webUrl: 'https://od/f9', size: 20480 });
  assert.equal(l.source, 'document');
  assert.equal(l.texte, 'LMNP26/Arles/Facture Fideliance 00406529.pdf');
  assert.equal(l.meta.taille_ko, 20);
});

test('discussion : résumé, faits et échanges cherchables', () => {
  const l = ligneDiscussion({ id: 'd1', titre: 'Trajet Bercy 2', resume: 'Bus 111 puis 24', faits: ['Franck ne veut pas traverser le périph'], echanges: [{ quand: '2026-11-17T07:30:00Z', franck: 'quel bus ?', claude: '111 puis 24' }], sujets: 'Bercy 2', maj: '2026-11-17T07:40:00Z' });
  assert.equal(l.id, 'discussion:d1');
  assert.equal(l.source, 'discussion');
  assert.match(l.texte, /périph/);
  assert.match(l.texte, /Franck : quel bus \?/);
  assert.equal(l.meta.discussion_id, 'd1');
});

test('sans réglages Supabase : mémoire signalée comme pas branchée', () => {
  const avant = [process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY];
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_KEY;
  assert.equal(memoireActive(), false);
  if (avant[0]) process.env.SUPABASE_URL = avant[0];
  if (avant[1]) process.env.SUPABASE_SERVICE_KEY = avant[1];
});

// 17/11 : fil d'une carte (bouton Claude) : la discussion est retenue sous « fil-… » et son dernier point revient à l'appli
test('fil de carte : retenu sous son id, relu par l’appli', async () => {
  const { retenirDiscussion, filsCartes, estFil } = await import('../api/_souvenirs.js');
  assert.ok(estFil('fil-1abc2def3'));
  assert.ok(!estFil('d20261117-abc123') && !estFil('fil-') && !estFil('fil-A B'));
  const base = new Map(), avant = { ...process.env }, vraiFetch = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://faux.supabase.co'; process.env.SUPABASE_SERVICE_KEY = 'x';
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url), table = u.pathname.split('/').pop();
    const rep = (b) => ({ ok: true, status: 200, text: async () => (b === undefined ? '' : JSON.stringify(b)), headers: new Map() });
    if (table !== 'qg_discussions') return rep(undefined);
    if (o.method === 'POST') { for (const d of JSON.parse(o.body)) base.set(d.id, d); return rep(undefined); }
    const id = (u.searchParams.get('id') || '').replace(/^eq\./, '');
    if (id.startsWith('like.')) return rep([...base.values()].filter((d) => d.id.startsWith('fil-')));
    return rep(base.has(id) ? [base.get(id)] : []);
  };
  try {
    const r1 = await retenirDiscussion({ discussion_id: 'fil-1abc2def3', titre: 'voir booking pour bail mobilite', franck: 'on regarde Booking', claude: 'Booking accepte 1 à 10 mois', resume: 'Booking possible en bail mobilité ; reste à créer l’annonce.' });
    assert.equal(r1.discussion_id, 'fil-1abc2def3');
    const r2 = await retenirDiscussion({ discussion_id: 'fil-1abc2def3', franck: 'je crée l’annonce', claude: 'ok', resume: 'Annonce Booking en cours de création.' });
    assert.equal(r2.echanges, 2);
    await retenirDiscussion({ titre: 'autre discussion', resume: 'rien à voir' });
    const fils = await filsCartes();
    assert.deepEqual(Object.keys(fils), ['fil-1abc2def3']);
    assert.equal(fils['fil-1abc2def3'].resume, 'Annonce Booking en cours de création.');
  } finally { globalThis.fetch = vraiFetch; process.env = avant; }
});

test('mémoire sans mots : liste les plus récents (discussions du jour) au lieu de « question vide »', async () => {
  const { chercher } = await import('../api/_souvenirs.js');
  const avant = { url: process.env.SUPABASE_URL, cle: process.env.SUPABASE_SERVICE_KEY, fetch: global.fetch };
  process.env.SUPABASE_URL = 'https://base.example'; process.env.SUPABASE_SERVICE_KEY = 'k';
  const vus = [];
  global.fetch = async (url, o = {}) => { vus.push({ url: String(url), body: o.body }); return new Response(JSON.stringify([{ id: 'discussion:d1', source: 'discussion', titre: 'Accueil', quand: '2026-11-17T18:00:00Z', texte: 'Résumé', meta: {} }]), { status: 200 }); };
  try {
    const r = await chercher('  ', { sources: ['discussion'], depuis: '2026-11-17', jusqua: '2026-11-17' });
    assert.equal(r.length, 1);
    assert.equal(r[0].id, 'discussion:d1');
    assert.equal(r[0].extrait, 'Résumé');
    assert.match(vus[0].url, /qg_memoire\?.*source=in\.\(discussion\)/);
    assert.match(vus[0].url, /quand=gte\.2026-11-17&/);
    assert.match(vus[0].url, /quand=lte\.2026-11-17T23%3A59%3A59\.999Z/);
    assert.match(vus[0].url, /order=quand\.desc/);
    await chercher('Suffren', { jusqua: '2026-11-17' });
    assert.match(vus[1].url, /rpc\/qg_chercher/);
    assert.equal(JSON.parse(vus[1].body).jusqua, '2026-11-17T23:59:59.999Z');
  } finally {
    global.fetch = avant.fetch;
    if (avant.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant.url;
    if (avant.cle === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = avant.cle;
  }
});

test('C185 : au plus 2 recherches à la fois dans la base ; toutes passent, même après une erreur', async () => {
  const { chercher } = await import('../api/_souvenirs.js');
  const avant = { fetch: global.fetch, url: process.env.SUPABASE_URL, cle: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://base.test';
  process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  let ensemble = 0, max = 0;
  const recues = [];
  global.fetch = async (url, o = {}) => {
    if (!/rpc\/qg_chercher/.test(String(url))) return new Response('[]', { status: 200 });
    const { q } = JSON.parse(o.body);
    recues.push(q); max = Math.max(max, ++ensemble);
    await new Promise((ok) => setTimeout(ok, 10));
    ensemble--;
    return q === 'panne' ? new Response('refus', { status: 500 }) : new Response('[]', { status: 200 });
  };
  try {
    const r = await Promise.allSettled(['un', 'panne', 'deux', 'panne', 'trois', 'quatre'].map((q) => chercher(q)));
    assert.deepEqual(r.map((x) => x.status), ['fulfilled', 'rejected', 'fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    assert.equal(max, 2);
    assert.deepEqual(recues, ['un', 'panne', 'deux', 'panne', 'trois', 'quatre']);
    max = 0;
    await Promise.all(['cinq', 'six', 'sept'].map((q) => chercher(q)));
    assert.equal(max, 2, 'les places sont bien rendues, sans en ajouter');
  } finally {
    global.fetch = avant.fetch;
    if (avant.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant.url;
    if (avant.cle === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = avant.cle;
  }
});

test('C185 : recherche coupée par la base = nouvel essai plus court, mais plus aucun après 20 s ; chaque appel a un délai', async (t) => {
  const { chercher } = await import('../api/_souvenirs.js');
  const avant = { fetch: global.fetch, url: process.env.SUPABASE_URL, cle: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://base.test';
  process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  let heure = 1e12, duree = 1000, appels = 0;
  t.mock.method(Date, 'now', () => heure);
  const delais = t.mock.method(AbortSignal, 'timeout', () => new AbortController().signal);
  global.fetch = async (url, o = {}) => {
    appels++; heure += duree;
    assert.ok(o.signal, 'une recherche sans délai pourrait garder sa place pour toujours');
    return new Response('{"code":"57014"}', { status: 500 });
  };
  try {
    await assert.rejects(chercher('alpha bravo charlie delta'), /57014/);
    assert.equal(appels, 4, 'question entière, puis 3, 2 et 1 mots');
    assert.deepEqual(delais.mock.calls.map((c) => c.arguments[0]), [20000, 20000, 20000, 20000]);
    appels = 0; duree = 11000;
    await assert.rejects(chercher('alpha bravo charlie delta'), /57014/);
    assert.equal(appels, 2, 'à 22 s, plus de nouvel essai');
  } finally {
    global.fetch = avant.fetch;
    if (avant.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant.url;
    if (avant.cle === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = avant.cle;
  }
});

test('mail coupé au milieu d’un emoji : aucun demi-caractère (la base refusait tout le lot, synchro bloquée le 17/11)', () => {
  const corps = 'a'.repeat(3498) + '😀😀😀';
  const l = ligneMail({ id: 'm1', subject: 'x', body: { content: corps }, receivedDateTime: '2026-11-17T09:00:00Z' }, {});
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(l)));
  assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(l.texte), false);
});

test('fichiers techniques (code, caches, pages web enregistrées) jamais mis en mémoire', async () => {
  const { fichierTechnique } = await import('../api/_souvenirs.js');
  const f = (path, name) => ({ name, parentReference: { path: '/drive/root:/' + path } });
  assert.equal(fichierTechnique(f('05 - Projets/56.Mon QG appli/code/node_modules/zod', 'index.js')), true);
  assert.equal(fichierTechnique(f('05 - Projets/x/.venv/Lib/site-packages/a', 'b.py')), true);
  assert.equal(fichierTechnique(f('05 - Projets/x/bin/Release', 'System.dll')), true);
  assert.equal(fichierTechnique(f('05 - Projets/51.My Trading IA/ancien/MyTradingIAPro_2026-08-18_3/browser_profile/Default/Code Cache/js', '2552db2ef7ce4cf1_0')), true);
  assert.equal(fichierTechnique(f('02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts', '2025 - Bilan - FCI.pdf')), false);
  assert.equal(fichierTechnique(f('01 - Immobilier/13.SCI & SAS/135.BoostInvest (SCI)/Administratif', '2025 - Bilan - BoostInvest.pdf')), false);
});

test('mémoire : phrase trop longue pour la base (57014) → recommence avec les mots forts (19/11, carte sans mémoire)', async () => {
  const { chercher, motsForts } = await import('../api/_souvenirs.js');
  assert.deepEqual(motsForts('Dupont'), []);
  assert.equal(motsForts("📌 Le contrat pour l'Airbnb de début décembre est-il prêt ?")[0].split(' ').length, 3);
  const avant = { url: process.env.SUPABASE_URL, cle: process.env.SUPABASE_SERVICE_KEY, fetch: global.fetch };
  process.env.SUPABASE_URL = 'https://base.example'; process.env.SUPABASE_SERVICE_KEY = 'k';
  const qs = [];
  global.fetch = async (url, o = {}) => {
    const q = JSON.parse(o.body).q; qs.push(q);
    if (q.split(' ').length > 3) return new Response('{"code":"57014","message":"canceling statement due to statement timeout"}', { status: 500 });
    return new Response(JSON.stringify([{ id: 'notion:f1', source: 'fiche', titre: 'Contrat Airbnb de début décembre', extrait: 'x', meta: {} }]), { status: 200 });
  };
  try {
    const r = await chercher("Le contrat pour l'Airbnb de début décembre est-il prêt ?");
    assert.equal(r[0].id, 'notion:f1');
    assert.equal(qs.length, 2);
    global.fetch = async () => new Response('{"code":"42P01","message":"autre erreur"}', { status: 500 });
    await assert.rejects(chercher('contrat Airbnb décembre voyageuse Londres'), /42P01/);
  } finally {
    global.fetch = avant.fetch;
    if (avant.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = avant.url;
    if (avant.cle === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = avant.cle;
  }
});
