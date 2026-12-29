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

/** /compta (lot 49-2) : deux entités inventées ; ni copie gardée, sauf si le test en donne une */
const COMPTA = (/** @type {URL} */ u) => {
  const q = u.searchParams, s = q.get('s');
  if (s === 'liste') return { entites: [{ id: 'lmnp', nom: 'Location inventée', type: 'location', annees: [2031] }, { id: 'soc', nom: 'Société inventée', type: 'societeIS', annees: [2031] }] };
  if (q.get('copie')) return { copieAbsente: true };
  if (q.get('vue') === 'fraicheur') return { groupes: [], retards: 0 };
  if (q.get('vue') === 'photo') return { an: 2031, biens: [{ id: 'b1', nom: 'Bien inventé' }], echeances: [] };
  if (q.get('vue') === 'comptable') return { an: '2031', etapes: [{ id: 'papiers', titre: 'Étape inventée', etat: 'à faire', detail: '' }] };
  return s ? { annee: 2031, entite: s } : {};
};
const LISTE_PAPIERS = { papiers: [], banque: null };
const SANS_JUSTIFICATIF = { an: 2031, a_jour: true, code: null, limites: [], reserves: [], depenses: [], decisions: [], charges: { prouve: 0, sans_justificatif: 0, a_prouver: 0, total: 0 }, attente: null, biens: [], natures: [], papiers_attendus: [] };
/** /valider-annee (lot valider-ecran-1) : une raison, papiers pas mesurés, et la liste des entités */
const VALIDER = (/** @type {URL} */ u) => {
  if (u.pathname !== '/api/home') return COMPTA(u);
  const groupe = (/** @type {string} */ id, /** @type {string} */ titre, /** @type {any[]} */ raisons) => ({ id, titre, sous: '', points: raisons.length, raisons });
  return { version: 'valider-annee-1', entite: 'LMNP', an: 2031, maj: '2032-01-05T10:00:00.000Z', etat: 'bloque', valide_le: null, lignes: { total: 2, a_prouver: 1, reprises: 0, prouvees: 1, phrase: 'Lignes que le journal compte prouvées' },
    groupes: [groupe('reponse', 'Réponse attendue', []), groupe('appli', 'L’appli s’en occupe', [{ texte: 'Raison inventée', nombre: null, ou: 'journal', champ: 'x', exige: 'y', vu: 'z' }])], papiers: { mesure: 'non-mesure', nombre: null, montant: null, motifs: [], non_mesures: [], phrase: 'Pas mesuré.' } };
};
/** /grand-livre (lot grand-livre-page-2) : une écriture à deux comptes, et la liste des entités */
const GRAND_LIVRE = (/** @type {URL} */ u) => {
  if (u.pathname !== '/api/home') return COMPTA(u);
  const l = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ date: '2031-03-02', journal: 'BQ1', num: 'BQ1-000001', origine: 'ligne de relevé', reference: null, libelle: 'LOYER', tiers: null, debit, credit, solde: debit - credit, statut: 'prouvé', raison: null });
  const c = (/** @type {string} */ compte, /** @type {string} */ intitule, /** @type {any} */ x) => ({ compte, intitule, debit: x.debit, credit: x.credit, solde: x.solde, a_prouver: 0, nb_lignes: 1, lignes: [x] });
  return { code: null, an: 2031, maj: '2032-01-05T10:00:00.000Z', statut: 'brouillon', reserves: [], limites: [], comptes: [c('512010', 'Banque inventée', l(100, 0)), c('706100', 'Loyers inventés', l(0, 100))], lignes: 2, a_prouver: 0, ecritures_refusees: 0, releves: { 'BQ1-000001': { date: '2031-03-02', compte: '512010', debit: 100, credit: 0 } }, releves_illisibles: 0, papiers: { 'BQ1-000001': [{ id: 'ESSAI1', nom: 'Facture inventée.pdf' }] } };
};
/** adresse ouverte (grand : sur ordinateur ; l'accueil ne montre ses vrais écrans à un navigateur piloté qu'avec tel=1 ou pc8=1), texte visible quand la réponse normale est là, réponses de l'API (null = le cœur en mémoire) */
const CAS = {
  'public/index.html': { url: '/jour?tel=1', grand: '/jour?pc8=1', pret: 'Appeler le plombier' },
  'public/a-toi.html': { url: '/a-toi', pret: 'Demande inventée', rep: { ouvertes: [{ id: 'd1', texte: 'Demande inventée\nligne deux\nligne trois', lien: '/sites' }], compteur: { total: 1, faites: 0 } } },
  'public/papiers-a-valider.html': { url: '/papiers-a-valider?e=lmnp&an=2025', pret: /./, rep: LISTE_PAPIERS, propre: true },
  'public/justificatifs.html': { url: '/justificatifs?an=2031', pret: 'Rien à trier', rep: SANS_JUSTIFICATIF, propre: true },
  'public/sans-justificatif.html': { url: '/sans-justificatif?an=2031', pret: 'Aucun justificatif manquant', rep: SANS_JUSTIFICATIF, propre: true },
  'public/ecarts-constates.html': { url: '/ecarts-constates?e=lmnp', pret: 'Aucun écart dans la liste', rep: { code: null, maj: '2031-01-01T00:00:00.000Z', illisibles: 0, groupes: [], lignes: [], partis: [], comptes: { a_voir: 0, validees: 0, pas_un_ecart: 0 } }, propre: true },
  'public/grand-livre.html': { url: '/grand-livre?e=lmnp&an=2031', pret: '706100 · Loyers inventés', rep: GRAND_LIVRE, propre: true },
  'public/valider-annee.html': { url: '/valider-annee?e=lmnp&an=2031', pret: 'Raison inventée', rep: VALIDER, propre: true },
  'public/compta.html': { url: '/compta?e=lmnp&an=2031', pret: 'Voir le détail par appartement', rep: COMPTA },
  'public/lmnp-pieces-recherche.html': { url: '/pieces?q=essai', pret: 'Les pièces', rep: { domaine: 'lmnp', an: 2025, outils: [], filtres: { q: 'essai' }, compte: {}, choix: { biens: [], mois: [], types: [] }, parFournisseur: [], parMois: [], parBien: [], lignes: [], sansFiche: [] } },
  'public/compta-reglages.html': { url: '/reglages-compta?r=comptes', pret: 'Comptes', rep: { entites: [], comptes: [], problemes: [], collecte: { sites: [], boites: [], robots: [] } } },
  'public/sites.html': { url: '/sites', pret: 'Site inventé', rep: { sites: [{ id: 's1', site: 'Site inventé', statut: 'non vérifié', description: '', champsManquants: [] }], colonnes: [], modules: [] } },
  'public/notifications.html': { url: '/notifications.html', pret: 'ne reçoit pas encore', sw: true },
  'public/siri.html': { url: '/siri.html', pret: 'cle-inventee', rep: { cle: 'cle-inventee' } }
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

/** @type {any} */ let s, nav, base;
const etat = { muetSi: /** @type {((u: URL) => any) | null} */ (null), statutSi: /** @type {((u: URL) => number) | null} */ (null), postMuet: false, posts: 0, /** réponses commencées, pas finies */ vol: 0, /** retard des réponses, en ms */ lent: 0, muet: false, corpsMuet: false, statut: 200, rep: /** @type {any} */ (null), pendantes: /** @type {(() => void)[]} */ ([]), urls: /** @type {string[]} */ ([]) };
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
          if (!res.destroyed) { etat.vol++; res.once('close', () => { etat.vol--; }); } // page déjà fermée : « close » est passé, ne pas compter
          if (etat.lent) await new Promise((ok) => setTimeout(ok, etat.lent));
          if (sw) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end('// rien'); }
          const coeurDit = etat.rep === null && u.searchParams.get('op') === 'coeur';
          const corps = typeof etat.rep === 'function' ? etat.rep(u) : coeurDit ? await lireVue(u.searchParams.get('vue') || 'jour', Object.fromEntries(u.searchParams), c) : etat.rep || {};
          if (etat.rep === 'coupe') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"a":'); }
          if (!res.headersSent) res.writeHead((etat.statutSi && etat.statutSi(u)) || etat.statut, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(corps));
        };
        if (req.method === 'POST') { if (etat.postMuet) etat.pendantes.push(rendre); else await rendre(); return undefined; }
        if (etat.muet || (etat.muetSi && etat.muetSi(u))) { if (etat.corpsMuet) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write(' '); } etat.pendantes.push(rendre); return undefined; }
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
/** Page ouverte sur un écran, serveur muet ou non. @param {string} f @param {{ muet?: boolean, corpsMuet?: boolean, largeur?: number, statut?: number, avant?: any, url?: string, muetSi?: any, statutSi?: any, rep?: any, lent?: number }} [o] */
async function ouvrir(f, { muet = false, corpsMuet = false, largeur = 390, statut = 200, avant = null, url = '', muetSi = null, statutSi = null, rep = undefined, lent = 0 } = {}) {
  const x = rep === undefined ? CAS[f] : { ...CAS[f], rep };
  Object.assign(etat, { lent, muetSi, statutSi, postMuet: false, posts: 0, muet, corpsMuet, statut, pendantes: [], urls: [], rep: x.sw ? 'sw' : x.rep === undefined ? null : x.rep });
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', isMobile: largeur < 500, hasTouch: largeur < 500, userAgent: largeur < 500 ? IPHONE : WINDOWS });
  const p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {any} */ e) => erreurs.push(e.message));
  await p.clock.install();
  if (avant) await p.addInitScript(avant);
  await p.goto(base + (url || largeur >= 1000 && x.grand || x.url), { waitUntil: 'domcontentloaded' });
  if (muet || muetSi) for (let i = 0; i < 100 && !etat.pendantes.length; i++) await new Promise((ok) => setTimeout(ok, 50));
  return { p, erreurs, x, fermer: () => ctx.close() };
}
const voir = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 10000 });
const alerte = (p, x) => p.locator(x.propre ? '.attente[role=alert]' : BANDEAU);
const parler = () => { etat.muet = false; etat.muetSi = null; for (const r of etat.pendantes.splice(0)) r(); };

test('49-1 : chaque écran « gardée » de l’inventaire a son cas ici, N/N', () => {
  assert.ok(GARDES.length >= 9, GARDES.join(', '));
  assert.deepEqual(GARDES.filter((f) => !CAS[f]), [], 'écran gardé sans test d’écran : ajouter son cas dans CAS');
});

for (const f of GARDES) for (const largeur of [390, 1440]) {
  test(`49-1 : ${f} en ${largeur} px : s’ouvre, puis serveur muet = message et « Réessayer » à 20 s`, saut, async () => {
    let o = await ouvrir(f, { largeur });
    try {
      await voir(o.p, o.x.pret);
      assert.equal(await o.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'défilement de côté');
      await pause(); await o.p.clock.fastForward(30000);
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
      await pause(); await o.p.clock.fastForward(30000);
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
  for (const f of ['public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html', 'public/compta.html', 'public/index.html']) {
    const o = await ouvrir(f, { statut: 401 });
    try {
      await voir(o.p, /connecte|mot de passe|^Entrer$/i);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, f);
    } finally { await o.fermer(); }
  }
});

test('49-1 : échec du serveur (500) sur une page simple : le message de la page et « Réessayer »', saut, async () => {
  for (const f of ['public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html', 'public/compta.html']) {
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

/** Attend que toutes les réponses soient rendues, 300 ms de suite : un temps fixe avançait l'horloge de la page pendant une lecture encore en route. */
const pause = async (max = 20000) => { for (let i = 0, calme = 0; calme < 6; i++) { assert.ok(i * 50 < max, 'réponses jamais rendues'); await new Promise((ok) => setTimeout(ok, 50)); calme = etat.vol ? 0 : calme + 1; } };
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
    await pause();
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
    await pause(); await o.p.clock.fastForward(30000);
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
  for (const f of ['public/index.html', 'public/a-toi.html', 'public/sites.html', 'public/lmnp-pieces-recherche.html', 'public/compta-reglages.html', 'public/siri.html', 'public/compta.html']) {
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

test('ecrans-lent-1 : l’attente des réponses échoue clairement si une réponse ne finit pas ; page fermée avant la réponse : le compte revient à zéro', saut, async () => {
  const o = await ouvrir('public/index.html');
  try {
    await voir(o.p, o.x.pret); await pause();
    etat.lent = 3000; const n = etat.urls.length; await o.p.evaluate(() => { fetch('/api/essai-lent').catch(() => {}); }); await jusqua(() => etat.urls.length > n);
    assert.ok(etat.vol > 0); await assert.rejects(pause(1000), /réponses jamais rendues/);
    etat.lent = 0; etat.muet = true; await o.p.evaluate(() => { fetch('/api/essai-muet').catch(() => {}); }); await jusqua(() => etat.pendantes.length);
  } finally { await o.fermer(); }
  await new Promise((ok) => setTimeout(ok, 200)); parler(); await pause(5000); assert.equal(etat.vol, 0);
});

for (const lent of [0, 700]) test(`49-1 : carte ouverte plus de 20 s, réponse déjà arrivée ; vue quittée pendant une lecture muette : pas de bandeau (réponses en ${lent} ms)`, saut, async () => {
  const o = await ouvrir('public/index.html', { lent });
  try {
    await voir(o.p, o.x.pret);
    await o.p.getByText(o.x.pret).filter({ visible: true }).first().click();
    const n = etat.urls.length; await o.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await jusqua(() => etat.urls.length > n); await pause(); await o.p.clock.fastForward(40000);
    assert.equal(await o.p.locator(BANDEAU).count(), 0, `carte ouverte : ${etat.urls.join(' ')}`);
    await o.p.reload({ waitUntil: 'domcontentloaded' }); await voir(o.p, o.x.pret);
    etat.muet = true; const vue = (/** @type {string} */ v) => o.p.evaluate((/** @type {string} */ x) => { /** @type {any} */ (document.querySelector(`[data-vue="${x}"]`)).click(); }, v);
    await vue('plus'); await jusqua(() => etat.pendantes.length);
    etat.muet = false; const lue = o.p.waitForEvent('requestfinished', (/** @type {any} */ r) => /vue=(jour|huit)/.test(r.url())); await vue('jour'); await lue; await pause(); await voir(o.p, o.x.pret); // la journée gardée s'affiche avant la réponse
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
      await voir(o.p, o.x.pret); await pause();
      let n = lues();
      if (largeur < 500) { // la page est là, seules les fiches préparées en fond sont muettes ; on n'avance pas avant que l'une soit demandée
        etat.muetSi = (/** @type {URL} */ u) => u.searchParams.get('vue') === 'fiche8';
        await o.p.goto('about:blank'); etat.pendantes = []; n = lues(); // l'ancienne page est fermée : ses demandes ne comptent plus
        await o.p.goto(base + o.x.url, { waitUntil: 'domcontentloaded' }); await voir(o.p, o.x.pret); await jusqua(() => lues() > n && etat.pendantes.length);
        await pause(); await o.p.clock.fastForward(30000); assert.equal(await o.p.locator(BANDEAU).count(), 0, 'préparée en fond');
      } else etat.muet = true;
      await o.p.getByText(o.x.pret).filter({ visible: true }).first().click(); await fiche.waitFor(); await jusqua(() => lues() > n && etat.pendantes.length);
      await o.p.clock.fastForward(21000); await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
      await fiche.locator('[data-fermer]').first().click({ timeout: 5000 }); // le bandeau ne couvre pas « Retour »
      await o.p.clock.runFor(600); assert.equal(await o.p.locator(BANDEAU).count(), 0, 'fiche fermée');
      await o.p.getByText(o.x.pret).filter({ visible: true }).first().click(); await fiche.waitFor(); await pause();
      await o.p.clock.fastForward(21000); await o.p.locator(BANDEAU).waitFor({ timeout: 5000 });
      etat.muet = false; etat.muetSi = null; const m = lues();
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
      await voir(o.p, o.x.pret); await pause();
      await o.p.clock.fastForward(60000);
      assert.equal(await o.p.locator(BANDEAU).count(), 0, `${largeur} px`);
    } finally { await o.fermer(); }
  }
});

// ---- Lot 49-2 : /compta. On surveille ce qui manque à l'écran : copie datée affichée = pas de bandeau ; zone vide 20 s ou en échec = « Réessayer ».
const C = 'public/compta.html', q = (/** @type {URL} */ u, /** @type {string} */ k) => u.searchParams.get(k);
const entite = (/** @type {URL} */ u) => !!q(u, 's') && q(u, 's') !== 'liste' && !q(u, 'vue'), photo = (/** @type {URL} */ u) => q(u, 'vue') === 'photo', direct = (/** @type {URL} */ u) => !q(u, 'copie');
const LU = '2031-02-03T10:00:00.000Z', COPIES = (/** @type {URL} */ u) => { const c = new URL(u); c.searchParams.delete('copie'); return q(u, 'copie') ? { ...COMPTA(c), copie: LU } : COMPTA(u); };
const bouton = (/** @type {any} */ p) => p.locator(BANDEAU).getByRole('button', { name: 'Réessayer' });
/** @param {any} options @param {(o: any) => Promise<void>} faire */
const surCompta = async (options, faire) => { const o = await ouvrir(C, options); try { await faire(o); assert.deepEqual(o.erreurs, []); } finally { await o.fermer(); } };

test('49-2 : copie affichée, relecture en direct de plus de 30 s : aucun bandeau, les chiffres neufs arrivent seuls', saut, () => surCompta({ rep: COPIES, muetSi: (/** @type {URL} */ u) => q(u, 's') !== 'liste' && direct(u) }, async (o) => {
  await voir(o.p, o.x.pret); await o.p.clock.fastForward(60000); await pause();
  assert.equal(await o.p.locator(BANDEAU).count(), 0);
  assert.equal(new Set(etat.urls).size, etat.urls.length, 'aucune relance automatique');
}));

for (const [nom, url, muetSi, visible, pret] of /** @type {[string, string, (u: URL) => any, any, any][]} */ ([
  ['entité (ni copie ni direct)', '', entite, 'Lecture des relevés et des papiers…', 'Voir le détail par appartement'],
  ['état des lieux, reste de la page gardé', '', photo, 'Lecture du registre en cours…', 'Voir le détail par appartement'],
  ['état des lieux, onglet Tâches', '/compta?e=lmnp&an=2031&o=3', photo, 'Location inventée', 'Location inventée'],
  ['société, onglet Résultats', '/compta?e=soc&an=2031&o=1', photo, 'Lecture des relevés en cours…', 'Société inventée'],
  ['parcours du Bilan comptable', '/compta?e=lmnp&an=2031&o=4', (u) => q(u, 'vue') === 'comptable', 'Lecture du registre, de la liasse et des papiers…', 'Étape inventée']
])) test(`49-2 : muet : ${nom} : bandeau à 20 s, encore après un 2e silence, puis l’écran revient`, saut, () => surCompta({ url, muetSi }, async (o) => {
  await voir(o.p, visible); await pause();
  await o.p.clock.fastForward(18000); assert.equal(await o.p.locator(BANDEAU).count(), 0, 'rien avant 20 s');
  await o.p.clock.fastForward(3000); await bouton(o.p).waitFor({ timeout: 5000 }); await voir(o.p, visible);
  const avant = etat.pendantes.length; await bouton(o.p).click(); await jusqua(() => etat.pendantes.length > avant); await pause();
  assert.equal(await o.p.locator(BANDEAU).count(), 0, 'relancé');
  await o.p.clock.fastForward(21000); await bouton(o.p).waitFor({ timeout: 5000 });
  etat.muetSi = null; await bouton(o.p).click(); await voir(o.p, pret); await pause(); await o.p.clock.fastForward(30000);
  assert.equal(await o.p.locator(BANDEAU).count(), 0);
}));

test('49-2 : copie de l’entité muette : « Réessayer » lit en direct sans l’attendre', saut, () => surCompta({ muetSi: (/** @type {URL} */ u) => entite(u) && !direct(u) }, async (o) => {
  await o.p.clock.fastForward(21000); await bouton(o.p).click(); await voir(o.p, o.x.pret);
}));

test('49-2 : ancienne réponse (bonne ou en échec) après la nouvelle : la nouvelle reste', saut, async () => {
  for (const statut of [200, 500]) await surCompta({ muetSi: entite }, async (o) => {
    etat.rep = (/** @type {URL} */ u) => (photo(u) ? { ...COMPTA(u), biens: [] } : COMPTA(u));
    etat.muetSi = (/** @type {URL} */ u) => entite(u) && direct(u); for (const r of etat.pendantes.splice(0)) r(); // la copie répond « absente », la lecture en direct reste muette
    await jusqua(() => etat.pendantes.length); await o.p.clock.fastForward(21000); await bouton(o.p).waitFor();
    const ancienne = etat.pendantes.splice(0); etat.muetSi = null; etat.rep = o.x.rep;
    await bouton(o.p).click(); await o.p.locator('.tabs').first().waitFor(); await pause();
    const page = await o.p.locator('#app').innerText();
    etat.statutSi = () => statut; etat.rep = () => ({ erreur: 'ancienne', copie: 'x' }); for (const r of ancienne) r();
    await pause(); assert.equal(await o.p.locator('#app').innerText(), page);
    assert.equal(await o.p.locator(BANDEAU).count(), 0);
  });
});

test('49-2 : entité changée pendant une lecture muette : pas de bandeau pour l’entité quittée, il revient avec elle', saut, () => surCompta({ muetSi: (/** @type {URL} */ u) => entite(u) && q(u, 's') === 'lmnp' }, async (o) => {
  const aller = async (/** @type {string} */ e) => { await o.p.locator('[data-action=menu]').first().click(); await o.p.locator(`[data-ent=${e}]`).first().click(); };
  await o.p.clock.fastForward(21000); await bouton(o.p).waitFor();
  await aller('soc'); await o.p.locator('.top').getByText('Société inventée').first().waitFor(); await pause();
  await o.p.clock.fastForward(30000); assert.equal(await o.p.locator(BANDEAU).count(), 0);
  await aller('lmnp'); await o.p.clock.fastForward(21000); await bouton(o.p).waitFor({ timeout: 5000 });
}));

test('49-2 : échec sans copie : phrase et « Réessayer » ; le bandeau part avec l’entité, revient si une autre zone manque aussi', saut, async () => {
  await surCompta({ statutSi: (/** @type {URL} */ u) => (entite(u) && q(u, 's') === 'lmnp' ? 500 : 0) }, async (o) => {
    await voir(o.p, /Écran indisponible/); await bouton(o.p).waitFor();
    await o.p.locator('[data-action=menu]').first().click(); await o.p.locator('[data-ent=soc]').first().click(); await o.p.locator('.top').getByText('Société inventée').first().waitFor(); await pause();
    assert.equal(await o.p.locator(BANDEAU).count(), 0);
  });
  // deux zones : état des lieux en échec, parcours muet puis reçu
  await surCompta({ url: '/compta?e=lmnp&an=2031&o=4', statutSi: (/** @type {URL} */ u) => (photo(u) ? 500 : 0), muetSi: (/** @type {URL} */ u) => q(u, 'vue') === 'comptable' }, async (o) => {
    await bouton(o.p).waitFor(); await o.p.clock.fastForward(21000); await bouton(o.p).waitFor();
    parler(); await voir(o.p, 'Étape inventée'); await pause(); await bouton(o.p).waitFor();
    etat.statutSi = null; await bouton(o.p).click(); await pause(); assert.equal(await o.p.locator(BANDEAU).count(), 0);
  });
});

test('49-2 : relecture en échec ou illisible derrière une copie : la copie datée reste, sans bandeau', saut, async () => {
  for (const mode of ['500', 'coupe']) await surCompta({ rep: COPIES, muetSi: (/** @type {URL} */ u) => entite(u) && direct(u) }, async (o) => {
    await voir(o.p, o.x.pret); await jusqua(() => etat.pendantes.length);
    if (mode === '500') etat.statut = 500; else etat.rep = 'coupe';
    parler(); await voir(o.p, /Chiffres de la lecture du .* mise à jour impossible/); await voir(o.p, o.x.pret);
    assert.equal(await o.p.locator(BANDEAU).count(), 0);
  });
});

test('49-2 : session finie (401) sur une lecture, l’autre répond après : la saisie reste, pas de bandeau', saut, () => surCompta({ muetSi: photo, statutSi: (/** @type {URL} */ u) => (entite(u) ? 401 : 0) }, async (o) => {
  const mdp = o.p.locator('input[type=password]'); await mdp.waitFor(); await mdp.fill('essai'); etat.statutSi = null; parler(); await pause();
  await o.p.clock.fastForward(30000);
  assert.equal(await mdp.inputValue(), 'essai'); assert.equal(await o.p.locator(BANDEAU).count(), 0);
  await o.p.getByRole('button', { name: 'Entrer' }).click(); await voir(o.p, o.x.pret);
}));

test('49-2 : panneau « À jour au … » ouvert pendant l’attente : le bandeau ne le ferme pas', saut, () => surCompta({ muetSi: photo }, async (o) => {
  await o.p.locator('[data-action=ajour]').first().click(); await o.p.locator('.aj-pan').first().waitFor();
  await o.p.clock.fastForward(21000); await bouton(o.p).waitFor(); assert.equal(await o.p.locator('.aj-pan').count(), 1);
}));

test('49-2 : copie du 1er essai arrivée après l’échec du 2e : affichée avec sa mise en garde, jamais comme à jour', saut, async () => {
  for (const [url, vise, pret] of /** @type {[string, (u: URL) => any, any][]} */ ([['/compta?e=lmnp&an=2031&o=4', (u) => q(u, 'vue') === 'comptable', 'Étape inventée'], ['', photo, 'Voir le détail par appartement'], ['', entite, 'Voir le détail par appartement']])) {
    await surCompta({ url, rep: COPIES, muetSi: (/** @type {URL} */ u) => vise(u) && !direct(u) }, async (o) => {
      await jusqua(() => etat.pendantes.length); await pause(); await o.p.clock.fastForward(21000); await bouton(o.p).waitFor();
      const ancienne = etat.pendantes.splice(0); etat.statutSi = (/** @type {URL} */ u) => (vise(u) && direct(u) ? 500 : 0);
      await bouton(o.p).click(); await pause(); await bouton(o.p).waitFor();
      for (const r of ancienne) r();
      await voir(o.p, pret); await voir(o.p, /mise à jour impossible/);
    });
  }
});

test('49-2 : copie affichée puis session finie : après le mot de passe tout est relu, une relecture en échec est dite', saut, async () => {
  for (const [url, vise, pret] of /** @type {[string, (u: URL) => any, any][]} */ ([['/compta?e=lmnp&an=2031&o=4', (u) => q(u, 'vue') === 'comptable', 'Étape inventée'], ['', photo, 'Voir le détail par appartement'], ['', entite, 'Voir le détail par appartement']])) {
    await surCompta({ url, rep: COPIES, statutSi: (/** @type {URL} */ u) => (vise(u) && direct(u) ? 401 : 0) }, async (o) => {
      await o.p.locator('input[type=password]').waitFor(); etat.statutSi = (/** @type {URL} */ u) => (vise(u) && direct(u) ? 500 : 0);
      await o.p.getByRole('button', { name: 'Entrer' }).click(); await pause(); await voir(o.p, pret); await voir(o.p, /mise à jour impossible/);
    });
  }
});

// Lot 49-3 : une seule source pour les papiers, celle de l'état de la page (Accueil).
const etape = (/** @type {string} */ detail) => ({ id: 'papiers', titre: 'Papiers complets', etat: 'à faire', detail, source: 's' }), autre = (/** @type {string} */ detail) => ({ id: 'depot', titre: 'Dépôt', etat: 'fait', detail, source: 's' });
const PAPIERS = (/** @type {URL} */ u) => {
  const v = direct(u) ? 'direct' : 'copie', d = direct(u) ? {} : { copie: LU };
  if (q(u, 'vue') === 'comptable') return { an: 2031, etapes: [etape(`bilan ${v}`), autre(`autre ${v}`)], ...d };
  return entite(u) ? { ...COMPTA(new URL(u.origin + '/?s=' + q(u, 's'))), etape_papiers: etape(`accueil ${v}`), ...d } : COPIES(u);
};
const parcoursDirect = (/** @type {URL} */ u) => q(u, 'vue') === 'comptable' && direct(u);

test('49-3 : copie du bilan périmée, Accueil à jour : le bilan montre les papiers de l’Accueil, avant et après sa propre lecture', saut, () => surCompta({ url: '/compta?e=lmnp&an=2031&o=4', rep: PAPIERS, muetSi: parcoursDirect }, async (o) => {
  await voir(o.p, 'autre copie'); await voir(o.p, 'accueil direct');
  assert.equal(await o.p.getByText('bilan copie').count(), 0);
  parler(); await voir(o.p, 'autre direct'); await voir(o.p, 'accueil direct'); // zone seule redessinée : l'état neuf, pas celui du premier dessin
  assert.equal(await o.p.getByText(/bilan (copie|direct)|accueil copie/).count(), 0);
}));

test('49-3 : bilan lu en direct avant l’état : papiers de la copie de l’Accueil, puis les neufs seuls', saut, () => surCompta({ url: '/compta?e=lmnp&an=2031&o=4', rep: PAPIERS, muetSi: (/** @type {URL} */ u) => entite(u) && direct(u) }, async (o) => {
  await voir(o.p, 'autre direct'); await voir(o.p, 'accueil copie');
  parler(); await voir(o.p, 'accueil direct'); assert.equal(await o.p.getByText('accueil copie').count(), 0);
}));

test('49-3 : relecture de l’état en échec : papiers de la copie, avec « mise à jour impossible »', saut, () => surCompta({ url: '/compta?e=lmnp&an=2031&o=4', rep: PAPIERS, statutSi: (/** @type {URL} */ u) => (entite(u) && direct(u) ? 500 : 0) }, async (o) => {
  await voir(o.p, /Chiffres de la lecture du .* mise à jour impossible/); await voir(o.p, 'accueil copie');
}));
