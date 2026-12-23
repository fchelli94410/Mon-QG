// Lot mails-recherche-1 (23/12/2026) : l'outil « memoire » cherche et lit les mails directement dans Outlook, corbeille comprise.
// Faux Outlook qui lit vraiment la recherche écrite par le code (mots, AND / OR, participants:, attachment:, dates). Rien de réel.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, JOURNAL } from './faux.js';

const AVANT = { ...process.env }, FETCH = global.fetch;
// réglages inventés, un par un (aucune vraie valeur)
for (const [nom, v] of [['NOTION_TOKEN', 'faux'], ['APP_PASSWORD', 'mdp'], ['NOTION_JOURNAL_ID', JOURNAL], ['MICROSOFT_CLIENT_ID', '11111111-2222-3333-4444-555555555555'],
  ['MICROSOFT_CLIENT_SECRET', 'faux'], ['SUPABASE_URL', 'https://base.test'], ['SUPABASE_SERVICE_KEY', 'cle']]) process.env[nom] = v;
const T = await import('../api/_tri.js');
const S = await import('../api/_souvenirs.js');
const D = await import('../api/_mails_direct.js');
const X = await import('../api/_recherche_directe.js');
const { RE_MES_ADRESSES } = await import('../api/_config.js');
const PROFIL = (await import('node:fs')).readFileSync(new URL('../config/profil.json', import.meta.url), 'utf8');
const MOI = (PROFIL.match(/[\w.+-]+@[\w.-]+\.\w+/g) || []).find((a) => RE_MES_ADRESSES.test(a)) || 'moi@exemple.fr';
after(() => { global.fetch = FETCH; for (const k of Object.keys(process.env)) if (!(k in AVANT)) delete process.env[k]; Object.assign(process.env, AVANT); });

const pli = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DOSSIERS = { recus: 'inbox', envoyes: 'sentitems', corb: 'deleteditems', pub: 'junkemail', brouillons: 'drafts', 'nom:recus': 'Boîte de réception', 'nom:envoyes': 'Éléments envoyés', 'nom:corb': 'Éléments supprimés', 'nom:pub': 'Courrier indésirable', 'nom:brouillons': 'Brouillons', 'nom:arch': 'Archive' };
let W;
const il = (jours, h = '10:00:00Z') => new Date(Date.parse(new Date(Date.now() - jours * 86400000).toISOString().slice(0, 10) + 'T' + h)).toISOString().replace('.000Z', 'Z');
let numero = 0;
const mail = (o) => {
  const quand = o.quand || il(10), id = o.id || `AAkA-fixe-${String(++numero).padStart(12, '0')}`;
  const m = { id, subject: o.objet || 'Sujet', from: { emailAddress: { name: o.nom || 'Paul Alpha', address: o.de || 'paul@alpha.fr' } }, toRecipients: (o.a || [MOI]).map((x) => ({ emailAddress: { name: '', address: x } })), ccRecipients: (o.cc || []).map((x) => ({ emailAddress: { name: x.split('@')[0], address: x } })),
    receivedDateTime: quand, sentDateTime: o.envoye || quand, parentFolderId: o.dossier || 'recus', conversationId: o.conv || 'conv-' + id, webLink: 'https://outlook.test/' + id, isDraft: !!o.brouillon,
    bodyPreview: String(o.texte || '').slice(0, 255), body: { contentType: 'text', content: o.texte || '' }, hasAttachments: !!(o.pieces || []).length };
  W.mails.push({ m, pieces: o.pieces || [] }); return m;
};
/** Lit la recherche comme Outlook : mots en étoile, propriétés, dates ; refuse tout ce qui n'a pas la forme attendue. */
function repond(kql, x) {
  const { m, pieces } = x, gens = [m.from, ...m.toRecipients, ...m.ccRecipients].map((p) => `${p.emailAddress.name} ${p.emailAddress.address}`).join(' ');
  const debute = (texte, mot) => { const t = pli(texte); const s = pli(mot.replace(/\*$/, '')); return mot.includes('@') ? t.includes(s) : t.split(/[^a-z0-9]+/).some((w) => (mot.endsWith('*') ? w.startsWith(s) : w === s)); };
  return kql.split(' AND ').every((bout) => {
    const p = /^(received|sent)(>=|<=)(\d{4}-\d\d-\d\d)$/.exec(bout);
    if (p) { const j = (p[1] === 'sent' ? m.sentDateTime : m.receivedDateTime).slice(0, 10); return p[2] === '>=' ? j >= p[3] : j <= p[3]; }
    const g = /^\((.+)\)$/.exec(bout); assert.ok(g, 'groupe illisible : ' + bout);
    return g[1].split(' OR ').some((t) => { assert.ok(/^(participants:|attachment:)?[\p{L}\p{N}@._%+-]+\*?$/u.test(t), 'mot refusé : ' + t); return t.startsWith('participants:') ? debute(gens, t.slice(13)) : t.startsWith('attachment:') ? pieces.some((n) => debute(n, t.slice(11))) : debute(`${m.subject} ${m.body.content} ${gens}`, t); });
  });
}
const rep = (v, status = 200, headers = {}) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status, headers });
async function outlook(url, o) {
  const u = new URL(url), chemin = u.pathname.replace('/v1.0', ''), q = u.searchParams;
  assert.ok((o.method || 'GET') === 'GET' || chemin === '/me/translateExchangeIds', 'lecture seule dans Outlook');
  W.graph.push({ chemin, methode: o.method || 'GET', url: decodeURIComponent(url), entetes: o.headers });
  W.front++; W.maxFront = Math.max(W.maxFront, W.front);
  try {
    await new Promise((ok, ko) => { const t = setTimeout(ok, W.lenteur); if (o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); ko(new Error('délai')); }); });
    if (W.panne) { const r = W.panne({ chemin, q, n: W.graph.length }); if (r) return r; }
    if (chemin === '/me/translateExchangeIds') { const id = JSON.parse(o.body).inputIds[0]; return W.fixes[id] ? rep({ value: [{ targetId: W.fixes[id] }] }) : rep({}, 403); }
    const un = /^\/me\/messages\/(.+)$/.exec(chemin);
    if (un) { const x = W.mails.find((y) => y.m.id === decodeURIComponent(un[1])); return x ? rep({ ...x.m, attachments: x.pieces.map((name) => ({ name })) }) : rep({ error: { code: 'ErrorItemNotFound' } }, 404); }
    assert.match(chemin, /^\/me\/(mailFolders\/(deleteditems|sentitems)\/)?messages$/);
    let l = W.mails.filter((x) => (/deleteditems/.test(chemin) ? x.m.parentFolderId === 'corb' : /sentitems/.test(chemin) ? x.m.parentFolderId === 'envoyes' : !W.sansCorbeille || x.m.parentFolderId !== 'corb'));
    const s = q.get('$search'), f = q.get('$filter');
    if (s) { assert.ok(!f && !q.get('$orderby'), 'jamais $search avec $filter ou $orderby'); assert.match(s, /^"[^"]*"$/); const kql = s.slice(1, -1); if (W.dateRefusee && /received|sent/.test(kql)) return rep({}, 400); if (W.dateVide && /received|sent/.test(kql)) l = []; l = l.filter((x) => repond(kql, x) && !W.invisibles.has(x.m.id)); }
    if (f) for (const b of f.split(' and ')) { const [, c, op, v] = /^(\w+) (ge|le) (.+)$/.exec(b); l = l.filter((x) => (op === 'ge' ? Date.parse(x.m[c]) >= Date.parse(v) : Date.parse(x.m[c]) <= Date.parse(v))); }
    l.sort((a, b) => Date.parse(b.m.sentDateTime) - Date.parse(a.m.sentDateTime));
    const top = Number(q.get('$top'));
    assert.ok(!/body(,|$)/.test(q.get('$select')), 'la liste ne demande pas le texte des mails');
    return rep({ value: l.slice(0, top).map((x) => { const { body, ...m } = x.m; return m; }), ...(l.length > top ? { '@odata.nextLink': 'https://graph.microsoft.com/suite' } : {}) });
  } finally { W.front--; }
}
async function base(url, o) {
  const u = decodeURIComponent(url), corps = o.body ? JSON.parse(o.body) : null;
  W.base.push({ methode: o.method || 'GET', url: u, corps });
  if (W.basePanne && W.basePanne(u)) return rep('{"code":"57014"}', 500);
  if (/rpc\/qg_chercher/.test(u)) { // comme la vraie fonction : aussi les éléments qui n'ont qu'un des mots, notés moins de 2 points
    const mots = corps.q.toLowerCase().split(/[^\p{L}\p{N}@._-]+/u).filter((w) => w.length > 1), a = (x, w) => pli(`${x.titre} ${x.texte} ${x.personnes}`).includes(pli(w));
    // note : un seul mot dans le titre donne déjà plus de 2 points dans la vraie base (mesuré), donc la note ne prouve rien
    return rep(W.copie.filter((x) => corps.sources.includes(x.source) && (!corps.depuis || x.quand >= corps.depuis) && (!corps.jusqua || x.quand <= corps.jusqua) && mots.some((w) => a(x, w)))
      .map((x) => ({ ...x, texte: undefined, extrait: x.texte, score: mots.every((w) => a(x, w)) ? 3 : 2.5 })).sort((x, y) => y.score - x.score).slice(0, corps.limite));
  }
  if (/qg_etat\?/.test(u)) return rep(/cle=eq\.mails$/.test(u) && W.dossiers ? [{ valeur: { dossiers: W.dossiers }, maj: 'x' }] : []);
    const eq = /[?&]id=eq\.([^&]+)/.exec(u), dans = /[?&]id=in\.\(([^)]*)\)/.exec(u), src = /source=in\.\(([^)]*)\)/.exec(u);
  const plein = /[?&]or=\(tsv\.fts\(french\)\."([^"]*)",and\(/.exec(u), voulus = plein && plein[1].split(' & ').map((w) => /^\(?'([^']+)':\*/.exec(w)[1]);
  if (/tsv/.test(u)) assert.ok(plein, 'filtre de mots illisible : ' + u);
  const borne = (op) => (new RegExp(`quand=${op}\\.([^&]+)`).exec(u) || [])[1], de = borne('gte'), jusque = borne('lte');
  let l = W.copie.filter((x) => (!voulus || voulus.every((w) => pli(`${x.titre} ${x.texte} ${x.personnes}`).split(/[^a-z0-9@._\/-]+/).some((t) => t.startsWith(w)))) && (!de || x.quand >= de) && (!jusque || x.quand <= jusque) && (!eq || x.id === eq[1]) && (!dans || dans[1].includes('"' + x.id + '"')) && (!src || src[1].split(',').includes(x.source)) && (!/fiche_id=not\.is\.null/.test(u) || x.fiche_id));
  assert.ok(!['PATCH', 'DELETE', 'PUT'].includes(o.method), 'rien d’écrit dans la base');
  const max = Number((/[?&]limit=(\d+)/.exec(u) || [])[1] || 1e9);
  return rep([...l].sort((x, y) => String(y.quand).localeCompare(String(x.quand))).slice(0, max));
}
beforeEach(async () => {
  W = { mails: [], copie: [], graph: [], base: [], dossiers: DOSSIERS, fixes: {}, invisibles: new Set(), lenteur: 0, front: 0, maxFront: 0 };
  delete process.env.QG_MAILS_DIRECT;
  installer(creerMonde()); T.oublierJetons(); D.oublierDossiers(); await T.garderConnexion('rt-test');
  const notion = global.fetch;
  global.fetch = async (url, o = {}) => (String(url).startsWith('https://graph.microsoft.com/') ? outlook(String(url), o) : String(url).startsWith('https://base.test/') ? base(String(url), o) : notion(url, o));
});
const copier = (m, plus = {}) => { const l = { ...S.ligneMail(m, DOSSIERS), ...plus }; W.copie.push(l); return l; };
const objets = (r) => r.resultats.map((x) => x.titre);
const cherches = () => W.graph.filter((x) => /\$search/.test(x.url)).map((x) => /\$search="([^"]*)"/.exec(x.url)[1]);
const MAILS = ['mail_recu', 'mail_envoye'];

test('nom sans date : boîte et corbeille, titre ou personnes d’abord, puis les plus récents ; un mail à la corbeille est marqué ; aucun doublon', async () => {
  mail({ objet: 'Divers', texte: 'on a parlé de Bravo hier', quand: il(3) });
  mail({ objet: 'Devis Bravo', quand: il(30) });
  mail({ objet: 'Réponse', de: 'luc@bravo.fr', nom: 'Luc', quand: il(20) });
  mail({ objet: 'Bravo jeté', dossier: 'corb', quand: il(5) });
  const r = await X.chercherDirect('Bravo', { sources: MAILS });
  assert.deepEqual(objets(r), ['Bravo jeté', 'Réponse', 'Devis Bravo', 'Divers']);
  assert.equal(r.resultats[0].infos.supprime, true);
  assert.deepEqual([r.complet, r.avertissement], [true, null]);
  assert.match(r.resultats[0].lien_pc, /op=ouvrirmail/);
  assert.match(r.resultats[0].quand, /^\d{4}-\d\d-\d\d 10:00$/, 'heure universelle, même format que la copie');
  W.sansCorbeille = true; // Outlook qui ne met pas la corbeille dans la première recherche
  assert.ok(objets(await X.chercherDirect('Bravo', { sources: MAILS })).includes('Bravo jeté'));
  assert.ok(W.graph.filter((x) => /messages/.test(x.chemin)).every((x) => /IdType="ImmutableId"/.test(x.entetes.Prefer)), 'identifiant fixe demandé à chaque appel');
  assert.ok(W.graph.every((x) => x.methode === 'GET'), 'lecture seule');
});

test('dossier lié : fiche_id lu dans la base par identifiants exacts ; lecture ratée : mail rendu et avertissement ; ancien identifiant jamais relié par devinette', async () => {
  const m = mail({ objet: 'Bail Bravo' });
  copier(m, { fiche_id: 'fiche-1' });
  copier({ ...m, id: 'AAMk-ancien-000000000001' }, { fiche_id: 'fiche-2', quand: il(400) });
  let r = await X.chercherDirect('bail', { sources: MAILS });
  assert.equal(r.resultats[0].infos.fiche_id, 'fiche-1');
  W.basePanne = (u) => /fiche_id=not/.test(u);
  r = await X.chercherDirect('bail', { sources: MAILS });
  assert.deepEqual(r.resultats.map((x) => !!x.note), [false, true], 'le vieux mail vient de la copie'); assert.match(r.avertissement, /liens avec les dossiers non lus/);
});

test('signes et opérateurs : jamais lus comme une commande ; rien que des signes = aucun appel ; accents, tirets, adresse et numéro gardés', async () => {
  assert.deepEqual(D.motsDe('"Alpha" (from:paul) AND NOT bravo* OR'), ['alpha', 'from', 'paul', 'and', 'not', 'bravo', 'or']);
  assert.deepEqual(D.motsDe('l\'échéance de Saint-Maurice, a.b@c.fr, F-2025-12'), ['a.b@c.fr', 'échéance', 'saint', 'maurice', '2025', '12']);
  assert.deepEqual(D.motsDe('-paul@x.fr +a@b.fr "x\\y'), ['paul@x.fr', 'a@b.fr']);
  assert.equal(D.requete(['factures', 'a.b@c.fr']), '(facture* OR participants:facture* OR attachment:facture*) AND (a.b@c.fr OR participants:a.b@c.fr)');
  const r = await X.chercherDirect('? " ( a )', { sources: MAILS });
  assert.deepEqual([r.resultats, r.complet, W.graph.length], [[], true, 0]);
  mail({ objet: 'L’échéance de Saint-Maurice', a: ['a.b@c.fr'], de: MOI, dossier: 'envoyes', texte: 'facture F-2025-12' });
  assert.equal((await X.chercherDirect('l\'échéance Saint-Maurice a.b@c.fr F-2025-12', { sources: MAILS })).resultats.length, 1);
});

test('nom seulement en copie, mot seulement dans une pièce jointe, pluriel demandé', async () => {
  mail({ objet: 'Point', cc: ['charlie@delta.fr'], texte: 'bonjour' });
  mail({ objet: 'Document', texte: 'ci-joint', pieces: ['Attestation Echo.pdf'] });
  mail({ objet: 'Votre facture', texte: 'merci' });
  assert.deepEqual(objets(await X.chercherDirect('charlie', { sources: MAILS })), ['Point']);
  const r = await X.chercherDirect('attestation echo', { sources: MAILS });
  assert.deepEqual(r.resultats[0].infos.pieces_jointes, ['Attestation Echo.pdf']); assert.match(r.resultats[0].extrait, /Attestation Echo\.pdf/);
  assert.deepEqual(objets(await X.chercherDirect('factures', { sources: MAILS })), ['Votre facture']);
});

test('phrase longue : essais plus courts, arrêt dès que ça trouve, 4 au plus, et « recherche élargie » à un seul mot', async () => {
  mail({ objet: 'Résiliation' });
  const r = await X.chercherDirect('Le contrat résiliation internet Zoulou est-il prêt', { sources: MAILS });
  assert.deepEqual(objets(r), ['Résiliation']); assert.match(r.avertissement, /recherche élargie au mot « résiliation »/);
  assert.ok(new Set(cherches()).size <= 4);
});

test('mot très courant : 100 lus par dossier, jamais présenté comme complet ; plus de résultats que la limite = incomplet aussi', async () => {
  for (let i = 0; i < 120; i++) mail({ objet: 'Lettre Bravo ' + i, quand: il(2 + i / 10) });
  let r = await X.chercherDirect('bravo', { sources: MAILS, limite: 50 });
  assert.deepEqual([r.resultats.length, r.complet], [50, false]); assert.match(r.avertissement, /liste coupée/);
  W.mails.splice(20);
  r = await X.chercherDirect('bravo', { sources: MAILS, limite: 5 });
  assert.deepEqual([r.resultats.length, r.complet], [5, false]);
  assert.equal((await X.chercherDirect('bravo', { sources: MAILS, limite: 20 })).complet, true);
  W.mails.length = 0; for (let i = 0; i < 100; i++) mail({ objet: 'Zoulou ' + i, quand: il(2 + i / 10) });
  assert.equal((await X.chercherDirect('zoulou', { sources: ['mail_envoye'] })).complet, false, '100 lus sans suite = liste coupée');
});

test('période : filtre élargi d’un jour puis relu ici ; journée J entière ; refus (400) ou vide : même recherche sans date', async () => {
  mail({ objet: 'Bravo veille', quand: '2026-03-09T23:30:00Z' }); mail({ objet: 'Bravo soir', quand: '2026-03-12T22:59:00Z' }); mail({ objet: 'Bravo après', quand: '2026-03-13T00:10:00Z' });
  const o = { sources: MAILS, depuis: '2026-03-10', jusqua: '2026-03-12' };
  let r = await X.chercherDirect('bravo', o);
  assert.deepEqual([objets(r), r.complet], [['Bravo soir'], true]);
  assert.match(cherches()[0], / AND received>=2026-03-09 AND received<=2026-03-13$/);
  for (const k of ['dateRefusee', 'dateVide']) { W[k] = true; r = await X.chercherDirect('bravo', o); assert.deepEqual([objets(r), r.complet], [['Bravo soir'], true], k); W[k] = false; }
  assert.match((W.graph.length = 0, await X.chercherDirect('bravo', { ...o, sources: ['mail_envoye'] }), cherches()[0]), /sent>=2026-03-09/);
  W.dateVide = true; for (let i = 0; i < 101; i++) mail({ objet: 'Bravo récent', quand: il(1) });
  r = await X.chercherDirect('bravo', o);
  assert.deepEqual([objets(r), r.complet], [[], false], 'pas lu jusqu’au début de la période : « rien » n’est pas sûr');
});

test('sans question : les plus récents de la période, par liste triée', async () => {
  mail({ objet: 'Ancien', quand: il(20) }); mail({ objet: 'Hier', quand: il(3) }); mail({ objet: 'Avant-hier', quand: il(4) });
  const r = await X.chercherDirect('', { sources: ['mail_recu'], depuis: il(6).slice(0, 10) });
  assert.deepEqual([objets(r), cherches().length], [['Hier', 'Avant-hier'], 0]);
});

test('sources : envoyé rangé dans Archive = envoyé ; publicité seulement si demandée ; brouillon jamais ; dossier inconnu dit', async () => {
  mail({ objet: 'Bravo envoyé', de: MOI, a: ['x@bravo.fr'], dossier: 'arch' }); mail({ objet: 'Bravo pub', dossier: 'pub' });
  mail({ objet: 'Bravo brouillon', brouillon: true }); mail({ objet: 'Bravo brouillon 2', dossier: 'brouillons' }); mail({ objet: 'Bravo profond', dossier: 'zzz' });
  assert.deepEqual(objets(await X.chercherDirect('bravo', { sources: ['mail_envoye'] })), ['Bravo envoyé']);
  const r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual(objets(r).sort(), ['Bravo envoyé', 'Bravo profond']);
  assert.equal(r.resultats.find((x) => /profond/.test(x.titre)).infos.dossier, 'dossier inconnu');
  assert.deepEqual(objets(await X.chercherDirect('bravo', { sources: ['mail_pub'] })), ['Bravo pub']);
});

test('recherche mélangée : les deux listes alternées, limite comprise ; documents seuls : aucun appel à Outlook', async () => {
  for (let i = 0; i < 6; i++) { mail({ objet: 'Bravo mail ' + i, quand: il(3 + i) }); W.copie.push({ id: 'fichier:' + i, source: 'document', titre: 'Bravo fichier ' + i, texte: '', personnes: '', quand: il(3), meta: {} }); }
  const r = await X.chercherDirect('bravo', { limite: 8 });
  assert.deepEqual(r.resultats.map((x) => x.source === 'document'), [false, true, false, true, false, true, false, true]);
  assert.deepEqual([r.complet], [false]);
  W.graph.length = 0;
  const d = await X.chercherDirect('bravo', { sources: ['document'] });
  assert.deepEqual([d.resultats.length, d.complet, W.graph.length], [6, true, 0]);
});

test('extrait : pris autour des mots, dans 3 500 caractères ; infos gardées', async () => {
  mail({ objet: 'Réponse', texte: 'x'.repeat(3) + ' bla'.repeat(5000) + ' votre dossier Bravo est accepté ' + 'fin '.repeat(50), conv: 'c1' });
  const r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.match(r.resultats[0].extrait, /Bravo est accepté/); assert.ok(r.resultats[0].extrait.length <= 400);
  assert.equal(r.resultats[0].infos.conv, 'c1'); assert.equal(r.resultats[0].infos.dossier, 'Boîte de réception'); assert.ok(r.resultats[0].infos.mail_id);
});

test('mail tout juste arrivé, pas encore visible dans la recherche : pris dans la copie, sans doublon', async () => {
  const neuf = mail({ objet: 'Bravo tout neuf', quand: il(0, '00:01:00Z') }), vu = mail({ objet: 'RE: Bravo vu', quand: il(1) });
  W.invisibles.add(neuf.id); copier(neuf); copier({ ...vu, id: 'AAMk-ancien-000000000002' });
  const r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual(objets(r), ['Bravo tout neuf', 'RE: Bravo vu']);
  W.basePanne = (u) => /rpc|tsv/.test(u);
  const p = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual([objets(p), p.complet], [['RE: Bravo vu'], false]);
});

test('pannes : réponse illisible, jeton absent, 503, copie en panne aussi', async () => {
  copier(mail({ objet: 'Bravo copie' })); W.mails.length = 0;
  for (const panne of [() => rep({ rien: 1 }), () => rep('{"value":[{"id":'), () => rep('', 503, { 'retry-after': '60' }), () => rep({}, 401)]) {
    W.panne = panne; const r = await X.chercherDirect('bravo', { sources: MAILS });
    assert.deepEqual([objets(r), r.complet], [['Bravo copie'], false]); assert.match(r.avertissement, /copie de l’appli/);
  }
  W.basePanne = (u) => /rpc|tsv/.test(u); await assert.rejects(X.chercherDirect('bravo', { sources: MAILS }), (e) => /mémoire 500$/.test(e.message) && !/57014|bravo/i.test(e.message)); W.basePanne = null;
  W.panne = null; T.oublierJetons(); const f = global.fetch; global.fetch = async (u, o) => (/login\.microsoft/.test(String(u)) ? rep({ error: 'invalid_grant' }, 400) : f(u, o));
  const r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Bravo copie'], false]); assert.match(r.avertissement, /Outlook à reconnecter/);
});

test('une seule des deux recherches ratée : l’autre est rendue, dite incomplète', async () => {
  mail({ objet: 'Bravo' });
  W.panne = ({ chemin }) => (/deleteditems/.test(chemin) ? rep({}, 500) : null);
  let r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Bravo'], false]); assert.match(r.avertissement, /corbeille : non lu/);
  W.panne = ({ chemin }) => (chemin === '/me/messages' ? rep({}, 500) : null);
  r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual([r.resultats, r.complet], [[], false]); assert.match(r.avertissement, /boîte : non lu/);
});

test('saturé : un seul nouvel essai après l’attente demandée ; jamais plus de 2 appels à la fois ; échéance dépassée = incomplet', async () => {
  mail({ objet: 'Bravo' }); let refus = 1;
  W.panne = () => (refus-- > 0 ? rep('', 429, { 'retry-after': '0' }) : null);
  assert.equal((await X.chercherDirect('bravo', { sources: MAILS })).complet, true);
  W.panne = null; W.lenteur = 5; W.maxFront = 0;
  await Promise.all(['bravo', 'alpha', 'paul', 'sujet'].map((q) => X.chercherDirect(q, { sources: MAILS })));
  assert.equal(W.maxFront, 2);
  const r = await X.chercherDirect('bravo', { sources: MAILS, fin: Date.now() - 1 });
  assert.equal(r.complet, false); assert.match(r.avertissement, /délai dépassé/);
});

test('pièces jointes non lues = incomplet ; dossiers absents de la base : relus dans Outlook, sinon dit', async () => {
  mail({ objet: 'Bravo', pieces: ['a.pdf'] });
  W.panne = ({ chemin }) => (/messages\/./.test(chemin) ? rep({}, 500) : null);
  const r = await X.chercherDirect('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Bravo'], false]); assert.match(r.avertissement, /texte et pièces jointes non lus pour 1 mail/);
  W.dossiers = null; D.oublierDossiers(); W.panne = ({ chemin }) => (/^\/me\/mailFolders(\/[^/]+)?$/.test(chemin) ? rep({}, 500) : null);
  const nl = await X.chercherDirect('bravo', { sources: MAILS }); assert.match(nl.avertissement, /dossiers non lus/); assert.equal(nl.complet, false);
  D.oublierDossiers(); W.panne = ({ chemin }) => (/^\/me\/mailFolders\/inbox$/.test(chemin) ? rep({ id: 'recus', displayName: 'Boîte relue' }) : /^\/me\/mailFolders(\/[^/]+)?$/.test(chemin) ? rep({ value: [] }) : null);
  assert.equal((await X.chercherDirect('bravo', { sources: MAILS })).resultats[0].infos.dossier, 'Boîte relue');
});

test('lire un mail entier : Outlook d’abord ; absent, déplacé, injoignable et introuvable ne se confondent jamais', async () => {
  const m = mail({ objet: 'Bravo entier', texte: 'mot '.repeat(1500), pieces: ['b.pdf'] });
  let e = await X.lireDirect('mail:' + m.id);
  assert.ok(e.texte.length > 5000 && /b\.pdf/.test(e.texte) && e.lien_pc && !e.avertissement);
  copier({ ...m, id: 'AAkA-fixe-parti-0001' });
  assert.match((await X.lireDirect('mail:AAkA-fixe-parti-0001')).avertissement, /^absent d’Outlook/);
  assert.equal(await X.lireDirect('mail:AAkA-fixe-jamais-001'), null);
  copier({ ...m, id: 'AAMk-ancien-deplace-01' }); // même objet, même minute : retrouvé
  e = await X.lireDirect('mail:AAMk-ancien-deplace-01'); assert.equal(e.id, 'mail:' + m.id);
  copier({ ...m, id: 'AAMk-ancien-perdu-0001', subject: 'Autre objet' });
  assert.match((await X.lireDirect('mail:AAMk-ancien-perdu-0001')).avertissement, /peut-être déplacé/);
  W.fixes['AAMk-ancien-connu-0001'] = m.id; assert.equal((await X.lireDirect('mail:AAMk-ancien-connu-0001')).titre, 'Bravo entier');
  copier({ ...m, id: 'AQMk-ancien-perdu-0002', subject: 'Encore un autre' }); // autre forme d'ancien identifiant
  assert.match((await X.lireDirect('mail:AQMk-ancien-perdu-0002')).avertissement, /peut-être déplacé/);
  assert.equal((await X.lireDirect('mail:AQMk-ancien-sans-copie')).non_verifie, true);
  for (const s of [503, 429, 401]) {
    W.panne = ({ chemin }) => (/messages/.test(chemin) ? rep('', s, { 'retry-after': '60' }) : null);
    assert.match((await X.lireDirect('mail:AAkA-fixe-parti-0001')).avertissement, /Outlook n’a pas répondu/);
    e = await X.lireDirect('mail:AAkA-fixe-sans-copie'); assert.equal(e.non_verifie, true); assert.equal(e.avertissement, 'mail non vérifié, Outlook injoignable');
  }
});

test('retour arrière QG_MAILS_DIRECT=non : tout relit la copie, comme avant, sans appel à Outlook', async () => {
  process.env.QG_MAILS_DIRECT = 'non'; copier(mail({ objet: 'Bravo copie' })); W.graph.length = 0;
  const r = await X.chercherDirect('bravo', {}), e = await X.lireDirect(W.copie[0].id);
  assert.deepEqual([objets(r), r.complet, e.titre, W.graph.length], [['Bravo copie'], false, 'Bravo copie', 0]);
  assert.match(r.avertissement, /90 jours/);
});


test('mail supprimé pour de bon : trouvé dans la copie, sur toute la période, dit comme tel ; copie non lue = incomplet ; jumeaux gardés', async () => {
  const parti = mail({ objet: 'Contrat Tango signé', quand: il(700) }); copier(parti); W.mails.length = 0;
  let r = await X.chercherDirect('contrat tango', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet, r.resultats[0].note], [['Contrat Tango signé'], true, 'copie de l’appli, non vu dans cette recherche Outlook']);
  assert.equal(new Set(cherches()).size, 1, 'la copie a tous les mots : pas de recherche plus vague');
  assert.doesNotMatch(W.base.find((x) => /tsv/.test(x.url)).url, /quand=gte/, 'pas seulement les deux derniers jours');
  mail({ objet: 'Alerte Tango', de: 'a@un.fr', quand: il(9) }); copier({ ...mail({ objet: 'Alerte Tango', de: 'b@deux.fr', quand: il(9) }), id: 'AAMk-ancien-jumeau-0001' }); W.mails.pop();
  assert.equal((await X.chercherDirect('alerte tango', { sources: MAILS })).resultats.length, 2, 'même objet, même minute, autre expéditeur : deux mails');
  // relecture, G1 : la copie n'a qu'un des mots (noté plus de 2 par la base) : elle n'empêche pas d'élargir et n'est pas montrée à la place
  W.mails.length = W.copie.length = 0; mail({ objet: 'Résiliation internet' }); W.copie.push({ id: 'mail:tango', source: 'mail_recu', titre: 'Tango', texte: '', personnes: 'P <p@x.fr>', quand: il(3), meta: {} });
  r = await X.chercherDirect('tango résiliation internet', { sources: MAILS }); assert.deepEqual(objets(r), ['Résiliation internet']); assert.match(r.avertissement, /recherche élargie/);
  W.mails.length = 0;
  W.basePanne = (u) => /rpc|tsv/.test(u); mail({ objet: 'Tango là' });
  r = await X.chercherDirect('tango', { sources: MAILS }); assert.deepEqual([objets(r), r.complet], [['Tango là'], false]); assert.match(r.avertissement, /copie non recoupée/);
});

test('copie pleine = liste coupée ; filtre de la base : tous les mots, français ou simples', async () => {
  for (let i = 0; i < 60; i++) W.copie.push({ id: 'mail:x' + i, source: 'mail_recu', titre: 'Uniforme ' + i, texte: '', personnes: 'P <p@x.fr>', quand: il(20 + i), meta: {} });
  assert.equal((await X.chercherDirect('uniforme', { sources: MAILS, limite: 50 })).complet, false);
  mail({ objet: 'Uniforme victor' });
  const r = await X.chercherDirect('uniforme victor', { sources: MAILS }); assert.deepEqual([objets(r), r.complet], [['Uniforme victor'], true]);
  assert.equal(X.filtreMots(['échéances', 'a.b@c.fr']), `(tsv.fts(french)."('echeance':* | 'echeances':*) & 'a.b@c.fr':*",and(or(tsv.fts(french)."('echeance':* | 'echeances':*)",tsv.fts(simple)."('echeance':* | 'echeances':*)"),or(tsv.fts(french)."'a.b@c.fr':*",tsv.fts(simple)."'a.b@c.fr':*")))`);
  assert.match(X.filtreMots(['travaux', 'cœur']), /\('travau':\* \| 'travaux':\*\) & 'coeur':\*/); // « travaux » est rangé « traval » : le mot entier est demandé aussi
  assert.match(X.filtreMots(['12']), /^\(tsv\.fts\(french\)\."\('12':\* \| '-12':\*\)"/);
});

test('vieux mail au texte retiré de la copie : trouvé par un mot de son texte, lu en entier ; Outlook injoignable = dit', async () => {
  const m = mail({ objet: 'Votre dossier', texte: 'bonjour, le compteur whisky a été relevé', quand: il(300) });
  copier(m, { texte: '', meta: { mail_id: m.id, texte_retire: true } });
  const r = await X.chercherDirect('compteur whisky', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Votre dossier'], true]); assert.match(r.resultats[0].extrait, /compteur whisky/); assert.equal(r.resultats[0].infos.garder_texte, undefined);
  let e = await X.lireDirect('mail:' + m.id); assert.match(e.texte, /whisky/); assert.ok(!e.meta.texte_retire);
  W.panne = () => rep('', 503, { 'retry-after': '60' });
  e = await X.lireDirect('mail:' + m.id); assert.match(e.avertissement, /n’a pas répondu.*90 jours/);
});

test('envoyés seuls : cherchés aussi dans les éléments envoyés, jamais noyés dans les reçus', async () => {
  for (let i = 0; i < 100; i++) mail({ objet: 'Xray ' + i, quand: il(2) });
  mail({ objet: 'Xray envoyé', de: MOI, a: ['x@y.fr'], dossier: 'envoyes', quand: il(40) });
  for (const q of ['xray', '']) { const r = await X.chercherDirect(q, { sources: ['mail_envoye'] }); assert.deepEqual([objets(r), r.complet], [['Xray envoyé'], false], q); }
});

test('mot dans une pièce jointe, texte long coupé, identifiant refusé', async () => {
  const m = mail({ objet: 'Papier', texte: 'z'.repeat(13000), pieces: ['Yankee.pdf'] });
  const r = await X.chercherDirect('yankee', { sources: MAILS }); assert.match(r.resultats[0].extrait, /^\[mot trouvé dans les personnes, le titre ou une pièce jointe\]/);
  const e = await X.lireDirect('mail:' + m.id); assert.equal(e.texte_coupe, true); assert.match(e.avertissement, /texte coupé, suite dans Outlook/);
  W.graph.length = W.base.length = 0;
  for (const id of ['mail:', 'mail:..', 'mail:../me?x=aaaaaaaaaaaaaaaa', 'mail:court']) assert.equal((await X.lireDirect(id)).invalide, true, id);
  assert.deepEqual([W.graph.length, W.base.length], [0, 0]);
});

test('outil memoire : phrases finales justes, durée rendue, 25 secondes au plus, rien de privé au journal', async () => {
  const outil = (await import('../api/_outils_notes.js')).OUTILS.find((x) => x.name === 'memoire'), dits = []; const vrais = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...a) => dits.push(a.join(' '));
  try {
    let r = await outil.run({ question: 'introuvableici', sources: MAILS });
    assert.deepEqual([r.trouve, r.complet, r.avertissement], [0, true, undefined]); assert.match(r.consigne, /^Rien avec ces mots dans Outlook/); assert.ok(r.duree_ms >= 0); assert.match(r.portee, /vaut pour les mails encore dans Outlook.*peut manquer/);
    mail({ objet: 'Secretdelta' }); r = await outil.run({ question: 'secretdelta', sources: MAILS });
    assert.doesNotMatch(r.consigne, /90 jours|incomplète/);
    W.panne = () => rep({}, 500); r = await outil.run({ question: 'secretdelta', sources: MAILS });
    assert.deepEqual([r.trouve, r.complet], [0, false]); assert.match(r.consigne, /^Non vérifié/); assert.doesNotMatch(r.consigne, /Rien avec ces mots/); assert.match(r.avertissement, /Outlook 500.*90 jours/);
    assert.equal((await outil.run({ id: 'mail:..' })).identifiant_invalide, true);
    assert.doesNotMatch(dits.join('\n'), /secretdelta/i);
  } finally { Object.assign(console, vrais); }
});

test('les autres lecteurs gardent la copie : chercher() et elementComplet() n’appellent jamais Outlook', async () => {
  const l = copier(mail({ objet: 'Bravo copie' })); W.graph.length = 0;
  assert.equal((await S.chercher('bravo', { sources: MAILS })).length, 1); assert.equal((await S.elementComplet(l.id)).titre, 'Bravo copie');
  assert.equal(W.graph.length, 0);
  const { execFileSync } = await import('node:child_process');
  const lecteurs = execFileSync('grep', ['-rlE', '_recherche_directe|_mails_direct', 'api', 'robots', 'scripts'], { encoding: 'utf8' }).trim().split('\n').sort();
  assert.deepEqual(lecteurs, ['api/_mails_direct.js', 'api/_outils_aides.js', 'api/_recherche_directe.js']);
});

test('jamais complet à tort : suite annoncée, plus de 10 mots, panne en élargissant, fiches coupées ou non lues, date ou source inconnue', async () => {
  mail({ objet: 'Bravo' });
  W.panne = ({ chemin, q }) => (chemin === '/me/messages' && q.get('$search') ? rep({ value: [], '@odata.nextLink': 'https://graph.microsoft.com/suite' }) : null);
  assert.equal((await X.chercherDirect('bravo', { sources: MAILS })).complet, false, 'page courte avec une suite');
  W.panne = null; mail({ objet: 'un1 deux2 trois3 quatre4 cinq5 six6 sept7 huit8 neuf9 dix10' });
  let r = await X.chercherDirect('un1 deux2 trois3 quatre4 cinq5 six6 sept7 huit8 neuf9 dix10 onze11', { sources: MAILS }); assert.deepEqual([r.resultats.length, r.complet], [1, false]);
  let n = 0; W.panne = ({ chemin }) => (/messages$/.test(chemin) && ++n > 2 ? rep({}, 500) : null);
  r = await X.chercherDirect('zebre yack', { sources: MAILS }); assert.deepEqual([r.resultats, r.complet], [[], false]); assert.match(r.avertissement, /élargie non faite \(Outlook 500\)/);
  n = 0; W.panne = ({ chemin }) => (/messages$/.test(chemin) && ++n > 2 && /deleted/.test(chemin) ? rep({}, 500) : null);
  r = await X.chercherDirect('zebre bravo', { sources: MAILS }); assert.equal(r.complet, false); assert.match(r.avertissement, /corbeille : non lu/);
  W.panne = null; for (let i = 0; i < 20; i++) W.copie.push({ id: 'fichier:' + i, source: 'document', titre: 'Bravo ' + i, texte: '', personnes: '', quand: il(3), meta: {} });
  for (const sources of [['document'], ['document', 'mail_recu']]) { r = await X.chercherDirect('bravo', { sources }); assert.equal(r.complet, false); assert.match(r.avertissement, /les premiers seulement/); }
  W.basePanne = (u) => /rpc/.test(u); r = await X.chercherDirect('bravo', {}); assert.deepEqual([objets(r), r.complet], [['Bravo'], false]); assert.match(r.avertissement, /documents non lus \(mémoire 500\)/); W.basePanne = null;
  await assert.rejects(X.chercherDirect('bravo', { depuis: 'hier' }), /date illisible/); await assert.rejects(X.chercherDirect('bravo', { depuis: '12/05/2025' }), /date illisible/); await assert.rejects(X.chercherDirect('bravo', { jusqua: 'mai 2025' }), /date illisible/); await assert.rejects(X.chercherDirect('bravo', { sources: ['mails'] }), /source inconnue/);
});

test('appels : un seul nouvel essai, arrêt dès que ça trouve, 8 secondes par appel ; une réponse cassée ne laisse sortir aucun texte', async () => {
  mail({ objet: 'Contrat internet' }); W.panne = ({ chemin }) => (/messages/.test(chemin) ? rep('', 429, { 'retry-after': '0' }) : null);
  await X.chercherDirect('bravo', { sources: MAILS }); assert.equal(W.graph.filter((x) => /messages/.test(x.chemin)).length, 4, '2 lieux, 2 essais chacun');
  W.panne = null; W.graph.length = 0; await X.chercherDirect('contrat internet zoulou', { sources: MAILS }); assert.equal(new Set(cherches()).size, 2); // 3 mots, puis 2 : trouvé, jamais 1 seul
  W.graph.length = 0; await X.chercherDirect('contrat internet', { sources: MAILS }); assert.equal(new Set(cherches()).size, 1);
  assert.equal(D.APPEL_MS, 8000); assert.match((await import('node:fs')).readFileSync('api/_mails_direct.js', 'utf8'), /AbortSignal\.timeout\(Math\.min\(APPEL_MS, reste\)\)/);
  const m = mail({ objet: 'Privé' }); copier(m); W.panne = () => rep('{"id": Mot de passe zorglub');
  for (const x of [await X.chercherDirect('bravo', { sources: MAILS }), await X.lireDirect('mail:' + m.id)]) { assert.match(x.avertissement, /réponse d’Outlook illisible/); assert.doesNotMatch(JSON.stringify(x), /zorglub|JSON/); }
});

test('mail entier : brouillon jamais rendu ; ancien identifiant avec deux jumeaux = pas deviné ; nom avec virgule reconnu ; texte coupé à 12 000', async () => {
  const b = mail({ objet: 'Brouillon', brouillon: true }); assert.equal(await X.lireDirect('mail:' + b.id), null);
  const m = mail({ objet: 'Jumeau', nom: 'ALPHA, Paul', texte: 'z'.repeat(13000) }), vieux = { ...m, id: 'AAMk-ancien-jumeau-0002' }; copier(vieux);
  const e = await X.lireDirect('mail:' + vieux.id); assert.equal(e.id, 'mail:' + m.id); assert.ok(e.texte.length <= 12001 && e.texte.length > 11900);
  assert.equal((await X.chercherDirect('jumeau', { sources: MAILS })).resultats.length, 1, 'nom avec virgule : même mail, une seule ligne');
  mail({ objet: 'Jumeau', nom: 'ALPHA, Paul' }); assert.match((await X.lireDirect('mail:' + vieux.id)).avertissement, /peut-être déplacé/);
});

test('outil : échéance de 25 s donnée à la recherche et à l’état, mise à jour bornée au temps restant', async () => {
  const code = (await import('node:fs')).readFileSync('api/_outils_notes.js', 'utf8');
  assert.match(code, /chercherDirect\(a\.question, \{ \.\.\.a, fin: debut \+ 25000 \}\), etatVite\(debut \+ 25000\)/);
  assert.match(code, /const reste = Math\.min\(40000, 55000 - \(Date\.now\(\) - debut\)\);\s+if \(reste > 5000\) waitUntil\(synchroniser\(\{ budgetMs: reste \}\)/);
  W.lenteur = 400; const t = Date.now(), r = await X.chercherDirect('bravo', { sources: MAILS, fin: Date.now() + 150 }).catch((e) => e);
  assert.ok(Date.now() - t < 1500); assert.ok(r instanceof Error || r.complet === false);
});

test('mail effacé d’Outlook dont le mot est à l’intérieur d’une adresse ou d’un numéro : trouvé par la recherche habituelle ; approchant : montré, dit, jamais complet', async () => {
  W.copie.push({ id: 'mail:op', source: 'mail_recu', titre: 'Votre commande 2025/123', texte: '', personnes: 'Service <noreply@operateur.fr>', quand: il(50), meta: {} });
  for (const q of ['operateur', 'commande 123']) { const r = await X.chercherDirect(q, { sources: MAILS }); assert.deepEqual([r.resultats.length, r.complet], [1, true], q); }
  let r = await X.chercherDirect('commande zoulou', { sources: MAILS }); assert.deepEqual([r.resultats.length, r.complet], [1, false]); assert.match(r.avertissement, /approchants de la copie : pas tous les mots/);
  mail({ objet: 'Commande zoulou' }); r = await X.chercherDirect('commande zoulou', { sources: MAILS }); assert.deepEqual([objets(r), r.complet], [['Commande zoulou'], true]); assert.match(r.avertissement, /ne sont pas montrés/);
});

test('mots : signes accrochés gardés, restes d’emoji retirés ; fiches seules à la limite = il peut en rester', async () => {
  assert.deepEqual(D.motsDe('1️⃣ devis กรุงเทพ'), ['devis', 'กรุงเทพ']);
  for (let i = 0; i < 15; i++) W.copie.push({ id: 'fichier:' + i, source: 'document', titre: 'Bravo ' + i, texte: '', personnes: '', quand: il(3), meta: {} });
  let r = await X.chercherDirect('bravo', {}); assert.deepEqual([r.resultats.length, r.complet], [15, false]); assert.match(r.avertissement, /les premiers seulement/);
  process.env.QG_MAILS_DIRECT = 'non'; for (let i = 0; i < 15; i++) copier(mail({ objet: 'Bravo m' + i }));
  r = await X.chercherDirect('bravo', { sources: MAILS }); assert.match(r.avertissement, /liste coupée/); assert.doesNotMatch(r.avertissement, /fiches/);
});
