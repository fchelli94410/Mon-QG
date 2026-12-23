// Audit du 04/12/2026 (chaîne mails → pièces jointes → OneDrive → mémoire) : un test par écart corrigé.
// Sans réseau : Outlook, OneDrive et la base (PostgREST) sont simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MOI } from './aide-adresses.js';

process.env.SUPABASE_URL = 'https://faux.supabase.local';
process.env.SUPABASE_SERVICE_KEY = 'cle';
const S = await import('../api/_souvenirs.js');
const { importerScans, variantes, fichierTechnique } = await import('../api/_scans.js');
const PJ = await import('../api/_pj.js');
const { envoisATraiter, gardeFouReponses } = await import('../api/_tri_envois.js');
const { retenirSansCollecte, cleCollecte } = await import('../api/_tri.js');
const { decoderNom, lireZip } = await import('../api/_zip.js');
const { cocherDocuments, entitesDe } = await import('../api/_dossiers.js');
const { fusionner } = await import('../api/_chercher.js');
const { verifierBrouillons, brouillonOublie } = await import('../api/_coeur/brouillons.js');

const avecFetch = async (faux, fn) => { const vrai = globalThis.fetch; globalThis.fetch = /** @type {any} */ (faux); try { return await fn(); } finally { globalThis.fetch = vrai; } };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });

// Base simulée qui applique le schéma docs/schema-memoire.sql : un upsert sans la colonne source est refusé (23502).
function baseSimulee(lignes = {}) {
  const base = new Map(Object.entries(lignes));
  const appels = { ecritures: /** @type {number[]} */ ([]), renommes: /** @type {string[]} */ ([]) };
  const fetch = async (url, o = {}) => {
    url = String(url);
    if (url.includes('/rest/v1/qg_memoire?on_conflict')) {
      const cols = decodeURIComponent(url.split('columns=')[1]).split(',');
      const rows = JSON.parse(o.body);
      appels.ecritures.push(rows.length);
      if (!cols.includes('source')) return json({ code: '23502', message: 'null value in column "source" violates not-null constraint' }, 400);
      if (new Set(rows.map((r) => r.id)).size < rows.length) return json({ code: '21000', message: 'ON CONFLICT DO UPDATE command cannot affect row a second time' }, 400);
      for (const r of rows) base.set(r.id, { ...base.get(r.id), ...r });
      return new Response('', { status: 201 });
    }
    if (url.includes('/rest/v1/qg_memoire?select=id,titre,meta')) return json([{ id: 'fichier:A1', titre: 'Bail Arles.pdf', meta: { dossier: '01 - Immobilier/Arles' } }]);
    if (url.includes(':/children')) return json({ value: [{ id: 'L1', name: 'lot-20261204.json', file: {} }] });
    if (url.includes('/items/L1/content')) return json({ elements: [{ chemin: '01 - Immobilier/Arles/Bail Arles.pdf', texte: 'Bail meublé n° contrat 778899 loyer 650 euros' }, { chemin: '01 - Immobilier/Arles/Bail Arles.pdf', texte: 'Avenant au bail meublé n° contrat 778899' }] });
    if (url.includes('/items/L1') && o.method === 'PATCH') { appels.renommes.push(JSON.parse(o.body).name); return json({}); }
    return json({}, 404);
  };
  return { base, appels, fetch };
}

test('H2 : le texte des scans arrive vraiment en base (source écrite), le lot n’est marqué « fait » qu’après', async () => {
  const b = baseSimulee({ 'fichier:A1': { id: 'fichier:A1', source: 'document', titre: 'Bail Arles.pdf', texte: '01 - Immobilier/Arles/Bail Arles.pdf' } });
  const st = await avecFetch(b.fetch, () => importerScans({ at: 'T', fin: Date.now() + 20000, lire: (p) => S.lireMemoire(p), ecrire: S.ecrire }));
  assert.match(b.base.get('fichier:A1').texte, /778899/);
  assert.equal(b.base.get('fichier:A1').source, 'document');
  assert.deepEqual(b.appels.renommes, ['fait - lot-20261204.json']);
  assert.equal(st.textes, 1, 'deux fois le même fichier dans le lot = une seule ligne, écrite');
});

test('H2 : ligne refusée par la base → ecrire le dit (compte réel + REFUS) et le lot reste à relire', async () => {
  const b = baseSimulee();
  // deux lignes sans source : paquet refusé puis ligne par ligne refusée
  const n = await avecFetch(b.fetch, () => S.ecrire([{ id: 'fichier:X', texte: 'a', meta: {} }, { id: 'fichier:Y', texte: 'b', meta: {} }]));
  assert.equal(n, 0, 'avant : renvoyait 2 alors que rien n’était écrit');
  assert.ok(S.REFUS.n >= 2 && /fichier:/.test(String(S.REFUS.erreur)));
  // importerScans avec une écriture partielle : pas de renommage, erreur signalée
  const vrai = globalThis.fetch;
  const patchs = [];
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    if (String(url).includes(':/children')) return json({ value: [{ id: 'L2', name: 'lot-2.json', file: {} }] });
    if (String(url).endsWith('/items/L2/content')) return json({ elements: [{ chemin: 'A/b.pdf', texte: 'texte assez long pour être gardé' }] });
    if (o.method === 'PATCH') { patchs.push(url); return json({}); }
    return json({}, 404);
  });
  try {
    const st = await importerScans({ at: 'T', fin: Date.now() + 20000, lire: async () => [{ id: 'fichier:B', titre: 'b.pdf', meta: { dossier: 'A' } }], ecrire: async () => 0 });
    assert.equal(patchs.length, 0, 'lot non renommé : relu au prochain passage');
    assert.match(String(st.erreur), /refusée/);
  } finally { globalThis.fetch = vrai; }
});

test('B2 : nom du scan cherché avec et sans espaces doubles, accents composés ou non', () => {
  const v = variantes('Relevé  décembre.pdf'.normalize('NFD'));
  assert.ok(v.includes('Relevé décembre.pdf'.normalize('NFC')));
  assert.ok(v.includes('Relevé  décembre.pdf'.normalize('NFC')));
});

test('H3 : dossier OneDrive avec « % » : plus de plantage, chemin gardé tel quel', () => {
  assert.equal(fichierTechnique({ name: 'a.pdf', parentReference: { path: '/drive/root:/02 - Pro/TVA 20%' } }), false);
  assert.equal(fichierTechnique({ name: 'a.pdf', parentReference: { path: '/drive/root:/x/node_modules%' } }), false);
  assert.equal(fichierTechnique({ name: 'a.js', parentReference: { path: '/drive/root:/projet 100%/node_modules/lib' } }), true);
});

test('B4 : dossiers de Franck nommés Build, dist, Cache ou …_files gardés ; vrais dossiers techniques toujours exclus', () => {
  const t = (path, name = 'plan.pdf') => fichierTechnique({ name, parentReference: { path: '/drive/root:/' + path } });
  assert.equal(t('04 - Quotidien/Build maison'), false);
  assert.equal(t('04 - Quotidien/build'), false);
  assert.equal(t('Clients/Cache'), false);
  assert.equal(t('Photos/Vacances_files'), false, 'un PDF rangé dans un dossier « _files » est un document');
  assert.equal(t('Sites/Page_files', 'script.js'), true, 'morceaux techniques d’une page web enregistrée');
  assert.equal(t('Projet/app/dist'), true);
  assert.equal(t('My Trading/browser_profile/Default/Cache'), true);
  assert.equal(t('Projet/node_modules/x'), true);
  assert.equal(t('Projet/.git/objects'), true);
});

test('H5 : fichiers d’une année = titre OU dossier qui cite l’année, pagination par id gardée', async () => {
  assert.equal(S.filtreAnnees([2025]), 'titre.ilike.*2025*,meta->>dossier.ilike.*2025*');
  const urls = [];
  await avecFetch(async (u) => { urls.push(String(u)); return json([{ id: 'fichier:1', titre: 'Relevé décembre.pdf', lien: 'l', dossier: 'LMNP25/Arles/2025' }]); }, () => S.fichiersDesAnnees([2025], { frais: true }));
  const q = new URL(urls.find((u) => u.includes('/qg_memoire')));
  // 15/12 : les années de la fenêtre sont lues en un seul parcours (même filtre, toutes les années), triées ensuite
  // relecture 15/12 : une expression par champ (titre OU dossier), pas 2 conditions par année
  assert.match(q.searchParams.get('or'), /^\(titre\.match\."\((\d{4}\|)*\d{4}\)",meta->>dossier\.match\."\((\d{4}\|)*\d{4}\)"\)$/);
  assert.ok(q.searchParams.get('or').includes('2025'));
  assert.equal(S.filtreAnnees([2025, 2026]), 'titre.match."(2025|2026)",meta->>dossier.match."(2025|2026)"');
  assert.equal(q.searchParams.get('order'), 'id');
});

test('B5 : liste des fichiers marquée « coupée » au plafond et « pas branchée » sans mémoire (toujours un tableau)', async () => {
  const lignes = Array.from({ length: 1500 }, (_, i) => ({ id: `fichier:${String(i).padStart(5, '0')}`, titre: `f${i} 2026.pdf`, lien: 'l', dossier: 'D' }));
  const l = await avecFetch(async (u) => { const url = new URL(String(u)); const lim = Number(url.searchParams.get('limit')); const apres = url.searchParams.getAll('id').find((x) => x.startsWith('gt.')); const dep = apres ? lignes.findIndex((x) => 'gt.' + x.id === apres) + 1 : 0; return json(lignes.slice(dep, dep + lim)); },
    () => S.fichiersDesAnnees([2026], { frais: true, max: 1000 }));
  assert.ok(Array.isArray(l));
  assert.equal(l.coupee, true);
  const cle = process.env.SUPABASE_SERVICE_KEY;
  delete process.env.SUPABASE_SERVICE_KEY;
  try { const v = await S.fichiersDesAnnees([1999], { frais: true }); assert.ok(Array.isArray(v)); assert.equal(v.length, 0); assert.equal(v.pas_branchee, true); }
  finally { process.env.SUPABASE_SERVICE_KEY = cle; }
});

test('H8 : mail envoyé par Franck puis rangé dans Archive ou un dossier = toujours « envoyé »', () => {
  const dossiers = { F_SENT: 'sentitems', F_ARCH: 'archive', 'nom:F_ARCH': 'Archive', 'nom:F_CPT': 'Comptable' };
  const m = { id: 'X', subject: 'Attestation Urssaf', from: { emailAddress: { name: 'Franck Chelli', address: MOI } }, toRecipients: [{ emailAddress: { address: 'a@fideliance.fr' } }], sentDateTime: '2026-02-03T09:00:00Z', receivedDateTime: '2026-02-03T09:00:01Z' };
  for (const f of ['F_SENT', 'F_ARCH', 'F_CPT']) assert.equal(S.ligneMail({ ...m, parentFolderId: f }, dossiers).source, 'mail_envoye', f);
  assert.equal(S.ligneMail({ ...m, from: { emailAddress: { address: 'a@fideliance.fr' } }, parentFolderId: 'F_ARCH' }, dossiers).source, 'mail_recu');
});

test('H7 : envois classés du plus ancien au plus récent, curseur sur le dernier traité, rien de perdu au-delà de 20', () => {
  const tous = Array.from({ length: 25 }, (_, i) => ({ id: 'm' + (i + 1), sentDateTime: new Date(Date.parse('2026-12-04T08:05:00Z') + i * 60000).toISOString(), toRecipients: [{}] }));
  const melange = tous.slice().reverse();
  const a = envoisATraiter(melange, '2026-12-04T08:00:00Z');
  assert.deepEqual(a.neufs.map((m) => m.id), tous.slice(0, 20).map((m) => m.id));
  assert.equal(a.jusqua, tous[19].sentDateTime);
  const b = envoisATraiter(melange, a.jusqua, 20, a.ids); // audit 2 (F2) : ids vus à la seconde du curseur
  assert.deepEqual(b.neufs.map((m) => m.id), ['m21', 'm22', 'm23', 'm24', 'm25']);
  // mails sans destinataire : le curseur avance quand même (jamais bloqué dessus)
  const c = envoisATraiter([{ id: 'x', sentDateTime: '2026-12-05T08:00:00Z', toRecipients: [] }], '2026-12-04T00:00:00Z');
  assert.deepEqual(c, { neufs: [], jusqua: '2026-12-05T08:00:00Z', ids: ['x'] });
});

test('M8 : plus de 3 réponses d’un coup : les certaines passent une à une, seules les probables sont bloquées', () => {
  const t = (v) => ({ r: {}, rep: {}, v });
  const g = gardeFouReponses([t('certain'), t('probable'), t('certain'), t('probable'), t('probable')]);
  assert.equal(g.appliquer.length, 2);
  assert.ok(g.appliquer.every((x) => x.v === 'certain'));
  assert.equal(g.bloquees, 3);
  assert.deepEqual(gardeFouReponses([t('probable'), t('certain')]).bloquees, 0);
});

test('H9 : collecte des pièces jointes pas faite ce passage → les mails récents avec pièce jointe pas encore collectés ne bougent pas', () => {
  const maint = Date.parse('2026-12-04T12:00:00Z');
  const mails = [
    { id: 'a', hasAttachments: true, receivedDateTime: '2026-12-04T08:00:00Z', internetMessageId: '<a@x>' },
    { id: 'b', hasAttachments: false, receivedDateTime: '2026-12-04T08:00:00Z' },
    { id: 'c', hasAttachments: true, receivedDateTime: '2026-12-04T08:00:00Z', internetMessageId: '<c@x>' },
    { id: 'd', hasAttachments: true, receivedDateTime: '2026-10-01T08:00:00Z', internetMessageId: '<d@x>' }
  ];
  const moves = mails.map((m) => ({ id: m.id, vers: 'IMMO' }));
  const r = retenirSansCollecte(moves, mails, [cleCollecte(mails[2])], maint);
  assert.deepEqual(r.moves.map((x) => x.id), ['b', 'c', 'd']);
  assert.equal(r.retenus, 1);
  const src = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  // audit 2 (G1) : la garde tourne TOUJOURS (collecte partielle), plus seulement quand la collecte n'a pas tourné
  assert.doesNotMatch(src, /if \(!collecteFaite\)/);
  assert.match(src, /retenirSansCollecte\(moves, inbox, L\.etat\.lmnpFaits/);
});

// OneDrive simulé : un fichier « existant » répond à la lecture de son chemin
function oneDrive(existants = {}) {
  const puts = [], ecritsMemoire = [];
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/rest/v1/qg_memoire?on_conflict')) { ecritsMemoire.push(...JSON.parse(o.body)); return new Response('', { status: 201 }); }
    if (u.includes('/rest/v1/qg_memoire?select=id,texte,meta')) return json([]); // audit 2 (M1) : texte des scans déjà lu ? (aucun ici)
    if (u.includes('/attachments?$select=id,name,size,contentType,isInline')) return json({ value: [
      { '@odata.type': '#microsoft.graph.fileAttachment', id: 'a1', name: 'Facture Saur.pdf', size: 8, contentType: 'application/pdf', isInline: false },
      { '@odata.type': '#microsoft.graph.fileAttachment', id: 'a2', name: 'Ticket travaux Arles.jpg', size: 8, contentType: 'image/jpeg', isInline: false },
      { '@odata.type': '#microsoft.graph.fileAttachment', id: 'a3', name: 'Devis plombier.pdf', size: 8, contentType: 'application/pdf', isInline: true },
      { '@odata.type': '#microsoft.graph.fileAttachment', id: 'a4', name: 'image001.png', size: 8, contentType: 'image/png', isInline: true }] });
    if (u.includes('?$select=receivedDateTime')) return json({ receivedDateTime: '2025-12-30T10:00:00Z' });
    if (u.endsWith('/$value')) return new Response(Buffer.from('%PDF-1.4'));
    if (o.method === 'PUT') { const nom = u.split('root:/')[1].split(':/content')[0]; puts.push(nom); return json({ id: 'ID-' + puts.length, name: nom.split('/').pop(), webUrl: 'u', size: 8, parentReference: { path: '/drive/root:/' + nom.split('/').slice(0, -1).join('/') } }); }
    if (u.includes('?$select=id,name,size,webUrl,file')) { const nom = u.split('root:/')[1].split('?')[0]; return existants[nom] ? json({ id: 'E', name: nom.split('/').pop(), size: existants[nom], webUrl: 'w', file: {} }) : json({}, 404); }
    return json({}, 404);
  };
  return { fetch, puts, ecritsMemoire };
}

test('M1 : même nom et même taille déjà dans le dossier = « déjà rangé », rien envoyé en double', async () => {
  const od = oneDrive({ 'LMNP25/Arles/2025-12-30 - Facture Saur.pdf': 8, 'LMNP25/Arles/2025-12-30 - Devis plombier.pdf': 999 });
  const r = await avecFetch(od.fetch, () => PJ.rangerPJ('T', { messageId: 'M', dossier: 'LMNP25/Arles' }));
  assert.deepEqual(r.deja_range, ['2025-12-30 - Facture Saur.pdf']);
  assert.match(r.message, /Déjà rangé/);
  assert.deepEqual(od.puts, ['LMNP25/Arles/2025-12-30 - Devis plombier.pdf'], 'taille différente : vraiment un autre document, envoyé (renommé par OneDrive)');
});

test('M2 : images et logos pas rangés mais listés ; PDF « inline » rangé ; avecImages range aussi les images', async () => {
  const od = oneDrive();
  const r = await avecFetch(od.fetch, () => PJ.rangerPJ('T', { messageId: 'M', dossier: 'D' }));
  assert.deepEqual(r.ranges.map((x) => x.nom), ['2025-12-30 - Facture Saur.pdf', '2025-12-30 - Devis plombier.pdf']);
  assert.deepEqual(r.ignorees.map((x) => x.nom), ['Ticket travaux Arles.jpg', 'image001.png']);
  const od2 = oneDrive();
  const r2 = await avecFetch(od2.fetch, () => PJ.rangerPJ('T', { messageId: 'M', dossier: 'D', avecImages: true }));
  assert.equal(r2.ranges.length, 4);
  const outil = (await import('../api/_outils_notes.js')).OUTILS.find((o) => o.name === 'ranger_piece_jointe');
  assert.ok(outil && outil.inputSchema.properties.avecImages, 'option avecImages proposée à Claude');
});

test('M12 : un fichier rangé est mis en mémoire tout de suite (ligne « fichier: » avec son dossier)', async () => {
  const od = oneDrive();
  await avecFetch(od.fetch, () => PJ.envoyerOneDrive('T', 'LMNP25/Arles', 'Relevé.pdf', Buffer.from('abc')));
  assert.equal(od.ecritsMemoire.length, 1);
  assert.equal(od.ecritsMemoire[0].id, 'fichier:ID-1');
  assert.equal(od.ecritsMemoire[0].source, 'document');
  assert.equal(od.ecritsMemoire[0].meta.dossier, 'LMNP25/Arles');
  assert.doesNotMatch(fs.readFileSync(new URL('../api/_souvenirs.js', import.meta.url), 'utf8'), /toutes les 10 minutes/);
});

test('M3 : au-delà de 5 pièces jointes lues, les autres sont toujours listées (autres_pieces_jointes, non_lues)', async () => {
  const pjs = Array.from({ length: 7 }, (_, i) => ({ '@odata.type': '#microsoft.graph.fileAttachment', id: 'p' + i, name: `doc${i}.pdf`, size: 10, contentType: 'application/pdf', isInline: false }));
  pjs.push({ '@odata.type': '#microsoft.graph.fileAttachment', id: 'w', name: 'note.docx', size: 10, contentType: 'application/msword', isInline: false });
  const r = await avecFetch(async (url) => (String(url).includes('$select=id,name') ? json({ value: pjs }) : json({}, 500)), () => PJ.lirePJ('T', { messageId: 'M' }));
  assert.equal(r.lus.length, 5);
  assert.deepEqual(r.autres_pieces_jointes, ['doc5.pdf', 'doc6.pdf', 'note.docx']);
  assert.equal(r.non_lues, 2);
  const r2 = await avecFetch(async (url) => (String(url).includes('$select=id,name') ? json({ value: [pjs[7]] }) : json({}, 500)), () => PJ.lirePJ('T', { messageId: 'M' }));
  assert.deepEqual(r2.autres_pieces_jointes, ['note.docx']);
});

// PDF minimal avec du vrai texte (police Helvetica), pour la lecture directe
function pdfTexte(texte) {
  const flux = `BT /F1 12 Tf 50 750 Td (${texte}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const pos = [];
  objs.forEach((o, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
test('B3 : PDF à texte : date, émetteur et montant devinés aussi (avant : vides)', async () => {
  const r = /** @type {any} */ (await PJ.lireContenu('application/pdf', pdfTexte('Facture Saur du 15/03/2025 pour le logement d Arles. Total a payer 123,45 EUR merci de votre confiance')));
  assert.equal(r.lu_par, 'texte du PDF (gratuit)');
  assert.equal(r.date, '2025-03-15');
  assert.equal(r.emetteur, 'Saur');
  assert.equal(r.montant, '123,45 €');
  assert.equal(r.type, 'facture');
});

test('M6 : noms de zip du Mac (UTF-8 sans drapeau, NFD) lus en UTF-8 et remis en NFC ; vieux Windows toujours en CP437', () => {
  const mac = Buffer.from('Relevé décembre 2025.pdf'.normalize('NFD'), 'utf8');
  assert.equal(decoderNom(mac, 0), 'Relevé décembre 2025.pdf'.normalize('NFC'));
  assert.equal(decoderNom(Buffer.from('r\x82sum\x82.pdf', 'latin1'), 0), 'résumé.pdf');
  // champ « Unicode Path » (0x7075) : prioritaire
  const nomU = Buffer.from('Équipe.pdf', 'utf8');
  const extra = Buffer.concat([Buffer.from([0x75, 0x70, 5 + nomU.length, 0, 1, 0, 0, 0, 0]), nomU]);
  assert.equal(decoderNom(Buffer.from('Equipe.pdf'), 0, extra), 'Équipe.pdf');
  assert.equal(typeof lireZip, 'function');
});

test('M7 : un fichier de Chelsy ne coche plus la ligne d’une fiche FCI (société ou bien exigé dans le nom ou le dossier)', () => {
  const fiche = (soc) => ({ documents: [{ libelle: 'Attestation Urssaf ' + soc, mots: ['attestation', 'urssaf'], recu: false }], histo: [] });
  const fi = [{ nom: '2026-02-03 - Attestation Urssaf 2025 - Chelsy Invest.pdf', quand: '2026-02-03' }];
  assert.deepEqual(cocherDocuments(fiche('FCI'), fi).coches, []);
  assert.deepEqual(cocherDocuments(fiche('Chelsy'), fi).coches, ['Attestation Urssaf Chelsy']);
  // société seulement dans le titre de la fiche : refus si le fichier nomme une AUTRE société
  const sans = { documents: [{ libelle: 'Attestation Urssaf', mots: ['attestation', 'urssaf'], recu: false }], histo: [] };
  assert.deepEqual(cocherDocuments(sans, fi, '2026-02-04', 'Dossier prêt FCI').coches, []);
  assert.deepEqual(cocherDocuments(sans, [{ nom: 'Attestation Urssaf 2025.pdf', quand: '2026-02-03' }], '2026-02-04', 'Dossier prêt FCI').coches, ['Attestation Urssaf']);
  assert.deepEqual(entitesDe('Relevé - Montévrain'), ['montevrain']);
});

test('M11 : liste coupée dite (« au moins N ») quand une page est pleine ou plus de 20 résultats', () => {
  const page = (n, p = 'x') => ({ status: 'fulfilled', value: Array.from({ length: n }, (_, i) => ({ lien: p + i })) });
  const a = fusionner('OneDrive', ['q'], [page(25)], 25);
  assert.match(a.liste_coupee, /au moins 25/);
  assert.equal(a.resultats.length, 20);
  assert.equal(fusionner('Notion', ['q'], [page(3)], 15).liste_coupee, undefined);
  assert.match(fusionner('Mémoire', ['q', 'r'], [page(12, 'a'), page(12, 'b')], 15).liste_coupee, /au moins 24/);
  const src = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  assert.ok((src.match(/mailChoisi = mailVu\(l\[0\]\)/g) || []).length === 2, 'le mail pris seul est toujours montré (ranger et lire)');
});

test('M13 : brouillon de demande pas envoyé depuis plus de 2 jours → une seule question, jamais répétée', async () => {
  const maint = Date.parse('2026-12-04T12:00:00Z');
  const etats = { 'brouillon:IMM1': { tache: 't', titre: 'Demander l’attestation Urssaf', cree: '2026-12-01T09:00:00Z' }, 'brouillon:IMM2': { tache: 't2', titre: 'Récent', cree: '2026-12-04T09:00:00Z' } };
  const questions = [];
  const c = /** @type {any} */ ({
    base: { etats: async (p) => Object.fromEntries(Object.entries(etats).filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])), etatEcrire: async (k, v) => { etats[k] = v; } },
    poserQuestion: async (q) => { questions.push(q); return { question: { id: 'q' } }; }
  });
  const brouillon = async () => json({ isDraft: true });
  const b1 = await avecFetch(brouillon, () => verifierBrouillons(c, 'T', { maintenant: maint }));
  assert.equal(b1.oublies, 1);
  assert.equal(questions.length, 1);
  assert.match(questions[0].texte, /pas encore envoyé/);
  assert.equal(questions[0].action.type, 'info');
  await avecFetch(brouillon, () => verifierBrouillons(c, 'T', { maintenant: maint + 86400000 }));
  assert.equal(questions.length, 1, 'jamais deux fois pour le même brouillon');
  assert.equal(brouillonOublie({ cree: '2026-12-01T00:00:00Z', traite: 'x' }, maint), false);
});

test('M14 : le journal GitHub de la synchro n’affiche plus la réponse entière (texte de la base), seulement des compteurs', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/memoire.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /echo "\$i : \$R"/);
  assert.match(y, /COMPTEURS=/);
  assert.match(y, /R=\$\(bash scripts\/lire-qg\.sh[^\n]*op=attentes/, 'la réponse des attentes est filtrée avant affichage');
});
