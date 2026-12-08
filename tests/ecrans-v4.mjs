// Accueil v4 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-v4.mjs [dossier des captures]
// iPhone 390 × 844, texte à 100 % et à 200 %, clair et sombre : l'anneau, les 3 compteurs et les premières tâches se voient
// sans défiler ; aucun titre coupé ; rien ne déborde à droite ; aucune erreur JavaScript. Captures à comparer à la maquette v4.
// Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en mémoire ; données inventées, aucun réseau.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir } from '../api/_coeur/api.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-v4');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';

// ---------- une journée inventée ----------
const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const maintenant = new Date().toISOString();
const base = baseMemoire({
  qg_taches: [
    { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé au notaire', date: ajouterJours(auj, -2), detail: 'Studio', cree_le: maintenant },
    { id: 't2', statut: 'ouverte', titre: 'Rappeler le plombier', date: auj, detail: 'Salle de bain', cree_le: maintenant },
    { id: 't3', statut: 'ouverte', titre: 'Payer l’assurance habitation avant la date limite du contrat', date: auj, detail: 'Assurances', cree_le: maintenant },
    { id: 'f1', statut: 'faite', titre: 'Appeler la banque', date: auj, fait_le: maintenant, cree_le: maintenant },
    { id: 'f2', statut: 'faite', titre: 'Répondre au syndic inventé', date: auj, fait_le: maintenant, cree_le: maintenant }
  ],
  qg_relances: [1, 2, 3, 4].map((i) => ({ id: 'r' + i, statut: 'ouverte', genre: 'attente', objet: 'Devis inventé ' + i, contact: 'Société Exemple', envoye_le: auj, prochaine: ajouterJours(auj, 5) }))
});
const c = coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null });
await base.etatEcrire('brouillon:m1', { tache: 't2', titre: 'Re: plombier', cree: maintenant });
await base.etatEcrire('brouillon:m2', { tache: 't3', titre: 'Re: assurance', cree: maintenant });
// le rendez-vous (Outlook) et la question du jour sont posés dans la réponse : ni Outlook ni guichet ici
const dansDeuxHeures = new Date(Date.now() + 130 * 60000);
const hParis = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dansDeuxHeures);
const RDV = dansDeuxHeures.getUTCDate() === new Date().getUTCDate() ? [{ id: 'v1', titre: 'Dentiste, cabinet inventé', debut: `${auj}T${hParis}`, journee: false }] : [];
const QUESTION = { id: 'q1', titre: 'Le notaire a-t-il répondu pour la date de signature ?', qui: 'Cabinet inventé, notaire', choix: ['Oui', 'Non'] };

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      let r = req.method === 'POST' ? await agir(JSON.parse(corps || '{}'), c) : await lireVue(vue, Object.fromEntries(u.searchParams), c);
      if (req.method !== 'POST' && vue === 'jour') r = { ...r, rendez_vous: RDV, agenda: 'ok', questions: [QUESTION], manque: [], alertes_robots: ['Robot des mails inventé : en retard'] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    const data = await readFile(new URL('../public' + f, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/`;

const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };

const b = await pw.chromium.launch();
try {
  for (const taille of [100, 200]) {
    for (const theme of ['light', 'dark']) {
      const nom = `accueil-${taille}-${theme === 'light' ? 'clair' : 'sombre'}`;
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme, hasTouch: false, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
      await ctx.addInitScript((t) => { localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})); }, taille);
      const p = await ctx.newPage();
      const erreurs = [];
      p.on('pageerror', (e) => erreurs.push(e.message));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|service worker|sw\.js/i.test(m.text())) erreurs.push(m.text()); });
      await p.goto(URL_, { waitUntil: 'networkidle' });
      await p.waitForSelector('#contenu .a4 .journee', { timeout: 15000 });
      await p.waitForTimeout(1600); // arrivée des blocs, compte des chiffres, anneau
      const m = await p.evaluate(() => {
        const vue = innerHeight, larg = innerWidth;
        const boite = (el) => { const r = el.getBoundingClientRect(); return { haut: r.top, bas: r.bottom, droite: r.right, gauche: r.left }; };
        const vu = (sel) => [...document.querySelectorAll(sel)].map((el) => { const r = boite(el); return r.bas <= vue + 0.5 && r.haut >= 0 && r.droite <= larg + 0.5; });
        const coupes = [...document.querySelectorAll('.a4 :is(.t, .nom, .titre span, .cpt span, .rdv b, .rdv small, .q-texte, .encourage, .date, .section h2)')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > larg + 0.5).map((el) => el.textContent.trim().slice(0, 40));
        return {
          grand: document.documentElement.classList.contains('grand'), base: parseFloat(getComputedStyle(document.documentElement).fontSize),
          anneau: vu('.a4 .anneau'), compteurs: vu('.a4 .cpt'), taches: vu('.a4 .afaire-liste > .tache'), coupes,
          debord: document.scrollingElement.scrollWidth - larg, chiffres: [...document.querySelectorAll('.a4 .volet .nv')].map((x) => x.textContent),
          plus: vu('.a4 .plus')[0], texte: document.querySelector('.a4').innerText
        };
      });
      verifier(taille === 100 ? !m.grand : m.grand, `${nom} : mode ${taille === 100 ? 'normal' : 'grand'} (base ${m.base} px)`);
      verifier(m.anneau.every(Boolean), `${nom} : anneau visible sans défiler`);
      verifier(m.compteurs.length === 3 && m.compteurs.every(Boolean), `${nom} : 3 compteurs visibles sans défiler`);
      verifier(m.taches.length === 3 && m.taches[0], `${nom} : la première tâche visible sans défiler (${m.taches.filter(Boolean).length} sur ${m.taches.length})`);
      verifier(!m.coupes.length, `${nom} : aucun titre coupé${m.coupes.length ? ' — ' + m.coupes.join(' | ') : ''}`);
      verifier(m.debord <= 0, `${nom} : rien ne déborde à droite (${m.debord} px)`);
      verifier(m.chiffres.join(' ') === '2 1 4 2', `${nom} : chiffres 2/5, 1 en retard, 4 attentes, 2 réponses prêtes (vu ${m.chiffres.join(' ')})`);
      verifier(/Encore 3 à faire\./.test(m.texte) && !/jours de suite/.test(m.texte), `${nom} : phrase du jour, pas de série (lot 7)`);
      verifier(m.plus, `${nom} : bouton + visible`);
      await p.screenshot({ path: path.join(DOSSIER, nom + '.png') });
      await p.screenshot({ path: path.join(DOSSIER, nom + '-page.png'), fullPage: true });
      if (taille === 100 && theme === 'light') {
        // cocher la 2e tâche : volets, anneau 3/5, bandeau « Fait · Annuler », + caché
        await p.click('.a4 .afaire-liste > .tache:nth-child(2) .case');
        await p.waitForTimeout(450);
        await p.screenshot({ path: path.join(DOSSIER, 'coche-en-cours.png') });
        await p.waitForTimeout(1200);
        const apres = await p.evaluate(() => ({ chiffres: [...document.querySelectorAll('.a4 .volet .nv')].map((x) => x.textContent), faites: document.querySelectorAll('.a4 .faites-liste > .tache').length, bandeau: document.querySelector('#toast.vu')?.innerText || '', plus: getComputedStyle(document.querySelector('.a4 .plus')).opacity }));
        verifier(apres.chiffres[0] === '3' && apres.faites === 3, `coche : 3/5 et la ligne dans « Faites » (vu ${apres.chiffres[0]}, ${apres.faites})`);
        verifier(/Encore 2 aujourd’hui[\s\S]*Annuler/.test(apres.bandeau), `coche : bandeau « ${apres.bandeau.replace(/\s+/g, ' ')} »`);
        verifier(Number(apres.plus) < 0.5, 'coche : le + se cache pendant le bandeau');
        await p.screenshot({ path: path.join(DOSSIER, 'apres-coche.png') });
        await p.click('#t-annuler');
        await p.waitForTimeout(900);
        const annule = await p.evaluate(() => [...document.querySelectorAll('.a4 .volet .nv')].map((x) => x.textContent)[0]);
        verifier(annule === '2', `Annuler : retour à 2/5 (vu ${annule})`);
        // balayage à gauche (souris) : Plus tard
        const ligne = await p.$('.a4 .afaire-liste > .tache:nth-child(1) .tache-in');
        const r = await ligne.boundingBox();
        await p.mouse.move(r.x + r.width - 30, r.y + r.height / 2); await p.mouse.down();
        for (let i = 1; i <= 8; i++) await p.mouse.move(r.x + r.width - 30 - i * 25, r.y + r.height / 2);
        await p.screenshot({ path: path.join(DOSSIER, 'balayage-plus-tard.png') });
        await p.mouse.up(); await p.waitForTimeout(700);
        const tard = await p.evaluate(() => ({ bandeau: document.querySelector('#toast.vu')?.innerText || '', reste: document.querySelectorAll('.a4 .afaire-liste > .tache:not(.partie)').length }));
        verifier(/Reporté à demain/.test(tard.bandeau) && tard.reste === 2, `balayage gauche : « Reporté à demain », ${tard.reste} à faire`);
        await p.screenshot({ path: path.join(DOSSIER, 'plus-tard-bandeau.png') });
        await p.click('#t-annuler'); await p.waitForTimeout(600);
        // menu « … »
        await p.click('.a4 .ouvrir-menu'); await p.waitForTimeout(400);
        await p.screenshot({ path: path.join(DOSSIER, 'menu.png') });
      }
      verifier(!erreurs.length, `${nom} : aucune erreur JavaScript${erreurs.length ? ' — ' + erreurs.join(' | ') : ''}`);
      await ctx.close();
    }
  }
  // chargement : le squelette, jamais un faux 0
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.route('**/api/home?op=coeur&vue=jour', (r) => setTimeout(() => r.abort().catch(() => {}), 3000)); // la lecture tarde, puis échoue
  await p.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await p.goto(URL_, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.a4.charge', { timeout: 15000 });
  const sq = await p.evaluate(() => document.querySelector('.a4').innerText.trim());
  verifier(!/\d/.test(sq), 'chargement : squelette sans chiffre');
  await p.screenshot({ path: path.join(DOSSIER, 'squelette.png'), animations: 'disabled', timeout: 10000 }).catch(() => {});
  await p.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await Promise.race([ctx.close(), new Promise((ok) => setTimeout(ok, 5000))]);
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
