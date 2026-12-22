// D196 (15/12/2026) : le profil du robot garde les cookies de session (« Continuer là où je me suis arrêté »).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { garderSessions, REPRISE } = await import('../pc/profil-session.mjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'profil-'));
const prefs = (d) => JSON.parse(fs.readFileSync(path.join(d, 'Default', 'Preferences'), 'utf8'));

test('D196 : profil neuf : reprise de session écrite', () => {
  const d = tmp();
  assert.equal(garderSessions(d).change, true);
  assert.equal(prefs(d).session.restore_on_startup, REPRISE);
  assert.equal(prefs(d).profile.exit_type, 'Normal');
});

test('D196 : profil existant : seul le réglage change, le reste est gardé ; 2e appel : rien à faire', () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, 'Default'));
  fs.writeFileSync(path.join(d, 'Default', 'Preferences'), JSON.stringify({ session: { restore_on_startup: 5, startup_urls: ['x'] }, profile: { name: 'Robot', exit_type: 'Crashed' }, autre: 1 }));
  const r = garderSessions(d);
  assert.deepEqual([r.change, r.avant], [true, 5]);
  const p = prefs(d);
  assert.deepEqual([p.session.restore_on_startup, p.session.startup_urls, p.profile.name, p.profile.exit_type, p.autre], [REPRISE, ['x'], 'Robot', 'Normal', 1]);
  assert.equal(garderSessions(d).change, false);
});

test('D196 : Preferences illisible : rien écrit, erreur dite', () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, 'Default'));
  fs.writeFileSync(path.join(d, 'Default', 'Preferences'), '{pas du json');
  assert.match(garderSessions(d).erreur, /illisible/);
  assert.equal(fs.readFileSync(path.join(d, 'Default', 'Preferences'), 'utf8'), '{pas du json');
});

test('D196 : le robot écrit le réglage avant chaque lancement de Chrome', () => {
  const src = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  const i = src.indexOf('function lancerChrome('), j = src.indexOf('garderSessions(PROFIL)');
  assert.ok(i > 0 && j > i && j < src.indexOf('return spawn(', i));
});

test('D196 : le rangement du PC lit aussi le dossier des factures prises sur les sites, une seule fois', async () => {
  const R = await import('../pc/ranger.mjs');
  const s = R.sourcesDuRobot({ sources: ['~/Downloads'] }, null, [R.FACTURES_SITES]);
  assert.equal(s.length, 2);
  assert.match(s[1], /IndexDocs.Factures sites$/);
  assert.equal(R.sourcesDuRobot({ sources: [R.FACTURES_SITES] }, null, [R.FACTURES_SITES]).length, 1);
  assert.match(fs.readFileSync(new URL('../pc/ranger.mjs', import.meta.url), 'utf8'), /sourcesDuRobot\(REGLES, ARRIVEE, \[FACTURES_SITES\]\)/);
});

test('D196 : la tâche de nuit lance le tour de téléchargement (une fois par semaine) avant le rangement', () => {
  const bat = fs.readFileSync(new URL('../pc/lancer-ranger.bat', import.meta.url), 'utf8');
  const t = bat.indexOf('factures.mjs --si-du=7'), r = bat.indexOf('ranger.mjs --go');
  assert.ok(t > 0 && t < r);
});

test('D196 : tour de nuit : un tous les 7 jours, noté avant, marge de 2 h', async () => {
  const { tourAFaire } = await import('../pc/tour-nuit.mjs');
  const j = 24 * 3600 * 1000, t0 = Date.parse('2026-12-15T02:00:00Z');
  assert.equal(tourAFaire(null, t0, 7).faire, true);
  assert.equal(tourAFaire('2026-12-15T02:00:00Z', t0 + 6 * j, 7).faire, false);
  assert.equal(tourAFaire('2026-12-15T02:10:00Z', t0 + 7 * j, 7).faire, true); // tâche de 3 h un peu plus tôt : pas une semaine perdue
  assert.equal(tourAFaire('pas une date', t0, 7).faire, true);
});

test('D196 : site « parMail » (Booking) jamais ouvert pour télécharger ; champ vérifié', async () => {
  const S = await import('../pc/sites.mjs');
  const conf = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
  assert.equal(conf.sites.find((s) => s.id === 'booking').parMail, true);
  const src = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  // Seule exception (D477) : Booking nommé à la main ; bookingDemande est testé mode par mode dans tests/site-booking.test.js. Au passage, la page
  // est lue comme avant (contrôle du compte), rien n'est téléchargé.
  const garde = "if (!PASSAGE && s.parMail && !(BOOKING && s.id === 'booking'))";
  assert.equal(src.split(garde).length, 2);
  assert.ok(src.indexOf(garde) < src.indexOf('await estConnecte(page, url, s)'));
  assert.ok(typeof S.validerConfig === 'function');
});

test('D196 (relecture) : cookies de session gardés par le robot lui-même (fichier du PC), jamais ceux à date de fin', async () => {
  const { sauverCookiesSession, lireCookiesSession } = await import('../pc/profil-session.mjs');
  const f = path.join(tmp(), 'c.json');
  assert.deepEqual(lireCookiesSession(f), []);
  const n = sauverCookiesSession(f, [{ name: 's', value: 'v', domain: '.booking.com', path: '/', expires: -1 }, { name: 'p', value: 'v', domain: '.x.fr', path: '/', expires: 1900000000 }]);
  assert.equal(n, 1);
  assert.deepEqual(lireCookiesSession(f), [{ name: 's', value: 'v', domain: '.booking.com', path: '/' }]);
  const src = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  const f0 = src.indexOf('async function fermerChrome(');
  assert.ok(f0 > 0 && src.indexOf('sauverCookiesSession(COOKIES_F', f0) < src.indexOf("send('Browser.close')", f0));
  assert.match(src, /ctx\.addCookies\(c\)/);
});
