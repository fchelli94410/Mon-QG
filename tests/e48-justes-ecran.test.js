// Lot e48-1 (fiche docs/lancements/LOT-e48-1.json) : la page /justes dans un vrai navigateur (Chromium), 390 px et 1440 px.
// Le vrai code de la page (public/) tourne ; /api/compta-etat répond des données inventées (aucune donnée réelle).
// Fini quand (étape 48) : un clic sur une case l'ouvre en moins de 5 s ; rien ne dépasse à droite ; cibles d'au moins 24 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const LISTE = { entites: [{ id: 'lmnp', nom: 'Location', annees: [{ an: 2026 }, { an: 2025 }] }, { id: 'zeta', nom: 'Société Zeta', annees: [{ an: 2026 }, { an: 2025 }] }] };
const cases = Array.from({ length: 40 }, (_, i) => ({ case: `2033-B|${200 + i}`, formulaire: '2033-B', code: String(200 + i), libelle: `Case inventée numéro ${i} avec un libellé un peu long pour voir le retour à la ligne`,
  etat: i < 4 ? 'juste' : 'a-prouver', statut_calcul: i < 4 ? 'juste' : 'a-prouver', appli: i < 4 ? i : null, cabinet: 10 + i, raison: i < 4 ? null : 'compte à prouver : raison inventée assez longue pour tenir sur plusieurs lignes à l’écran du téléphone' }));
const JUSTES = { entite: 'zeta', an: 2025, a_jour: true, justes: 4, justes_calcul: 4, dont_zero: 1, total: 40, causes_globales: [], cases };

async function serveur() {
  const s = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/api/compta-etat') {
        const corps = u.searchParams.get('s') === 'liste' ? LISTE : u.searchParams.get('vue') === 'justes' ? { ...JUSTES, entite: u.searchParams.get('s'), an: Number(u.searchParams.get('an')) } : {};
        res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(corps));
      }
      const f = u.pathname === '/justes' ? '/justes.html' : u.pathname;
      const data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
    } catch (e) { if (!res.headersSent) { res.writeHead(404); res.end(String(e && e.message)); } }
  });
  await new Promise((r) => s.listen(0, r));
  return s;
}

test('E48-E1 /justes : « X justes sur Y », clic sur une case ouverte en moins de 5 s, 390 et 1440 px', { skip: !chromium && 'Chromium absent' }, async () => {
  const s = await serveur(), port = /** @type {any} */ (s.address()).port;
  const nav = await chromium.launch();
  try {
    for (const width of [390, 1440]) {
      const p = await nav.newPage({ viewport: { width, height: 900 } });
      await p.goto(`http://127.0.0.1:${port}/justes?e=zeta&an=2025`);
      await p.waitForSelector('.j-tete', { timeout: 5000 });
      assert.match(await p.textContent('.j-tete'), /4 justes sur 40/);
      assert.match(await p.textContent('.j-sous'), /dont 1 à 0 €/);
      const debut = Date.now();
      await p.click('[data-case="2033-B|210"]');
      await p.waitForSelector('[data-det="2033-B|210"]', { timeout: 5000 });
      assert.ok(Date.now() - debut < 5000, 'case ouverte en moins de 5 s');
      assert.match(await p.textContent('[data-det="2033-B|210"]'), /compte à prouver/);
      await p.click('[data-filtre="juste"]');
      assert.equal(await p.locator('.j-case').count(), 4);
      const deborde = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(deborde, false, `rien ne dépasse à droite en ${width} px`);
      const petits = await p.evaluate(() => [...document.querySelectorAll('button,select,a')].filter((e) => e.getBoundingClientRect().height < 24).length);
      assert.equal(petits, 0, `cibles d'au moins 24 px en ${width} px`);
      await p.close();
    }
  } finally { await nav.close(); s.close(); }
});
