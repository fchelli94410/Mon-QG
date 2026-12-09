// AGE3 (décision C92) : le bouton d'un rendez-vous ouvre l'agenda de l'appareil (iPhone : Calendrier à l'heure du rendez-vous ;
// ordinateur : Outlook du bureau sur le rendez-vous, sinon « Ouvrir Outlook » sur le calendrier ; jamais Outlook web, MAI1),
// choisi au même endroit que les mails (public/appareil.js) ; la page Agenda montre le jour et le lendemain, 0 oubli sur 5 cas
// (dimanche, minuit, plusieurs jours, journée entière, fuseau) ; agenda absent = « agenda pas lu ». Faux Outlook, données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { appareil, REPLI_IPHONE, REPLI_BUREAU, REPLI_AGENDA_BUREAU } from '../public/appareil.js';
import { lienExterne, carteRdv, pageAgenda } from '../public/agenda.js';
import { lienOuvrirMail } from '../public/jour.js';
import { ouvrirMail } from '../api/_outlookpc.js';
import { vueAgenda, formeRdv, lundiDe, lienCalendrier } from '../api/_coeur/agendaVue.js';
import { evenementParis } from '../api/_coeur/api.js';
import { toEvent } from '../api/_ms.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 iPad';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
const WEB = /https?:\/\/[^"'\s]*outlook\.(office|office365|live)\.com/i;
// id Outlook « classique » inventé : 00 03 <boîte> 00 <EntryID de 46 octets> (api/_outlookpc.js entryIdLocal)
const ENTRY = Buffer.alloc(46, 0xab);
const ID_CLASSIQUE = 'ms_' + Buffer.concat([Buffer.from([0, 3, 1, 0, 0x78, 0, 46, 0]), ENTRY]).toString('base64').replace(/\//g, '-').replace(/\+/g, '_');
const AUJ = jourParis();
const monde = () => coeur({ base: baseMemoire({ qg_taches: [], qg_relances: [] }), qui: 'ecran' });
const lu = (evenements) => async () => ({ evenements, agenda: 'ok' });
const ids = (v) => v.jours.flatMap((j) => j.rendez_vous.map((e) => e.id.split('@')[0]));

test('AGE3 appareil : un seul choix iPhone / ordinateur, le même pour les mails et l’agenda (MAI1)', () => {
  assert.equal(appareil(IPHONE), 'iphone');
  assert.equal(appareil(IPAD), 'iphone', 'iPad qui se dit Macintosh (uaNavigateur ajoute « iPad »)');
  assert.equal(appareil(PC), 'bureau');
  assert.equal(appareil(MAC), 'bureau');
  assert.equal(appareil(ANDROID), 'telephone');
  assert.equal(appareil(''), null);
  // mails : téléphone → appli Outlook ; ordinateur → page de Mon QG (outlook:EntryID)
  assert.equal(lienOuvrirMail('', IPHONE), REPLI_IPHONE);
  assert.match(String(lienOuvrirMail('https://outlook.office365.com/owa/?ItemID=AAMkAGI2TG93AAA%2FBBB%2BCCC%3D', PC)), /^\/api\/home\?op=ouvrirmail/);
  // le code n'est écrit qu'une fois : plus aucun test d'appareil en dur dans les trois fichiers
  for (const f of ['../public/agenda.js', '../public/jour.js', '../api/_outlookpc.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\/iPhone\|iPad|Windows\|Macintosh/, `${f} : le choix passe par public/appareil.js`);
    assert.match(src, /appareil\.js/);
  }
});

test('AGE3 2 cas : iPhone → Calendrier à l’heure du rendez-vous ; PC → Outlook du bureau sur le rendez-vous ; 0 lien web', () => {
  const e = formeRdv({ id: ID_CLASSIQUE, titre: 'Rendez-vous inventé', debut: '2026-12-10T14:30', fin: '2026-12-10T15:00' });
  // 10/12/2026 14:30 à Paris = 13:30 UTC
  const attendu = `calshow:${(Date.UTC(2026, 11, 10, 13, 30) - Date.UTC(2001, 0, 1)) / 1000}`;
  assert.deepEqual(lienExterne(e, IPHONE), { href: attendu, texte: 'Ouvrir dans Calendrier' }, 'cas 1 : iPhone');
  assert.deepEqual(lienExterne(e, PC), { href: `outlook:${ENTRY.toString('hex').toUpperCase()}`, texte: 'Ouvrir dans Outlook' }, 'cas 2 : PC');
  assert.equal(lienExterne(e, MAC).href, lienExterne(e, PC).href, 'Mac = ordinateur');
  for (const u of [IPHONE, PC, MAC]) assert.ok(!WEB.test(carteRdv(e, u)), `jamais Outlook web (${u.slice(13, 30)})`);
});

test('AGE3 replis : PC sans lien précis = gros bouton « Ouvrir Outlook » (calendrier) ; iPhone sans heure = appli Outlook', () => {
  const e = formeRdv({ id: 'r-sans-entryid', titre: 'Rendez-vous', debut: `${AUJ}T10:00` });
  assert.equal(e.bureau, null);
  assert.deepEqual(lienExterne(e, PC), { href: REPLI_AGENDA_BUREAU, texte: 'Ouvrir Outlook' });
  assert.equal(REPLI_AGENDA_BUREAU, 'outlook:calendar');
  assert.notEqual(REPLI_AGENDA_BUREAU, REPLI_BUREAU, 'l’agenda ouvre le calendrier, pas la boîte de réception');
  assert.match(carteRdv(e, PC), /href="outlook:calendar"[^>]*>.*Ouvrir Outlook/);
  assert.deepEqual(lienExterne({ calendrier: null, bureau: null }, IPHONE), { href: 'ms-outlook://', texte: 'Ouvrir Outlook' });
  assert.equal(lienExterne(e, ANDROID), null, 'autre téléphone : rien (ni calshow, ni web)');
  // bas de la page Agenda : iPhone = Calendrier sur aujourd'hui ; PC = Outlook du bureau
  const v = { mode: 'semaine', calendrier: 'calshow:1', semaine: [], total: 0, jours: [] };
  const bas = (u) => { const nav = globalThis.navigator; Object.defineProperty(globalThis, 'navigator', { value: { userAgent: u, platform: '', maxTouchPoints: 0 }, configurable: true }); try { return pageAgenda(v); } finally { Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true }); } };
  assert.match(bas(IPHONE), /class="lien-bas" href="calshow:1">Ouvrir dans Calendrier/);
  assert.match(bas(PC), /class="lien-bas" href="outlook:calendar">Ouvrir Outlook/);
});

test('AGE3 mails inchangés : PC → Outlook du bureau, iPhone → appli Outlook (même choix serveur)', async () => {
  const q = new URLSearchParams({ id: 'AAMkAGI2TG93AAA-BBB_CCC=' });
  assert.match((await ouvrirMail(q, { ua: PC })).page, /outlook:inbox/);
  assert.match((await ouvrirMail(q, { ua: IPHONE })).page, /ms-outlook:\/\/emails\/message\/open/);
  assert.match((await ouvrirMail(q, { ua: IPAD })).page, /ms-outlook:\/\//);
});

test('AGE3 page Agenda : jour et lendemain, 0 oubli sur 5 cas (dimanche, minuit, plusieurs jours, journée entière, fuseau)', async () => {
  const dim = ajouterJours(lundiDe(AUJ), 6), lun = ajouterJours(dim, 1), sam = ajouterJours(dim, -1);
  // fuseau : Outlook rend l'heure en UTC ; dimanche 23:30 UTC = lundi 00:30 (hiver) ou 01:30 (été) à Paris → demain
  const fuseau = evenementParis(toEvent({ id: 'f', subject: 'Cas fuseau', start: { dateTime: `${dim}T23:30:00.0000000`, timeZone: 'UTC' }, end: { dateTime: `${dim}T23:59:00.0000000`, timeZone: 'UTC' } }));
  // journée entière sur trois jours (samedi → lundi), Outlook met la fin au lendemain minuit
  const longue = evenementParis(toEvent({ id: 'p', subject: 'Cas plusieurs jours', isAllDay: true, start: { dateTime: `${sam}T00:00:00.0000000`, timeZone: 'UTC' }, end: { dateTime: `${ajouterJours(lun, 1)}T00:00:00.0000000`, timeZone: 'UTC' } }));
  const entiere = evenementParis(toEvent({ id: 'j', subject: 'Cas journée entière', isAllDay: true, start: { dateTime: `${lun}T00:00:00.0000000`, timeZone: 'UTC' }, end: { dateTime: `${ajouterJours(lun, 1)}T00:00:00.0000000`, timeZone: 'UTC' } }));
  assert.equal(fuseau.debut.slice(0, 10), lun, 'fuseau : jour de Paris');
  assert.equal(longue.fin, lun, 'journée entière : dernier jour gardé (fin incluse)');
  const cas = [
    { id: 'd', titre: 'Cas dimanche', debut: `${dim}T18:00`, fin: `${dim}T19:00`, journee: false },
    { id: 'm', titre: 'Cas minuit', debut: `${lun}T00:00`, fin: `${lun}T00:30`, journee: false },
    { ...longue, id: 'p' }, { ...entiere, id: 'j' }, { ...fuseau, id: 'f' },
    { id: 'n', titre: 'Fin à minuit pile', debut: `${dim}T23:00`, fin: `${lun}T00:00`, journee: false }
  ];
  const v = await vueAgenda(monde(), { taches: [], relances: [] }, dim, { rdv: lu(cas) });
  assert.deepEqual(v.jours.map((j) => j.titre), ['Aujourd’hui', 'Demain'], 'un dimanche, demain (lundi) est compris');
  const [ajd, dem] = v.jours;
  assert.deepEqual(ajd.rendez_vous.map((e) => e.id.split('@')[0]).sort(), ['d', 'n', 'p'].sort(), 'aujourd’hui : dimanche, fin à minuit pile, plusieurs jours (commencé samedi)');
  assert.deepEqual(dem.rendez_vous.map((e) => e.id.split('@')[0]).sort(), ['f', 'j', 'm', 'p'].sort(), 'demain : minuit, fuseau, journée entière, plusieurs jours (dernier jour)');
  for (const c of ['d', 'm', 'p', 'j', 'f']) assert.ok(ids(v).includes(c), `0 oubli : ${c}`);
  assert.ok(!dem.rendez_vous.some((e) => e.id.startsWith('n')), 'une fin à minuit pile ne déborde pas sur le lendemain');
  const suite = ajd.rendez_vous.find((e) => e.id === `p@${dim}`);
  assert.ok(suite && suite.journee, 'plusieurs jours : montré « Journée » les jours suivants');
  assert.equal(v.semaine[5].rdv, 1, 'samedi : son point (début du rendez-vous long)');
  assert.equal(v.total, 6, 'compteur : chaque rendez-vous une fois, même sur plusieurs jours');
  // à l'heure sur deux jours : 00:00 jusqu'à sa fin le lendemain
  const nuit = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { rdv: lu([{ id: 'x', titre: 'De nuit', debut: `${AUJ}T23:30`, fin: `${ajouterJours(AUJ, 1)}T00:45`, journee: false }]) });
  const lendemain = nuit.jours.find((j) => j.date === ajouterJours(AUJ, 1)).rendez_vous[0];
  assert.deepEqual([lendemain.debut, lendemain.fin, lendemain.duree, lendemain.journee], ['00:00', '00:45', 45, false]);
});

test('AGE3 D4 absente : « agenda pas lu », jamais « 0 rendez-vous »', async () => {
  for (const agenda of ['erreur', 'absent']) {
    const v = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { rdv: async () => ({ evenements: [], agenda }) });
    assert.equal(v.jours, null);
    assert.equal(v.manque[0].source, 'D4');
    assert.match(v.manque[0].texte, /Agenda pas lu/);
    const html = pageAgenda(v);
    assert.match(html, /Agenda pas lu|pas branché/);
    assert.doesNotMatch(html, /0 rendez-vous/);
  }
  const sans = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, {});
  assert.match(pageAgenda(sans), /Agenda pas lu pour l’instant/);
});

test('AGE3 F2 : Calendrier de l’iPhone à l’heure juste les jours de changement d’heure (décalage pris à l’heure du rendez-vous)', () => {
  const cs = (ms) => `calshow:${(ms - Date.UTC(2001, 0, 1)) / 1000}`;
  assert.equal(lienCalendrier('2026-03-29T01:30'), cs(Date.UTC(2026, 2, 29, 0, 30)), 'mars, avant le passage à l’heure d’été (UTC+1)');
  assert.equal(lienCalendrier('2026-03-29T12:00'), cs(Date.UTC(2026, 2, 29, 10, 0)), 'mars, après (UTC+2)');
  assert.equal(lienCalendrier('2026-10-25T01:30'), cs(Date.UTC(2026, 9, 24, 23, 30)), 'octobre, avant le retour à l’heure d’hiver (UTC+2)');
  assert.equal(lienCalendrier('2026-10-25T12:00'), cs(Date.UTC(2026, 9, 25, 11, 0)), 'octobre, après (UTC+1)');
});

test('AGE3 F3, F4 : la suite ouvre Calendrier sur SON jour ; une fin à minuit pile garde son heure (22:00 – 00:00 · 2 h)', async () => {
  const j1 = ajouterJours(AUJ, 1), j2 = ajouterJours(AUJ, 2);
  const v = await vueAgenda(monde(), { taches: [], relances: [] }, AUJ, { rdv: lu([{ id: 'long', titre: 'Long', debut: AUJ, fin: j2, journee: true }, { id: 'soir', titre: 'Soir', debut: `${AUJ}T22:00`, fin: `${j1}T00:00` }]) });
  const suite = v.jours.find((j) => j.date === j1).rendez_vous.find((e) => e.rdv === 'long');
  assert.equal(suite.calendrier, lienCalendrier(j1), 'Calendrier sur le jour de la suite');
  assert.notEqual(suite.calendrier, lienCalendrier(AUJ));
  const soir = v.jours.find((j) => j.date === AUJ).rendez_vous.find((e) => e.id === 'soir');
  assert.deepEqual([soir.debut, soir.fin, soir.duree], ['22:00', '00:00', 120]);
  assert.match(carteRdv(soir, PC), /22:00 – 00:00 · 2 h/);
  assert.ok(!v.jours.some((j) => j.date === j1 && j.rendez_vous.some((e) => (e.rdv || e.id) === 'soir')), 'pas de suite le lendemain');
});

test('AGE3 F5 : un rendez-vous lié à une tâche n’est montré qu’une fois, aussi les jours de suite', async () => {
  const c = coeur({ base: baseMemoire({ qg_taches: [{ id: 't', titre: 'Tâche liée', date: AUJ, statut: 'ouverte', version: 1, cree_le: `${AUJ}T08:00:00Z` }], qg_relances: [] }), qui: 'ecran' });
  const etats = c.base.etats.bind(c.base);
  c.base.etats = async (p) => (p === 'rdv-tache:' ? { lie: { tache: 't' } } : etats(p));
  const d = { taches: await c.base.lire('qg_taches', { statut: 'ouverte' }), relances: [] };
  const v = await vueAgenda(c, d, AUJ, { params: { jour: AUJ }, rdv: lu([{ id: 'lie', titre: 'Tâche liée', debut: ajouterJours(AUJ, -1), fin: ajouterJours(AUJ, 1), journee: true }]) });
  assert.deepEqual(v.rendez_vous, [], 'la suite du jour est retirée comme le premier jour');
});
