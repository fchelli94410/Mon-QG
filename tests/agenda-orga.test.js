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
  // vrai rendez-vous : rappel gardé (règle d'avant, AGE2 la changera) et alarme d'1 h
  const dentiste = ecritures.find((a) => a.url.endsWith('/me/events/ev-dentiste'));
  assert.deepEqual(dentiste && dentiste.corps, { isReminderOn: true, reminderMinutesBeforeStart: 180 }, '14 h à Paris : rappel 3 h avant');
  const alarme = ecritures.find((a) => a.method === 'POST');
  assert.ok(alarme && /^⏰ Dans 1 h : Dentiste/.test(alarme.corps.subject), 'alarme d’1 h du vrai rendez-vous');
  assert.equal(ecritures.filter((a) => a.method === 'POST').length, 1, 'une seule création : l’alarme du rendez-vous');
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
