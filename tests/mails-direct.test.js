// Lot mails-direct-1 (23/12/2026) : les mails sont cherchés et lus directement dans Outlook, corbeille comprise.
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
  W.graph.push({ chemin, methode: o.method || 'GET', url: decodeURIComponent(url), entetes: o.headers });
  W.front++; W.maxFront = Math.max(W.maxFront, W.front);
  try {
    await new Promise((ok, ko) => { const t = setTimeout(ok, W.lenteur); if (o.signal) o.signal.addEventListener('abort', () => { clearTimeout(t); ko(new Error('délai')); }); });
    if (W.panne) { const r = W.panne({ chemin, q, n: W.graph.length }); if (r) return r; }
    if (chemin === '/me/translateExchangeIds') { const id = JSON.parse(o.body).inputIds[0]; return W.fixes[id] ? rep({ value: [{ targetId: W.fixes[id] }] }) : rep({}, 403); }
    const un = /^\/me\/messages\/(.+)$/.exec(chemin);
    if (un) { const x = W.mails.find((y) => y.m.id === decodeURIComponent(un[1])); return x ? rep({ ...x.m, attachments: x.pieces.map((name) => ({ name })) }) : rep({ error: { code: 'ErrorItemNotFound' } }, 404); }
    assert.match(chemin, /^\/me\/(mailFolders\/deleteditems\/)?messages$/);
    let l = W.mails.filter((x) => (/deleteditems/.test(chemin) ? x.m.parentFolderId === 'corb' : !W.sansCorbeille || x.m.parentFolderId !== 'corb'));
    const s = q.get('$search'), f = q.get('$filter');
    if (s) { assert.ok(!f && !q.get('$orderby'), 'jamais $search avec $filter ou $orderby'); assert.match(s, /^"[^"]*"$/); const kql = s.slice(1, -1); if (W.dateRefusee && /received|sent/.test(kql)) return rep({}, 400); if (W.dateVide && /received|sent/.test(kql)) l = []; l = l.filter((x) => repond(kql, x) && !W.invisibles.has(x.m.id)); }
    if (f) for (const b of f.split(' and ')) { const [, c, op, v] = /^(\w+) (ge|le) (.+)$/.exec(b); l = l.filter((x) => (op === 'ge' ? Date.parse(x.m[c]) >= Date.parse(v) : Date.parse(x.m[c]) <= Date.parse(v))); }
    l.sort((a, b) => Date.parse(b.m.sentDateTime) - Date.parse(a.m.sentDateTime));
    const top = Number(q.get('$top'));
    return rep({ value: l.slice(0, top).map((x) => x.m), ...(l.length > top ? { '@odata.nextLink': 'https://graph.microsoft.com/suite' } : {}) });
  } finally { W.front--; }
}
async function base(url, o) {
  const u = decodeURIComponent(url), corps = o.body ? JSON.parse(o.body) : null;
  W.base.push({ methode: o.method || 'GET', url: u, corps });
  if (W.basePanne && W.basePanne(u)) return rep('{"code":"57014"}', 500);
  if (/rpc\/qg_chercher/.test(u)) return rep(W.copie.filter((x) => corps.sources.includes(x.source) && (!corps.depuis || x.quand >= corps.depuis) && corps.q.toLowerCase().split(/\s+/).every((w) => pli(`${x.titre} ${x.texte} ${x.personnes}`).includes(pli(w)))).slice(0, corps.limite).map((x) => ({ ...x, extrait: x.texte })));
  if (/qg_etat\?/.test(u)) return rep(/cle=eq\.mails$/.test(u) && W.dossiers ? [{ valeur: { dossiers: W.dossiers }, maj: 'x' }] : []);
  if (/qg_memoire\?on_conflict/.test(u)) { if (W.refus) return rep([]); for (const l of corps) W.copie.push(l); return rep(corps.map((l) => ({ id: l.id }))); }
  const eq = /[?&]id=eq\.([^&]+)/.exec(u), dans = /[?&]id=in\.\(([^)]*)\)/.exec(u), src = /source=in\.\(([^)]*)\)/.exec(u);
  let l = W.copie.filter((x) => (!eq || x.id === eq[1]) && (!dans || dans[1].includes('"' + x.id + '"')) && (!src || src[1].split(',').includes(x.source)) && (!/fiche_id=not\.is\.null/.test(u) || x.fiche_id));
  if (o.method === 'PATCH') { l.forEach((x) => Object.assign(x, corps)); return rep(l.map((x) => ({ id: x.id }))); }
  return rep(l);
}
beforeEach(async () => {
  W = { mails: [], copie: [], graph: [], base: [], dossiers: DOSSIERS, fixes: {}, invisibles: new Set(), lenteur: 0, front: 0, maxFront: 0 };
  delete process.env.QG_MAILS_DIRECT;
  installer(creerMonde()); T.oublierJetons(); D.oublierDossiers(); D.oublierPieces(); await T.garderConnexion('rt-test');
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
  const r = await S.chercherAvecEtat('Bravo', { sources: MAILS });
  assert.deepEqual(objets(r), ['Bravo jeté', 'Réponse', 'Devis Bravo', 'Divers']);
  assert.equal(r.resultats[0].infos.supprime, true);
  assert.deepEqual([r.complet, r.panne, r.avertissement], [true, false, null]);
  assert.match(r.resultats[0].lien_pc, /op=ouvrirmail/);
  assert.match(r.resultats[0].quand, /^\d{4}-\d\d-\d\d 10:00$/, 'heure universelle, même format que la copie');
  W.sansCorbeille = true; // Outlook qui ne met pas la corbeille dans la première recherche
  assert.ok(objets(await S.chercherAvecEtat('Bravo', { sources: MAILS })).includes('Bravo jeté'));
  assert.ok(W.graph.filter((x) => /messages/.test(x.chemin)).every((x) => /IdType="ImmutableId"/.test(x.entetes.Prefer)), 'identifiant fixe demandé à chaque appel');
  assert.ok(W.graph.every((x) => x.methode === 'GET'), 'lecture seule');
});

test('dossier lié : fiche_id lu dans la base par identifiants exacts ; lecture ratée : mail rendu et avertissement ; ancien identifiant jamais relié par devinette', async () => {
  const m = mail({ objet: 'Bail Bravo' });
  copier(m, { fiche_id: 'fiche-1' });
  copier({ ...m, id: 'AAMk-ancien-000000000001' }, { fiche_id: 'fiche-2', quand: il(400) });
  let r = await S.chercherAvecEtat('bail', { sources: MAILS });
  assert.equal(r.resultats[0].infos.fiche_id, 'fiche-1');
  W.basePanne = (u) => /fiche_id=not/.test(u);
  r = await S.chercherAvecEtat('bail', { sources: MAILS });
  assert.equal(r.resultats.length, 1); assert.match(r.avertissement, /liens avec les dossiers non lus/);
});

test('signes et opérateurs : jamais lus comme une commande ; rien que des signes = aucun appel ; accents, tirets, adresse et numéro gardés', async () => {
  assert.deepEqual(D.motsDe('"Alpha" (from:paul) AND NOT bravo* OR'), ['alpha', 'from', 'paul', 'and', 'not', 'bravo', 'or']);
  assert.deepEqual(D.motsDe('l\'échéance de Saint-Maurice, a.b@c.fr, F-2025-12'), ['a.b@c.fr', 'échéance', 'saint', 'maurice', '2025', '12']);
  assert.equal(D.requete(['factures', 'a.b@c.fr']), '(facture* OR participants:facture* OR attachment:facture*) AND (a.b@c.fr OR participants:a.b@c.fr)');
  const r = await S.chercherAvecEtat('? " ( a )', { sources: MAILS });
  assert.deepEqual([r.resultats, r.complet, W.graph.length], [[], true, 0]);
  mail({ objet: 'L’échéance de Saint-Maurice', a: ['a.b@c.fr'], de: MOI, dossier: 'envoyes', texte: 'facture F-2025-12' });
  assert.equal((await S.chercherAvecEtat('l\'échéance Saint-Maurice a.b@c.fr F-2025-12', { sources: MAILS })).resultats.length, 1);
});

test('nom seulement en copie, mot seulement dans une pièce jointe, pluriel demandé', async () => {
  mail({ objet: 'Point', cc: ['charlie@delta.fr'], texte: 'bonjour' });
  mail({ objet: 'Document', texte: 'ci-joint', pieces: ['Attestation Echo.pdf'] });
  mail({ objet: 'Votre facture', texte: 'merci' });
  assert.deepEqual(objets(await S.chercherAvecEtat('charlie', { sources: MAILS })), ['Point']);
  const r = await S.chercherAvecEtat('attestation echo', { sources: MAILS });
  assert.deepEqual(r.resultats[0].infos.pieces_jointes, ['Attestation Echo.pdf']); assert.match(r.resultats[0].extrait, /Attestation Echo\.pdf/);
  assert.deepEqual(objets(await S.chercherAvecEtat('factures', { sources: MAILS })), ['Votre facture']);
});

test('phrase longue : essais plus courts, arrêt dès que ça trouve, 4 au plus, et « recherche élargie » à un seul mot', async () => {
  mail({ objet: 'Résiliation' });
  const r = await S.chercherAvecEtat('Le contrat résiliation internet Zoulou est-il prêt', { sources: MAILS });
  assert.deepEqual(objets(r), ['Résiliation']); assert.match(r.avertissement, /recherche élargie au mot « résiliation »/); assert.equal(r.elargi, true);
  assert.ok(new Set(cherches()).size <= 4);
  W.graph.length = 0;
  assert.deepEqual(objets(await S.chercherAvecEtat('contrat résiliation internet', { sources: MAILS, elargir: false })), []);
  assert.equal(new Set(cherches()).size, 1);
});

test('mot très courant : 100 lus par dossier, jamais présenté comme complet ; plus de résultats que la limite = incomplet aussi', async () => {
  for (let i = 0; i < 120; i++) mail({ objet: 'Lettre Bravo ' + i, quand: il(2 + i / 10) });
  let r = await S.chercherAvecEtat('bravo', { sources: MAILS, limite: 50 });
  assert.deepEqual([r.resultats.length, r.complet, r.panne], [50, false, false]); assert.match(r.avertissement, /liste coupée/);
  W.mails.splice(20);
  r = await S.chercherAvecEtat('bravo', { sources: MAILS, limite: 5 });
  assert.deepEqual([r.resultats.length, r.complet], [5, false]);
  assert.equal((await S.chercherAvecEtat('bravo', { sources: MAILS, limite: 20 })).complet, true);
});

test('période : filtre élargi d’un jour puis relu ici ; journée J entière ; refus (400) ou vide : même recherche sans date', async () => {
  mail({ objet: 'Bravo veille', quand: '2026-03-09T23:30:00Z' }); mail({ objet: 'Bravo soir', quand: '2026-03-12T22:59:00Z' }); mail({ objet: 'Bravo après', quand: '2026-03-13T00:10:00Z' });
  const o = { sources: MAILS, depuis: '2026-03-10', jusqua: '2026-03-12' };
  let r = await S.chercherAvecEtat('bravo', o);
  assert.deepEqual([objets(r), r.complet], [['Bravo soir'], true]);
  assert.match(cherches()[0], / AND received>=2026-03-09 AND received<=2026-03-13$/);
  for (const k of ['dateRefusee', 'dateVide']) { W[k] = true; r = await S.chercherAvecEtat('bravo', o); assert.deepEqual([objets(r), r.complet], [['Bravo soir'], true], k); W[k] = false; }
  assert.match((W.graph.length = 0, await S.chercherAvecEtat('bravo', { ...o, sources: ['mail_envoye'] }), cherches()[0]), /sent>=2026-03-09/);
  W.dateVide = true; for (let i = 0; i < 101; i++) mail({ objet: 'Bravo récent', quand: il(1) });
  r = await S.chercherAvecEtat('bravo', o);
  assert.deepEqual([objets(r), r.complet], [[], false], 'pas lu jusqu’au début de la période : « rien » n’est pas sûr');
});

test('sans question : les plus récents de la période, par liste triée', async () => {
  mail({ objet: 'Ancien', quand: il(20) }); mail({ objet: 'Hier', quand: il(3) }); mail({ objet: 'Avant-hier', quand: il(4) });
  const r = await S.chercherAvecEtat('', { sources: ['mail_recu'], depuis: il(6).slice(0, 10) });
  assert.deepEqual([objets(r), cherches().length], [['Hier', 'Avant-hier'], 0]);
});

test('sources : envoyé rangé dans Archive = envoyé ; publicité seulement si demandée ; brouillon jamais ; dossier inconnu dit', async () => {
  mail({ objet: 'Bravo envoyé', de: MOI, a: ['x@bravo.fr'], dossier: 'arch' }); mail({ objet: 'Bravo pub', dossier: 'pub' });
  mail({ objet: 'Bravo brouillon', brouillon: true }); mail({ objet: 'Bravo brouillon 2', dossier: 'brouillons' }); mail({ objet: 'Bravo profond', dossier: 'zzz' });
  assert.deepEqual(objets(await S.chercherAvecEtat('bravo', { sources: ['mail_envoye'] })), ['Bravo envoyé']);
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual(objets(r).sort(), ['Bravo envoyé', 'Bravo profond']);
  assert.equal(r.resultats.find((x) => /profond/.test(x.titre)).infos.dossier, 'dossier inconnu');
  assert.deepEqual(objets(await S.chercherAvecEtat('bravo', { sources: ['mail_pub'] })), ['Bravo pub']);
});

test('recherche mélangée : les deux listes alternées, limite comprise ; documents seuls : aucun appel à Outlook', async () => {
  for (let i = 0; i < 6; i++) { mail({ objet: 'Bravo mail ' + i, quand: il(3 + i) }); W.copie.push({ id: 'fichier:' + i, source: 'document', titre: 'Bravo fichier ' + i, texte: '', personnes: '', quand: il(3), meta: {} }); }
  const r = await S.chercherAvecEtat('bravo', { limite: 8 });
  assert.deepEqual(r.resultats.map((x) => x.source === 'document'), [false, true, false, true, false, true, false, true]);
  assert.deepEqual([r.complet, r.panne], [false, false]);
  W.graph.length = 0;
  const d = await S.chercherAvecEtat('bravo', { sources: ['document'] });
  assert.deepEqual([d.resultats.length, d.complet, W.graph.length], [6, true, 0]);
});

test('extrait : pris autour des mots, dans 3 500 caractères ; infos gardées', async () => {
  mail({ objet: 'Réponse', texte: 'x'.repeat(3) + ' bla'.repeat(500) + ' votre dossier Bravo est accepté ' + 'fin '.repeat(50), conv: 'c1' });
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.match(r.resultats[0].extrait, /Bravo est accepté/); assert.ok(r.resultats[0].extrait.length <= 400);
  assert.equal(r.resultats[0].infos.conv, 'c1'); assert.equal(r.resultats[0].infos.dossier, 'Boîte de réception'); assert.ok(r.resultats[0].infos.mail_id);
});

test('mail tout juste arrivé, pas encore visible dans la recherche : pris dans la copie, sans doublon', async () => {
  const neuf = mail({ objet: 'Bravo tout neuf', quand: il(0, '00:01:00Z') }), vu = mail({ objet: 'RE: Bravo vu', quand: il(1) });
  W.invisibles.add(neuf.id); copier(neuf); copier({ ...vu, id: 'AAMk-ancien-000000000002' });
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual(objets(r), ['Bravo tout neuf', 'RE: Bravo vu']);
  W.basePanne = (u) => /rpc/.test(u);
  const p = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual([objets(p), p.complet], [['RE: Bravo vu'], false]);
});

test('pannes : réponse illisible, jeton absent, 503, copie en panne aussi', async () => {
  copier(mail({ objet: 'Bravo copie' })); W.mails.length = 0;
  for (const panne of [() => rep({ rien: 1 }), () => rep('{"value":[{"id":'), () => rep('', 503, { 'retry-after': '60' }), () => rep({}, 401)]) {
    W.panne = panne; const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
    assert.deepEqual([objets(r), r.complet, r.panne], [['Bravo copie'], false, true]); assert.match(r.avertissement, /copie de l’appli/);
  }
  W.basePanne = (u) => /rpc/.test(u); await assert.rejects(S.chercherAvecEtat('bravo', { sources: MAILS }), /57014/); W.basePanne = null;
  W.panne = null; T.oublierJetons(); const f = global.fetch; global.fetch = async (u, o) => (/login\.microsoft/.test(String(u)) ? rep({ error: 'invalid_grant' }, 400) : f(u, o));
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Bravo copie'], false]); assert.match(r.avertissement, /Outlook à reconnecter/);
});

test('une seule des deux recherches ratée : l’autre est rendue, dite incomplète', async () => {
  mail({ objet: 'Bravo' });
  W.panne = ({ chemin }) => (/deleteditems/.test(chemin) ? rep({}, 500) : null);
  let r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet, r.panne], [['Bravo'], false, true]); assert.match(r.avertissement, /corbeille non lue/);
  W.panne = ({ chemin }) => (chemin === '/me/messages' ? rep({}, 500) : null);
  r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual([r.resultats, r.complet], [[], false]); assert.match(r.avertissement, /boîte non lue/);
});

test('saturé : un seul nouvel essai après l’attente demandée ; jamais plus de 2 appels à la fois ; échéance dépassée = incomplet', async () => {
  mail({ objet: 'Bravo' }); let refus = 1;
  W.panne = () => (refus-- > 0 ? rep('', 429, { 'retry-after': '0' }) : null);
  assert.equal((await S.chercherAvecEtat('bravo', { sources: MAILS })).complet, true);
  W.panne = null; W.lenteur = 5; W.maxFront = 0;
  await Promise.all(['bravo', 'alpha', 'paul', 'sujet'].map((q) => S.chercherAvecEtat(q, { sources: MAILS })));
  assert.equal(W.maxFront, 2);
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS, echeance: Date.now() - 1 });
  assert.equal(r.complet, false); assert.match(r.avertissement, /délai dépassé/);
});

test('pièces jointes non lues = incomplet ; dossiers absents de la base : relus dans Outlook, sinon dit', async () => {
  mail({ objet: 'Bravo', pieces: ['a.pdf'] });
  W.panne = ({ chemin }) => (/messages\/./.test(chemin) ? rep({}, 500) : null);
  const r = await S.chercherAvecEtat('bravo', { sources: MAILS });
  assert.deepEqual([objets(r), r.complet], [['Bravo'], false]); assert.match(r.avertissement, /pièces jointes non lues pour 1 mail/);
  W.dossiers = null; D.oublierDossiers(); W.panne = ({ chemin }) => (/^\/me\/mailFolders(\/[^/]+)?$/.test(chemin) ? rep({}, 500) : null);
  const nl = await S.chercherAvecEtat('bravo', { sources: MAILS }); assert.match(nl.avertissement, /dossiers non lus/); assert.equal(nl.complet, false);
  D.oublierDossiers(); W.panne = ({ chemin }) => (/^\/me\/mailFolders\/inbox$/.test(chemin) ? rep({ id: 'recus', displayName: 'Boîte relue' }) : /^\/me\/mailFolders(\/[^/]+)?$/.test(chemin) ? rep({ value: [] }) : null);
  assert.equal((await S.chercherAvecEtat('bravo', { sources: MAILS })).resultats[0].infos.dossier, 'Boîte relue');
});

test('lire un mail entier : Outlook d’abord ; absent, déplacé, injoignable et introuvable ne se confondent jamais', async () => {
  const m = mail({ objet: 'Bravo entier', texte: 'mot '.repeat(1500), pieces: ['b.pdf'] });
  let e = await S.elementComplet('mail:' + m.id);
  assert.ok(e.texte.length > 5000 && /b\.pdf/.test(e.texte) && e.lien_pc && !e.avertissement);
  copier({ ...m, id: 'AAkA-fixe-parti-0001' });
  assert.match((await S.elementComplet('mail:AAkA-fixe-parti-0001')).avertissement, /^absent d’Outlook/);
  assert.equal(await S.elementComplet('mail:AAkA-fixe-jamais-001'), null);
  copier({ ...m, id: 'AAMk-ancien-deplace-01' }); // même objet, même minute : retrouvé
  e = await S.elementComplet('mail:AAMk-ancien-deplace-01'); assert.equal(e.id, 'mail:' + m.id);
  copier({ ...m, id: 'AAMk-ancien-perdu-0001', subject: 'Autre objet' });
  assert.match((await S.elementComplet('mail:AAMk-ancien-perdu-0001')).avertissement, /peut-être déplacé/);
  W.fixes['AAMk-ancien-connu-0001'] = m.id; assert.equal((await S.elementComplet('mail:AAMk-ancien-connu-0001')).titre, 'Bravo entier');
  copier({ ...m, id: 'AQMk-ancien-perdu-0002', subject: 'Encore un autre' }); // autre forme d'ancien identifiant
  assert.match((await S.elementComplet('mail:AQMk-ancien-perdu-0002')).avertissement, /peut-être déplacé/);
  assert.equal((await S.elementComplet('mail:AQMk-ancien-sans-copie')).non_verifie, true);
  for (const s of [503, 429, 401]) {
    W.panne = ({ chemin }) => (/messages/.test(chemin) ? rep('', s, { 'retry-after': '60' }) : null);
    assert.match((await S.elementComplet('mail:AAkA-fixe-parti-0001')).avertissement, /Outlook n’a pas répondu/);
    e = await S.elementComplet('mail:AAkA-fixe-sans-copie'); assert.equal(e.non_verifie, true); assert.equal(e.avertissement, 'mail non vérifié, Outlook injoignable');
  }
});

test('retour arrière QG_MAILS_DIRECT=non : tout relit la copie, comme avant, sans appel à Outlook', async () => {
  process.env.QG_MAILS_DIRECT = 'non'; copier(mail({ objet: 'Bravo copie' })); W.graph.length = 0;
  const r = await S.chercherAvecEtat('bravo', {}), e = await S.elementComplet(W.copie[0].id);
  assert.deepEqual([objets(r), r.complet, e.titre, W.graph.length], [['Bravo copie'], true, 'Bravo copie', 0]);
  assert.ok(Array.isArray(await S.chercher('bravo', {})), 'chercher garde sa forme');
});

test('lien mail ↔ dossier : ligne créée si elle manque, identifiant fixe ; aucune ligne écrite = erreur, jamais « relié »', async () => {
  const G = await import('../api/_coeur/guichetProd.js');
  const m = mail({ objet: 'Neuf' }); W.fixes['AAMk-neuf-00000000001'] = m.id;
  assert.deepEqual(await G.lierFiche('AAMk-neuf-00000000001', 'fiche-9'), { relie: true });
  assert.deepEqual(W.copie.map((x) => [x.id, x.fiche_id]), [['mail:' + m.id, 'fiche-9']]);
  assert.deepEqual(await G.lierFiche(m.id, 'fiche-10'), { relie: true }); assert.equal(W.copie.length, 1); assert.equal(W.copie[0].fiche_id, 'fiche-10');
  await assert.rejects(G.lierFiche('AAMk-sans-fixe-000001', 'f'), /non relié/); await assert.rejects(G.lierFiche('AAkA-inconnu-00000001', 'f'), /non relié.*404/);
  W.refus = true; await assert.rejects(G.lierFiche(mail({ objet: 'Refusé' }).id, 'f'), /non relié/);
});

test('guichet : rien trouvé et incomplet = erreur, pas « aucun mail » ; homonyme de la recherche élargie écarté', async () => {
  const G = await import('../api/_coeur/guichetProd.js');
  mail({ objet: 'Devis toiture Bravo', quand: il(5) });
  assert.equal((await G.mailParObjet('Devis toiture Bravo')).envoye, false); assert.equal(await G.mailParObjet('Objet jamais vu nulle part'), null);
  mail({ objet: 'Coucou', de: 'marc@soubrier.fr', nom: 'Marc Soubrier', quand: il(5) });
  assert.equal(await G.mailDeLaPersonne('Vanessa Soubrier', il(5, '12:00:00Z')), null, 'autre personne du même nom');
  assert.equal((await G.mailDeLaPersonne('Marc Soubrier', il(5, '12:00:00Z'))).objet, 'Coucou');
  W.panne = ({ chemin }) => (/deleteditems/.test(chemin) ? rep({}, 500) : null);
  await assert.rejects(G.mailParObjet('Objet jamais vu nulle part'), /mails non vérifiés/); await assert.rejects(G.mailDeLaPersonne('Vanessa Soubrier', il(5, '12:00:00Z')), /mails non vérifiés/);
});

test('fermeture : reçus en panne ou liste coupée → envoyes nul, aucune tâche, « essayée » et jamais « vérifiée » ; complet → comme avant', async () => {
  const F = await import('../api/_fermeture.js');
  const att = { id: 'att1', dossier: 'Attestation Bravo', contact: 'Luc Bravoure <luc@bravoure.fr>', notes: 'mail resté en brouillon', envoye_le: il(12).slice(0, 10), cree_le: il(12).slice(0, 10) };
  const passe = async (chercher, vues = {}) => { const faits = []; const b = await F.verifierAttentes({ ouvertes: [att], chercher, vues, aujourdhui: il(0).slice(0, 10), agir: { noter: async () => {}, fermer: async () => faits.push('fermée'), tache: async () => faits.push('tâche'), question: async () => {} } }); return { faits, vues, b }; };
  const etat = (complet) => async (q, { sources }) => ({ resultats: [], complet: sources[0] === 'document' || complet });
  let r = await passe(etat(true));
  assert.deepEqual([r.faits.includes('tâche'), F.verifieesDans(r.vues).length, r.b.incompletes], [true, 1, 0]);
  r = await passe(etat(false));
  assert.deepEqual([r.faits, F.verifieesDans(r.vues).length, r.b.incompletes, !!r.vues.att1], [[], 0, 1, true]);
  // une seule recherche en erreur (reçus par élément), les envoyés lus
  r = await passe(async (q, { sources }) => { if (sources.length === 1 && sources[0] === 'mail_recu') throw new Error('panne'); return { resultats: [], complet: true }; });
  assert.deepEqual([r.faits, F.verifieesDans(r.vues).length], [[], 0]);
  assert.equal((await F.preuvesDe(att, etat(true), { budget: 1 })).envoyes, null, 'recherche non lancée faute de budget');
  assert.equal(F.verifieesDans((await passe(etat(true), r.vues)).vues).length, 1, 'relue en entier : de nouveau vérifiée');
  // vrai branchement : 100 reçus récents et un envoyé plus ancien
  mail({ objet: 'Demande attestation', de: MOI, a: ['luc@bravoure.fr'], dossier: 'envoyes', quand: il(11), texte: 'attestation Bravo' });
  for (let i = 0; i < 101; i++) mail({ objet: 'Info ' + i, de: 'luc@bravoure.fr', nom: 'Luc Bravoure', quand: il(1) });
  const p = await F.preuvesDe(att, S.chercherAvecEtat);
  assert.deepEqual([p.envoyes, p.incomplet], [null, true]);
});

test('fermeture : revue par paquets, une attente essayée n’est pas « faite » ; dossier inconnu jamais compté comme rangé', async () => {
  const F = await import('../api/_fermeture.js');
  const l = ['a', 'b', 'c'].map((id) => ({ id, dossier: 'Attestation ' + id, contact: 'Luc Bravoure <luc@bravoure.fr>', notes: '', envoye_le: il(5).slice(0, 10) }));
  const agir = { noter: async () => {}, fermer: async () => {}, tache: async () => {}, question: async () => {} }, o = { ouvertes: l, agir, aujourdhui: il(0).slice(0, 10), paquet: 2 };
  const r1 = await F.revueAttentes({ ...o, chercher: async () => ({ resultats: [], complet: false }) });
  assert.deepEqual([r1.etat.faites, r1.restantes, r1.fini], [[], 3, false]);
  const r2 = await F.revueAttentes({ ...o, etat: r1.etat, chercher: async () => ({ resultats: [], complet: true }) });
  assert.ok(r2.etat.faites.includes('c'), 'celle pas encore essayée passe d’abord'); assert.equal(r2.etat.faites.length, 2);
  assert.equal(F.estRange({ dossier: 'dossier inconnu' }), false); assert.equal(F.estRange({ dossier: null }), true);
  const p = await F.preuvesDe(l[0], async (q, { sources }) => ({ resultats: sources.includes('mail_recu') ? [{ source: 'mail_recu', titre: 'x', quand: il(1), personnes: 'Luc <luc@bravoure.fr>', infos: { dossier: 'dossier inconnu' } }] : [], complet: true }));
  assert.equal(p.incomplet, true);
});

test('outil memoire : avertissement, complet et durée rendus ; incomplet ne dit jamais « rien avec ces mots »', async () => {
  const { TOOLS } = await import('../api/mcp.js'), memoire = TOOLS.find((t) => t.name === 'memoire').run;
  let r = await memoire({ question: 'zoulou', sources: MAILS });
  assert.equal(r.complet, true); assert.match(r.consigne, /^Rien avec ces mots/); assert.equal(typeof r.duree_ms, 'number');
  W.panne = () => rep({}, 500); r = await memoire({ question: 'zoulou', sources: MAILS });
  assert.equal(r.complet, false); assert.ok(r.avertissement); assert.doesNotMatch(r.consigne, /^Rien avec ces mots/); assert.match(r.consigne, /ne conclus pas « aucun mail »/);
});

test('préparation des rendez-vous : mails non lus notés dans le bloc, et sources rendues avec leur état', async () => {
  const R = await import('../api/_coeur/rdvPreparation.js');
  mail({ objet: 'Dentiste Bravo' }); assert.equal((await R.chercherMemoire('dentiste')).panne, false);
  W.panne = ({ chemin }) => (/deleteditems/.test(chemin) ? rep({}, 500) : null);
  const l = await R.chercherMemoire('dentiste'); assert.equal(l.panne, true); assert.equal(l.length, 1);
});

test('copie de la base coupée (57014) : jamais moins de mots sans le dire ; l’homonyme de la copie est écarté', async () => {
  const G = await import('../api/_coeur/guichetProd.js');
  copier(mail({ objet: 'Coucou', de: 'marc@soubrier.fr', nom: 'Marc Soubrier', quand: il(1) })); W.mails.length = 0;
  const f = global.fetch; global.fetch = async (u, o) => (/rpc\/qg_chercher/.test(String(u)) && JSON.parse(o.body).q.split(' ').length > 1 ? rep('{"code":"57014"}', 500) : f(u, o));
  await assert.rejects(G.mailDeLaPersonne('Vanessa Soubrier', il(1, '12:00:00Z')), /mails non vérifiés/);
  await assert.rejects(S.chercherAvecEtat('vanessa soubrier', { sources: ['document'], elargir: false }), /57014/);
  assert.equal((await S.chercherAvecEtat('vanessa soubrier', { sources: ['document'] })).elargi, true);
  W.panne = () => rep({}, 500); // Outlook en panne : copie, élargie, dite élargie
  const r = await S.chercherAvecEtat('Vanessa Soubrier', { sources: MAILS });
  assert.deepEqual([objets(r), r.elargi, r.complet], [['Coucou'], true, false]);
  await assert.rejects(G.mailDeLaPersonne('Vanessa Soubrier', il(1, '12:00:00Z')), /mails non vérifiés/);
});

test('rendez-vous : aucun mail rendu et liste coupée = mails non vérifiés, même sans panne', async () => {
  const R = await import('../api/_coeur/rdvPreparation.js');
  for (let i = 0; i < 120; i++) mail({ objet: 'Dentiste promo ' + i, dossier: 'pub', quand: il(1) });
  mail({ objet: 'Dentiste vrai', quand: il(90) });
  const l = await R.chercherMemoire('dentiste'); assert.deepEqual([l.length, l.panne], [0, true]);
});

test('pièces jointes lues une seule fois par mail, jamais pour le guichet ; attente à 60 mails ou 7 documents : lue en entier', async () => {
  const F = await import('../api/_fermeture.js'), G = await import('../api/_coeur/guichetProd.js');
  for (let i = 0; i < 60; i++) mail({ objet: 'Attestation Bravo ' + i, de: 'luc@bravoure.fr', nom: 'Luc Bravoure', quand: il(1 + i % 5), pieces: ['a.pdf'] });
  await G.mailParObjet('Attestation Bravo'); assert.equal(W.graph.filter((x) => /messages\/./.test(x.chemin)).length, 0);
  const att = { id: 'a', contact: 'Luc Bravoure <luc@bravoure.fr>', notes: '', envoye_le: il(8).slice(0, 10) };
  const p = await F.preuvesDe({ ...att, dossier: 'Attestation Bravo' }, S.chercherAvecEtat);
  assert.equal(p.incomplet, false); assert.equal(W.graph.filter((x) => /messages\/./.test(x.chemin)).length, 60);
  const sept = ['Attestation', 'Facture', 'Contrat', 'Devis', 'Avenant', 'Relevé', 'Quittance'].map((x) => x + ' Bravo').join(', ');
  assert.equal((await F.preuvesDe({ ...att, dossier: 'Luc : ' + sept }, async () => ({ resultats: [], complet: true }))).incomplet, false);
});

test('fermeture : documents coupés par la base = nouvel essai avec moins de mots, l’attente se ferme ; documents non lus = « essayée », jamais « vérifiée »', async () => {
  const F = await import('../api/_fermeture.js');
  const att = { id: 'att1', dossier: 'Attestation Bravo', contact: 'Luc Bravoure <luc@bravoure.fr>', notes: '', envoye_le: il(12).slice(0, 10) };
  W.copie.push({ id: 'doc:1', source: 'document', titre: 'Attestation Bravo.pdf', personnes: '', texte: '', quand: il(1), lien: 'https://outlook.test/doc', meta: {} });
  const f = global.fetch; let coupe = (n) => n > 1;
  global.fetch = async (u, o) => { const b = /rpc\/qg_chercher/.test(String(u)) ? JSON.parse(o.body) : null; return b && b.sources.includes('document') && coupe(b.q.split(' ').length) ? rep('{"code":"57014"}', 500) : f(u, o); };
  const passe = async () => { const faits = [], vues = {}; const b = await F.verifierAttentes({ ouvertes: [att], chercher: S.chercherAvecEtat, vues, aujourdhui: il(0).slice(0, 10), agir: { noter: async () => {}, fermer: async () => faits.push('fermée'), tache: async () => faits.push('tâche'), question: async () => {} } }); return [faits, b.incompletes, F.verifieesDans(vues).length]; };
  assert.deepEqual(await passe(), [['fermée'], 0, 1]);
  coupe = () => true;
  assert.deepEqual(await passe(), [[], 1, 0]);
});

test('dossiers lus à moitié : dits et jamais gardés ; délai dépassé jamais dit « à reconnecter » ; pièces ratées relues la fois suivante', async () => {
  mail({ objet: 'Zoulou', pieces: ['a.pdf'] });
  W.dossiers = { recus: 'inbox', 'nom:recus': 'Boîte de réception' }; // liste de la base incomplète, et Outlook ne la complète pas
  W.panne = ({ chemin }) => (/^\/me\/mailFolders(\/[a-z]+)?$/.test(chemin) ? rep({}, 500) : /messages\/.+/.test(chemin) ? rep({}, 500) : null);
  let r = await S.chercherAvecEtat('zoulou', { sources: MAILS });
  assert.equal(r.complet, false); assert.match(r.avertissement, /dossiers non lus/); assert.match(r.avertissement, /pièces jointes non lues/);
  W.dossiers = DOSSIERS; W.panne = null;
  r = await S.chercherAvecEtat('zoulou', { sources: MAILS });
  assert.deepEqual([r.complet, r.avertissement, r.resultats[0].infos.pieces_jointes], [true, null, ['a.pdf']]);
  // connexion lente : l'accès n'arrive pas avant l'échéance
  const f = global.fetch, passe = Date.now() - 1; global.fetch = async (u, o) => { if (/login\.microsoft/.test(String(u))) await new Promise((ok) => setTimeout(ok, 50)); return f(u, o); };
  T.oublierJetons();
  assert.match((await S.chercherAvecEtat('zoulou', { sources: MAILS, echeance: passe })).avertissement, /délai dépassé/);
  T.oublierJetons();
  assert.match((await D.mailEntier('mail:AAkA-zoulou', async () => ({ id: 'x' }), { finA: passe })).avertissement, /délai dépassé/);
});
