// Lot mails-vieux-1 (23/12/2026) : les vieilles copies de mails sans dossier ne reviennent pas ; porte et robot de leur effacement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { copieInutile } from '../api/_mails_texte.js';
import { ARRETS, conversations } from '../api/_mails_effacement.js';
import { mailsRetrait } from '../api/_mails_retrait.js';
import { REFUS, ecrire, ligneMail } from '../api/_souvenirs.js';
import { lierFiche } from '../api/_coeur/guichetProd.js';
import { ARRETS as ARRETS_ROBOT, effacement, lireCitations, raisonArret } from '../scripts/effacer-mails.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ID = (/** @type {any} */ n) => 'AAkA' + 'x'.repeat(60) + String(n).padStart(6, '0'), VIEIL = (/** @type {any} */ n) => 'AAMk' + 'x'.repeat(60) + String(n).padStart(6, '0'), CONV = (/** @type {any} */ n) => 'AAQk' + 'c'.repeat(60) + n + '=';
const VIEUX = new Date(Date.now() - 100 * 86400000).toISOString(), RECENT = new Date(Date.now() - 80 * 86400000).toISOString();
const l = (/** @type {string} */ source, /** @type {any} */ quand, plus = {}) => ({ id: 'mail:' + ID(1), source, titre: 'Devis', personnes: 'Paul Faux', texte: 'corps', quand, meta: {}, ...plus });
/** Internet simulé. @param {(url: string, o: any) => any} reponse @param {() => Promise<any>} f */
async function avec(reponse, f) {
  const vrai = globalThis.fetch, cles = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'], avant = cles.map((k) => process.env[k]);
  Object.assign(process.env, { SUPABASE_URL: 'https://base.invalid', SUPABASE_SERVICE_KEY: 'x' });
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ o = {}) => { const r = reponse(String(u), o); return { ok: true, status: 200, headers: { get: () => null }, json: async () => r, text: async () => JSON.stringify(r) }; });
  try { return await f(); } finally { globalThis.fetch = vrai; cles.forEach((k, i) => { if (avant[i] === undefined) delete process.env[k]; else process.env[k] = avant[i]; }); }
}

test('règle : seul un vieux mail sans dossier, vu dans un dossier ordinaire, n’est plus copié', () => {
  assert.equal(copieInutile(l('mail_recu', VIEUX)), true); assert.equal(copieInutile(l('mail_envoye', '2020-01-01T00:00:00Z')), true);
  for (const x of [l('mail_recu', RECENT), l('mail_recu', null), l('mail_pub', VIEUX), l('document', VIEUX), l('mail_envoye', VIEUX), l('mail_recu', VIEUX, { fiche_id: 'F1' }), l('mail_recu', VIEUX, { meta: { garder_texte: true } }), null]) assert.equal(copieInutile(x), false);
});

test('porte commune d’écriture : vieux mail sans dossier jamais écrit, retiré des refus ; corbeille, dossier inconnu et récent écrits', async () => {
  const D = { recu: 'inbox', 'nom:recu': 'Boîte', poub: 'deleteditems', 'nom:poub': 'Supprimés', 'nom:ar': 'Archives', junk: 'junkemail', 'nom:junk': 'Indésirables', brou: 'drafts', 'nom:brou': 'Brouillons' };
  const m = (/** @type {number} */ n, /** @type {string} */ d, quand = VIEUX) => ligneMail({ id: ID(n), subject: 'Devis', from: { emailAddress: { address: 'paul@exemple.invalid' } }, receivedDateTime: quand, sentDateTime: quand, parentFolderId: d, body: { content: 'corps' } }, D);
  const ecrites = /** @type {any[]} */ ([]);
  REFUS.lignes.set('mail:' + ID(1), l('mail_recu', VIEUX));
  await avec((u, o) => { if (o.method === 'POST' && u.includes('qg_memoire?')) ecrites.push(...JSON.parse(o.body)); return []; }, () => ecrire([m(1, 'ar'), m(2, 'poub'), m(3, 'ailleurs'), m(4, 'recu', RECENT), m(5, 'recu')]));
  assert.deepEqual(ecrites.map((x) => x.id), [2, 3, 4].map((n) => 'mail:' + ID(n))); assert.equal(REFUS.lignes.has('mail:' + ID(1)), false);
});

test('« ce mail concerne ce dossier » : jamais « relié » si la copie n’existe plus', async () => {
  assert.deepEqual(await avec(() => [{ id: 'mail:' + ID(1) }], () => lierFiche(ID(1), 'F1')), { relie: true });
  const r = await avec(() => [], () => lierFiche(ID(1), 'F1')); assert.equal(r.relie, undefined); assert.equal(r.rien, true);
});

const paquet = (/** @type {(id: string, url: string) => any} */ f) => (/** @type {string} */ u, /** @type {any} */ o) => { assert.match(u, /\$batch$/); return { responses: JSON.parse(o.body).requests.map((/** @type {any} */ q) => { assert.equal(q.method, 'GET'); return { id: q.id, ...f(q.id, decodeURIComponent(q.url)) }; }) }; };
test('conversations : trouvé, introuvable (404 ou identifiant coupé), numéro avec ou sans réponse ; saturé = redemandé puis arrêt ; illisible = arrêt', async () => {
  let tour = 0; const urls = /** @type {string[]} */ ([]);
  const r = await avec(paquet((id, url) => { urls.push(url); if (id === '0' && !tour++) return { status: 429, headers: { 'Retry-After': '0.01' } };
    return id === '0' ? { status: 200, body: { id: ID(0), conversationId: CONV(0) } } : id === '1' ? { status: 404 } : id === '2' ? { status: 400 } : id === '3' ? { status: 200, body: { value: [{ id: ID(3), conversationId: CONV(3) }, { id: ID(4), conversationId: CONV(4) }] } } : { status: 200, body: { value: [] } }; }),
  () => conversations('j', [{ id: VIEIL(0) }, { id: VIEIL(1) }, { id: VIEIL(2) }, { numero: "a'b@x.invalid" }, { numero: 'c@x.invalid' }]));
  assert.deepEqual(r, [[ID(0), CONV(0)], null, null, [ID(3), CONV(3), ID(4), CONV(4)], null]); assert.ok(urls.some((u) => u.includes("internetMessageId eq '<a''b@x.invalid>'")));
  await assert.rejects(avec(paquet(() => ({ status: 503 })), () => conversations('j', [{ id: VIEIL(0) }], Date.now() + 300)), /citations non lues \(503\)/);
  await assert.rejects(avec(paquet(() => ({ status: 429, headers: { 'Retry-After': '90' } })), () => conversations('j', [{ id: VIEIL(0) }])), /citations non lues \(429\)/);
  // refus définitif : dit tout de suite avec son code, jamais pris pour « pas trouvé »
  for (const [status, x] of /** @type {[number, any][]} */ ([[400, { numero: 'c@x.invalid' }], [401, { id: VIEIL(0) }], [403, { id: VIEIL(0) }]])) { let n = 0; await assert.rejects(avec(paquet(() => { n++; return { status }; }), () => conversations('j', [x])), new RegExp(`Outlook ${status}$`)); assert.equal(n, 1); }
  await assert.rejects(avec(paquet(() => ({ status: 200, body: {} })), () => conversations('j', [{ id: VIEIL(0) }])), /illisible/);
  for (const body of [{ value: {} }, { value: [{}] }, { value: [null] }, null]) await assert.rejects(avec(paquet(() => ({ status: 200, body })), () => conversations('j', [{ numero: 'c@x.invalid' }])), /illisible/);
  assert.deepEqual(await conversations('j', []), []);
  // un refus au milieu du lot : l'attente demandée est respectée même si les autres ont répondu
  const quand = /** @type {number[]} */ ([]); let n = 0;
  await avec((u, o) => { quand.push(Date.now()); n++; return paquet((id) => (id === '0' && n === 1 ? { status: 429, headers: { 'Retry-After': '0.3' } } : { status: 404 }))(u, o); }, () => conversations('j', [{ id: VIEIL(0) }, { id: VIEIL(1) }])); assert.equal(quand.length, 2); assert.ok(quand[1] - quand[0] >= 290);
});

test('conversations : 4 demandes à la fois ; mail trouvé sous une forme inattendue : ce qui est lisible est gardé, le reste marqué non résolu', async () => {
  const lots = /** @type {number[]} */ ([]);
  const r = await avec((u, o) => { lots.push(JSON.parse(o.body).requests.length); return paquet((id) => ({ status: 200, body: [{ id: ID(0) }, { id: ID(1), conversationId: '' }, { id: VIEIL(2), conversationId: CONV(2) }, { id: 'AAkAcourt', conversationId: 'autre forme' }, { value: [{ id: ID(4), conversationId: CONV(4) }, { id: ID(5), conversationId: null }] }][Number(id)] }))(u, o); },
    () => conversations('j', [{ id: VIEIL(0) }, { id: VIEIL(1) }, { id: VIEIL(2) }, { id: VIEIL(3) }, { numero: 'c@x.invalid' }]));
  assert.deepEqual(lots, [4, 1]); assert.deepEqual(r, [[ID(0), null], [ID(1), null], [null, CONV(2)], [null, null], [ID(4), CONV(4), ID(5), null]]);
});

const BON = { repository: 'a/b', job_workflow_ref: 'a/b/.github/workflows/sauvegarde.yml@refs/heads/main', event_name: 'workflow_dispatch' };
const jeton = (/** @type {any} */ p) => ({ method: 'POST', headers: { authorization: 'Bearer x.' + Buffer.from(JSON.stringify(p)).toString('base64url') + '.y' } });
const porte = (/** @type {string} */ etape, /** @type {any} */ body, /** @type {any} */ base, req = jeton(BON)) => mailsRetrait(new URLSearchParams({ etape }), { ...req, body: { debut: new Date().toISOString(), ...body } }, { jeton: async () => 'j', base });
test('citations par la porte : identifiants, conversations et titres des non résolus ; illisible ou morceau faux = arrêt ; robot seulement', async () => {
  const lignes = [{ t: 'taches', jetons: [VIEIL(1)], numeros: [], titres: ['RE: Votre devis de toiture', 'court'] }, { t: 'questions', jetons: [VIEIL(1)], numeros: [], titres: ['court'] }, { t: 'etat', jetons: [VIEIL(1)], numeros: [], titres: [] },
    { t: 'relances', jetons: [CONV(5)], numeros: ['n@x.invalid'], titres: ['Numéro d’un autre mail'] }, { t: 'etat', jetons: [ID(7), VIEIL(2)], numeros: [], titres: ['Mail retrouvé ailleurs'] }, { t: 'etat', jetons: ['AAkA%abimé'], numeros: [], titres: ['Identifiant abîmé'] }];
  const demandes = /** @type {any[]} */ ([]);
  const r = await avec(paquet((_, url) => (url.includes(VIEIL(2)) ? { status: 200, body: { id: ID(2), conversationId: CONV(2) } } : { status: 404 })), () => porte('citations', { morceau: 3 }, async (/** @type {string} */ ch, /** @type {any} */ o) => { demandes.push([ch, o.body]); return lignes; }));
  assert.deepEqual(demandes, [['rpc/qg_mails_cites', { morceau: 3 }]]);
  assert.deepEqual({ ...r, jetons: r.jetons.sort() }, { ok: true, lignes: 6, jetons: [VIEIL(1), VIEIL(2), CONV(5), ID(7), ID(2), CONV(2)].sort(), titres: ['votre devis de toiture', 'numéro d’un autre mail', 'identifiant abîmé'], non_resolus: 5, sans_titre: 2, sans_titre_suivi: 1 });
  for (const morceau of [undefined, -1, 13, 1.5]) await assert.rejects(porte('citations', { morceau }, async () => []), /morceau refusé/);
  for (const x of [null, [{ t: 'a' }], [{ t: 'a', jetons: [1], numeros: [], titres: [] }]]) assert.deepEqual(await porte('citations', { morceau: 0 }, async () => x), { ok: false, arret: 'base : citations illisibles' });
  // mail lu à moitié : ses parties lisibles sont gardées, et la ligne aussi par son titre
  const moitie = await avec(paquet(() => ({ status: 200, body: { id: ID(8), conversationId: null } })), () => porte('citations', { morceau: 0 }, async () => [{ t: 'taches', jetons: [VIEIL(8)], numeros: [], titres: ['Bail de la rue Fausse'] }]));
  assert.deepEqual(moitie, { ok: true, lignes: 1, jetons: [VIEIL(8), ID(8)], titres: ['bail de la rue fausse'], non_resolus: 1, sans_titre: 0, sans_titre_suivi: 0 });
  // arrêt attendu : dit au robot par une phrase fixe ; toute autre erreur reste une erreur
  assert.deepEqual(await porte('citations', { morceau: 0 }, async () => { throw new Error('mémoire 404 Paul Faux'); }), { ok: false, arret: 'base : 404' });
  assert.deepEqual(await avec(paquet(() => ({ status: 403 })), () => porte('citations', { morceau: 0 }, async () => lignes)), { ok: false, arret: 'Outlook 403' });
  await assert.rejects(mailsRetrait(new URLSearchParams({ etape: 'citations' }), { ...jeton(BON), body: { debut: new Date().toISOString(), morceau: 0 } }, { jeton: async () => { throw new Error('Paul Faux'); }, base: /** @type {any} */ (async () => []) }), /Paul/);
  for (const e of ['citations', 'compter-copies', 'effacer']) await assert.rejects(porte(e, {}, async () => [], jeton({ ...BON, event_name: 'schedule' })), /réservé/);
});

test('effacer par la porte : seuls les mails vus dans un dossier ordinaire partent à la base ; à blanc n’écrit rien ; base illisible ou trop grosse = arrêt', async () => {
  const recus = /** @type {any[]} */ ([]); let taille = 5e8; const cites = [CONV(1)], titres = ['votre devis de toiture'];
  const base = async (/** @type {string} */ ch, /** @type {any} */ o) => { assert.equal(ch, 'rpc/qg_effacer_mails'); recus.push(o.body); return { trouves: 2, lies: 1, envoyes: 0, sans_marque: 0, attente: 0, cites: 0, jumelles: 0, effaces: 1, base: taille }; };
  const outlook = (/** @type {string} */ s) => { const k = /mailFolders\/(\w+)\?\$select=id$/.exec(s);
    return k ? { id: { deleteditems: 'poub', junkemail: 'junk', drafts: 'brou', outbox: 'envoi' }[k[1]] } : s.includes('/mailFolders') ? { value: ['poub', 'junk', 'brou', 'envoi', 'recu'].map((id) => ({ id })) }
      : { '@odata.count': 153, value: Array.from({ length: 150 }, (_, i) => ({ id: ID(i), parentFolderId: 'recu' })).concat([{ id: ID(900), parentFolderId: 'poub' }, { id: ID(901), parentFolderId: 'inconnu' }]) }; };
  await avec(outlook, async () => {
    const r = await porte('effacer', { cites, titres }, base);
    assert.deepEqual(r, { ok: true, lus: 152, ordinaires: 150, trouves: 4, lies: 2, envoyes: 0, sans_marque: 0, attente: 0, cites: 0, jumelles: 0, effaces: 2, base: 5e8, suite: null });
    assert.deepEqual(recus.map((x) => x.ids.length), [100, 50]); assert.ok(recus.every((x) => x.ecrire === true && x.cites[0] === CONV(1) && x.titres[0] === titres[0] && x.limite && x.envoyes_depuis)); assert.ok(!recus.some((x) => x.ids.includes(ID(900)) || x.ids.includes(ID(901))));
    recus.length = 0; await porte('compter-copies', { cites, titres, ids: [ID(1)] }, base); assert.equal(recus[0].ecrire, false);
    for (const c of [{ titres }, { cites }, { cites: ['x'], titres }, { cites, titres: [1] }]) for (const e of ['compter-copies', 'effacer']) await assert.rejects(porte(e, { ids: [ID(1)], ...c }, base), /refusés|refusées/);
    for (const ids of [undefined, [], ['x'], Array(1001).fill(ID(1))]) await assert.rejects(porte('compter-copies', { cites, titres, ids }, base), /identifiants refusés/);
    taille = 8e8; await assert.rejects(porte('effacer', { cites, titres }, base), /trop grosse/); taille = /** @type {any} */ ('x'); await assert.rejects(porte('effacer', { cites, titres }, base), /illisible/);
  });
});

const ZERO = { lies: 0, envoyes: 0, sans_marque: 0, attente: 0, cites: 0, jumelles: 0 };
test('robot : citations lues morceau par morceau ; aucune, trop sans titre ou réponse sans nombres = rien d’effacé', async () => {
  const dit = /** @type {string[]} */ ([]), lireM = (/** @type {any} */ plus) => lireCitations('d', async (e, c) => { assert.equal(e, 'citations'); return { lignes: 2, jetons: [CONV(c.morceau), CONV(0)], titres: ['titre assez long'], non_resolus: 1, sans_titre: 0, sans_titre_suivi: 0, ...(c.morceau === 4 ? plus : {}) }; }, (t) => dit.push(t));
  const r = await lireM({}); assert.equal(r.cites.length, 13); assert.deepEqual(r.titres, ['titre assez long']); assert.match(dit.join(), /26 lignes citent un mail, 13 identifiants.*13 pas retrouvées/); assert.doesNotMatch(dit.join(), /AAQk|assez long/);
  await lireM({ sans_titre_suivi: 5 }); await assert.rejects(lireM({ sans_titre_suivi: 6 }), /sans titre : rien n’est effacé/); await assert.rejects(lireM({ non_resolus: 'x' }), /sans nombres/); await assert.rejects(lireM({ jetons: null }), /illisibles/);
  await assert.rejects(lireCitations('d', async () => ({ lignes: 0, jetons: [], titres: [], non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 }), () => {}), /aucune citation/);
});

test('robot : la raison d’un arrêt est montrée seulement si elle est dans la liste fermée ; redemandé deux fois, puis arrêt', async () => {
  assert.equal(String(ARRETS_ROBOT), String(ARRETS));
  for (const t of ['Outlook : citations non lues (429, 503)', 'Outlook : citations non lues', 'Outlook : citation illisible', 'Outlook 400', 'Outlook muet', 'base : 57014', 'base : muette', 'base : citations illisibles', 'connexion Outlook à refaire']) assert.equal(raisonArret(JSON.stringify({ ok: false, arret: t })), t);
  for (const t of ['Outlook 400 Paul Faux', 'x Outlook muet', 'base : Paul', 'Outlook 400\nPaul', 'Outlook : citations non lues (Paul)', 12, null, undefined]) assert.equal(raisonArret(JSON.stringify({ ok: false, arret: t })), null, String(t));
  for (const t of ['', 'Paul', 'null', '[]', '{"ok":true,"arret":"Outlook muet"}']) assert.equal(raisonArret(t), null);
  const bon = { lignes: 1, jetons: [CONV(1)], titres: [], non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 };
  const lancer = async (/** @type {number} */ rates, /** @type {string | null} */ arret) => { let n = 0; const r = await lireCitations('d', async (_, c) => { if (c.morceau === 1 && n++ < rates) throw Object.assign(new Error('Mon QG : ' + arret), { arret }); return bon; }, () => {}, 0).catch(String); return { r, n }; };
  const x = await lancer(2, 'Outlook muet'); assert.deepEqual([/** @type {any} */ (x.r).cites, x.n], [[CONV(1)], 3]);
  const y = await lancer(3, 'Outlook muet'); assert.match(String(y.r), /partie 2 sur 13.*Outlook muet/); assert.equal(y.n, 3);
  const z = await lancer(1, null); assert.match(String(z.r), /partie 2 sur 13/); assert.equal(z.n, 1); // déjà redemandé par lire-qg.sh
});

test('robot, vrai script : les 13 parties lues ; un arrêt dit sa raison dans le journal, jamais un mot privé', async () => {
  let rend = (/** @type {any} */ _c) => /** @type {any} */ ({}), appels = 0;
  const s = createServer((q, r) => { let t = ''; q.on('data', (x) => { t += x; }); q.on('end', () => { r.setHeader('Content-Type', 'application/json');
    if (q.method === 'GET') return r.end('{"value":"jeton"}'); appels++; assert.match(String(q.url), /quoi=mails-retrait&etape=citations$/); r.end(JSON.stringify(rend(JSON.parse(t)))); }); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  const site = `http://127.0.0.1:${/** @type {any} */ (s.address()).port}`;
  const lancer = () => new Promise((ok) => { appels = 0; execFile('node', ['scripts/retrait-mails.mjs', '--citations'], { cwd: new URL('..', import.meta.url), env: { ...process.env, no_proxy: '*', QG_SITE: site, ACTIONS_ID_TOKEN_REQUEST_URL: site + '/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', LIRE_PAUSE: '0', ENVOI: '' } }, (e, a, b) => ok({ code: e ? e.code : 0, texte: a + b, appels })); });
  try {
    rend = (c) => ({ ok: true, lignes: 1, jetons: [CONV(c.morceau)], titres: ['bail de paul faux'], non_resolus: 1, sans_titre: 0, sans_titre_suivi: 0 });
    const bon = await lancer(); assert.deepEqual([bon.code, bon.appels], [0, 13], bon.texte); assert.match(bon.texte, /avant la copie, citations : 13 lignes/); assert.doesNotMatch(bon.texte, /paul|AAQk/i);
    rend = (c) => (c.morceau ? { ok: false, arret: 'Outlook : citations non lues (429)', detail: 'Paul Faux' } : { ok: true, lignes: 1, jetons: [CONV(1)], titres: [], non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 });
    const occupe = await lancer(); assert.deepEqual([occupe.code, occupe.appels], [1, 4]); assert.match(occupe.texte, /RETRAIT ARRÊTÉ : partie 2 sur 13 : Mon QG : « citations » arrêtée, Outlook : citations non lues \(429\)/); assert.doesNotMatch(occupe.texte, /Paul/);
    rend = () => ({ ok: false, arret: 'Paul Faux' });
    const autre = await lancer(); assert.deepEqual([autre.code, autre.appels], [1, 1]); assert.match(autre.texte, /partie 1 sur 13 : Mon QG : « citations » sans réponse valable/); assert.doesNotMatch(autre.texte, /Paul/);
  } finally { s.close(); }
});

test('robot : compte à blanc égal à l’essai, sorte par sorte, sinon rien d’effacé ; pages suivies, citations relues, plus que prévu = arrêt', async () => {
  const fait = { ...ZERO, trouves: 3000, lies: 300, cites: 100, effaces: 2600 }, presents = Array.from({ length: 3000 }, (_, i) => ID(i));
  const lancer = async (/** @type {any} */ ecart, { pages = 2, parPage = 1300, reste = 0, efface = /** @type {any} */ ({ fait }) } = {}) => {
    const vus = /** @type {string[]} */ ([]), dit = /** @type {string[]} */ ([]), envoyes = /** @type {number[]} */ ([]); let p = 0;
    const r = await effacement({ presents, efface }, 'd', { cites: [CONV(1)], titres: [] }, { pause: 0, dire: (t) => dit.push(t), demander: async (e, c) => {
      vus.push(e); const premier = c.ids && c.ids[0] === ID(0) ? 1 : 0, n = { ...fait, ...ecart };
      if (e === 'citations') return { lignes: 1, jetons: [CONV('n' + c.morceau)], titres: [], non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 };
      if (e === 'compter-copies') return { ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, premier * (p ? (k === 'effaces' ? reste : k === 'trouves' ? 400 + reste : v) : v)])), base: 6e8 };
      p++; envoyes.push(c.cites.length); return { ...ZERO, lus: 300, ordinaires: 290, trouves: parPage, effaces: parPage, base: 6e8, suite: p < pages ? 's' + p : null };
    } }).catch((x) => String(x));
    return { r, vus, envoyes, dit: dit.join('\n') };
  };
  const bon = await lancer({ lies: 320 }); assert.deepEqual(bon.vus, ['compter-copies', 'compter-copies', 'compter-copies', ...Array(13).fill('citations'), 'effacer', 'effacer', 'compter-copies', 'compter-copies', 'compter-copies']);
  assert.match(bon.dit, /3000 vieilles copies, 2600 à effacer \(essai : 2600\)/); assert.match(bon.dit, /effacement dans la vraie base : 2600 copies ; 600 mails lus/); assert.match(bon.dit, /nouveau compte : 400 vieilles copies, 0 encore/); assert.doesNotMatch(bon.dit, /AA[kQ]/);
  for (const e of [{ effaces: 2631 }, { trouves: 2969 }, { lies: 321 }, { cites: 79 }, { envoyes: 21 }, { sans_marque: 21 }, { attente: 21 }, { jumelles: 21 }]) { const x = await lancer(e); assert.match(String(x.r), /diffère de l’essai/, JSON.stringify(e)); assert.ok(!x.vus.includes('effacer')); }
  for (const efface of [null, { fait: { ...fait, trouves: 0 } }]) { const x = await lancer({}, { efface }); assert.match(String(x.r), /essai de l’effacement absent/); assert.equal(x.vus.length, 0); }
  const long = await lancer({}, { pages: 41, parPage: 63 }); assert.equal(long.vus.filter((x) => x === 'citations').length, 39); assert.deepEqual([long.envoyes[0], long.envoyes[20], long.envoyes[40]], [14, 14, 14]); // jamais moins que la première liste
  assert.match(String((await lancer({}, { pages: 5 })).r), /plus de copies effacées que prévu/); assert.match(String((await lancer({}, { reste: 100 })).r), /incomplet/);
});

test('robot de sauvegarde : effacement seulement sur le choix, jamais seul, après le retrait du même passage', () => {
  const y = lire('.github/workflows/sauvegarde.yml'), s = lire('scripts/retrait-mails.mjs');
  assert.match(y, /effacement:\n\s+description: .*\n\s+type: boolean\n\s+default: false/); assert.match(y, /EFFACEMENT_SEUL: \$\{\{ inputs\.effacement && !\(inputs\.allegement && inputs\.retrait\) \}\}/);
  assert.match(y, /\[ "\$\{EFFACEMENT_SEUL:-\}" != true \] \|\| \{ echo '::error::[^\n]*exit 1; \}/); assert.equal((y.match(/EFFACER: \$\{\{ inputs\.effacement \}\}/g) || []).length, 1);
  // lecture des mails cités essayée avant la copie, seulement avec ce choix ; elle ne sert à rien d'autre
  assert.match(y, /- name: Mails cités lisibles[^\n]*\n\s+if: inputs\.effacement\n\s+run: node scripts\/retrait-mails\.mjs --citations\n/);
  assert.ok(y.indexOf('id: jour') < y.indexOf('retrait-mails.mjs --citations') && y.indexOf('retrait-mails.mjs --citations') < y.indexOf('- name: Copier les tables'));
  assert.ok(s.indexOf("'--citations'") < s.indexOf("ENVOI !== 'success'")); assert.match(s, /raisonArret\(sortie\)/);
  assert.ok(s.indexOf('const citations = ') < s.indexOf('await essai(') && s.indexOf('await lireCitations(') < s.indexOf('await essai(') && s.indexOf('await essai(') < s.indexOf('await retrait(e, t)') && s.indexOf('await retrait(e, t)') < s.indexOf('if (citations) await effacement('));
});
