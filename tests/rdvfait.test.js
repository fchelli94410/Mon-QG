// « C'est fait » depuis le chat Claude : rendez-vous Outlook coché fait (bug « Signature vente Suffren »), rien supprimé,
// et chrono de chaque outil avec un faux Notion/Outlook lent (aucune vraie donnée touchée).
// Lancer : npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterItem, ajouterRelance, ajouterRdv, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'faux';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;
process.env.MICROSOFT_CLIENT_ID = '11111111-2222-3333-4444-555555555555';
process.env.MICROSOFT_CLIENT_SECRET = 'secret-de-test';

let M = creerMonde();
installer(M);
const { TOOLS } = await import('../api/mcp.js');
const T = await import('../api/_tri.js');
const C = await import('../api/_cascade.js');
const item = (await import('../api/item.js')).default;
C.brancherRappels(() => {});
const outil = (nom) => TOOLS.find((t) => t.name === nom).run;
const ajd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const hier = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

beforeEach(async () => {
  M = creerMonde(); installer(M); T.oublierJetons();
  await T.garderConnexion('rt-test'); // Outlook connecté côté serveur (jeton chiffré dans le Journal)
  M.appels.length = 0;
});
const categories = (id) => M.events.get(id).categories;
const suppressions = () => M.appels.filter((a) => a.method === 'DELETE').length;

// ---------- bug : rendez-vous Outlook « Signature vente Suffren » ----------
test('ma_journee donne l’id du rendez-vous Outlook', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren (heure à confirmer)', start: hier + 'T23:00:00.0000000', end: ajd + 'T23:00:00.0000000' });
  const r = await outil('ma_journee')({});
  const rdv = r.rendez_vous_outlook.find((e) => /Suffren/.test(e.titre));
  assert.ok(rdv, 'le rendez-vous est dans la journée');
  assert.equal(rdv.id, 'ms_suffren');
});

test('modifier_tache (id ms_…) fait=true : catégorie « Fait (Mon QG) », rien supprimé, il sort de ma_journee', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren (heure à confirmer)', start: hier + 'T23:00:00.0000000', end: ajd + 'T23:00:00.0000000' });
  const r = await outil('modifier_tache')({ id: 'ms_suffren', fait: true });
  assert.equal(r.modifie, true);
  assert.equal(r.fait, true);
  assert.deepEqual(categories('suffren'), ['Fait (Mon QG)']);
  assert.ok(M.events.has('suffren'), 'toujours dans l’agenda Outlook');
  assert.equal(suppressions(), 0, 'aucune suppression sans l’accord de Franck');
  const j = await outil('ma_journee')({});
  assert.equal(j.rendez_vous_outlook.filter((e) => /Suffren/.test(e.titre)).length, 0, 'plus affiché dans Mon QG');
});

test('modifier_tache par titre : pas de tâche Notion -> le rendez-vous Outlook est trouvé et coché', async () => {
  ajouterItem(M, { title: 'Appeler le notaire', date: ajd });
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren (heure à confirmer)', start: ajd + 'T09:00:00.0000000', end: ajd + 'T10:00:00.0000000', categories: ['Rouge'] });
  const r = await outil('modifier_tache')({ titre_recherche: 'Signature vente Suffren', fait: true });
  assert.equal(r.modifie, true);
  assert.equal(r.id, 'ms_suffren');
  assert.deepEqual(categories('suffren'), ['Rouge', 'Fait (Mon QG)'], 'les autres catégories restent');
  assert.equal(suppressions(), 0);
});

test('rendez-vous décoché (fait=false) : la catégorie part, il revient', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000', categories: ['Fait (Mon QG)'] });
  const r = await outil('modifier_tache')({ id: 'ms_suffren', fait: false });
  assert.equal(r.modifie, true);
  assert.deepEqual(categories('suffren'), []);
  const j = await outil('ma_journee')({});
  assert.equal(j.rendez_vous_outlook.length, 1);
});

test('rendez-vous Outlook : changer l’heure n’est pas fait ici (rien écrit)', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000' });
  const r = await outil('modifier_tache')({ id: 'ms_suffren', date: ajd + 'T15:00' });
  assert.equal(r.modifie, false);
  assert.equal(M.appels.filter((a) => a.method === 'PATCH' && a.url.includes('graph')).length, 0);
});

test('appli : cocher un rendez-vous Outlook (PATCH /api/item?id=ms_…) marche et ne supprime rien', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000' });
  const appel = async (body) => {
    const crypto = await import('node:crypto');
    const cookie = 'qg_session=' + crypto.createHmac('sha256', 'mdp').update('mon-qg-session-v1').digest('hex');
    let status = 0, corps = '';
    await item({ method: 'PATCH', url: '/api/item?id=ms_suffren', headers: { cookie }, query: { id: 'ms_suffren' }, body },
      { setHeader() {}, set statusCode(v) { status = v; }, get statusCode() { return status; }, end(b) { corps = b; } });
    return { status, data: JSON.parse(corps) };
  };
  const r = await appel({ archived: true, faitLe: ajd });
  assert.equal(r.status, 200);
  assert.equal(r.data.item.id, 'ms_suffren');
  assert.equal(r.data.item.archived, true);
  assert.deepEqual(categories('suffren'), ['Fait (Mon QG)']);
  const r2 = await appel({ archived: false, faitLe: null });
  assert.equal(r2.status, 200);
  assert.deepEqual(categories('suffren'), []);
  const r3 = await appel({ date: { start: ajd } });
  assert.equal(r3.status, 400);
  assert.equal(suppressions(), 0);
});

// ---------- règles de Franck : rien n'est supprimé, envoyé ni payé ----------
test('« c’est fait » complet (tâche + journal + rendez-vous) : aucune suppression, aucun envoi', async () => {
  const t = ajouterItem(M, { title: 'Signer chez le notaire', date: ajd });
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000' });
  await outil('modifier_tache')({ id: t, fait: true });
  await outil('noter_journal')({ type: 'Activité', titre: 'Signature vente Suffren faite' });
  await outil('modifier_tache')({ id: 'ms_suffren', fait: true });
  assert.equal(page(M, t).properties['Archivé'].checkbox, true);
  assert.equal(M.appels.filter((a) => a.method === 'DELETE' || /\/send|sendMail|\/events\/[^/]+\/(cancel|decline)/i.test(a.url)).length, 0);
});

// ---------- vitesse ----------
test('jeton Outlook : lu une seule fois pour plusieurs outils (avant : à chaque outil, ~1 s)', async () => {
  ajouterRdv(M, { id: 'a', subject: 'Rendez-vous A', start: ajd + 'T09:00:00.0000000' });
  await outil('ma_journee')({});
  await outil('modifier_tache')({ id: 'ms_a', fait: true });
  const jetons = M.appels.filter((a) => a.url.includes('login.microsoftonline.com')).length;
  const lignes = M.appels.filter((a) => a.url.includes(JOURNAL.replace(/-/g, '')) || a.url.includes(JOURNAL)).length;
  assert.ok(jetons <= 2, 'au plus un jeton par périmètre (agenda, mail) : ' + jetons);
  assert.ok(lignes <= 1, 'ligne d’état du Journal lue une fois : ' + lignes);
});

test('nouvelle clé Outlook : son écriture dans Notion (13 à 16 s en ligne) ne bloque plus l’outil, au plus 1 fois / 12 h', async () => {
  // état « clé gardée il y a 2 jours » : la clé tournée doit être sauvée, mais en arrière-plan
  const L = await T.ligneEtat(); await T.ecrireEtat(L, { ...L.etat, rtLe: Date.now() - 48 * 3600 * 1000 }); T.oublierJetons();
  const vrai = global.fetch; let ecritures = 0;
  global.fetch = async (u, o = {}) => {
    if (String(u).includes('/blocks/') && (o.method || 'GET') !== 'GET') { ecritures++; await new Promise((r) => setTimeout(r, 3000)); }
    return vrai(u, o);
  };
  try {
    const t0 = Date.now();
    const at = await T.jetonServeur('Calendars.ReadWrite offline_access');
    const ms = Date.now() - t0;
    assert.equal(at, 'faux');
    assert.ok(ms < 1000, 'jeton rendu sans attendre l’écriture (' + ms + ' ms)');
    assert.equal(ecritures, 1, 'la clé est quand même sauvée (en arrière-plan)');
    await T.jetonServeur('Mail.ReadWrite offline_access'); // autre périmètre, clé encore tournée : pas de 2e écriture
    assert.equal(ecritures, 1);
  } finally { global.fetch = vrai; }
});

test('chrono avec Notion/Outlook lents (300 ms par appel) : chaque outil du « c’est fait » en moins de 2 s', async () => {
  for (let i = 0; i < 120; i++) ajouterItem(M, { title: 'Tâche ' + i, date: i % 3 ? ajd : null });
  const t = ajouterItem(M, { title: 'Signer chez le notaire', date: ajd });
  ajouterRelance(M, { dossier: 'Notaire', contact: 'Maître Dupont', prochaine_relance: ajd });
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000' });
  await outil('ma_journee')({}); // jeton déjà pris dans la discussion (lire_en_premier / ma_journee)
  M.retard = 300;
  const chrono = async (f) => { const t0 = Date.now(); await f(); return Date.now() - t0; };
  const tache = await chrono(() => outil('modifier_tache')({ id: t, fait: true }));
  const journal = await chrono(() => outil('noter_journal')({ type: 'Activité', titre: 'Signature faite' }));
  const rdv = await chrono(() => outil('modifier_tache')({ id: 'ms_suffren', fait: true }));
  const journee = await chrono(() => outil('ma_journee')({}));
  console.log(`chrono (300 ms/appel) : modifier_tache ${tache} ms, noter_journal ${journal} ms, rendez-vous fait ${rdv} ms, ma_journee ${journee} ms`);
  assert.ok(tache < 1000, 'tâche faite : fiche lue, puis écriture et attentes en même temps (' + tache + ' ms)');
  assert.ok(journal < 700, 'journal (' + journal + ' ms)');
  assert.ok(rdv < 1000, 'rendez-vous fait (' + rdv + ' ms)');
  assert.ok(journee < 1500, 'ma_journee (' + journee + ' ms)');
  assert.ok(tache + journal + rdv < 2500, '« c’est fait » complet sous 2,5 s côté serveur');
});

// ---------- 18/11 soir : rendez-vous fait = plus d'alarme ni de rappel iPhone ----------
const R = await import('../api/_rappels.js');
const dansH = (h) => new Date(Date.now() + h * 3600000).toISOString().slice(0, 19) + '.0000000';

test('rendez-vous fait : son alarme « ⏰ Dans 1 h » est coupée (Fait : …) et son rappel iPhone éteint, rien supprimé', async () => {
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: dansH(5), end: dansH(6) });
  await R.syncRappels({ force: true });
  const alarme = () => [...M.events.values()].find((e) => /Signature vente Suffren/.test(e.subject) && e.id !== 'suffren');
  assert.ok(alarme() && alarme().isReminderOn, 'alarme créée avant');
  assert.equal(M.events.get('suffren').isReminderOn, true, 'rappel iPhone posé avant');
  const r = await outil('modifier_tache')({ id: 'ms_suffren', fait: true });
  assert.equal(r.modifie, true);
  assert.equal(M.events.get('suffren').isReminderOn, false, 'le rendez-vous fait ne sonne plus');
  await R.syncRappels({ force: true });
  assert.equal(alarme().isReminderOn, false, 'alarme coupée');
  assert.match(alarme().subject, /^Fait : /);
  assert.equal(M.events.get('suffren').isReminderOn, false, 'la synchro ne rallume pas le rappel');
  assert.equal(suppressions(), 0);
  // décoché : tout revient
  await outil('modifier_tache')({ id: 'ms_suffren', fait: false });
  await R.syncRappels({ force: true });
  assert.equal(M.events.get('suffren').isReminderOn, true);
  assert.equal(alarme().isReminderOn, true);
  assert.equal(suppressions(), 0);
});

test('rendez-vous fait (Claude ou appli) : la synchro des rappels part tout de suite en arrière-plan', async () => {
  const raisons = []; C.brancherRappels((x) => raisons.push(x));
  try {
    ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: dansH(5) });
    await outil('modifier_tache')({ id: 'ms_suffren', fait: true });
    assert.equal(raisons.length, 1);
  } finally { C.brancherRappels(() => {}); }
});

test('« c’est fait » par titre : tâches Notion et agenda Outlook lus en même temps (300 ms par appel)', async () => {
  for (let i = 0; i < 20; i++) ajouterItem(M, { title: 'Tâche ' + i, date: ajd });
  ajouterRdv(M, { id: 'suffren', subject: 'Signature vente Suffren', start: ajd + 'T09:00:00.0000000' });
  await outil('ma_journee')({}); // jeton déjà pris
  M.retard = 300;
  const t0 = Date.now();
  const r = await outil('modifier_tache')({ titre_recherche: 'Signature vente Suffren', fait: true });
  const ms = Date.now() - t0;
  console.log('chrono (300 ms/appel) : rendez-vous fait par son titre ' + ms + ' ms');
  assert.equal(r.modifie, true);
  assert.ok(ms < 1100, 'recherche Notion + Outlook en parallèle, puis lecture + écriture du rendez-vous (' + ms + ' ms)');
});
