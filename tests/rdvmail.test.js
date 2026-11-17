// 17/11 soir : un mail de rendez-vous (pris, déplacé, annulé) va tout seul dans l'agenda Outlook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rdvDuSite, rdvValide, datesDuTexte, versUtc, poserRdv, CAT_RDV } from '../api/_rdvmail.js';

const doctolib = (subject, texte = '', recu = '2026-11-17T08:50:00Z') => ({ id: 'm1', subject, texte, receivedDateTime: recu, from: { emailAddress: { address: 'no-reply@doctolib.fr', name: 'Doctolib' } } });

test('Doctolib « RDV déplacé au mercredi 18 novembre 2026 à 11h00 » : rendez-vous déplacé le 18/11 à 11 h', () => {
  const r = rdvDuSite(doctolib('RDV déplacé au mercredi 18 novembre 2026 à 11h00', 'Votre rendez-vous du mardi 17 novembre 2026 à 09h30 avec Dr Martin a été déplacé au mercredi 18 novembre 2026 à 11h00.'));
  assert.equal(r.jour, '2026-11-18'); assert.equal(r.heure, '11:00'); assert.equal(r.etat, 'deplace');
  assert.equal(r.ancien_jour, '2026-11-17'); assert.equal(r.ancien_heure, '09:30');
  assert.match(r.titre, /Dr Martin/);
});

test('Doctolib « Votre rendez-vous demain à 09h30 » et « du mardi 17 novembre 2026 à 09h30 » : rendez-vous pris', () => {
  assert.deepEqual([rdvDuSite(doctolib('Votre rendez-vous demain à 09h30', '', '2026-11-16T13:25:00Z'))].map((r) => [r.jour, r.heure, r.etat])[0], ['2026-11-17', '09:30', 'pris']);
  const r = rdvDuSite(doctolib('Votre rendez-vous du mardi 17 novembre 2026 à 09h30'));
  assert.equal(r.jour, '2026-11-17'); assert.equal(r.etat, 'pris');
});

test('annulation Doctolib reconnue ; mail d’un autre expéditeur ou sans heure : rien', () => {
  assert.equal(rdvDuSite(doctolib('Rendez-vous annulé : jeudi 19 novembre 2026 à 14h15')).etat, 'annule');
  assert.equal(rdvDuSite({ ...doctolib('Votre rendez-vous du 18 novembre 2026 à 11h00'), from: { emailAddress: { address: 'promo@ebay.fr' } } }), null);
  assert.equal(rdvDuSite(doctolib('Pensez à prendre rendez-vous')), null);
});

test('dates : année absente en décembre = année suivante ; heure impossible ignorée', () => {
  assert.equal(datesDuTexte('le 3 janvier à 10h', '2026-12-20T10:00:00Z')[0].jour, '2027-01-03');
  assert.equal(datesDuTexte('le 3 janvier à 25h').length, 0);
});

test('réponse de l’IA vérifiée : date passée, inventée ou mal formée refusée', () => {
  const now = new Date('2026-11-17T18:00:00Z');
  assert.equal(rdvValide({ jour: '2026-11-18', heure: '11:00', titre: 'RDV dentiste', etat: 'deplace' }, now).heure, '11:00');
  assert.equal(rdvValide({ jour: '2025-01-01', heure: '11:00' }, now), null);
  assert.equal(rdvValide({ jour: 'demain' }, now), null);
  assert.equal(rdvValide({ jour: '2026-11-20', heure: '9h' }, now).heure, null, 'heure mal formée = journée');
});

test('heure de Paris -> UTC (hiver +1, été +2)', () => {
  assert.equal(versUtc('2026-11-18', '11:00').toISOString(), '2026-11-18T10:00:00.000Z');
  assert.equal(versUtc('2026-07-01', '11:00').toISOString(), '2026-07-01T09:00:00.000Z');
});

// faux Outlook : agenda en mémoire
function fauxOutlook(evs) {
  const appels = [];
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url); appels.push({ u, m: o.method || 'GET', b: o.body ? JSON.parse(o.body) : null });
    if (u.includes('/calendarview')) {
      const q = new URL(u); const a = new Date(q.searchParams.get('startDateTime')), b = new Date(q.searchParams.get('endDateTime'));
      return { ok: true, json: async () => ({ value: evs.filter((e) => new Date(e.start.dateTime + 'Z') >= a && new Date(e.start.dateTime + 'Z') < b) }) };
    }
    if (o.method === 'PATCH') { const id = u.split('/events/')[1]; Object.assign(evs.find((e) => e.id === id), JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; }
    if (o.method === 'POST') { const e = { id: 'n' + evs.length, ...JSON.parse(o.body) }; evs.push(e); return { ok: true, json: async () => e }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return appels;
}
const dans = (j) => new Date(Date.now() + j * 86400000).toISOString().slice(0, 10);

test('déplacé : l’ancien rendez-vous est bougé (pas de doublon, rien supprimé)', async () => {
  const evs = [{ id: 'a', subject: 'Dentiste Dr Martin', start: { dateTime: versUtc(dans(1), '09:30').toISOString().slice(0, 19) }, end: { dateTime: '' }, categories: [] }];
  fauxOutlook(evs);
  const p = await poserRdv('jeton', { jour: dans(2), heure: '11:00', titre: 'RDV Dr Martin (Doctolib)', etat: 'deplace', ancien_jour: dans(1), ancien_heure: '09:30' }, doctolib('x'));
  assert.equal(p.fait, 'deplace'); assert.equal(evs.length, 1);
  assert.equal(evs[0].start.dateTime, versUtc(dans(2), '11:00').toISOString().slice(0, 19));
});

test('déplacé sans ancien dans l’agenda : nouveau rendez-vous créé ; rappel du même rendez-vous : pas de doublon', async () => {
  const evs = []; fauxOutlook(evs);
  const r = { jour: dans(1), heure: '11:00', titre: 'RDV médical (Doctolib)', etat: 'deplace' };
  assert.equal((await poserRdv('jeton', r, doctolib('x'))).fait, 'cree');
  assert.equal(evs.length, 1); assert.deepEqual(evs[0].categories, [CAT_RDV]); assert.equal(evs[0].isReminderOn, true);
  assert.equal((await poserRdv('jeton', { ...r, etat: 'pris' }, doctolib('Votre rendez-vous demain à 11h00'))).fait, 'deja');
  assert.equal(evs.length, 1);
});

test('annulé : le rendez-vous est renommé « ANNULÉ – », jamais supprimé', async () => {
  const evs = [{ id: 'a', subject: 'RDV médical (Doctolib)', start: { dateTime: versUtc(dans(3), '14:15').toISOString().slice(0, 19) }, end: { dateTime: '' }, categories: [CAT_RDV] }];
  const appels = fauxOutlook(evs);
  assert.equal((await poserRdv('jeton', { jour: dans(3), heure: '14:15', titre: 'RDV médical (Doctolib)', etat: 'annule' }, doctolib('x'))).fait, 'annule');
  assert.match(evs[0].subject, /^ANNULÉ – /); assert.equal(evs.length, 1);
  assert.ok(!appels.some((a) => a.m === 'DELETE'));
});
