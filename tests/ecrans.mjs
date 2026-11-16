// Test des écrans de Mon QG avec de fausses données (aucune vraie donnée, aucun mail touché).
// Lance : node tests/ecrans.mjs  (sert le dossier public/ en local, simule l'iPhone, échoue s'il y a une erreur)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PUB = path.resolve('public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]);
  if (f === '/') f = '/index.html';
  const p = path.join(PUB, f);
  if (!p.startsWith(PUB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(0);
const PORT = srv.address().port;

const jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const hier = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() - 86400000));
const dans = (h) => new Date(Date.now() + h * 3600000).toISOString();
const items = [
  { id: 'p1', title: 'Dossier test', type: 'Projet', projState: 'En cours', date: null },
  { id: 't1', title: 'Appeler le notaire', type: 'Tâche', date: { start: jour }, case: 1, parent: 'p1', noublie: 'les photos d’identité' },
  { id: 'o9', title: 'Winner 10 : 3/10 rendez-vous', type: 'Objectif', date: { start: dans(24 * 20).slice(0, 10) } },
  { id: 't2', title: 'Tâche en retard', type: 'Tâche', date: { start: hier }, case: 2 },
  { id: 't3', title: 'Tâche à heure fixe', type: 'Tâche', date: { start: dans(2) } },
  { id: 't4', title: 'Tâche sans date', type: 'Tâche', date: null },
  { id: 'h1', title: 'Anglais 15 min', type: 'Habitude', frequence: 'Chaque jour', date: null },
  { id: 'h2', title: 'Sport', type: 'Habitude', frequence: 'Chaque jour', faitLe: jour, date: null },
  { id: 'a1', title: 'Rendez-vous test', type: 'Agenda', date: { start: dans(3), end: dans(4) } },
  { id: 'a2', title: 'Rendez-vous test', type: 'Agenda', date: { start: dans(3), end: dans(4) } },
  { id: 'i1', title: 'Idée test', type: 'Idée', date: null, created: '2026-01-01' },
  { id: 'h1', title: 'Habitude test', type: 'Habitude', frequence: 'Chaque jour', date: { start: jour } }
];
const home = { enCours: [{ id: 'o1', de: 'Cesare Buscaiolo', sujet: 'Mise à jour diagnostics pour signature', recu: new Date().toISOString(), msgid: '<c@test>', lien: '', apercu: 'Le notaire demande la mise à jour des diagnostics.', drapeau: true }], mails: { liste: [{ rowId: 'm1', de: 'Cabinet Poulet', sujet: 'Re: Bail Le Havre signé' }] }, relances: { dues: [{ id: 'r1', contact: 'Contact test', dossier: 'Dossier test', envoye_le: hier, nombre_relances: 0 }], nb_dues: 1, attente: 1, liste: [] }, coach: [], activite: [{ quand: new Date().toISOString(), texte: 'Fideliance a confirmé le rendez-vous du 25' }], enCoursLu: new Date().toISOString(), bilan: null, routines: { 'Mails toutes les heures (Mon QG)': { dernier: new Date().toISOString(), resume: '5 vus, rien à faire.' } }, importants: [{ de: 'Expéditeur test', sujet: 'Bail test', doc: 'bail.pdf', recu: new Date().toISOString(), msgid: '<x@test>', lien: '' }], aLire: [{ id: 'l1', de: 'Dr Martin', adresse: 'dr.martin@clinique.fr', sujet: 'Résultats d’analyse', recu: new Date().toISOString(), msgid: '<l@test>', lien: '' }] };

const erreurs = [];
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
await ctx.addInitScript(`localStorage.setItem('qg2_brief', JSON.stringify('${jour}')); localStorage.setItem('qg2_tri', JSON.stringify({ fait: '${jour}', refus: 0, revient: 0 }))`); // test le même à toute heure (sans l'écran « on trie ? » de l'après-midi)
const pg = await ctx.newPage();
pg.on('pageerror', (e) => erreurs.push('Erreur JS : ' + e.message));
pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) erreurs.push('Console : ' + m.text()); });
await pg.route('**/sw.js', (r) => r.abort());
await pg.route('**/api/**', (r) => {
  const u = r.request().url();
  if (u.includes('/api/items')) return r.fulfill({ json: { items, outlook: 'ok' } });
  if (u.includes('/api/home')) return r.fulfill({ json: { home } });
  return r.fulfill({ json: { ok: true, items: [] } });
});

const verifier = async (nom, cond) => { if (!(await pg.evaluate(cond))) erreurs.push('Écran ' + nom + ' : ' + cond); };
const clic = async (act) => { const b = await pg.$(`[data-act="${act}"]`); if (!b) { erreurs.push('Bouton introuvable : ' + act); return false; } await b.click(); await pg.waitForTimeout(400); return true; };

await pg.goto(`http://localhost:${PORT}/`);
await pg.waitForTimeout(1200);
await verifier('accueil (3 compteurs)', "document.querySelectorAll('.ph-grille .ph-t').length === 3");
await verifier('accueil (3 priorités au plus)', "document.querySelectorAll('.pr-carte').length >= 1 && document.querySelectorAll('.pr-carte').length <= 3");
// 08/11 (décision de Franck) : plus de bouton Claude sur un mail -> la carte mail n'a que « Ouvrir le mail »
await verifier('accueil (carte mail = Ouvrir le mail seul)', "[...document.querySelectorAll('.pr-carte')].some((c) => c.querySelectorAll('.pr-btns .pl-btn').length === 1 && c.textContent.includes('Cesare') && c.textContent.includes('Ouvrir le mail'))");
await verifier('accueil (autre carte = Claude seul)', "[...document.querySelectorAll('.pr-carte')].some((c) => !c.textContent.includes('Cesare') && c.querySelectorAll('.pr-btns .pl-btn').length === 1)");
await verifier('accueil (plus de boutons Plus tard / Jamais / Fait)', "!document.querySelector('[data-act=\"pl:jamais\"]') && !document.querySelector('.ph-trois')");
await verifier('accueil (mail en direct dans les compteurs)', "document.querySelector('.ph-grille .ph-t .s').textContent.includes('Cesare')");
await verifier('accueil (Outlook vérifié)', "document.querySelector('.ph-maj').textContent.includes('Outlook vérifié')");
await verifier('accueil (bulle d’infos)', "!!document.querySelector('.bulle .neuf')");
await verifier('accueil (rendez-vous une seule fois)', "document.querySelectorAll('.pl-rdvs .l').length === 2");
await verifier('accueil (jauge)', "!!document.querySelector('.pl-jauge')");
// 05/11 23 h 25 (décision de Franck) : objectifs mis de côté, plus rien sur l'accueil
await verifier('accueil (objectifs cachés)', "!document.querySelector('.obj')");
await verifier('accueil (ligne « 1 info mail », hors compteur)', "(document.querySelector('.ph-alire') || {}).textContent.includes('1 info mail')");
await verifier('accueil (rappel N’oublie pas)', "document.body.textContent.includes('N’oublie pas : les photos')");
await pg.screenshot({ path: 'tests/capture-accueil.png', fullPage: true });
// bulle : « Vu » passe à l'info suivante
const nInfos = await pg.evaluate("(document.querySelector('.bulle .fil') || {}).textContent || ''");
await pg.click('.bulle .vu'); await pg.waitForTimeout(300);
await verifier('bulle (info suivante)', `((document.querySelector('.bulle .fil') || {}).textContent || '') !== ${JSON.stringify(nInfos)} || !!document.querySelector('.bulle.mini')`);
// glisser une priorité à droite : elle part (réglé)
const avant = await pg.evaluate("document.querySelector('.pr-carte').dataset.cle");
await pg.evaluate('window.scrollTo(0, 0)'); await (await pg.$('.pr-carte h2')).scrollIntoViewIfNeeded(); const bx = await (await pg.$('.pr-carte h2')).boundingBox();
await pg.mouse.move(bx.x + 20, bx.y + 5); await pg.mouse.down(); await pg.mouse.move(bx.x + 260, bx.y + 8, { steps: 8 }); await pg.mouse.up();
await pg.waitForTimeout(600);
await verifier('glisser à droite (la carte part)', `document.querySelector('.pr-carte') === null || document.querySelector('.pr-carte').dataset.cle !== ${JSON.stringify(avant)}`);
await verifier('glisser (annuler possible)', "!!document.querySelector('[data-act=\"pl:annuler\"]')");
await clic('pl:annuler');
await clic('pl:home');
await clic('pl:photo:alire');
await verifier('liste à lire', "document.querySelectorAll('.ph-gl[data-k=\"l\"]').length === 1 && document.body.textContent.includes('Dr Martin')");
await verifier('infos mails : Claude et Vu', "[...document.querySelectorAll('.mf-act .mf-b')].map((b) => b.textContent).join('|') === '✦ Claude|Vu ✓'");
await pg.screenshot({ path: 'tests/capture-infos.png' });
await clic('pl:home');
await clic('pl:photo:mails');
await verifier('photo des mails', "document.querySelectorAll('.ph-l').length === 1");
// 16/11 22 h 30 : chaque notification mail a « ✦ Claude » (proposer une action ou une réponse) et « Traité ✓ » (effacer)
await verifier('mails : Claude et Traité', "[...document.querySelectorAll('.mf-act .mf-b')].map((b) => b.textContent).join('|') === '✦ Claude|Traité ✓' && document.querySelector('.mf-act a.mf-b').href.includes('claude')");
await pg.screenshot({ path: 'tests/capture-mails.png' });
await clic('pl:traite:o1');
await verifier('mails : Traité efface la notification', "document.querySelectorAll('.ph-gl[data-k=\"m\"]').length === 0");
await clic('pl:home');
await clic('v2:journee');
await verifier('journée (habitudes)', "document.querySelectorAll('[data-act^=\"v2:hab:\"]').length >= 2");
await pg.screenshot({ path: 'tests/capture-journee.png' });
await clic('pl:home');
for (const act of ['v2:journee', 'pl:home', 'v2:attends', 'pl:home', 'v2:dossiers', 'pl:home', 'v2:idees', 'pl:home']) { // « pl:reste » retiré le 05/11 (3 priorités seulement)
  await clic(act);
  await verifier(act, "document.querySelector('#app') && document.querySelector('#app').innerHTML.length > 50");
}
await pg.screenshot({ path: 'tests/derniere-capture.png' });
// Bug du 04/11 : Outlook muet ne doit jamais donner « Tout est réglé » ni 0 mail
const pg2 = await ctx.newPage();
pg2.on('pageerror', (e) => erreurs.push('Erreur JS (Outlook muet) : ' + e.message));
await pg2.route('**/sw.js', (r) => r.abort());
await pg2.route('**/api/**', (r) => {
  const u = r.request().url();
  if (u.includes('/api/items')) return r.fulfill({ json: { items: [], outlook: 'ok' } });
  if (u.includes('/api/home')) return r.fulfill({ json: { home: { ...home, enCours: null, enCoursLu: undefined, importants: [], relances: { dues: [], nb_dues: 0, attente: 0, toutes: [] } } } });
  return r.fulfill({ json: { ok: true, items: [] } });
});
await pg2.addInitScript("localStorage.removeItem('qg2_mails'); localStorage.removeItem('qg2_cache')");
await pg2.goto(`http://localhost:${PORT}/`);
await pg2.waitForTimeout(1200);
if (await pg2.evaluate("document.body.textContent.includes('Tout est réglé')")) erreurs.push('Outlook muet : « Tout est réglé » affiché (faux zéro)');
if (!(await pg2.evaluate("document.querySelector('.ph-grille .ph-t b.nv').textContent.trim() === '?'"))) erreurs.push('Outlook muet : le compteur des mails devrait afficher « ? »');
if (!(await pg2.evaluate("document.querySelector('.ph-maj.alerte') !== null"))) erreurs.push('Outlook muet : pas d’alerte « Outlook ne répond pas »');
// 05/11 : carte ouverte par lien (?carte=), glissée au doigt vers la gauche = plus tard
const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
await ctx3.addInitScript(`localStorage.setItem('qg2_brief', JSON.stringify('${jour}')); localStorage.setItem('qg2_tri', JSON.stringify({ fait: '${jour}', refus: 0, revient: 0 }))`);
const pg3 = await ctx3.newPage();
pg3.on('pageerror', (e) => erreurs.push('Erreur JS (carte par lien) : ' + e.message));
await pg3.route('**/sw.js', (r) => r.abort());
await pg3.route('**/api/**', (r) => { const u = r.request().url(); if (u.includes('/api/items')) return r.fulfill({ json: { items, outlook: 'ok' } }); if (u.includes('/api/home')) return r.fulfill({ json: { home } }); return r.fulfill({ json: { ok: true, items: [] } }); });
await pg3.goto(`http://localhost:${PORT}/?carte=t%3At1`);
await pg3.waitForTimeout(1200);
await pg3.screenshot({ path: 'tests/capture-carte.png' });
const bc0 = await (await pg3.$('.pl-carte h1, .pl-carte h2, .pl-carte')).boundingBox(); const bc = { x: bc0.x, y: bc0.y }; // 10/11 : sur le titre de la carte (sous la carte, ce sont maintenant les boutons)
const cdp = await ctx3.newCDPSession(pg3);
const tp = (x, y) => [{ x, y }];
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(bc.x + 250, bc.y + 10) });
for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(bc.x + 250 - i * 30, bc.y + 12) }); if (i === 4) await pg3.evaluate('window.dispatchEvent(new Event("focus"))'); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await pg3.waitForTimeout(600);
// 08/11 8 h 35 (décision de Franck) : tâche glissée à gauche = bande « Plus tard : Sans date / Choisir un jour »
if (!(await pg3.evaluate("!!document.getElementById('bd-date') || /Revient dans une heure|Remis à demain/.test(document.body.textContent)"))) erreurs.push('Carte par lien : glisser au doigt vers la gauche ne remet pas à plus tard');
// toucher une priorité ouvre la carte en grand
await pg3.goto(`http://localhost:${PORT}/`); await pg3.waitForTimeout(1200);
// 08/11 8 h 35 : toucher une TÂCHE ouvre Claude ; toucher une autre carte (mail, échéance) l'ouvre en grand
await pg3.click('.pr-carte:not([data-cle^="t:"]) h2'); await pg3.waitForTimeout(300);
if (!(await pg3.evaluate("!!document.querySelector('.carte-fit .pl-carte')"))) erreurs.push('Toucher une priorité (pas une tâche) n’ouvre pas la carte en grand');
// 05/11 : listes des compteurs : glisser une ligne (mail à droite = vu, tâche à gauche = demain)
await pg3.goto(`http://localhost:${PORT}/`); await pg3.waitForTimeout(1200);
const glisserLigne = async (sel, dx) => { const b = await (await pg3.$(sel)).boundingBox(); const y = b.y + b.height / 2, x = b.x + b.width / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(x, y) }); for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(x + (dx * i) / 8, y + 2) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg3.waitForTimeout(500); };
await pg3.click('[data-act="pl:photo:mails"]'); await pg3.waitForTimeout(300);
const nM = await pg3.evaluate("document.querySelectorAll('.ph-gl').length");
await glisserLigne('.ph-gl', 160);
if (await pg3.evaluate(`document.querySelectorAll('.ph-gl').length !== ${nM} - 1`)) erreurs.push('Liste mails : glisser à droite ne retire pas le mail');
if (!(await pg3.evaluate("location.href.startsWith('http://localhost')"))) erreurs.push('Liste mails : le glissement a ouvert le lien');
await pg3.click('[data-act="pl:home"]'); await pg3.waitForTimeout(300);
await pg3.click('[data-act="pl:photo:taches"]'); await pg3.waitForTimeout(300);
const nT = await pg3.evaluate("document.querySelectorAll('.ph-gl').length");
const titreT = await pg3.evaluate("(document.querySelector('.ph-gl b') || {}).textContent || ''");

await glisserLigne('.ph-gl', -160);
if (await pg3.evaluate(`document.querySelectorAll('.ph-gl').length !== ${nT} - 1`)) erreurs.push('Liste tâches : glisser à gauche ne retire pas la tâche');
await pg3.reload(); await pg3.waitForTimeout(1200);
await pg3.click('[data-act="pl:photo:taches"]'); await pg3.waitForTimeout(300);
if (await pg3.evaluate(`[...document.querySelectorAll('.ph-gl b')].some((b) => b.textContent === ${JSON.stringify(titreT)})`)) erreurs.push('Liste tâches : la tâche remise à plus tard revient en rouvrant l’appli');
if (!(await pg3.evaluate("[...document.querySelectorAll('a.ph-gl[data-k=\"t\"]')].every((a) => a.href.includes('claude'))"))) erreurs.push('Liste tâches : toucher une tâche doit ouvrir Claude');
await browser.close(); srv.close();
if (erreurs.length) { console.log('ÉCHEC\n' + [...new Set(erreurs)].join('\n')); process.exit(1); }
console.log('OK : tous les écrans testés sans erreur');
