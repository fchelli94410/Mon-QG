// 04/12 (bonne pratique 4.6) : l'écran « Aujourd'hui » et ses onglets s'ouvrent dans un vrai navigateur (Chromium),
// avec le vrai code de l'écran (public/) et le vrai cœur (api/_coeur) sur une base en mémoire : aucune erreur JavaScript,
// les tâches, attentes et la question du jour s'affichent, chaque onglet se dessine. Sans Chromium, le test est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir } from '../api/_coeur/api.js';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

async function serveur(c) {
  const s = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
        let corps = '';
        for await (const b of req) corps += b;
        const r = req.method === 'POST' ? await agir(JSON.parse(corps || '{}'), c) : await lireVue(u.searchParams.get('vue') || 'jour', Object.fromEntries(u.searchParams), c);
        res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
      }
      if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
      const f = u.pathname === '/' ? '/index.html' : u.pathname;
      const data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
    } catch (e) { res.writeHead(404); res.end(String(e.message)); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return s;
}

test('navigateur : Aujourd’hui et tous les onglets s’affichent sans erreur', { skip: !chromium && 'Chromium absent', timeout: 120000 }, async () => {
  process.env.TEST_SANS_RESEAU = '1';
  const c = coeur({ base: baseMemoire(), qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null });
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  await c.creerTache({ titre: 'Appeler le syndic de Montévrain', date: auj, forcer: true });
  await c.creerTache({ titre: 'Payer la taxe foncière Arles', date: auj, forcer: true });
  await c.creerRelance({ objet: 'Fideliance : FEC 2025 et accusé de dépôt', contact: 'Vanessa Soubrier (Fideliance)', genre: 'attente', envoye_le: auj, prochaine: auj });
  const s = await serveur(c);
  const b = await chromium.launch();
  const erreurs = [];
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    p.on('pageerror', (e) => erreurs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|service worker|sw\.js/i.test(m.text())) erreurs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${s.address().port}/`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#contenu .a4 .tache, #contenu .bloc', { timeout: 15000 });
    const texte = await p.innerText('#contenu');
    assert.match(texte, /Appeler le syndic de Montévrain/);
    assert.match(texte, /Payer la taxe foncière Arles/);
    // 08/12 (DECISIONS-AGENDA C33) : sur le téléphone, l'accueil n'a plus d'onglets en bas ; on en sort par ses liens
    // (lignes 6 et 7, « Un jour », « Idées »…) ; les autres pages gardent les onglets
    assert.equal(await p.isVisible('#onglets'), false, 'accueil du téléphone : pas d’onglets (C33)');
    // page chargée = titre attendu ET contenu différent de la page d'avant (charger() écrit le titre avant la réponse)
    const TITRES = { faire: 'Tout voir', programme: 'Programme', projets: 'Dossiers', idees: 'Idées' };
    const ouvrir = async (sel, vue) => {
      const avant = await p.innerText('#contenu');
      await p.click(sel);
      await p.waitForFunction(([t, a]) => !document.body.classList.contains('v-jour') && document.querySelector('#titre').innerText.trim() === t
        && document.querySelector('#contenu').innerText.trim().length > 0 && document.querySelector('#contenu').innerText !== a, [TITRES[vue], avant], { timeout: 15000 });
      assert.doesNotMatch(await p.innerText('#contenu'), /erreur|impossible/i, `page ${vue} sans message d’erreur`);
    };
    // accueil → « Tout voir » (ligne 6) ; là, les onglets reviennent (Programme, Dossiers) et « Idées » est en bas (ECR5)
    await ouvrir('#contenu .acces [data-vue="faire"]', 'faire');
    assert.equal(await p.isVisible('#onglets'), true, 'onglets visibles hors de l’accueil');
    for (const vue of ['programme', 'projets']) await ouvrir(`#onglets [data-vue="${vue}"]`, vue);
    const accueil = async () => { await p.click('#onglets [data-vue="jour"]'); await p.waitForFunction(() => document.body.classList.contains('v-jour'), null, { timeout: 15000 }); await p.waitForSelector('#contenu .a4 .acces', { timeout: 15000 }); };
    await accueil();
    await ouvrir('#contenu .acces [data-vue="faire"]', 'faire');
    await ouvrir('#contenu .acces [data-vue="idees"]', 'idees'); // lot 2 (09/12) : « Idées » est dans « Ailleurs » (nav.acces) de Tout voir
    await accueil();
    await p.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await p.isVisible('#onglets [data-vue="programme"]'), true, 'grand écran : colonne d’onglets gardée (C33)');
    await ouvrir('#onglets [data-vue="programme"]', 'programme');
  } finally { await b.close(); s.close(); }
  assert.deepEqual(erreurs, [], 'aucune erreur JavaScript dans l’écran');
});
