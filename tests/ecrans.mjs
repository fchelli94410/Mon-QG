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
  { id: 't1', title: 'Appeler le notaire', type: 'Tâche', date: { start: jour }, case: 1, parent: 'p1' },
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
const home = { enCours: [{ id: 'o1', de: 'Cesare Buscaiolo', sujet: 'Mise à jour diagnostics pour signature', recu: new Date().toISOString(), msgid: '<c@test>', lien: '', apercu: 'Le notaire demande la mise à jour des diagnostics.', drapeau: true }], mails: { liste: [{ rowId: 'm1', de: 'Cabinet Poulet', sujet: 'Re: Bail Le Havre signé' }] }, relances: { dues: [{ id: 'r1', contact: 'Contact test', dossier: 'Dossier test', envoye_le: hier, nombre_relances: 0 }], nb_dues: 1, attente: 1, liste: [] }, coach: [], activite: [], bilan: null, routines: { 'Mails toutes les heures (Mon QG)': { dernier: new Date().toISOString(), resume: '5 vus, rien à faire.' } }, importants: [{ de: 'Expéditeur test', sujet: 'Bail test', doc: 'bail.pdf', recu: new Date().toISOString(), msgid: '<x@test>', lien: '' }] };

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
await verifier('accueil', "document.querySelectorAll('.ph-grille .ph-t').length === 3");
await verifier('accueil (carte à régler)', "!!document.querySelector('.ph-carte') && !!document.querySelector('[data-act=\"pl:jamais\"]')");
await verifier('accueil (mail en direct dans la photo)', "document.querySelector('.ph-grille .ph-t .s').textContent.includes('Cesare')");
await verifier('accueil (coach)', "!!document.querySelector('.pl-coach .av')");
await verifier('accueil (rendez-vous une seule fois)', "document.querySelectorAll('.pl-rdvs .l').length === 2");
await verifier('accueil (jauge)', "!!document.querySelector('.pl-jauge')");
await verifier('accueil (fil du coach)', "!!document.querySelector('.pl-coach .fil')");
await pg.screenshot({ path: 'tests/capture-accueil.png' });
await clic('pl:photo:mails');
await verifier('photo des mails', "document.querySelectorAll('.ph-l').length === 1");
await clic('pl:home');
await clic('v2:journee');
await verifier('journée (habitudes)', "document.querySelectorAll('[data-act^=\"v2:hab:\"]').length >= 2");
await pg.screenshot({ path: 'tests/capture-journee.png' });
await clic('pl:home');
for (const act of ['v2:journee', 'pl:home', 'v2:attends', 'pl:home', 'v2:dossiers', 'pl:home', 'v2:idees', 'pl:home', 'pl:go']) {
  await clic(act);
  await verifier(act, "document.querySelector('#app') && document.querySelector('#app').innerHTML.length > 50");
}
await pg.screenshot({ path: 'tests/derniere-capture.png' });
await browser.close(); srv.close();
if (erreurs.length) { console.log('ÉCHEC\n' + [...new Set(erreurs)].join('\n')); process.exit(1); }
console.log('OK : tous les écrans testés sans erreur');
