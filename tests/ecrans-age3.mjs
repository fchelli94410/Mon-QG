// AGE3 (décision C92) dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-age3.mjs [dossier des captures]
// 2 cas émulés : iPhone (user-agent de Safari iOS, 390 × 844) et PC (Windows, 1280 × 860). Le bouton d'un rendez-vous ouvre
// Calendrier (calshow:, heure du rendez-vous) sur l'iPhone, Outlook du bureau (outlook:EntryID, sinon « Ouvrir Outlook » sur le
// calendrier) sur le PC ; jamais Outlook web. Page Agenda : rendez-vous du jour et du lendemain, dont un rendez-vous de plusieurs jours.
// Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en mémoire ; faux Outlook ; données inventées, aucun réseau.
// Harnais repris de tests/ecrans-lot4.mjs.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { lecteursAgenda, lienCalendrier } from '../api/_coeur/agendaVue.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-age3');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => [];
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const demain = ajouterJours(auj, 1);
// id Outlook « classique » inventé : contient un EntryID (46 octets) que l'écran lit sans appel à Microsoft
const ENTRY = Buffer.alloc(46, 0xcd);
const ID_CLASSIQUE = 'ms_' + Buffer.concat([Buffer.from([0, 3, 1, 0, 0x78, 0, 46, 0]), ENTRY]).toString('base64').replace(/\//g, '-').replace(/\+/g, '_');
const evenements = [
  { id: ID_CLASSIQUE, titre: 'Rendez-vous inventé du matin', debut: `${auj}T09:30`, fin: `${auj}T10:00`, journee: false },
  { id: 'sans-entryid', titre: 'Visite inventée', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false },
  { id: 'long', titre: 'Salon inventé sur trois jours', debut: ajouterJours(auj, -1), fin: demain, journee: true }
];
let monde;
const nouveauMonde = () => {
  const base = baseMemoire({ qg_taches: [], qg_relances: [] });
  lecteursAgenda.rdv = async () => ({ evenements, agenda: 'ok' });
  monde = { c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }) };
};
nouveauMonde();

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      let r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [], manque: [], alertes_robots: [] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    let data = await readFile(new URL('../public' + f, import.meta.url));
    if (f === '/index.html' && !String(data).includes('agenda.css')) data = Buffer.from(String(data).replace('</head>', '<link rel="stylesheet" href="/agenda.css?v=1">\n</head>'));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/`;

const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };
const WEB = /outlook\.(office|office365|live)\.com|^https?:/i;
const APPAREILS = {
  iPhone: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 }, hasTouch: true },
  PC: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', viewport: { width: 1280, height: 860 } }
};

const b = await pw.chromium.launch();
const ouvrir = async (nom) => {
  const cx = await b.newContext({ ...APPAREILS[nom], locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(700);
  await pg.click('.a4 .carte.acces [data-vue="rdv"]'); await pg.waitForSelector('#contenu .agenda4:not(.charge):not(.date4)', { timeout: 15000 }); await pg.waitForTimeout(500);
  return { cx, pg, err };
};
const lienCarte = async (pg, id) => {
  await pg.click(`.agenda4 .evt[data-rdv="${id}"] .evt-in`); await pg.waitForTimeout(250);
  const l = await pg.evaluate(() => { const a = document.querySelector('.agenda4 .evt.ouverte .evt-pli a.p-lien'); return a ? { href: a.getAttribute('href'), texte: a.innerText.trim() } : null; });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  return l;
};

try {
  {
    // AGE3-E1 page Agenda : jour et lendemain, rendez-vous de plusieurs jours compris (commencé hier)
    const { cx, pg, err } = await ouvrir('iPhone');
    const m = await pg.evaluate(() => ({ compte: document.querySelector('.agenda4 .titre .compteur')?.innerText || '', jours: [...document.querySelectorAll('.agenda4 .jour-t b')].map((x) => x.innerText), ids: [...document.querySelectorAll('.agenda4 .evt')].map((x) => x.dataset.rdv) }));
    verifier(m.compte === '3 rendez-vous', `AGE3-E1 compteur « ${m.compte} » : le rendez-vous de trois jours compte une fois`);
    verifier(m.jours[0] === 'Aujourd’hui' && m.jours[1] === 'Demain', `AGE3-E1 jours : ${m.jours.join(' | ')}`);
    verifier(m.ids.includes(`long@${auj}`) && m.ids.includes(`long@${demain}`) && m.ids.includes(ID_CLASSIQUE) && m.ids.includes('sans-entryid'), `AGE3-E1 0 oubli : ${m.ids.length} lignes (rendez-vous de trois jours montré aujourd’hui et demain)`);
    // AGE3-E2 cas iPhone : Calendrier à l'heure du rendez-vous
    const l = await lienCarte(pg, ID_CLASSIQUE);
    verifier(l && l.href === lienCalendrier(`${auj}T09:30`) && /Ouvrir dans Calendrier/.test(l.texte), `AGE3-E2 iPhone : ${l && l.href} « ${l && l.texte} »`);
    const bas = await pg.$eval('.agenda4 .lien-bas', (a) => a.getAttribute('href')).catch(() => '');
    verifier(/^calshow:\d+$/.test(bas), `AGE3-E2 iPhone : bas de page ${bas}`);
    const web = await pg.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
    verifier(!web.some((h) => /outlook\.(office|office365|live)\.com/i.test(h)), 'AGE3-E2 iPhone : aucun lien Outlook web');
    await pg.screenshot({ path: path.join(DOSSIER, 'age3-iphone.png') });
    verifier(err.length === 0, `AGE3-E2 iPhone : aucune erreur JS (${err.join(' | ')})`);
    await cx.close();
  }
  {
    // AGE3-E3 cas PC : Outlook du bureau sur le rendez-vous ; sans EntryID, le gros bouton « Ouvrir Outlook » (calendrier)
    const { cx, pg, err } = await ouvrir('PC');
    const l = await lienCarte(pg, ID_CLASSIQUE);
    verifier(l && l.href === `outlook:${ENTRY.toString('hex').toUpperCase()}` && /Ouvrir dans Outlook/.test(l.texte), `AGE3-E3 PC : ${l && l.href.slice(0, 20)}… « ${l && l.texte} »`);
    const r = await lienCarte(pg, 'sans-entryid');
    verifier(r && r.href === 'outlook:calendar' && r.texte === 'Ouvrir Outlook', `AGE3-E3 PC sans lien précis : ${r && r.href} « ${r && r.texte} »`);
    const bas = await pg.$eval('.agenda4 .lien-bas', (a) => ({ href: a.getAttribute('href'), texte: a.innerText.trim() })).catch(() => null);
    verifier(bas && bas.href === 'outlook:calendar' && /Ouvrir Outlook/.test(bas.texte), `AGE3-E3 PC : bas de page ${bas && bas.href}`);
    const liens = await pg.$$eval('.agenda4 a[href]', (as) => as.map((a) => a.getAttribute('href')));
    verifier(!liens.some((h) => WEB.test(h)) && !liens.some((h) => /^calshow:|^ms-outlook:/.test(h)), `AGE3-E3 PC : ni Outlook web, ni lien de téléphone (${liens.length} liens)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'age3-pc.png') });
    verifier(err.length === 0, `AGE3-E3 PC : aucune erreur JS (${err.join(' | ')})`);
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`captures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('tout est bon');
process.exit(0);
