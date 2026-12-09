// GAR9 (cahier agenda, l. 118 ; C06, G58, DC07) : tri des mails 7 fois par jour (cron `5 0-18/3` en UTC : de 1 h à 19 h à
// Paris l'hiver, de 7 h à 1 h en Thaïlande) + alerte à l'arrivée d'un mail (abonnement Outlook → /api/notif → tri en direct).
// Lecture des fichiers et faux Microsoft Graph (fetch remplacé) : aucun réseau, aucun secret.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { garderAbonnement, clientState } from '../api/_direct.js';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const REGLAGES = JSON.parse(lire('config/organisation.json'));

/** Heures UTC d'un champ « heure » de cron (« 0-18/3 », « 1,4,7 », « * »). */
function heures(champ) {
  const out = new Set();
  for (const part of champ.split(',')) {
    const [plage, pas = '1'] = part.split('/');
    const [de, a] = plage === '*' ? [0, 23] : plage.includes('-') ? plage.split('-').map(Number) : [Number(plage), pas === '1' ? Number(plage) : 23];
    for (let h = de; h <= a; h += Number(pas)) out.add(h);
  }
  return [...out].sort((x, y) => x - y);
}
const heureA = (h, fuseau, mois = '01') => Number(new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(`2026-${mois}-15T${String(h).padStart(2, '0')}:05:00Z`)).find((p) => p.type === 'hour').value);

test('GAR9 critère 1 : le tri passe 7 fois par jour, toutes les 3 h de 0 h à 18 h UTC (crons Vercel = réglages ; C93)', () => {
  const y = lire('.github/workflows/tri-mails.yml');
  // C93 (09/12, offre gratuite) : les passages sont des crons Vercel (Hobby : une entrée par heure, chacune une fois par jour)
  assert.equal([...y.matchAll(/^\s*- cron: '([^']+)'/gm)].length, 0, 'plus de passage programmé sur GitHub (secours à la main)');
  const crons = JSON.parse(lire('vercel.json')).crons.filter((c) => c.path.startsWith('/api/tri?passage=robot&h='));
  const [min, h, jm, mois, js] = REGLAGES.robots.tri.split(' ');
  assert.equal(min, '5'); assert.deepEqual([jm, mois, js], ['*', '*', '*'], 'tous les jours');
  const hs = heures(h);
  assert.deepEqual(crons.map((c) => c.schedule), hs.map((x) => `5 ${x} * * *`), 'crons Vercel = réglages');
  assert.deepEqual(crons.map((c) => c.path), hs.map((x) => '/api/tri?passage=robot&h=' + x));
  assert.equal(hs.length, 7, '7 passages par jour');
  assert.deepEqual(hs, [0, 3, 6, 9, 12, 15, 18]);
  // de 1 h à 19 h à Paris l'hiver, de 7 h à 1 h en Thaïlande (cahier GAR9)
  assert.deepEqual(hs.map((x) => heureA(x, 'Europe/Paris')), [1, 4, 7, 10, 13, 16, 19]);
  assert.deepEqual(hs.map((x) => heureA(x, 'Asia/Bangkok')), [7, 10, 13, 16, 19, 22, 1]);
  assert.match(y, /workflow_dispatch:/, 'lancement à la main possible');
  assert.match(y, /api\/tri\?passage=robot/, 'chaque passage appelle le tri du serveur');
});

test('GAR9 critère 2 : l’arrivée d’un mail déclenche le tri — abonnement Outlook aux mails reçus vers /api/notif, gardé à chaque tri', async () => {
  const appels = [];
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    appels.push({ url: String(url), methode: o.method || 'GET', corps: o.body ? JSON.parse(o.body) : null });
    if (o.method === 'POST') return { ok: true, status: 201, json: async () => ({ id: 'abo-' + appels.length, expirationDateTime: '2099-01-01T00:00:00Z' }) };
    return { ok: true, status: 200, json: async () => ({ value: [] }) };
  });
  try {
    const etat = {};
    await garderAbonnement('jeton-' + 'invente', etat);
    const recus = appels.find((x) => x.methode === 'POST' && /inbox/.test(x.corps.resource));
    assert.ok(recus, 'abonnement aux mails reçus créé');
    assert.equal(recus.corps.changeType, 'created', 'prévenu à chaque nouveau mail');
    assert.match(recus.corps.notificationUrl, /\/api\/notif$/);
    assert.equal(recus.corps.clientState, clientState(), 'signé : une fausse alerte est refusée');
    assert.ok(etat.subId && etat.subFin, 'abonnement gardé pour être renouvelé');
    assert.ok(!appels.some((x) => x.methode === 'DELETE'), 'aucun abonnement effacé quand il n’y a pas de doublon');
  } finally { globalThis.fetch = avant; }
  // l'abonnement est renouvelé à chaque passage du tri (il dure 3 jours chez Microsoft)
  assert.match(lire('api/_tri.js'), /etape\('abonnement', \d+, \(\) => garderAbonnement\(/);
});

test('GAR9 critère 3 : /api/notif lance le tri en direct (réécriture vers home?op=notif, signature vérifiée, au plus un passage toutes les 15 s)', () => {
  const v = JSON.parse(lire('vercel.json'));
  const r = (v.rewrites || []).find((x) => x.source === '/api/notif');
  assert.ok(r, 'route /api/notif réécrite (aucune fonction Vercel de plus)');
  assert.equal(r.destination, '/api/home?op=notif');
  const home = lire('api/home.js');
  const op = home.slice(home.indexOf("if (op === 'notif')"), home.indexOf("if (op === 'notif')") + 900);
  assert.match(op, /validationToken/, 'répond à la vérification d’Outlook');
  assert.match(op, /clientState === clientState\(\)/, 'alerte signée seulement');
  assert.match(op, /if \(ok\) waitUntil\(trierMails\(\{ direct: true \}\)/, 'tri lancé à l’arrivée du mail');
  const tri = lire('api/_tri.js');
  assert.match(tri, /const pause = direct \? 15 \* 1000/, 'en direct, pas plus d’un passage toutes les 15 s');
});
