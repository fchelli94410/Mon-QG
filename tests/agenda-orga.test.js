// Plan de tests agenda § 4 — agenda (RET6). Faux Graph (aucun vrai agenda), données inventées.
// RET6 (C08) : api/_rappels.js ne pose plus de rappel pour une tâche ; les vrais rendez-vous gardent le leur.
// Un ancien double de tâche encore à venir n'est pas supprimé : son rappel est coupé (« Retiré : … »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const PROP = 'String {7c3e2a51-9b4d-4f0e-8a61-2d5c9e0b4f17} Name QgTache';
const MAINTENANT = new Date('2026-12-10T08:00:00Z');

function fauxGraph(evenements) {
  const appels = [];
  const lire = async (url, o = {}) => {
    const method = o.method || 'GET';
    appels.push({ method, url, corps: o.body ? JSON.parse(o.body) : null });
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ value: evenements }) };
    return { ok: true, status: 200, json: async () => ({}) };
  };
  return { appels, lire };
}
const double = (id, cle, sujet, debut, rappel = true) => ({ id, subject: sujet, start: { dateTime: debut }, end: { dateTime: debut }, isReminderOn: rappel, reminderMinutesBeforeStart: 15, categories: ['Mon QG'], singleValueExtendedProperties: [{ id: PROP, value: cle }] });

test('RET6 : plus aucun rappel posé pour une tâche ; ancien double à venir coupé, rien supprimé ; vrai rendez-vous gardé', async () => {
  const { synchroRendezVous } = await import('../api/_rappels.js');
  const g = fauxGraph([
    double('ev-tache-1', 'notion-tache-1', 'Tâche : Appeler le plombier', '2026-12-11T09:00:00'),
    double('ev-tache-2', 'notion-tache-2', 'Tâche : Payer la cantine', '2026-12-09T09:00:00'), // passé : on n'y touche pas
    { id: 'ev-dentiste', subject: 'Dentiste', start: { dateTime: '2026-12-11T13:00:00' }, end: { dateTime: '2026-12-11T14:00:00' }, isReminderOn: false, reminderMinutesBeforeStart: 15, categories: [], singleValueExtendedProperties: [] }
  ]);
  const bilan = await synchroRendezVous({ jeton: async () => 'jeton-test', lire: g.lire, maintenant: MAINTENANT });
  assert.match(bilan, /^rappels : /);
  const ecritures = g.appels.filter((a) => a.method !== 'GET');
  assert.equal(g.appels.filter((a) => a.method === 'DELETE').length, 0, 'rien supprimé');
  assert.ok(g.appels.every((a) => a.url.startsWith('https://graph.microsoft.com/')), 'aucune lecture Notion des tâches');
  // aucune création ni rallumage pour une tâche
  assert.equal(ecritures.filter((a) => /^Tâche : /.test((a.corps && a.corps.subject) || '')).length, 0, '0 double de tâche créé ou recalé');
  const tache1 = ecritures.filter((a) => a.url.endsWith('/me/events/ev-tache-1'));
  assert.deepEqual(tache1.map((a) => a.corps), [{ isReminderOn: false, subject: 'Retiré : Appeler le plombier' }], 'ancien double : rappel coupé');
  assert.equal(ecritures.filter((a) => a.url.endsWith('/me/events/ev-tache-2')).length, 0, 'double passé : rien');
  // vrai rendez-vous : rappel gardé, réglé sur 1 h avant (AGE2, C08) ; plus d'alarme en plus
  const dentiste = ecritures.find((a) => a.url.endsWith('/me/events/ev-dentiste'));
  assert.deepEqual(dentiste && dentiste.corps, { isReminderOn: true, reminderMinutesBeforeStart: 60 }, 'AGE2 : rappel 1 h avant');
  assert.equal(ecritures.filter((a) => a.method === 'POST').length, 0, 'AGE2 : aucune alarme créée en plus');
});

test('RET6 : le code de api/_rappels.js ne crée plus de « Tâche : » ni ne lit les tâches Notion', () => {
  const code = fs.readFileSync(new URL('../api/_rappels.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /subject: sujet\b|'Tâche : ' \+/);
  assert.doesNotMatch(code, /data_sources\/|notion\(/);
  assert.doesNotMatch(code, /reminderMinutesBeforeStart: 15/);
});

test('RET6 : sans connexion Outlook, rien n’est écrit', async () => {
  const { synchroRendezVous } = await import('../api/_rappels.js');
  const g = fauxGraph([]);
  assert.equal(await synchroRendezVous({ jeton: async () => null, lire: g.lire, maintenant: MAINTENANT }), 'pas de connexion Outlook');
  assert.equal(g.appels.length, 0);
});

// ---------- AGE1 (G31) : une chose à heure précise devient un vrai rendez-vous Outlook ----------
// Plan de tests § 4 AGE1 : 10 cas → 100 % dans Outlook (faux Graph) ; heure dictée à l'heure de l'appareil convertie (PO10).
function fauxAgenda(existants = []) {
  const appels = [];
  const lire = async (url, o = {}) => {
    const method = o.method || 'GET';
    appels.push({ method, url, corps: o.body ? JSON.parse(o.body) : null });
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ value: existants }) };
    return { ok: true, status: 201, json: async () => ({ id: 'nouveau' }) };
  };
  return { appels, lire, jeton: async () => 'jeton-test' };
}

test('AGE1 : 10 choses à heure précise → 10 vrais rendez-vous Outlook, un seul rappel 1 h avant (AGE2)', async () => {
  const { rendezVousOutil } = await import('../api/_coeur/rdvHeure.js');
  const cas = [
    ['Appeler le plombier', '2026-12-10T15:00'], ['Dentiste', '2026-12-11T09:30'], ['Banque : signer le prêt', '2026-12-14T11:00'],
    ['Voir le notaire', '2026-12-15T16:45'], ['Visio avec l’agence', '2026-12-16T08:00'], ['Garage : pneus neige', '2026-12-17T14:15'],
    ['Appeler la mutuelle', '2026-12-18T10:00'], ['Coiffeur', '2026-12-19T12:30'], ['Réunion du syndic', '2026-12-21T18:00'], ['Kiné', '2027-07-01T07:00']
  ];
  let poses = 0;
  for (const [titre, date] of cas) {
    const g = fauxAgenda();
    const r = await rendezVousOutil({ titre, date, detail: 'Rendez-vous inventé pour le test' }, { jeton: g.jeton, lire: g.lire });
    const post = g.appels.find((a) => a.method === 'POST');
    assert.ok(r && r.cree && r.rendez_vous, titre + ' : posé');
    assert.ok(post && post.url.endsWith('/me/events'), titre + ' : un vrai rendez-vous Outlook');
    assert.equal(post.corps.start.dateTime, date + ':00');
    assert.equal(post.corps.start.timeZone, 'Europe/Paris');
    assert.equal(post.corps.isReminderOn, true);
    assert.equal(post.corps.reminderMinutesBeforeStart, 60, 'AGE2 : 1 h avant');
    assert.ok(!post.corps.categories.includes('Mon QG'), 'jamais la catégorie cachée');
    poses++;
  }
  assert.equal(poses / cas.length, 1, '100 % des heures précises dans Outlook');
});

test('AGE1 : déjà dans l’agenda = rien de plus ; créneau pris = rien posé seul (P2), tâche gardée ; Outlook injoignable = la tâche est gardée', async () => {
  const { rendezVousOutil } = await import('../api/_coeur/rdvHeure.js');
  const deja = fauxAgenda([{ subject: 'Dentiste', start: { dateTime: '2026-12-11T09:30:00' }, end: { dateTime: '2026-12-11T10:30:00' } }]);
  const r1 = await rendezVousOutil({ titre: 'rdv dentiste', date: '2026-12-11T09:30' }, deja);
  assert.equal(r1.deja, true);
  assert.equal(deja.appels.filter((a) => a.method === 'POST').length, 0);
  const pris = fauxAgenda([{ subject: 'Réunion du club', start: { dateTime: '2026-12-11T09:00:00' }, end: { dateTime: '2026-12-11T10:00:00' } }]);
  const r2 = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30' }, pris);
  assert.equal(r2.chevauchement, true);
  assert.equal(r2.garder, true, 'créneau pris : la tâche est créée quand même');
  assert.ok(r2.detail.includes('Rendez-vous prévu à 09 h 30 (pas encore dans l’agenda Outlook : « Réunion du club » occupe déjà ce créneau'), r2.detail);
  assert.match(r2.note, /forcer_creneau=true/);
  assert.equal(pris.appels.filter((a) => a.method === 'POST').length, 0, 'jamais par-dessus un autre rendez-vous sans accord');
  const sans = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30', detail: 'Pour le prêt' }, { jeton: async () => null, lire: pris.lire });
  assert.equal(sans.garder, true, 'sans Outlook : la tâche est gardée');
  assert.equal(sans.detail, 'Pour le prêt · Rendez-vous prévu à 09 h 30 (pas encore dans l’agenda Outlook : Agenda Outlook injoignable)');
  assert.equal(await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11' }, pris), null, 'sans heure : une tâche');
});

test('AGE1 (relecture G2) : « toute la journée », « libre » et événements techniques ne bloquent pas ; forcer_creneau = Oui au chevauchement ; fenêtre au décalage de Paris', async () => {
  const { rendezVousOutil } = await import('../api/_coeur/rdvHeure.js');
  const autour = fauxAgenda([
    { subject: 'Congés', isAllDay: true, start: { dateTime: '2026-12-11T00:00:00' }, end: { dateTime: '2026-12-12T00:00:00' } },
    { subject: 'Créneau libre', showAs: 'free', start: { dateTime: '2026-12-11T09:00:00' }, end: { dateTime: '2026-12-11T10:00:00' } },
    { subject: 'Retiré : Tâche : arroser', start: { dateTime: '2026-12-11T09:00:00' }, end: { dateTime: '2026-12-11T09:30:00' } },
    { subject: 'Tâche : payer la cantine', start: { dateTime: '2026-12-11T09:15:00' }, end: { dateTime: '2026-12-11T09:45:00' } }
  ]);
  const r = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30' }, autour);
  assert.equal(r.cree, true, 'rien de réel sur le créneau : posé');
  const get = autour.appels.find((a) => a.method === 'GET').url;
  assert.match(get, /startDateTime=2026-12-11T00:00:00%2B01:00&endDateTime=2026-12-11T23:59:59%2B01:00/, 'hiver : +01:00');
  assert.match(get, /isAllDay,showAs/);
  const ete = fauxAgenda();
  await rendezVousOutil({ titre: 'Kiné', date: '2027-07-01T07:00' }, ete);
  assert.match(ete.appels[0].url, /%2B02:00/, 'été : +02:00');
  const pris = fauxAgenda([{ subject: 'Réunion du club', start: { dateTime: '2026-12-11T09:00:00' }, end: { dateTime: '2026-12-11T10:00:00' } }]);
  const f = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30', forcer_creneau: true }, pris);
  assert.equal(f.cree, true, 'forcer_creneau (Oui de l’utilisateur) : posé malgré le chevauchement');
  assert.equal(pris.appels.filter((a) => a.method === 'POST').length, 1);
});

test('AGE1 (PO10) : heure dite à l’heure de l’appareil convertie à l’heure de Paris, jour compris', async () => {
  const { versParis, depuisDateNotion, poserRendezVous } = await import('../api/_coeur/rdvHeure.js');
  assert.deepEqual(versParis('2026-12-10', '15:00', 'Asia/Bangkok'), { date: '2026-12-10', heure: '09:00' }, 'hiver : 6 h d’écart');
  assert.deepEqual(versParis('2027-07-01', '15:00', 'Asia/Bangkok'), { date: '2027-07-01', heure: '10:00' }, 'été : 5 h d’écart');
  assert.deepEqual(versParis('2026-12-10', '03:00', 'Asia/Bangkok'), { date: '2026-12-09', heure: '21:00' }, 'la veille à Paris');
  assert.deepEqual(versParis('2026-12-10', '15:00', null), { date: '2026-12-10', heure: '15:00' }, 'sans fuseau : déjà Paris');
  assert.deepEqual(versParis('2026-12-10', '15:00', 'Pas/UnFuseau'), { date: '2026-12-10', heure: '15:00' }, 'fuseau inconnu : rien ne change');
  assert.deepEqual(depuisDateNotion('2026-12-10T15:00:00.000+07:00'), { date: '2026-12-10', heure: '09:00' });
  assert.deepEqual(depuisDateNotion('2026-12-10T15:00'), { date: '2026-12-10', heure: '15:00' });
  assert.equal(depuisDateNotion('2026-12-10'), null);
  const g = fauxAgenda();
  const r = await poserRendezVous({ titre: 'Dentiste', date: '2026-12-10', heure: '15:00', fuseau: 'Asia/Bangkok' }, g);
  assert.equal(r.pose, true);
  assert.equal(g.appels.find((a) => a.method === 'POST').corps.start.dateTime, '2026-12-10T09:00:00', 'posé à 9 h à Paris = 15 h en Thaïlande');
});

test('AGE1 : l’outil ajouter_tache et l’ancien écran posent le vrai rendez-vous ; la tâche n’est gardée que sans Outlook', () => {
  const journee = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const run = journee.slice(journee.indexOf("name: 'ajouter_tache'"), journee.indexOf("name: 'modifier_tache'"));
  assert.ok(run.indexOf('rendezVousOutil(a)') > 0 && run.indexOf('rendezVousOutil(a)') < run.indexOf('verdictTache(a.titre)'), 'le rendez-vous passe avant la création d’une tâche');
  assert.ok(run.includes('if (rdv && !rdv.garder) return avecMail(a, '), 'le paramètre mail n’est pas ignoré sur le chemin du rendez-vous');
  assert.ok(run.includes('if (rdv && rdv.detail) a = { ...a, detail: rdv.detail }'), 'pas posé : la tâche est créée avec l’heure dans le détail');
  assert.equal(run.split('...rdvNote').length - 1, 5, 'les 2 chemins de création et les 3 réponses « doublon » disent pourquoi le rendez-vous n’est pas posé');
  assert.match(fs.readFileSync(new URL('../api/items.js', import.meta.url), 'utf8'), /rendezVousDepuisNotion\(input\.title, input\.date\.start\)/);
});

// ---------- AGE2 (G42, C08) : un seul rappel, 60 min avant ----------
test('AGE2 : vrai rendez-vous du matin recalé à 1 h avant ; ancienne alarme « Dans 1 h » coupée, jamais recréée ; rien supprimé', async () => {
  const { synchroRendezVous } = await import('../api/_rappels.js');
  const g = fauxGraph([
    { id: 'ev-matin', subject: 'Notaire', start: { dateTime: '2026-12-11T08:30:00' }, end: { dateTime: '2026-12-11T09:30:00' }, isReminderOn: true, reminderMinutesBeforeStart: 750, categories: [], singleValueExtendedProperties: [] },
    { id: 'ev-bon', subject: 'Kiné', start: { dateTime: '2026-12-12T16:00:00' }, end: { dateTime: '2026-12-12T17:00:00' }, isReminderOn: true, reminderMinutesBeforeStart: 60, categories: ['Rdv Mon QG'], singleValueExtendedProperties: [] },
    double('ev-alarme', 'rdv1h:ev-matin', '⏰ Dans 1 h : Notaire', '2026-12-11T07:30:00')
  ]);
  await synchroRendezVous({ jeton: async () => 'jeton-test', lire: g.lire, maintenant: MAINTENANT });
  const ecritures = g.appels.filter((a) => a.method !== 'GET');
  assert.deepEqual(ecritures.find((a) => a.url.endsWith('/ev-matin')).corps, { isReminderOn: true, reminderMinutesBeforeStart: 60 }, 'matin : 1 h avant (avant : la veille à 20 h)');
  assert.equal(ecritures.filter((a) => a.url.endsWith('/ev-bon')).length, 0, 'déjà 1 h avant : rien');
  assert.deepEqual(ecritures.find((a) => a.url.endsWith('/ev-alarme')).corps, { isReminderOn: false, subject: 'Retiré : Dans 1 h : Notaire' }, 'un seul rappel : l’alarme en plus est coupée');
  assert.equal(ecritures.filter((a) => a.method === 'POST' || a.method === 'DELETE').length, 0, 'rien créé, rien supprimé');
  const { preparerRendezVous } = await import('../api/_coeur/index.js');
  const p = preparerRendezVous({ titre: 'Dentiste', date: '2026-12-11', heure: '09:30' });
  assert.equal(p.graph.reminderMinutesBeforeStart, 60, 'rendez-vous posé par Mon QG : 1 h avant');
});

// Relecture du 08/12 (mineurs) : forcer (doublon) séparé de forcer_creneau (P2) ; rendez-vous posé = mail rangé comme traité.
test('AGE1 : « appeler la banque demain 9 h 30 », réunion à 9 h et tâche proche : sans forcer_creneau, rien par-dessus la réunion', async () => {
  const { rendezVousOutil } = await import('../api/_coeur/rdvHeure.js');
  const reunion = [{ subject: 'Réunion du club', start: { dateTime: '2026-12-11T09:00:00' }, end: { dateTime: '2026-12-11T10:00:00' } }];
  // 1er envoi : créneau pris → tâche gardée, rien posé ; l'outil répond « doublon possible » (tâche proche) avec la raison du créneau
  const g1 = fauxAgenda(reunion);
  const r1 = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30', detail: 'Pour le prêt' }, g1);
  assert.equal(r1.garder, true); assert.equal(r1.chevauchement, true);
  // 2e envoi : l'utilisateur dit « c'est une autre tâche » → forcer=true (doublon), toujours pas forcer_creneau
  const g2 = fauxAgenda(reunion);
  const r2 = await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30', detail: 'Pour le prêt', forcer: true }, g2);
  assert.equal(r2.garder, true, 'forcer (doublon) ne pose jamais par-dessus un autre rendez-vous');
  assert.equal([...g1.appels, ...g2.appels].filter((a) => a.method === 'POST').length, 0, 'rien posé par-dessus la réunion');
  // 3e envoi : Oui au créneau → forcer_creneau=true : posé
  const g3 = fauxAgenda(reunion);
  assert.equal((await rendezVousOutil({ titre: 'Appeler la banque', date: '2026-12-11T09:30', forcer_creneau: true }, g3)).cree, true);
  // l'outil : les 3 réponses « doublon » / « déjà là » portent la raison du créneau pris ; forcer_creneau est dans le schéma
  const journee = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const run = journee.slice(journee.indexOf("name: 'ajouter_tache'"), journee.indexOf("name: 'modifier_tache'"));
  assert.ok(run.includes("if (verdict && verdict.verdict === 'doute') return { ...rdvNote,"), 'doute du cœur : rdvNote dans la réponse');
  assert.ok(run.includes('if (proches.length) return { ...rdvNote,'), 'doute de l’ancienne vérification : rdvNote dans la réponse');
  assert.ok(run.includes('forcer_creneau: { type: \'boolean\''));
  assert.ok(fs.readFileSync(new URL('../api/_coeur/rdvHeure.js', import.meta.url), 'utf8').includes('forcer: a.forcer_creneau === true'));
});

test('AGE1 : rendez-vous posé ou déjà dans l’agenda → le mail est rangé comme traité (pas gardé « jusqu’à la tâche »)', () => {
  const journee = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const ligne = journee.split('\n').find((l) => l.includes('if (rdv && !rdv.garder) return avecMail('));
  assert.ok(ligne, 'chemin du rendez-vous');
  assert.ok(!/garder:\s*true/.test(ligne), 'jamais { garder: true } sur ce chemin');
  assert.match(ligne, /avecMail\(a, rdv\.cree \? await avecEcheance\(a, String\(rdv\.date\)\.slice\(0, 10\), rdv\) : rdv\);$/, 'avecMail sans garder = marquerTraite traité');
  const aides = fs.readFileSync(new URL('../api/_outils_aides.js', import.meta.url), 'utf8');
  assert.match(aides, /export async function marquerTraite\(cle, \{ garder = false \} = \{\}\)/, 'par défaut : traité (drapeau terminé, lu)');
});
