// Point 39 (SUI5, D144) : chaque onglet de /compta, pour chaque entité, se dessine dans un vrai navigateur en 390 px
// (téléphone) et en 1440 px (ordinateur) : rien ne dépasse à droite, et chaque bouton ou lien à toucher fait au moins
// 24 px de haut (WCAG 2.2, critère 2.5.8, niveau AA). Le vrai code de l'écran (public/) et la vraie route
// /api/compta-etat tournent sans réseau (aucune donnée de Franck). Tourne dans `npm test` avant chaque mise en ligne ;
// sans Chromium (robot de recette), le test est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

async function serveur() {
  const { opComptaEtat } = await import('../api/_compta_etat.js');
  const s = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/api/compta-etat') {
        const send = (_r, status, corps) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(corps)); };
        return await opComptaEtat({ url: req.url, method: 'GET', headers: {} }, res, { send, guard: () => true });
      }
      if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
      const f = u.pathname === '/compta' ? '/compta.html' : u.pathname;
      const data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
    } catch (e) { if (!res.headersSent) { res.writeHead(500); res.end(String(e && e.message)); } }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return s;
}

// Mesure dans la page : éléments qui sortent à droite (hors éléments fixés et zones qui défilent seules) et cibles trop petites.
const MESURE = (W) => {
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  const deborde = [];
  for (const x of document.querySelectorAll('#app *')) {
    const r = x.getBoundingClientRect();
    if (!r.width || r.right <= W + 1) continue;
    let p = x, ignorer = false;
    while (p && p !== document.body) { const c = getComputedStyle(p); if (c.position === 'fixed' || c.display === 'none') { ignorer = true; break; } if (p !== x && /auto|scroll|hidden/.test(c.overflowX) && p.getBoundingClientRect().right <= W + 1) { ignorer = true; break; } p = p.parentElement; }
    if (!ignorer) deborde.push(`${x.tagName.toLowerCase()}.${String(x.className || '').split(' ')[0]} « ${(x.textContent || '').trim().slice(0, 40)} »`);
  }
  const petits = [...document.querySelectorAll('#app button, #app a, #app summary, #app [role=button]')].filter((b) => {
    const r = b.getBoundingClientRect(); if (!r.width) return false;
    if (getComputedStyle(b).display === 'inline' && b.closest('p, li, .s')) return false; // lien dans une phrase : exception « en ligne » de 2.5.8
    return r.height < 24;
  }).map((b) => `${b.tagName.toLowerCase()} « ${(b.textContent || '').trim().slice(0, 30)} » ${Math.round(b.getBoundingClientRect().height)} px`);
  return { deborde: deborde.slice(0, 5), petits: petits.slice(0, 5) };
};

test('point 39 : /compta en 390 px et 1440 px, rien ne dépasse, tout se touche du doigt', { skip: !chromium && 'Chromium absent', timeout: 600000 }, async () => {
  process.env.TEST_SANS_RESEAU = '1';
  const avertir = console.warn; console.warn = () => {}; // « compta-etat fetch failed » : normal sans réseau
  const s = await serveur();
  const b = await chromium.launch();
  const fautes = [];
  try {
    const liste = await (await fetch(`http://127.0.0.1:${s.address().port}/api/compta-etat?s=liste`)).json();
    const ents = liste.entites.map((e) => e.id);
    for (const W of [390, 1440]) {
      const p = await b.newPage({ viewport: { width: W, height: W === 390 ? 844 : 900 } });
      const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message));
      for (const e of ents) {
        for (let o = 0; o < 5; o++) {
          await p.goto(`http://127.0.0.1:${s.address().port}/compta?e=${e}&o=${o}`, { waitUntil: 'networkidle' });
          await p.waitForSelector('[data-onglet]', { timeout: 20000 });
          const m = await p.evaluate(MESURE, W);
          if (m.deborde.length) fautes.push(`${W} px ${e} onglet ${o} : dépasse ${m.deborde.join(' | ')}`);
          if (m.petits.length) fautes.push(`${W} px ${e} onglet ${o} : trop petit ${m.petits.join(' | ')}`);
        }
      }
      // Sans réseau, les onglets montrent surtout des états vides : chaque forme de lien dépliable de /compta est donc aussi
      // posée dans la page, avec la vraie feuille de style, et mesurée (18 px en production avant D144)
      const hauteurs = await p.evaluate(() => {
        const z = document.createElement('div'); z.id = 'essai39';
        z.innerHTML = ['cf-pli', 'bc-plus', 'pap-plus', 'ag2-aide', 'cf-av', 'cf-afaire'].map((c) => `<details class="${c}"><summary>détail</summary><p>x</p></details>`).join('') + '<p class="s">Texte <details class="cf-det"><summary>Sources</summary>x</details></p>';
        document.getElementById('app').appendChild(z);
        const h = [...z.querySelectorAll('summary')].map((x) => `${x.parentElement.className} ${Math.round(x.getBoundingClientRect().height)}`);
        z.remove(); return h;
      });
      for (const h of hauteurs) if (Number(h.split(' ').pop()) < 24) fautes.push(`${W} px lien dépliable trop petit : ${h} px`);
      assert.deepEqual(erreurs, [], `erreurs JavaScript en ${W} px`);
      await p.close();
    }
  } finally { await b.close(); s.close(); console.warn = avertir; }
  assert.deepEqual(fautes, []);
});
