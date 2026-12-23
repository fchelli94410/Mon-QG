// Lot 49-1 (étape 49) : chaque écran marqué « gardée » dans config/inventaire.json s'ouvre dans un vrai navigateur, en 390 et 1440 px :
// réponse normale sans erreur ni défilement de côté ; serveur muet = bandeau et « Réessayer » à 20 s (horloge du navigateur avancée) ;
// le bouton relance et l'écran s'affiche ; une réponse tardive s'affiche seule. La liste vient de l'inventaire : un écran gardé sans
// cas ici fait échouer le test. Données inventées, adresses courtes servies comme dans vercel.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue } from '../api/_coeur/api.js';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: !chromium && 'Chromium absent', timeout: 300000 };
const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const inventaire = json('../config/inventaire.json'), vercel = json('../vercel.json');
const COURTES = Object.fromEntries(vercel.rewrites.filter((r) => !r.source.startsWith('/api')).map((r) => [r.source, r.destination]));
const fichierDe = (/** @type {string} */ a) => (COURTES[a] || a).split('?')[0].replace(/^\/(?=.)/, 'public/');
/** Écrans gardés, une fois chacun : l'adresse courte et son fichier sont le même écran. */
const GARDES = [...new Set(Object.entries(inventaire.ecrans).filter(([, k]) => inventaire.raisons[k].statut === 'gardée').map(([a]) => (a.startsWith('/') ? fichierDe(a) : a)))].sort();

const LISTE_PAPIERS = { papiers: [], banque: null };
/** adresse ouverte (grand : sur ordinateur ; l'accueil ne montre ses vrais écrans à un navigateur piloté qu'avec tel=1 ou pc8=1), texte visible quand la réponse normale est là, réponses de l'API (null = le cœur en mémoire) */
const CAS = {
  'public/index.html': { url: '/jour?tel=1', grand: '/jour?pc8=1', pret: 'Appeler le plombier' },
  'public/a-toi.html': { url: '/a-toi', pret: 'Demande inventée', rep: { ouvertes: [{ id: 'd1', texte: 'Demande inventée\nligne deux\nligne trois', lien: '/sites' }], compteur: { total: 1, faites: 0 } } },
  'public/papiers-a-valider.html': { url: '/papiers-a-valider?e=lmnp&an=2025', pret: /./, rep: LISTE_PAPIERS, propre: true },
  'public/lmnp-pieces-recherche.html': { url: '/pieces?q=essai', pret: 'Les pièces', rep: { domaine: 'lmnp', an: 2025, outils: [], filtres: { q: 'essai' }, compte: {}, choix: { biens: [], mois: [], types: [] }, parFournisseur: [], parMois: [], parBien: [], lignes: [], sansFiche: [] } },
  'public/compta-reglages.html': { url: '/reglages-compta?r=comptes', pret: 'Comptes', rep: { entites: [], comptes: [], problemes: [], collecte: { sites: [], boites: [], robots: [] } } },
  'public/sites.html': { url: '/sites', pret: 'Site inventé', rep: { sites: [{ id: 's1', site: 'Site inventé', statut: 'non vérifié', description: '', champsManquants: [] }], colonnes: [], modules: [] } },
  'public/notifications.html': { url: '/notifications.html', pret: 'ne reçoit pas encore', sw: true },
  'public/siri.html': { url: '/siri.html', pret: 'cle-inventee', rep: { cle: 'cle-inventee' } }
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

/** @type {any} */ let s, nav, base;
const etat = { postMuet: false, posts: 0, muet: false, corpsMuet: false, statut: 200, rep: /** @type {any} */ (null), pendantes: /** @type {(() => void)[]} */ ([]), urls: /** @type {string[]} */ ([]) };
before(async () => {
  if (!chromium) return;
  process.env.TEST_SANS_RESEAU = '1';
  const c = coeur({ base: baseMemoire(), qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null });
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  await c.creerTache({ titre: 'Appeler le plombier', date: auj, forcer: true });
  s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), sw = u.pathname === '/sw.js' && etat.rep === 'sw';
    try {
      if (u.pathname.startsWith('/api/') || sw) {
        if (req.method === 'GET') etat.urls.push(String(req.url)); else etat.posts++;
        const rendre = async () => {
          if (sw) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end('// rien'); }
          const coeurDit = etat.rep === null && u.searchParams.get('op') === 'coeur';
          const corps = coeurDit ? await lireVue(u.searchParams.get('vue') || 'jour', Object.fromEntries(u.searchParams), c) : etat.rep || {};
          if (etat.rep === 'coupe') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"a":'); }
          if (!res.headersSent) res.writeHead(etat.statut, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(corps));
        };
        if (req.method === 'POST') { if (etat.postMuet) etat.pendantes.push(rendre); else await rendre(); return undefined; }
        if (etat.muet) { if (etat.corpsMuet) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write(' '); } etat.pendantes.push(rendre); return undefined; }
        return await rendre();
      }
      const f = COURTES[u.pathname] || (u.pathname === '/' ? '/index.html' : u.pathname);
      const data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); return res.end(data);
    } catch (e) { if (!res.headersSent) res.writeHead(404); return res.end(String(/** @type {any} */ (e).message)); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  base = `http://127.0.0.1:${s.address().port}`;
  nav = await chromium.launch();
});
after(async () => { if (nav) await nav.close(); if (s) { s.closeAllConnections(); s.close(); } });

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const BANDEAU = '#attente-max[role=alert]';
/** Page ouverte sur un écran, serveur muet ou non. @param {string} f @param {{ muet?: boolean, corpsMuet?: boolean, largeur?: number, statut?: number, avant?: any }} [o] */
async function ouvrir(f, { muet = false, corpsMuet = false, largeur = 390, statut = 200, avant = null } = {}) {
  const x = CAS[f];
  Object.assign(etat, { postMuet: false, posts: 0, muet, corpsMuet, statut, pendantes: [], urls: [], rep: x.sw ? 'sw' : x.rep === undefined ? null : x.rep });
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', isMobile: largeur < 500, hasTouch: largeur < 500, userAgent: largeur < 500 ? IPHONE : WINDOWS });
  const p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {any} */ e) => erreurs.push(e.message));
  await p.clock.install();
  if (avant) await p.addInitScript(avant);
  await p.goto(base + (largeur >= 1000 && x.grand || x.url), { waitUntil: 'domcontentloaded' });
  if (muet) for (let i = 0; i < 100 && !etat.pendantes.length; i++) await new Promise((ok) => setTimeout(ok, 50));
  return { p, erreurs, x, fermer: () => ctx.close() };
}
const voir = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 10000 });
const alerte = (p, x) => p.locator(x.propre ? '.attente[role=alert]' : BANDEAU);
const parler = () => { etat.muet = false; for (const r of etat.pendantes.splice(0)) r(); };

test('49-1 : chaque écran « gardée » de l’inventaire a son cas ici, N/N', () => {
  assert.ok(GARDES.length >= 8, GARDES.join(', '));
  assert.deepEqual(GARDES.filter((f) => !CAS[f]), [], 'écran gardé sans test d’écran : ajouter son cas dans CAS');
});

for (const f of GARDES) for (const largeur of [390, 1440]) {
  test(`49-1 : ${f} en ${largeur} px : s’ouvre, puis serveur muet = message et « Réessayer » à 20 s`, saut, async () => {
    let o = await ouvrir(f, { largeur });
    try {
      await voir(o.p, o.x.pret);
      assert.equal(await o.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'défilement de côté');
      await o.p.clock.fastForward(30000);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, 'réponse arrivée : pas de bandeau');
      assert.deepEqual(o.erreurs, []);
    } finally { await o.fermer(); }
    o = await ouvrir(f, { largeur, muet: true });
    try {
      await o.p.clock.fastForward(18000);
      assert.equal(await alerte(o.p, o.x).count(), 0, 'rien avant 20 s');
      await o.p.clock.fastForward(3000);
      await alerte(o.p, o.x).waitFor({ timeout: 5000 });
      assert.match(await alerte(o.p, o.x).innerText(), /serveur met trop de temps/);
      assert.equal(await o.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'défilement de côté');
      const b = alerte(o.p, o.x).getByRole('button', { name: 'Réessayer' }), r = await b.boundingBox();
      assert.ok(r && r.height >= 24 && r.x >= 0 && r.x + r.width <= largeur, 'bouton entier et assez grand');
      etat.muet = false; // le serveur répond de nouveau ; les premières lectures, elles, restent muettes
      await b.click();
      if (o.x.sw) parler(); // sw.js : le navigateur ne le demande qu'une fois, la page ne peut pas en lancer un second
      await voir(o.p, o.x.pret);
      await alerte(o.p, o.x).waitFor({ state: 'detached', timeout: 5000 });
      await o.p.clock.fastForward(30000);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, 'l’ancienne lecture muette ne compte plus');
      assert.deepEqual(o.erreurs, []);
    } finally { await o.fermer(); }
  });
}

for (const f of GARDES.filter((g) => CAS[g] && !CAS[g].propre)) test(`49-1 : ${f} : réponse tardive (corps compris) affichée seule, le bandeau part`, saut, async () => {
  const o = await ouvrir(f, { muet: true, corpsMuet: !CAS[f].sw });
  try {
    await o.p.clock.fastForward(21000);
    await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
    parler();
    await voir(o.p, o.x.pret);
    await o.p.locator(BANDEAU).waitFor({ state: 'detached', timeout: 5000 });
    assert.equal(new Set(etat.urls).size, etat.urls.length, `aucune relance automatique : ${etat.urls.join(' ')}`);
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : session finie (401) : message de connexion, sans « Réessayer »', saut, async () => {
  for (const f of ['public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html', 'public/index.html']) {
    const o = await ouvrir(f, { statut: 401 });
    try {
      await voir(o.p, /connecte|mot de passe|^Entrer$/i);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, f);
    } finally { await o.fermer(); }
  }
});

test('49-1 : échec du serveur (500) sur une page simple : le message de la page et « Réessayer »', saut, async () => {
  for (const f of ['public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html']) {
    const o = await ouvrir(f, { statut: 500 });
    try {
      await voir(o.p, /indisponible/i);
      etat.statut = 200;
      await o.p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' }).click();
      await voir(o.p, o.x.pret);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, f);
    } finally { await o.fermer(); }
  }
});

test('49-1 : accueil déjà affiché, relecture muette : l’accueil reste, bandeau par-dessus', saut, async () => {
  for (const largeur of [390, 1440]) {
    const o = await ouvrir('public/index.html', { largeur });
    try {
      await voir(o.p, o.x.pret);
      etat.muet = true;
      await o.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      for (let i = 0; i < 100 && !etat.pendantes.length; i++) await new Promise((ok) => setTimeout(ok, 50));
      await o.p.clock.fastForward(21000);
      await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
      await voir(o.p, o.x.pret);
      parler();
      await o.p.locator(BANDEAU).waitFor({ state: 'detached', timeout: 5000 });
      assert.deepEqual(o.erreurs, []);
    } finally { await o.fermer(); }
  }
});

/** attend une condition côté serveur (l'horloge de la page est tenue par le test) */
const jusqua = async (/** @type {() => any} */ f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((ok) => setTimeout(ok, 50)); assert.ok(f(), String(f)); };

test('49-1 : « Réessayer », puis l’ancienne réponse arrive après la nouvelle : elle ne la remplace pas', saut, async () => {
  const o = await ouvrir('public/a-toi.html', { muet: true });
  try {
    await o.p.clock.fastForward(21000);
    const ancienne = etat.pendantes.splice(0);
    etat.muet = false; etat.rep = { ouvertes: [{ id: 'd2', texte: 'Demande nouvelle\nb\nc', lien: '/sites' }], compteur: { total: 2, faites: 1 } };
    await o.p.locator(BANDEAU).getByRole('button').click();
    await voir(o.p, 'Demande nouvelle');
    etat.rep = o.x.rep; const lue = o.p.waitForEvent('requestfinished'); for (const r of ancienne) r(); await lue;
    await o.p.waitForTimeout(200);
    assert.equal(await o.p.getByText('Demande inventée').count(), 0);
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : /sites : onglet changé pendant une lecture muette : seul le dernier s’affiche, la description tapée est gardée', saut, async () => {
  const o = await ouvrir('public/sites.html');
  try {
    await voir(o.p, 'Site inventé');
    await o.p.locator('textarea[data-description=s1]').fill('texte tapé');
    etat.muet = true; await o.p.locator('[data-onglet=chercher]').first().click(); await jusqua(() => etat.pendantes.length);
    await o.p.evaluate(() => { const b = document.createElement('button'); b.dataset.onglet = 'sites'; b.id = 'retour'; document.getElementById('app')?.append(b); });
    const ancienne = etat.pendantes.splice(0); etat.muet = false;
    await o.p.evaluate(() => document.getElementById('retour')?.click());
    await voir(o.p, 'Site inventé');
    for (const r of ancienne) r();
    await o.p.waitForTimeout(200); await o.p.clock.fastForward(30000);
    assert.equal(await o.p.locator('textarea[data-description=s1]').inputValue(), 'texte tapé');
    assert.equal(await o.p.locator(BANDEAU).count(), 0, 'onglet quitté : pas de bandeau');
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : un geste avec un serveur lent n’est jamais limité ni envoyé deux fois', saut, async () => {
  const o = await ouvrir('public/index.html');
  try {
    await voir(o.p, o.x.pret);
    etat.postMuet = true;
    await o.p.evaluate(() => { /** @type {any} */ (document.querySelector('.jt-carte .rond, .jt-carte button[aria-label]')).click(); });
    for (let i = 0; i < 40 && !etat.posts; i++) { await o.p.clock.runFor(500); await new Promise((ok) => setTimeout(ok, 50)); }
    assert.equal(etat.posts, 1, 'le geste est parti');
    etat.urls = []; await o.p.clock.fastForward(60000);
    assert.equal(await o.p.locator(BANDEAU).count(), 0, 'aucune limite pour un geste');
    assert.equal(etat.posts, 1, 'jamais deux envois');
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : geste gardé hors ligne, serveur muet au démarrage : bandeau, « Réessayer » lit la page, geste envoyé une seule fois', saut, async () => {
  const avant = () => { if (!sessionStorage.vu) { sessionStorage.vu = '1'; localStorage.setItem('qg_file', JSON.stringify([{ geste: 'invente', id: 'x' }])); } };
  const o = await ouvrir('public/index.html', { avant, muet: true });
  try {
    etat.postMuet = true; await o.p.reload({ waitUntil: 'domcontentloaded' });
    await o.p.evaluate(() => localStorage.setItem('qg_file', JSON.stringify([{ geste: 'invente', id: 'x' }])));
    Object.assign(etat, { posts: 0, pendantes: [], muet: false });
    await o.p.reload({ waitUntil: 'domcontentloaded' }); await jusqua(() => etat.posts === 1);
    await o.p.clock.fastForward(21000);
    await o.p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' }).click();
    await voir(o.p, o.x.pret);
    assert.equal(etat.posts, 1, 'le geste n’est pas renvoyé');
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : réponse 200 illisible : jamais un écran vide présenté comme complet', saut, async () => {
  for (const f of ['public/index.html', 'public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html']) {
    CAS[f].garde = CAS[f].rep; CAS[f].rep = 'coupe';
    const o = await ouvrir(f);
    try { await o.p.getByRole('button', { name: 'Réessayer' }).filter({ visible: true }).first().waitFor({ timeout: 10000 }); } catch (e) { throw new Error(`${f} : ${/** @type {any} */ (e).message}`); } finally { CAS[f].rep = CAS[f].garde; await o.fermer(); }
  }
});

test('49-1 : téléphone sans notifications : la phrase actuelle, sans bandeau', saut, async () => {
  const o = await ouvrir('public/notifications.html', { avant: () => { delete (/** @type {any} */ (window)).PushManager; } });
  try {
    await o.p.waitForFunction(() => document.getElementById('etat')?.textContent !== '…');
    await o.p.clock.fastForward(30000);
    assert.equal(await o.p.locator(BANDEAU).count(), 0);
  } finally { await o.fermer(); }
});

test('49-1 : réglages : rubrique touchée pendant le bandeau : il reste avec son bouton', saut, async () => {
  const o = await ouvrir('public/compta-reglages.html', { largeur: 1440, muet: true });
  try {
    await o.p.clock.fastForward(21000); await o.p.locator(BANDEAU).waitFor();
    await o.p.locator('[data-rub=collecte]').first().click();
    assert.equal(await o.p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' }).count(), 1);
  } finally { await o.fermer(); }
});

test('49-1 : carte ouverte plus de 20 s, réponse déjà arrivée ; vue quittée pendant une lecture muette : pas de bandeau', saut, async () => {
  const o = await ouvrir('public/index.html');
  try {
    await voir(o.p, o.x.pret);
    await o.p.getByText(o.x.pret).filter({ visible: true }).first().click();
    const n = etat.urls.length; await o.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await jusqua(() => etat.urls.length > n); await o.p.waitForTimeout(500); await o.p.clock.fastForward(40000);
    assert.equal(await o.p.locator(BANDEAU).count(), 0, `carte ouverte : ${etat.urls.join(' ')}`);
    await o.p.reload({ waitUntil: 'domcontentloaded' }); await voir(o.p, o.x.pret);
    etat.muet = true; const vue = (/** @type {string} */ v) => o.p.evaluate((/** @type {string} */ x) => { /** @type {any} */ (document.querySelector(`[data-vue="${x}"]`)).click(); }, v);
    await vue('plus'); await jusqua(() => etat.pendantes.length);
    etat.muet = false; const lue = o.p.waitForEvent('requestfinished', (/** @type {any} */ r) => /vue=(jour|huit)/.test(r.url())); await vue('jour'); await lue; await o.p.waitForTimeout(300); await voir(o.p, o.x.pret); // la journée gardée s'affiche avant la réponse
    await o.p.clock.fastForward(40000);
    assert.equal(await o.p.locator(BANDEAU).count(), 0, 'vue quittée');
    assert.deepEqual(o.erreurs, []);
  } finally { await o.fermer(); }
});

test('49-1 : fiche ouverte (iPhone et ordinateur), lecture muette : « Réessayer » relit la fiche ; fiche fermée : le bandeau part ; préparée en fond : jamais de bandeau', saut, async () => {
  for (const largeur of [390, 1440]) {
    const o = await ouvrir('public/index.html', { largeur }), fiche = o.p.locator(largeur < 500 ? '.ficheTel' : '.h8-fiche');
    const lues = () => etat.urls.filter((u) => /vue=fiche8/.test(u)).length;
    try {
      await voir(o.p, o.x.pret); await o.p.waitForTimeout(500);
      etat.muet = true; const n = lues();
      if (largeur < 500) { // la page est là, seules les fiches préparées en fond sont muettes
        await o.p.reload({ waitUntil: 'domcontentloaded' }); etat.muet = false; await o.p.waitForTimeout(300); parler(); await voir(o.p, o.x.pret); etat.muet = true;
        await o.p.waitForTimeout(500); await o.p.clock.fastForward(30000); assert.equal(await o.p.locator(BANDEAU).count(), 0, 'préparée en fond');
      }
      await o.p.getByText(o.x.pret).filter({ visible: true }).first().click(); await fiche.waitFor(); await jusqua(() => lues() > n && etat.pendantes.length);
      await o.p.clock.fastForward(21000); await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
      await fiche.locator('[data-fermer]').first().click({ timeout: 5000 }); // le bandeau ne couvre pas « Retour »
      await o.p.clock.runFor(600); assert.equal(await o.p.locator(BANDEAU).count(), 0, 'fiche fermée');
      await o.p.getByText(o.x.pret).filter({ visible: true }).first().click(); await fiche.waitFor(); await o.p.waitForTimeout(300);
      await o.p.clock.fastForward(21000); await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
      etat.muet = false; const m = lues();
      const lue = o.p.waitForEvent('requestfinished', (/** @type {any} */ r) => /vue=fiche8/.test(r.url()));
      await o.p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' }).click(); await lue;
      assert.equal(lues(), m + 1, 'la fiche est relue');
      await fiche.getByText('Claude prépare la fiche').waitFor({ state: 'detached', timeout: 5000 });
      await fiche.locator('[data-archiver]').first().waitFor({ timeout: 5000 });
      await o.p.clock.fastForward(30000); assert.equal(await o.p.locator(BANDEAU).count(), 0);
      assert.deepEqual(o.erreurs, []);
    } catch (e) { throw new Error(`${largeur} px : ${/** @type {any} */ (e).stack}`); } finally { await o.fermer(); }
  }
});

test('49-1 : « Réessayer », l’ancienne réponse arrive et la nouvelle reste muette : l’écran est là, le bandeau ne revient pas', saut, async () => {
  for (const largeur of [390, 1440]) {
    const o = await ouvrir('public/index.html', { largeur, muet: true });
    try {
      await o.p.clock.fastForward(21000);
      const anciennes = etat.pendantes.splice(0);
      await o.p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' }).click(); await jusqua(() => etat.pendantes.length);
      for (const r of anciennes) r();
      await voir(o.p, o.x.pret); await o.p.waitForTimeout(300);
      await o.p.clock.fastForward(60000);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, `${largeur} px`);
    } finally { await o.fermer(); }
  }
});
