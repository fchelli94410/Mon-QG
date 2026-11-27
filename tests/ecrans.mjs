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
  if (f === '/') f = '/ancien-ecran.html'; // 27/11 : l'ancien écran (testé ici) a quitté l'accueil
  const p = path.join(PUB, f);
  if (!p.startsWith(PUB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(0);
const PORT = srv.address().port;

const jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const hier = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() - 86400000));
const dans = (h) => new Date(Date.now() + h * 3600000).toISOString();
// 16/11 : après 22 h, « dans 2 h » tombait le lendemain et le test des rendez-vous du jour échouait -> rendez-vous du jour gardés avant minuit (Paris)
const minuit = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + 86400000)) + 'T00:00:00+01:00').getTime();
const ajdDans = (h, marge) => new Date(Math.min(Date.now() + h * 3600000, minuit - marge * 60000)).toISOString();
const items = [
  { id: 'p1', title: 'Dossier test', type: 'Projet', projState: 'En cours', date: null },
  { id: 't1', title: 'Appeler le notaire', type: 'Tâche', date: { start: jour }, case: 1, parent: 'p1', noublie: 'les photos d’identité' },
  { id: 'o9', title: 'Winner 10 : 3/10 rendez-vous', type: 'Objectif', date: { start: dans(24 * 20).slice(0, 10) } },
  { id: 't2', title: 'Tâche en retard', type: 'Tâche', date: { start: hier }, case: 2 },
  { id: 't3', title: 'Tâche à heure fixe', type: 'Tâche', date: { start: ajdDans(2, 20) } },
  { id: 't4', title: 'Tâche sans date', type: 'Tâche', date: null },
  { id: 't5', title: 'Signer le document Gaspard', type: 'Tâche', date: { start: jour }, mailId: 'AAMkTEST12345678901234567890' }, // 16/11 23 h : tâche venue d'un mail
  { id: 'h1', title: 'Anglais 15 min', type: 'Habitude', frequence: 'Chaque jour', date: null },
  { id: 'h2', title: 'Sport', type: 'Habitude', frequence: 'Chaque jour', faitLe: jour, date: null },
  { id: 'a1', title: 'Rendez-vous test', type: 'Agenda', date: { start: ajdDans(3, 10), end: ajdDans(4, 1) } },
  { id: 'a2', title: 'Rendez-vous test', type: 'Agenda', date: { start: ajdDans(3, 10), end: ajdDans(4, 1) } },
  { id: 'i1', title: 'Idée test', type: 'Idée', date: null, created: '2026-01-01' },
  { id: 'h1', title: 'Habitude test', type: 'Habitude', frequence: 'Chaque jour', date: { start: jour } }
];
const home = { enCours: [{ id: 'o1', de: 'Cesare Buscaiolo', sujet: 'Mise à jour diagnostics pour signature', recu: new Date().toISOString(), msgid: '<c@test>', lien: '', apercu: 'Le notaire demande la mise à jour des diagnostics.', drapeau: true }], mails: { liste: [{ rowId: 'm1', de: 'Cabinet Poulet', sujet: 'Re: Bail Le Havre signé' }] }, relances: { dues: [{ id: 'r1', contact: 'Contact test', dossier: 'Dossier test', envoye_le: hier, nombre_relances: 0 }], nb_dues: 1, attente: 1, liste: [] }, coach: [], activite: [{ quand: new Date().toISOString(), texte: 'Fideliance a confirmé le rendez-vous du 25' }], enCoursLu: new Date().toISOString(), bilan: null, routines: { 'Mails toutes les heures (Mon QG)': { dernier: new Date().toISOString(), resume: '5 vus, rien à faire.' } }, importants: [{ de: 'Expéditeur test', sujet: 'Bail test', doc: 'bail.pdf', recu: new Date().toISOString(), msgid: '<x@test>', lien: '' }], aLire: [{ id: 'l1', de: 'Dr Martin', adresse: 'dr.martin@clinique.fr', sujet: 'Résultats d’analyse', recu: new Date().toISOString(), msgid: '<l@test>', lien: '' }] };

const erreurs = [];
// 17/11 : fil de carte (même hachage que filDe dans v2.js) : la tâche en retard a déjà été vue avec Claude
const hacheTest = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
home.fils = { ['fil-' + hacheTest('t2')]: { resume: 'Booking accepte le bail mobilité ; reste à créer l’annonce.', maj: '2026-11-16T10:00:00Z' } };
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Europe/Paris' }); // 17/11 : l'iPhone de Franck est à l'heure de Paris (sinon tout casse entre minuit et 1 h)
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
// 17/11 16 h (Franck : « trop d'info, indigeste ») : accueil = anneau, rendez-vous, puis le paquet du jour (UNE carte à swiper)
await verifier('accueil (blocs dans l’ordre)', "[...document.querySelectorAll('.ac-bloc .ac-t')].map((s) => s.textContent.replace(/^\\S+\\s/, '')).filter((t) => t !== 'Ton bilan du soir').join('|') === 'Rendez-vous|À faire' && !!document.querySelector('.hero .hero-anneau')");
await verifier('accueil (plus de priorité, Ensuite, gros boutons ni lignes de liste)', "!document.querySelector('.pr-carte') && !document.querySelector('.ac-liste') && !document.querySelector('.ph-gl') && !document.querySelector('.ph-grille')");
await verifier('accueil (une seule carte : la tâche dépassée d’abord)', "document.querySelectorAll('.pq-carte').length === 1 && document.querySelector('.pq-carte h1').textContent.includes('Tâche en retard')");
await verifier('accueil (liens du bas : Liste, Échéances, Mails avec point de nouveau)', "!!document.querySelector('.pl-liens [data-act=\"pl:photo:taches\"]') && !!document.querySelector('.pl-liens [data-act=\"pl:photo:relances\"] .pq-neuf') && !!document.querySelector('.pl-liens [data-act=\"pl:photo:alire\"] .pq-neuf')");
await verifier('accueil (Outlook ok : pas de ligne Outlook)', "!document.querySelector('.ph-maj')");
await verifier('accueil (tient en un écran et demi)', "document.documentElement.scrollHeight < 1.5 * innerHeight");
await verifier('accueil (rendez-vous 24 h, une seule fois)', "document.querySelectorAll('.ph-l.rdv').length === 1 && document.querySelector('.ph-l.rdv').textContent.includes('Rendez-vous test')");
// 17/11 : la carte déjà vue avec Claude montre son dernier point, et son bouton Claude repart du même fil
await verifier('accueil (fil de la carte : dernier point + même fil)', "(() => { const f = document.querySelector('.pq-carte .pr-fil'), a = [...document.querySelectorAll('.pq-petits a')].find((x) => x.textContent.includes('Claude')); const q = a ? decodeURIComponent(a.href) : ''; return !!f && f.textContent.includes('Dernier point (16/11)') && /🧵 fil-[a-z0-9]+ · Où on en était \\(16\\/11\\) : Booking accepte/.test(q) && q.indexOf('🧵') < q.indexOf('↩'); })()");
await pg.screenshot({ path: 'tests/capture-accueil.png' });
// 17/11 (idée de Franck, « style Tinder ») : paquet du jour ; « Pas encore » = la carte repasse derrière et revient (directement sur l'accueil)
const pqTitre = () => pg.evaluate("(document.querySelector('.pq-carte h1') || {}).textContent || ''");
const pqN = await pg.evaluate("document.querySelectorAll('.pq-points i').length");
const pq1 = await pqTitre();
await verifier('paquet (une carte, une pastille par tâche, boutons)', "!!document.querySelector('.pq-carte') && document.querySelectorAll('.pq-points i').length >= 3 && !!document.querySelector('[data-act=\"pl:pqfait\"]') && !!document.querySelector('[data-act=\"pl:pqpas\"]')");
await pg.screenshot({ path: 'tests/capture-paquet.png' });
// 17/11 soir : numéro « 1/N » sur la carte ; le trait bleu suit la carte ; toucher la carte = Claude préparé ; toucher un trait = cette tâche
const pqIci = "[...document.querySelectorAll('.pq-points .pq-pt')].findIndex((b) => b.classList.contains('ici'))";
await verifier('paquet (numéro 1/N, 1er trait bleu, carte = lien Claude)', `document.querySelector('.pq-num').textContent === '1/' + ${pqN} && ${pqIci} === 0 && /📌 /.test(decodeURIComponent(document.querySelector('.pq-carte').dataset.claude))`);
await clic('pl:pqpas');
if ((await pqTitre()) === pq1) erreurs.push('Paquet : « Pas encore » ne passe pas à la carte suivante');
await verifier('paquet (pas encore : 2/N, le trait bleu avance)', `document.querySelector('.pq-num').textContent === '2/' + ${pqN} && ${pqIci} === 1`);
await pg.click('.pq-points .pq-pt:nth-child(1)'); await pg.waitForTimeout(150);
if ((await pqTitre()) !== pq1) erreurs.push('Paquet : toucher le 1er trait ne ramène pas la 1re tâche');
await clic('pl:pqpas');
for (let i = 1; i < pqN - 1; i++) await clic('pl:pqpas');
await clic('pl:pqpas');
if ((await pqTitre()) !== pq1) erreurs.push('Paquet : la carte « pas encore » ne revient pas après les autres');
await verifier('paquet (carte revenue marquée)', "document.querySelector('.pq-carte .pl-etq').textContent.startsWith('Elle revient')");
await clic('pl:pqfait');
await verifier('paquet (fait : carte suivante + Annuler)', "document.querySelectorAll('.pq-pt.ok').length === 1 && !!document.querySelector('[data-act=\"pl:annuler\"]')");
if ((await pqTitre()) === pq1) erreurs.push('Paquet : « Fait » laisse la carte devant');
await clic('pl:annuler');
if ((await pqTitre()) !== pq1) erreurs.push('Paquet : « Annuler » ne remet pas la carte');
// 18/11 : « Abandonner » = la carte sort, le total baisse de 1, aucune pastille « faite » ; Annuler la remet
await pg.evaluate(() => document.querySelector('.pq-lache').scrollIntoView({ block: 'end' })); await pg.screenshot({ path: 'tests/capture-paquet-abandon.png', fullPage: true }); await pg.evaluate(() => window.scrollTo(0, 0));
await clic('pl:pqlache'); await pg.waitForTimeout(250);
await verifier('paquet (abandonner : carte sortie, total -1, rien compté fait)', `document.querySelectorAll('.pq-pt.ok').length === 0 && document.querySelector('.pq-num').textContent.endsWith('/' + (${pqN} - 1)) && !!document.querySelector('[data-act="pl:annuler"]')`);
if ((await pqTitre()) === pq1) erreurs.push('Paquet : « Abandonner » laisse la carte devant');
await clic('pl:annuler');
if ((await pqTitre()) !== pq1) erreurs.push('Paquet : « Annuler » ne remet pas la carte abandonnée');
await pg.evaluate("localStorage.removeItem('qg2_paquet')");
// 17/11 soir : une carte venue d'un mail garde ✦ Claude (phrase préparée + 📝 de quoi parle la tâche + fil), à côté de ✉️ Mail
for (let i = 0; i <= pqN && !(await pqTitre()).includes('Signer'); i++) await clic('pl:pqpas');
await verifier('paquet (carte mail : ✉️ Mail + ✦ Claude + Autre jour)', "(() => { const b = [...document.querySelectorAll('.pq-petits.trois > *')].map((x) => x.textContent); const a = [...document.querySelectorAll('.pq-petits a')].find((x) => x.textContent.includes('Claude')); const q = a ? decodeURIComponent(a.href) : ''; return b.join('|') === '✉️ Mail|✦ Claude|Autre jour' && /^claude:\\/\\/|^https:\\/\\/claude\\.ai/.test(a.href) && /📌 ✉️ Signer/.test(q) && /🧵 fil-[a-z0-9]+/.test(q) && q.indexOf('🧵') < q.indexOf('↩'); })()");
await pg.screenshot({ path: 'tests/capture-paquet-mail.png' });
// toucher la carte elle-même = la même phrase prête que ✦ Claude (sans glisser)
await pg.evaluate("window.__ouvert = ''; window.open = (u) => { window.__ouvert = u; }");
await pg.click('.pq-carte h1');
await pg.waitForTimeout(200);
await verifier('paquet (toucher la carte = Claude, même phrase que ✦ Claude)', "(() => { const a = [...document.querySelectorAll('.pq-petits a')].find((x) => x.textContent.includes('Claude')); return !!window.__ouvert && !!a && window.__ouvert === a.href && !!document.querySelector('.pq-carte'); })()");
await pg.evaluate("localStorage.removeItem('qg2_paquet')");
await clic('pl:photo:taches');
await verifier('liste des tâches : tâche mail ✉️ + Ouvrir le mail, après les autres', "[...document.querySelectorAll('.ph-gl[data-k=\"t\"] b')].some((b) => b.textContent.includes('✉️ Signer')) && [...document.querySelectorAll('.mf-act a.mf-b')].some((a) => a.textContent === 'Ouvrir le mail' && a.href.includes('op=ouvrirmail'))");
await verifier('liste des tâches (tâche jamais vue : fil neuf, sans point)', "(() => { const a = [...document.querySelectorAll('.ph-gl[data-k=\"t\"]')].find((x) => x.textContent.includes('Appeler le notaire')); const q = a ? decodeURIComponent(a.href) : ''; return /🧵 fil-[a-z0-9]+\\n↩/.test(q) && !q.includes('Où on en était'); })()");
await verifier('liste des tâches (rappel N’oublie pas)', "document.body.textContent.includes('N’oublie pas : les photos')");
await pg.screenshot({ path: 'tests/capture-taches.png', fullPage: true });
await clic('pl:home');
await clic('pl:photo:relances');
await verifier('liste des échéances', "!!document.querySelector('.ph-gl[data-k=\"r\"]') && !document.querySelector('.ph-gl[data-k=\"t\"]')");
await clic('pl:home');
await clic('pl:photo:alire');
await verifier('journal des mails : date et heure du mail', "/^Aujourd'hui · \\d{1,2} h \\d{2}$/.test((document.querySelector('.ph-gl[data-k=\"l\"] .quand') || {}).textContent || '')");
await verifier('journal des mails : Vu seulement', "document.body.textContent.includes('Dr Martin') && [...document.querySelectorAll('.ph-gl[data-k=\"l\"]')].length === 1 && !!document.querySelector('[data-act=\"pl:effacer:l1\"]') && ![...document.querySelectorAll('.mf-b')].some((b) => b.textContent.includes('Claude'))");
await clic('pl:home');
await verifier('accueil (plus de boutons Plus tard / Jamais / Fait)', "!document.querySelector('[data-act=\"pl:jamais\"]') && !document.querySelector('.ph-trois')");
await verifier('accueil (Outlook ok : rien d’écrit)', "!document.querySelector('.ph-maj')");
// 16/11 23 h 45 : le Coach ne pose que les questions de suivi ; aucune question = pas de bloc (ni bande « N choses à régler »)
await verifier('accueil (pas de coach sans question)', "!document.querySelector('.bulle') && !document.querySelector('.pl-coach')");
await verifier('accueil (rendez-vous une seule fois, plus de rappel rose en bas)', "!document.querySelector('.pl-rdvs')");
await verifier('accueil (anneau de la journée)', "!!document.querySelector('.hero-anneau .plein') && /^(\\d+|🏆)$/.test(document.querySelector('.hero-anneau .pct').textContent.trim())");
// 05/11 23 h 25 (décision de Franck) : objectifs mis de côté, plus rien sur l'accueil
await verifier('accueil (objectifs cachés)', "!document.querySelector('.obj')");
// 16/11 23 h 55 : toucher une info du journal ouvre le mail en entier dans l'appli ; « Vu ✓ (effacer) » l'efface et revient à l'accueil
await clic('pl:photo:alire');
await clic('pl:lire:l1');
await verifier('journal des mails : lecture du mail dans l’appli', "document.body.textContent.includes('Résultats d’analyse') && !!document.querySelector('[data-act=\"pl:effacer:l1\"]')");
await pg.screenshot({ path: 'tests/capture-lire.png' });
await clic('pl:home');
await clic('pl:photo:alire');
// effacer une info du journal des mails
await clic('pl:effacer:l1');
await verifier('journal des mails : Vu efface la ligne', "!document.querySelector('.ph-gl[data-k=\"l\"]')");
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
if (!(await pg2.evaluate("document.querySelector('.ph-maj.alerte') !== null"))) erreurs.push('Outlook muet : pas d’alerte « Outlook ne répond pas »');
// 05/11 : carte ouverte par lien (?carte=), glissée au doigt vers la gauche = plus tard
const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Europe/Paris' }); // 17/11 : l'iPhone de Franck est à l'heure de Paris (sinon tout casse entre minuit et 1 h)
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
// 16/11 23 h 30 : glisser une tâche de l'accueil à gauche = plus tard ; elle ne revient pas en rouvrant l'appli
await pg3.goto(`http://localhost:${PORT}/`); await pg3.waitForTimeout(1200);
// 17/11 : les lignes de tâches sont dans la liste qui s'ouvre en touchant la case « Tâches à faire »
const ouvrirTaches = async () => { await pg3.click('[data-act="pl:photo:taches"]'); await pg3.waitForTimeout(400); }; // 17/11 16 h : lien « Liste » en bas de l'accueil
await ouvrirTaches();
const glisserLigne = async (sel, dx) => { const el = await pg3.$(sel); await el.evaluate((n) => n.scrollIntoView({ block: "center" })); await pg3.waitForTimeout(700); const b = await el.boundingBox(); /* 16/11 : l'accueil est plus haut, la ligne peut être sous l'écran */ const y = b.y + b.height / 2, x = b.x + b.width / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(x, y) }); for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(x + (dx * i) / 8, y + 2) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg3.waitForTimeout(500); };
const nT = await pg3.evaluate("document.querySelectorAll('.ph-gl[data-k=\"t\"]').length");
const titreT = await pg3.evaluate("(document.querySelector('.ph-gl[data-k=\"t\"] b') || {}).textContent || ''");

await glisserLigne('.ph-gl[data-k="t"]', -160);
if (await pg3.evaluate(`document.querySelectorAll('.ph-gl[data-k="t"]').length !== ${nT} - 1`)) erreurs.push('Liste tâches : glisser à gauche ne retire pas la tâche');
await pg3.reload(); await pg3.waitForTimeout(1200); await ouvrirTaches();
if (await pg3.evaluate(`[...document.querySelectorAll('.ph-gl b')].some((b) => b.textContent === ${JSON.stringify(titreT)})`)) erreurs.push('Liste tâches : la tâche remise à plus tard revient en rouvrant l’appli');
if (!(await pg3.evaluate("[...document.querySelectorAll('a.ph-gl[data-k=\"t\"]')].every((a) => a.href.includes('claude'))"))) erreurs.push('Liste tâches : toucher une tâche doit ouvrir Claude');
// 17/11 : une question du Coach -> bloc « Le coach te demande » + bouton « Séance questions avec Claude »
const pg4 = await ctx3.newPage();
pg4.on('pageerror', (e) => erreurs.push('Erreur JS (coach) : ' + e.message));
await pg4.route('**/sw.js', (r) => r.abort());
await pg4.route('**/api/**', (r) => { const u = r.request().url(); if (u.includes('/api/items')) return r.fulfill({ json: { items, outlook: 'ok' } }); if (u.includes('/api/home')) return r.fulfill({ json: { home: { ...home, coach: [{ rowId: 'c1', texte: 'Avis de situation Insee reçu ?', dossier: true }] } } }); return r.fulfill({ json: { ok: true, items: [] } }); });
await pg4.clock.setFixedTime(new Date(jour + 'T20:00:00+01:00')); // 17/11 : le soir, le bloc « Ton bilan du soir »
await pg4.goto(`http://localhost:${PORT}/`); await pg4.waitForTimeout(1200);
if (!(await pg4.evaluate("(document.querySelector('.pl-btn.seance') || {}).textContent.includes('Bilan du soir') && [...document.querySelectorAll('.ac-t')].some((t) => t.textContent.includes('Ton bilan du soir'))"))) erreurs.push('Soir : bloc « Ton bilan du soir » absent');
if (!(await pg4.evaluate("!!document.querySelector('.bulle [data-act=\"coach:Oui\"]') && /Bilan du soir|Séance questions/.test((document.querySelector('.pl-btn.seance') || {}).textContent || '') && document.querySelector('.pl-btn.seance').href.includes('claude')"))) erreurs.push('Coach : question ou bouton « Séance questions » absent');
await pg4.screenshot({ path: 'tests/capture-coach.png' });
// 17/11 : question urgente (« ⚡ ») : bloc « Claude a besoin de toi » juste sous l'anneau, avant les rendez-vous
const pg5 = await ctx3.newPage();
pg5.on('pageerror', (e) => erreurs.push('Erreur JS (urgent) : ' + e.message));
await pg5.route('**/sw.js', (r) => r.abort());
await pg5.route('**/api/**', (r) => { const u = r.request().url(); if (u.includes('/api/items')) return r.fulfill({ json: { items, outlook: 'ok' } }); if (u.includes('/api/home')) return r.fulfill({ json: { home: { ...home, coach: [{ rowId: 'c1', texte: 'Avis Insee reçu ?' }, { rowId: 'c2', texte: '⚡ Le recommandé Orange est-il parti ?' }] } } }); return r.fulfill({ json: { ok: true, items: [] } }); });
await pg5.goto(`http://localhost:${PORT}/`); await pg5.waitForTimeout(1200);
if (!(await pg5.evaluate("(() => { const u = document.querySelector('.ac-bloc.urgent'); const r = document.querySelector('.ph-l.rdv'); return !!u && u.textContent.includes('recommandé Orange') && (!r || (u.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING)); })()"))) erreurs.push('Urgent : la question ⚡ ne monte pas sous l’anneau');
await browser.close(); srv.close();
if (erreurs.length) { console.log('ÉCHEC\n' + [...new Set(erreurs)].join('\n')); process.exit(1); }
console.log('OK : tous les écrans testés sans erreur');
