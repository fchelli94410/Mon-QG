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
C.brancherRappels(() => {});
const outil = (nom) => TOOLS.find((t) => t.name === nom).run;
const ajd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
// 27/11 (audit) : la veille du jour DE PARIS (avant : la veille en heure UTC, faux entre minuit et 1 h à Paris)
const hier = new Date(Date.parse(ajd + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);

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

// ---------- AGE3 (C92, relecture M1) : le même jour, page Agenda, accueil (« Agenda (n) ») et ma_journee comptent les mêmes rendez-vous ----------
// UNE seule règle (api/_coeur/rdvJour.js rdvTouche) : un rendez-vous en cours commencé la veille compte partout. Même faux Outlook que plus haut.
const { lireVue, decalage } = await import('../api/_coeur/api.js');
const { coeur } = await import('../api/_coeur/index.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
const { rdvTouche } = await import('../api/_coeur/rdvJour.js');
const fs = await import('node:fs');
const AUJ = jourParis(), HIER = ajouterJours(AUJ, -1), DEMAIN = ajouterJours(AUJ, 1);
const utc = (jour, hm) => new Date(Date.parse(`${jour}T${hm}:00${decalage(jour)}`)).toISOString().slice(0, 19) + '.0000000';
const jourEntier = (j) => `${j}T00:00:00.0000000`;

test('AGE3 M1 : page Agenda, accueil et ma_journee donnent le même compte du jour (rendez-vous commencé la veille compris)', async () => {
  ajouterRdv(M, { id: 'matin', subject: 'Rendez-vous inventé du matin', start: utc(AUJ, '10:00'), end: utc(AUJ, '11:00') });
  ajouterRdv(M, { id: 'nuit', subject: 'Garde inventée de nuit', start: utc(HIER, '22:00'), end: utc(AUJ, '02:00') }); // en cours, commencé la veille
  ajouterRdv(M, { id: 'salon', subject: 'Salon inventé', isAllDay: true, start: jourEntier(HIER), end: jourEntier(ajouterJours(AUJ, 2)) }); // hier → demain
  ajouterRdv(M, { id: 'minuit', subject: 'Fin à minuit pile', start: utc(HIER, '23:00'), end: utc(AUJ, '00:00') }); // ne touche pas aujourd'hui
  ajouterRdv(M, { id: 'demain', subject: 'Demain seulement', start: utc(DEMAIN, '09:00'), end: utc(DEMAIN, '10:00') });
  const attendus = ['ms_matin', 'ms_nuit', 'ms_salon'];

  const c = coeur({ base: baseMemoire({ qg_taches: [], qg_relances: [] }), qui: 'ecran' });
  const agenda = await lireVue('agenda', {}, c);
  const page = (agenda.jours || []).find((j) => j.date === AUJ);
  const ids = (l) => l.map((e) => String(e.rdv || e.id)).sort();
  assert.deepEqual(ids(page ? page.rendez_vous : []), attendus, 'page Agenda');

  const accueil = await lireVue('jour', {}, c);
  assert.deepEqual(ids(accueil.rendez_vous || []), attendus, 'accueil (compteur « Agenda (n) »)');

  const mj = await TOOLS.find((t) => t.name === 'ma_journee').run({});
  assert.deepEqual(ids(mj.rendez_vous_outlook || []), attendus, 'ma_journee de Claude');

  assert.equal(page.rendez_vous.length, accueil.rendez_vous.length);
  assert.equal(accueil.rendez_vous.length, mj.rendez_vous_outlook.length);
});

test('AGE3 M1 : une seule règle des jours d’un rendez-vous, lue par les trois', () => {
  assert.ok(rdvTouche({ debut: `${HIER}T22:00`, fin: `${AUJ}T02:00` }, AUJ));
  assert.ok(!rdvTouche({ debut: `${HIER}T23:00`, fin: `${AUJ}T00:00` }, AUJ), 'fin à minuit pile');
  assert.ok(rdvTouche({ debut: HIER, fin: DEMAIN, journee: true }, AUJ));
  assert.ok(!rdvTouche({ debut: `${AUJ}T10:00`, annule: true }, AUJ));
  for (const f of ['../api/_coeur/agendaVue.js', '../api/_coeur/regles.js', '../api/_outils_journee.js']) {
    assert.match(fs.default.readFileSync(new URL(f, import.meta.url), 'utf8'), /rdvTouche\(/, `${f} lit rdvTouche`);
  }
});
