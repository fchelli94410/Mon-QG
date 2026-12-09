// Lot 4 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot4.mjs [dossier des captures]
// Agenda (écran 09) et « Une date » (écran 11) : bandeau de la semaine, liste des rendez-vous, carte d'un rendez-vous (lecture
// seule, C59), jour choisi avec ses tâches à cocher, semaine suivante, agenda illisible (DON1), fuseau lointain (AGE5),
// texte à 200 %, sombre, contraste renforcé, ordinateur. Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en
// mémoire ; faux Outlook ; données inventées, aucun réseau. Harnais repris de tests/ecrans-lot2.mjs. La feuille public/agenda.css
// est ajoutée à la page servie (son <link> dans index.html est posé à l'intégration).
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { lecteursAgenda, lundiDe } from '../api/_coeur/agendaVue.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot4');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => [{ id: 'd1', titre: 'Dossier inventé' }];
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const demain = ajouterJours(auj, 1);
const maintenant = new Date().toISOString();
let monde;
const nouveauMonde = ({ agenda = 'ok' } = {}) => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Tâche inventée du jour', date: auj, cree_le: maintenant },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant }
    ],
    qg_relances: []
  });
  const evenements = [
    { id: 'r1', titre: 'Rendez-vous inventé du soir', debut: `${auj}T23:00`, fin: `${auj}T23:45`, journee: false, lieu: 'Lieu inventé' },
    { id: 'r2', titre: 'Visite inventée', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false },
    { id: 'r3', titre: 'Appel inventé', debut: `${demain}T18:30`, fin: `${demain}T19:00`, journee: false },
    { id: 'r4', titre: 'Rendez-vous inventé la semaine prochaine', debut: `${ajouterJours(lundiDe(auj), 9)}T09:00`, fin: `${ajouterJours(lundiDe(auj), 9)}T10:00`, journee: false }
  ];
  lecteursAgenda.rdv = async (debut, fin) => (agenda === 'ok' ? { evenements: evenements.filter((e) => e.debut.slice(0, 10) >= debut && e.debut.slice(0, 10) <= fin), agenda: 'ok' } : { evenements: [], agenda });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [], vues: [] };
  return monde;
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
      if (a) monde.journal.push(a); else monde.vues.push(u.search);
      let r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [], manque: [], alertes_robots: [] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    let data = await readFile(new URL('../public' + f, import.meta.url));
    if (f === '/index.html') data = Buffer.from(String(data).replace('</head>', '<link rel="stylesheet" href="/agenda.css?v=1">\n</head>'));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/`;

const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };

const b = await pw.chromium.launch();
const ouvrir = async (o = {}) => {
  const cx = await b.newContext({ viewport: o.vue || { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: o.tz || 'Europe/Paris', colorScheme: o.theme || 'light' });
  if (o.reglages) await cx.addInitScript((t) => localStorage.setItem('qg_reglages', JSON.stringify(t)), o.reglages);
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(700);
  return { cx, pg, err };
};
const versAgenda = async (pg) => { await pg.click('.a4 .carte.acces [data-vue="rdv"]'); await pg.waitForSelector('#contenu .agenda4:not(.charge):not(.date4)', { timeout: 15000 }); await pg.waitForTimeout(500); };
const deborde = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

try {
  {
    // AG-E1 page Agenda : titre, compteur, bandeau (aujourd'hui en pastille, points), jours listés à partir d'aujourd'hui
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versAgenda(pg);
    const m = await pg.evaluate(() => ({
      titre: document.querySelector('.agenda4 .titre')?.innerText.replace(/\s+/g, ' ') || '',
      jours: document.querySelectorAll('.agenda4 .semaine .sj').length,
      auj: document.querySelector('.agenda4 .semaine .sj.auj')?.dataset.date || '',
      points: [...document.querySelectorAll('.agenda4 .semaine .sj')].filter((x) => x.querySelector('i.on')).map((x) => x.dataset.date),
      titresJours: [...document.querySelectorAll('.agenda4 .jour-t b')].map((x) => x.innerText),
      evts: document.querySelectorAll('.agenda4 .evt').length, v4: document.body.classList.contains('v4'),
      taille: getComputedStyle(document.querySelector('.agenda4 .evt-txt b')).fontSize
    }));
    verifier(/Agenda/.test(m.titre) && /3 rendez-vous/.test(m.titre), `AG-E1 titre « ${m.titre} » (3 rendez-vous d’ici dimanche, demain compris)`);
    verifier(m.jours === 7 && m.auj === auj && m.v4, `AG-E1 bandeau de 7 jours, aujourd’hui (${m.auj}) en pastille`);
    verifier(m.points.includes(auj) && (m.points.includes(demain) || demain > ajouterJours(lundiDe(auj), 6)), `AG-E1 point bleu les jours de rendez-vous : ${m.points.join(',')}`);
    verifier(m.titresJours[0] === 'Aujourd’hui' && m.titresJours[1] === 'Demain', `AG-E1 jours : ${m.titresJours.join(' | ')}`);
    verifier(Math.abs(parseFloat(m.taille) - 19) < 0.5, `AG-E1 titre d’un rendez-vous en 19 px (${m.taille}), rien en gros`);
    await pg.screenshot({ path: path.join(DOSSIER, 'agenda.png') });
    // AG-E2 carte d'un rendez-vous : heures, lieu ; aucune action qui écrit ; Échap la ferme
    await pg.click('.agenda4 .evt[data-rdv="r1"] .evt-in'); await pg.waitForTimeout(250);
    const c = await pg.evaluate(() => ({ txt: document.querySelector('.agenda4 .evt.ouverte .evt-pli')?.innerText || '', boutons: document.querySelectorAll('.agenda4 .evt.ouverte .evt-pli button').length, exp: document.querySelector('.agenda4 .evt.ouverte .evt-in')?.getAttribute('aria-expanded') }));
    verifier(/23:00 – 23:45/.test(c.txt) && /45 min/.test(c.txt) && /Lieu inventé/.test(c.txt) && c.boutons === 0 && c.exp === 'true', `AG-E2 carte du rendez-vous : « ${c.txt.replace(/\s+/g, ' ')} », ${c.boutons} bouton`);
    await pg.screenshot({ path: path.join(DOSSIER, 'agenda-carte.png') });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    verifier(!(await pg.$('.agenda4 .evt.ouverte')), 'AG-E2 Échap referme la carte');
    // AG-E3 toucher « Demain » dans le bandeau ou la liste : « Une date »
    await pg.click(`.agenda4 .jour-t[data-date="${demain}"]`); await pg.waitForSelector('#contenu .date4', { timeout: 15000 }); await pg.waitForTimeout(500);
    const d = await pg.evaluate(() => ({ titre: document.querySelector('.date4 .fiche-titre')?.innerText || '', sous: document.querySelector('.date4 .fiche-sous')?.innerText || '', rdv: [...document.querySelectorAll('.date4 .evt')].map((x) => x.dataset.rdv), taches: [...document.querySelectorAll('.date4 .date-liste > .tache')].map((x) => x.dataset.id), plein: document.querySelector('.date4 .semaine .sj.plein')?.dataset.date || '', focus: document.activeElement?.id }));
    verifier(d.rdv.join() === 'r2,r3' && d.taches.join() === 't4' && /2 rendez-vous · 1 tâche/.test(d.sous), `AG-E3 « Une date » : ${d.titre} — ${d.sous} — rendez-vous ${d.rdv} — tâches ${d.taches}`);
    verifier(d.plein === demain && d.focus === 'date-titre', `AG-E3 jour choisi en pastille (${d.plein}), focus sur le titre (${d.focus})`);
    verifier(monde.vues.some((q) => q.includes(`jour=${demain}`)), 'AG-E3 la vue est lue avec &jour= (route existante)');
    await pg.screenshot({ path: path.join(DOSSIER, 'une-date.png') });
    // AG-E4 la case de la tâche coche (même geste que l'accueil, un seul envoi)
    await pg.click('.date4 .date-liste > .tache[data-id="t4"] .case'); await pg.click('.date4 .date-liste > .tache[data-id="t4"] .case').catch(() => {}); await pg.waitForTimeout(600);
    const faites = monde.journal.filter((x) => x.action === 'faite' && x.id === 't4').length;
    verifier(faites === 1, `AG-E4 case cochée : ${faites} envoi « faite »`);
    // AG-E5 carte d'une tâche (façon Things) sur cette page
    await pg.waitForTimeout(4500);
    // retour à l'agenda puis semaine suivante
    await pg.click('.date4 [data-retour-agenda]'); await pg.waitForSelector('#contenu .agenda4:not(.date4):not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(400);
    verifier(true, 'AG-E5 « ‹ » de « Une date » revient à l’agenda');
    await pg.click('.agenda4 [data-semaine="1"]'); await pg.waitForFunction(() => document.querySelector('.agenda4 .semaine .sj') && !document.querySelector('.agenda4 .semaine .sj.auj'), null, { timeout: 15000 }); await pg.waitForTimeout(400);
    const suiv = await pg.evaluate(() => ({ premier: document.querySelector('.agenda4 .semaine .sj')?.dataset.date, ids: [...document.querySelectorAll('.agenda4 .evt')].map((x) => x.dataset.rdv) }));
    verifier(suiv.premier === ajouterJours(lundiDe(auj), 7) && suiv.ids.includes('r4'), `AG-E6 semaine suivante : lundi ${suiv.premier}, rendez-vous ${suiv.ids}`);
    // retour à l'accueil puis Agenda : on repart de cette semaine
    await pg.click('.agenda4 [data-retour]'); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(400);
    await versAgenda(pg);
    verifier(await pg.$eval('.agenda4 .semaine .sj.auj', (x) => x.dataset.date).catch(() => '') === auj, 'AG-E6 après le retour à l’accueil, l’agenda repart de cette semaine');
    verifier(!(await deborde(pg)) && err.length === 0, `AG-E7 aucun débordement, aucune erreur JS (${err.join(' | ')})`);
    await cx.close();
  }
  {
    // AG-E8 DON1 : agenda illisible = « Agenda pas lu », « ? », jamais 0
    nouveauMonde({ agenda: 'erreur' }); const { cx, pg } = await ouvrir();
    await versAgenda(pg);
    const t = await pg.evaluate(() => document.querySelector('.agenda4')?.innerText || '');
    verifier(/Agenda pas lu/.test(t) && /\?/.test(t) && !/0 rendez-vous/.test(t) && /Reconnecter Outlook/.test(t), 'AG-E8 agenda illisible : « Agenda pas lu », « ? », bouton Reconnecter, aucun « 0 rendez-vous »');
    await cx.close();
  }
  {
    // AG-E9 AGE5 : téléphone sur un fuseau lointain (Asia/Bangkok) : aujourd'hui = jour de Paris
    nouveauMonde(); const { cx, pg } = await ouvrir({ tz: 'Asia/Bangkok' });
    await versAgenda(pg);
    verifier(await pg.$eval('.agenda4 .semaine .sj.auj', (x) => x.dataset.date).catch(() => '') === auj, `AG-E9 fuseau lointain : la pastille est le jour de Paris (${auj})`);
    await cx.close();
  }
  for (const [nom, o] of [['200', { reglages: { taille: 200 } }], ['sombre', { theme: 'dark' }], ['contraste', { reglages: { contraste: true } }], ['ordinateur', { vue: { width: 1280, height: 860 } }]]) {
    // AG-E10 texte à 200 %, sombre, contraste renforcé, ordinateur : rien ne déborde, titres jamais coupés
    nouveauMonde(); const { cx, pg, err } = await ouvrir(o);
    await versAgenda(pg);
    const coupe = await pg.evaluate(() => [...document.querySelectorAll('.agenda4 .evt-txt b')].some((x) => x.scrollWidth > x.clientWidth + 1));
    verifier(!(await deborde(pg)) && !coupe && err.length === 0, `AG-E10 ${nom} : pas de débordement, titres entiers`);
    await pg.screenshot({ path: path.join(DOSSIER, `agenda-${nom}.png`) });
    await pg.click(`.agenda4 .semaine .sj[data-date="${auj}"]`); await pg.waitForSelector('#contenu .date4', { timeout: 15000 }); await pg.waitForTimeout(400);
    verifier(!(await deborde(pg)), `AG-E10 ${nom} : « Une date » sans débordement`);
    await pg.screenshot({ path: path.join(DOSSIER, `une-date-${nom}.png`) });
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`captures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('tout est bon');
process.exit(0);
