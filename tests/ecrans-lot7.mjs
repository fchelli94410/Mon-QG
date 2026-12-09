// Lot 7 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot7.mjs [dossier des captures]
// Page Réglages (ECR20 : 6 réglages, gardés après réouverture, « Annuler » 4 / 8 / 12 s, MES1), page Idées et revue du mois
// (IDE1 : invitation, Pas maintenant = 3 jours, une idée à la fois, 4 choix, Annuler, envoi après le bandeau), proposition au
// bout de la journée, ECR5 (0 idée sur l'accueil), puis téléphone / ordinateur, sombre, texte à 200 %. Vrai code de l'écran
// (public/) et vrai cœur (api/_coeur) sur une base en mémoire, faux _cascade ; données inventées, aucun réseau.
// public/pages7.css n'est pas encore lié dans index.html (l'intégrateur le fait) : le harnais l'ajoute à la page servie.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot7');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.projets = async () => [];
lecteurs.ia = async () => null;

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const maintenant = new Date().toISOString();
const IDEES = [
  { id: '11111111-1111-1111-1111-111111111111', titre: 'Idée récente inventée : un potager sur le balcon', genre: 'Idée', detail: '', lien: 'https://www.notion.so/exemple1', cree: `${ajouterJours(auj, -3)}T09:00:00Z` },
  { id: '22222222-2222-2222-2222-222222222222', titre: 'Idée ancienne inventée : vendre des glaces en hiver', genre: 'Idée business', detail: 'Notée pendant un trajet inventé', lien: 'https://www.notion.so/exemple2', cree: `${ajouterJours(auj, -80)}T09:00:00Z` },
  { id: '33333333-3333-3333-3333-333333333333', titre: 'Idée moyenne inventée : apprendre le ukulélé', genre: 'Idée', detail: '', lien: null, cree: `${ajouterJours(auj, -20)}T09:00:00Z` },
  { id: '44444444-4444-4444-4444-444444444444', titre: 'Idée inventée : ranger le garage par zones', genre: 'Idée', detail: '', lien: null, cree: `${ajouterJours(auj, -10)}T09:00:00Z` }
];
let monde;
const nouveauMonde = async ({ taches } = {}) => {
  const base = baseMemoire({
    qg_taches: taches || [
      { id: 't1', statut: 'ouverte', titre: 'Arroser les plantes inventées', date: auj, cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Appeler le garage inventé', date: auj, cree_le: maintenant }
    ],
    qg_relances: [], qg_historique: []
  });
  const cascade = [];
  lecteurs.cascade = async (id, corps) => { cascade.push([id, corps]); const i = IDEES.find((x) => x.id === id); return { item: { id, title: i ? i.titre : 'x', detail: i ? i.detail : '' }, effets: [] }; };
  lecteurs.idees = async () => IDEES.map((x) => ({ ...x }));
  lecteurs.fiche = async (id) => { const i = IDEES.find((x) => x.id === id); return i ? { type: i.genre, title: i.titre, detail: i.detail, archived: false } : null; }; // relue avant d'écrire
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [], cascade };
  return monde;
};

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let c = '';
      for await (const b of req) c += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(c || '{}') : null;
      if (a) monde.journal.push({ ...a, t: Date.now() });
      let r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [], manque: [], alertes_robots: [] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    let data = await readFile(new URL('../public' + f, import.meta.url));
    if (f === '/index.html' && !String(data).includes('pages7.css')) data = String(data).replace('</head>', '<link rel="stylesheet" href="/pages7.css"></head>');
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/`;

const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };
const actions = (nom) => monde.journal.filter((j) => !nom || j.action === nom);
const b = await pw.chromium.launch();
const ouvrir = async (o = {}) => {
  const cx = await b.newContext({ viewport: o.vue || { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: o.tz || 'Europe/Paris', colorScheme: o.theme || 'light' });
  if (o.memoire) await cx.addInitScript((m) => { if (!sessionStorage.getItem('init7')) { sessionStorage.setItem('init7', '1'); for (const [k, v] of Object.entries(m)) localStorage.setItem(k, JSON.stringify(v)); } }, o.memoire);
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(700);
  return { cx, pg, err };
};
const attendre = async (pg, sel) => { await pg.waitForSelector(sel, { timeout: 15000 }); await pg.waitForTimeout(400); };
const deborde = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
const versTout = async (pg) => { await pg.click('.a4 .ouvrir-menu'); await pg.click('.a4 .menu [data-vue="faire"]'); await attendre(pg, '#contenu .tout4:not(.charge)'); };
const versReglages = async (pg) => { await versTout(pg); await pg.click('.tout4 [data-vue="reglages"]'); await attendre(pg, '#contenu .reglages7:not(.charge)'); };
const versIdees = async (pg) => { await versTout(pg); await pg.click('.tout4 [data-vue="idees"]'); await attendre(pg, '#contenu .idees7:not(.charge)'); };
const reg = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qg_reglages') || '{}'));
const classes = (pg) => pg.evaluate(() => ['sombre', 'clair', 'contraste', 'grand', 'reduit'].filter((k) => document.documentElement.classList.contains(k)));
const choisir = async (pg, cle, mot) => { await pg.click(`.reglages7 [data-rg="${cle}"]:text-is("${mot}")`); await pg.waitForTimeout(150); };

try {
  {
    // ECR5 et G-E1 : l'accueil ne montre ni idée ni réglage ; Réglages derrière Tout voir › Ailleurs
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    const acc = await pg.evaluate(() => document.querySelector('#contenu .a4').innerText);
    verifier(!/Idée|Réglages/.test(acc), 'ECR5 : 0 idée et aucun réglage sur l’accueil');
    await versReglages(pg);
    const m = await pg.evaluate(() => ({ titre: document.querySelector('.reglages7 .titre').innerText, groupes: [...document.querySelectorAll('.reglages7 .section h2')].map((x) => x.textContent), choisis: [...document.querySelectorAll('.reglages7 [aria-pressed="true"]')].map((x) => x.textContent), v4: document.body.classList.contains('v4'), retour: !!document.querySelector('.reglages7 [data-retour]') }));
    verifier(m.titre === 'Réglages' && m.v4 && m.retour, `G-E1 page Réglages ouverte depuis Tout voir (« ${m.titre} », retour présent)`);
    verifier(JSON.stringify(m.groupes) === JSON.stringify(['Apparence', 'Contraste', 'Taille du texte', 'Animations', 'Délai pour annuler', 'Son à la validation']), `G-E1 les 6 réglages : ${m.groupes.join(' | ')}`);
    verifier(JSON.stringify(m.choisis) === JSON.stringify(['Auto', 'Normal', '100 %', 'Normales', '4 s', 'Oui']), `G-E1 mémoire vide = valeurs par défaut : ${m.choisis.join(' | ')}`);
    const hBtn = await pg.evaluate(() => Math.min(...[...document.querySelectorAll('.reglages7 .rg-btn')].map((x) => x.getBoundingClientRect().height)));
    verifier(hBtn >= 48, `G-E1 gros boutons (${Math.round(hBtn)} px au moins)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'reglages.png'), fullPage: true });
    // chaque réglage change l'écran tout de suite (5 cas)
    await choisir(pg, 'apparence', 'Sombre'); const c1 = await classes(pg);
    await choisir(pg, 'contraste', 'Renforcé'); const c2 = await classes(pg);
    await choisir(pg, 'taille', '200 %'); const c3 = await classes(pg);
    await choisir(pg, 'anim', 'Réduites'); const c4 = await classes(pg);
    await choisir(pg, 'annuler', '12 s'); await choisir(pg, 'son', 'Non');
    const r = await reg(pg);
    verifier(c1.includes('sombre') && c2.includes('contraste') && c3.includes('grand') && c4.includes('reduit'), `G-E2 chaque réglage change l’écran tout de suite : ${c4.join(', ')}`);
    verifier(JSON.stringify(r) === JSON.stringify({ apparence: 'sombre', contraste: true, taille: 200, anim: 'reduites', annuler: 12, son: false }), `G-E2 gardés dans qg_reglages : ${JSON.stringify(r)}`);
    const d200 = await deborde(pg);
    verifier(!d200, 'G-E2 à 200 % en sombre, rien ne déborde');
    await pg.screenshot({ path: path.join(DOSSIER, 'reglages-sombre-200.png'), fullPage: true });
    // gardés après réouverture
    await pg.reload(); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(500);
    const apres = await classes(pg);
    await versReglages(pg);
    const choisis2 = await pg.evaluate(() => [...document.querySelectorAll('.reglages7 [aria-pressed="true"]')].map((x) => x.textContent));
    verifier(['sombre', 'contraste', 'grand', 'reduit'].every((k) => apres.includes(k)) && JSON.stringify(choisis2) === JSON.stringify(['Sombre', 'Renforcé', '200 %', 'Réduites', '12 s', 'Non']), `G-E3 gardés après réouverture : ${choisis2.join(' | ')}`);
    // remettre les réglages d'origine
    await pg.click('.reglages7 [data-rg-defaut]'); await pg.waitForTimeout(200);
    const orig = { r: await reg(pg), c: await classes(pg), choisis: await pg.evaluate(() => [...document.querySelectorAll('.reglages7 [aria-pressed="true"]')].map((x) => x.textContent)) };
    verifier(!Object.keys(orig.r).length && !orig.c.some((k) => ['sombre', 'contraste', 'reduit'].includes(k)) && orig.choisis.join() === 'Auto,Normal,100 %,Normales,4 s,Oui', `G-E4 « Remettre les réglages d’origine » : ${orig.choisis.join(' | ')}`);
    verifier(!err.length, `Réglages : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  // MES1 : « Annuler » visible 4, 8 et 12 s (3 cas) ; un réglage changé vaut tout de suite, sans recharger
  for (const sec of [4, 8, 12]) {
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versReglages(pg); await choisir(pg, 'annuler', `${sec} s`);
    await pg.click('.reglages7 [data-retour]'); await attendre(pg, '#contenu .a4 .journee');
    await pg.click('.a4 .afaire-liste > .tache[data-id="t1"] .case'); await pg.waitForSelector('#toast.vu #t-annuler');
    const t0 = Date.now();
    await pg.waitForTimeout(sec * 1000 - 700);
    const encore = await pg.evaluate(() => !!document.querySelector('#toast.vu #t-annuler'));
    await pg.waitForTimeout(Math.max(0, sec * 1000 + 600 - (Date.now() - t0)));
    const parti = await pg.evaluate(() => !document.querySelector('#toast.vu #t-annuler'));
    const barre = await pg.evaluate(() => document.querySelector('#toast .decompte')?.getAttribute('style') || '');
    verifier(encore && parti && barre.includes(`${sec * 1000}ms`), `MES1 « Annuler » ${sec} s : visible à ${sec - 0.7} s, parti à ${sec + 0.6} s, barre de ${sec} s`);
    verifier(!err.length, `MES1 ${sec} s : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // IDE1 : page Idées, invitation du mois, Pas maintenant = 3 jours
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versIdees(pg);
    const p = await pg.evaluate(() => ({ titre: document.querySelector('.idees7 .titre').innerText.replace(/\s+/g, ' '), invit: document.querySelector('[data-id7-propose]')?.innerText.replace(/\s+/g, ' '), liste: [...document.querySelectorAll('.id7 .id7-t')].map((x) => x.textContent) }));
    verifier(/Idées 4/.test(p.titre) && /On revoit tes 4 idées/.test(p.invit || ''), `I-E1 page Idées : « ${p.titre} », invitation du mois (« ${p.invit} »)`);
    verifier(/ancienne/.test(p.liste[0]) && /récente/.test(p.liste[3]), `I-E1 la plus ancienne d’abord : ${p.liste.map((x) => x.split(':')[0]).join(' | ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'idees-invitation.png'), fullPage: true });
    await pg.click('[data-id7-pas]'); await pg.waitForTimeout(300);
    const m = await pg.evaluate(() => JSON.parse(localStorage.getItem('qg_idees') || '{}'));
    const jours = (m.revient - Date.now()) / 86400000;
    verifier(jours > 2.95 && jours <= 3 && !(await pg.$('[data-id7-propose]')) && !!(await pg.$('.id7-lien')), `I-E2 « Pas maintenant » : repoussée de ${jours.toFixed(2)} jours, le lien « Revoir mes idées » reste`);
    await pg.click('.idees7 [data-retour]'); await attendre(pg, '#contenu .a4 .journee'); await versIdees(pg);
    verifier(!(await pg.$('[data-id7-propose]')), 'I-E2 rouverte : plus d’invitation avant 3 jours');
    // la revue par le lien : une idée à la fois, 4 choix
    await pg.click('.id7-lien'); await attendre(pg, '.id7-revue'); await pg.waitForTimeout(300);
    const carte = await pg.evaluate(() => ({ titre: document.querySelector('.id7-titre').textContent, cpt: document.querySelector('.id7-cpt').textContent, boutons: [...document.querySelectorAll('.id7-choix button')].map((x) => x.textContent), h: Math.min(...[...document.querySelectorAll('.id7-choix button')].map((x) => x.getBoundingClientRect().height)), focus: document.activeElement?.classList.contains('id7-titre') }));
    verifier(/ancienne/.test(carte.titre) && carte.cpt === '4 idées à revoir' && carte.focus, `I-E3 une idée à la fois, la plus ancienne d’abord (« ${carte.titre} », ${carte.cpt})`);
    verifier(JSON.stringify(carte.boutons) === JSON.stringify(['J’en fais une tâche', 'J’en fais un dossier', 'Je la garde', 'Plus utile']) && carte.h >= 52, `I-E3 4 gros boutons (${Math.round(carte.h)} px) : ${carte.boutons.join(' | ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'idees-revue.png'), fullPage: true });
    // « Plus utile » puis Annuler : rien ne part, l'idée revient
    await pg.click('[data-choix="plus"]'); await pg.waitForSelector('#toast.vu #t-annuler');
    const toast = await pg.evaluate(() => document.querySelector('#toast').innerText);
    await pg.click('#t-annuler'); await pg.waitForTimeout(4800);
    const revenue = await pg.evaluate(() => document.querySelector('.id7-titre').textContent);
    verifier(/archivée, rien n’est effacé/.test(toast) && /ancienne/.test(revenue) && !actions('idee_decider').length, `I-E4 « Plus utile » puis Annuler : rien n’est envoyé, l’idée revient (« ${toast.split('\n')[0]} »)`);
    // tâche, garde, dossier, plus utile
    await pg.click('[data-choix="tache"]'); await pg.waitForTimeout(700);
    const env0 = actions('idee_decider').length;
    await pg.click('[data-choix="garde"]'); await pg.waitForTimeout(700);
    await pg.click('[data-choix="dossier"]'); await pg.waitForTimeout(700);
    await pg.click('[data-choix="plus"]'); await pg.waitForTimeout(700);
    const fin = await pg.evaluate(() => document.querySelector('.id7-fin')?.innerText.replace(/\s+/g, ' '));
    verifier(env0 === 0 && /Idées revues/.test(fin || ''), `I-E5 rien n’est envoyé pendant le bandeau ; fin de revue : « ${fin} »`);
    await pg.waitForTimeout(4800);
    const env = actions('idee_decider').map((a) => `${a.id.slice(0, 2)}:${a.choix}`);
    verifier(JSON.stringify(env) === JSON.stringify(['22:tache', '44:dossier', '11:plus']), `I-E5 envoyés après le bandeau, un par choix qui écrit (« Je la garde » n’écrit rien) : ${env.join(' | ')}`);
    verifier(JSON.stringify(monde.cascade.map(([id, c]) => `${id.slice(0, 2)}:${JSON.stringify(c)}`)) === JSON.stringify(['22:{"type":"Tâche","date":null}', '44:{"type":"Projet","projState":"À lancer"}', '11:{"archived":true}']), `I-E5 écritures Notion par _cascade seulement : ${monde.cascade.length}`);
    const t = (await monde.base.lire('qg_taches', {})).find((x) => x.notion_id === IDEES[1].id);
    verifier(!!t && t.date === null && t.statut === 'ouverte', 'I-E5 la tâche est dans « Un jour » (sans date), avec l’id de la fiche Notion');
    const memo = await pg.evaluate(() => JSON.parse(localStorage.getItem('qg_idees') || '{}'));
    verifier(memo.fait === auj, `I-E5 revue notée faite aujourd’hui (prochaine dans un mois) : ${memo.fait}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'idees-fin.png'), fullPage: true });
    await pg.click('.id7-fin + [data-retour]'); await attendre(pg, '#contenu .a4 .journee');
    verifier(!err.length, `Idées : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // IDE1 : au bout de la journée (tout est fait), la revue due est proposée une fois ; « On y va » ouvre la revue
    await nouveauMonde({ taches: [{ id: 't1', statut: 'ouverte', titre: 'Dernière tâche inventée', date: auj, cree_le: maintenant }] });
    const { cx, pg, err } = await ouvrir();
    await pg.click('.a4 .afaire-liste > .tache[data-id="t1"] .case');
    await pg.waitForSelector('#feuille:not([hidden]) .id7-feuille', { timeout: 9000 }).catch(() => {});
    const f = await pg.evaluate(() => document.querySelector('#feuille:not([hidden]) .id7-feuille')?.innerText.replace(/\s+/g, ' '));
    verifier(/Tout est fait\. C’est le moment de revoir tes 4 idées/.test(f || ''), `I-E6 « Journée finie » : la revue est proposée (« ${f} »)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'idees-proposee.png') });
    await pg.click('[data-id7-oui]'); await attendre(pg, '.idees7 .id7-revue');
    verifier(!!(await pg.$('.id7-revue')), 'I-E6 « On y va » ouvre la revue directement');
    const memo = await pg.evaluate(() => JSON.parse(localStorage.getItem('qg_idees') || '{}'));
    verifier(memo.propose === auj, 'I-E6 proposée une seule fois aujourd’hui (mémoire de l’appareil)');
    verifier(!err.length, `Proposition : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // I-E7 (relecture GRAVE 1) : un double appui ne touche jamais la carte suivante, « Annuler » vise toujours la bonne idée
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versIdees(pg); await pg.click('[data-id7-commencer]'); await attendre(pg, '.id7-revue'); await pg.waitForTimeout(700);
    await pg.dblclick('[data-choix="plus"]'); await pg.waitForTimeout(150);
    const apres2 = await pg.evaluate(() => ({ cpt: document.querySelector('.id7-cpt')?.textContent, titre: document.querySelector('.id7-titre')?.textContent }));
    // 2e appui juste après, à l'endroit d'« Arrêter pour aujourd'hui » de la carte suivante : ignoré
    await pg.click('[data-id7-stop]'); await pg.waitForTimeout(150);
    const toujours = await pg.evaluate(() => !!document.querySelector('.idees7.en-revue .id7-revue'));
    await pg.click('#t-annuler'); await pg.waitForTimeout(800);
    const remise = await pg.evaluate(() => ({ cpt: document.querySelector('.id7-cpt')?.textContent, titre: document.querySelector('.id7-titre')?.textContent }));
    await pg.waitForTimeout(4800);
    verifier(apres2.cpt === '3 idées à revoir' && /moyenne/.test(apres2.titre || ''), `I-E7 double appui sur « Plus utile » : une seule idée passe (${apres2.cpt})`);
    verifier(toujours, 'I-E7 un appui sur « Arrêter » juste après est ignoré (la revue continue)');
    verifier(remise.cpt === '4 idées à revoir' && /ancienne/.test(remise.titre || '') && !actions('idee_decider').length, `I-E7 « Annuler » remet la bonne idée (« ${String(remise.titre).split(':')[0]} »), rien n’est envoyé`);
    verifier(!err.length, `Double appui : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  // X-E1 : ordinateur sombre, téléphone à 200 %, contraste : rien ne déborde ni ne sort des cartes
  for (const o of [{ nom: 'ordinateur-sombre', vue: { width: 1280, height: 860 }, theme: 'dark' }, { nom: 'telephone-200', memoire: { qg_reglages: { taille: 200 }, qg_idees: { fait: auj } } }, { nom: 'bangkok-contraste', tz: 'Asia/Bangkok', memoire: { qg_reglages: { contraste: true } } }]) {
    await nouveauMonde();
    const { cx, pg, err } = await ouvrir(o);
    for (const [aller, page] of [[versReglages, '.reglages7'], [versIdees, '.idees7']]) {
      await aller(pg);
      if (page === '.idees7') { await pg.click('.idees7 [data-id7-commencer]'); await attendre(pg, '.id7-revue'); }
      const hors = await pg.evaluate((p) => [...document.querySelectorAll(`${p} .carte *`)].filter((x) => x.getClientRects().length && getComputedStyle(x).position !== 'absolute').filter((x) => { const c = x.closest('.carte').getBoundingClientRect(), r = x.getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1); }).map((x) => x.className || x.tagName).slice(0, 3), page);
      verifier(!hors.length, `X-E1 ${o.nom} ${page} : rien ne sort des cartes (${hors.join(', ')})`);
      const d = await deborde(pg);
      const coupe = await pg.evaluate((p) => [...document.querySelectorAll(`${p} button, ${p} .id7-titre`)].some((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 2), page);
      verifier(!d && !coupe, `X-E1 ${o.nom} ${page} : rien ne déborde (${d}), aucun bouton coupé (${coupe})`);
      await pg.screenshot({ path: path.join(DOSSIER, `${o.nom}${page.replace('.', '-')}.png`), fullPage: true });
      if (page === '.idees7') await pg.click('.id7-stop'); else await pg.click(`${page} [data-retour]`);
      await attendre(pg, page === '.idees7' ? '.idees7:not(.charge) .id7-zone' : '#contenu .a4 .journee');
      if (page === '.idees7') { await pg.click('.idees7 [data-retour]'); await attendre(pg, '#contenu .a4 .journee'); }
    }
    verifier(!err.length, `X-E1 ${o.nom} : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
