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
const jourDeParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
let auj = jourDeParis(); // recalculé à chaque monde neuf : un passage de minuit pendant les essais ne fausse rien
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
// le « monde » servi par le faux serveur : changé par les tests de gestes (une base neuve par cas)
let monde = { base, c, rdv: RDV, journal: [] };

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      if (req.method === 'POST') { monde.journal.push(JSON.parse(corps || '{}')); if (monde.lent) await new Promise((ok) => setTimeout(ok, monde.lent)); } // G-1 : serveur lent
      let r = req.method === 'POST' ? await agir(JSON.parse(corps || '{}'), monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (req.method !== 'POST' && vue === 'jour') r = { ...r, rendez_vous: monde.rdv, agenda: 'ok', questions: [QUESTION], manque: [], alertes_robots: ['Robot des mails inventé : en retard'] };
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
          .filter((el) => !el.closest('.tache:not(.ouverte)') && el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > larg + 0.5).map((el) => el.textContent.trim().slice(0, 40));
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
  // ---------- gestes (relecture du lot 1) : une base neuve par cas ----------
  const nouveauMonde = (rdv = []) => {
    auj = jourDeParis();
    const bm = baseMemoire({
      qg_taches: [
        { id: 't1', statut: 'ouverte', titre: 'Tâche inventée en retard', date: ajouterJours(auj, -2), cree_le: maintenant },
        { id: 't2', statut: 'ouverte', titre: 'Rappeler le plombier inventé', date: auj, cree_le: maintenant },
        { id: 't3', statut: 'ouverte', titre: 'Payer la facture inventée', date: auj, cree_le: maintenant }
      ],
      qg_relances: [
        { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -9), prochaine: ajouterJours(auj, -1), cree_le: maintenant },
        { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Échéance inventée', prochaine: ajouterJours(auj, 1), cree_le: maintenant }
      ]
    });
    monde = { base: bm, c: coeur({ base: bm, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), rdv, journal: [] };
    return monde;
  };
  const ouvrir = async (o = {}) => {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: o.tz || 'Europe/Paris' });
    if (o.init) await cx.addInitScript(o.init.f, o.init.arg);
    const pg = await cx.newPage();
    const err = []; pg.on('pageerror', (e) => err.push(e.message));
    await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
    await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(1200);
    return { cx, pg, err };
  };
  const ligneDe = (id) => `.a4 .afaire-liste > .tache[data-id="${id}"]`;
  const glisserGauche = async (pg, id) => {
    const r = await (await pg.$(ligneDe(id) + ' .tache-in')).boundingBox();
    await pg.mouse.move(r.x + r.width - 30, r.y + r.height / 2); await pg.mouse.down();
    for (let i = 1; i <= 10; i++) await pg.mouse.move(r.x + r.width - 30 - i * 25, r.y + r.height / 2);
    await pg.mouse.up(); await pg.waitForTimeout(700);
  };
  const anneau = (pg) => pg.evaluate(() => document.querySelector('.a4 [data-anneau] .nv').textContent);
  const actions = () => monde.journal.map((j) => j.action).join(',');
  const tacheDe = (id) => monde.base.un('qg_taches', 'id', id);
  const relanceDe = (id) => monde.base.un('qg_relances', 'id', id);
  {
    // G1 : « Annuler » touché dans la 1re seconde : la ligne reste dans « À faire », rien n'est compté deux fois
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await pg.click(ligneDe('t2') + ' .case');
    await pg.waitForSelector('#t-annuler');
    const encoreLa = await pg.evaluate((s) => !!document.querySelector(s), ligneDe('t2'));
    await pg.click('#t-annuler'); await pg.waitForTimeout(1800);
    const ou = await pg.evaluate(() => document.querySelector('.a4 .tache[data-id="t2"]')?.parentElement?.classList.contains('afaire-liste'));
    verifier(encoreLa && ou && (await anneau(pg)) === '0' && (await tacheDe('t2')).statut === 'ouverte' && actions() === 'faite,annuler',
      `Annuler dans la 1re seconde : ligne dans « À faire », anneau ${await anneau(pg)}, serveur ${(await tacheDe('t2')).statut}, envois ${actions()}`);
    verifier(!err.length, `Annuler rapide : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M1 : double appui = un seul envoi ; M2 : la case d'une ligne passée dans « Faites » remet à faire
    nouveauMonde(); const { cx, pg } = await ouvrir();
    // 2 appuis à 150 ms (pendant le rebond : Playwright attendrait la fin de l'animation, donc clics envoyés dans la page)
    await pg.evaluate((s) => { const c = document.querySelector(s); c.click(); setTimeout(() => c.click(), 150); }, ligneDe('t2') + ' .case');
    await pg.waitForTimeout(2000);
    verifier(actions() === 'faite' && (await anneau(pg)) === '1', `double appui : un seul envoi (${actions()}), anneau ${await anneau(pg)}`);
    const lab = await pg.evaluate(() => document.querySelector('.a4 .faites-liste > .tache[data-id="t2"] .case')?.getAttribute('aria-label'));
    monde.journal.length = 0;
    await pg.click('.a4 .faites-liste > .tache[data-id="t2"] .case'); await pg.waitForTimeout(900);
    verifier(/^Faite : .*Remettre à faire$/.test(lab || '') && actions() === 'annuler' && (await tacheDe('t2')).statut === 'ouverte', `case dans « Faites » : « ${lab} », envoi ${actions()}`);
    await cx.close();
  }
  {
    // G2, M4 : « Plus tard » envoie une date absolue ; « Annuler » remet la vraie date d'avant (tâche en retard, relance) ;
    // une échéance n'a pas de « Plus tard » par balayage (sa date butoir ne bouge pas)
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    const demain = ajouterJours(auj, 1);
    await glisserGauche(pg, 't1');
    const bandeau = await pg.evaluate(() => document.querySelector('#toast.vu')?.innerText || '');
    await pg.waitForFunction((s) => document.querySelector(s)?.inert === true, ligneDe('t1'), { timeout: 2000 }).catch(() => {}); // après l'animation
    const inert = await pg.evaluate((s) => document.querySelector(s)?.inert, ligneDe('t1'));
    const envoi1 = monde.journal[0];
    await pg.click('#t-annuler'); await pg.waitForTimeout(800);
    verifier(/Reporté à demain/.test(bandeau) && envoi1 && envoi1.date === demain && (await tacheDe('t1')).date === ajouterJours(auj, -2) && inert === true,
      `Plus tard puis Annuler (tâche en retard) : envoyé ${envoi1 && envoi1.date}, remis au ${(await tacheDe('t1')).date}, ligne inerte ${inert}`);
    verifier(await pg.evaluate((s) => !document.querySelector(s).inert, ligneDe('t1')), 'Annuler : la ligne revient joignable (inert retiré)');
    monde.journal.length = 0;
    await glisserGauche(pg, 'r1');
    await pg.click('#t-annuler'); await pg.waitForTimeout(800);
    verifier(monde.journal[0]?.date === demain && (await relanceDe('r1')).prochaine === ajouterJours(auj, -1), `Plus tard puis Annuler (relance) : remise au ${(await relanceDe('r1')).prochaine}`);
    monde.journal.length = 0;
    await glisserGauche(pg, 'e1');
    const t2 = await pg.evaluate(() => document.querySelector('#toast.vu')?.innerText || '');
    verifier(!monde.journal.length && !/Reporté/.test(t2) && (await relanceDe('e1')).prochaine === demain, `échéance : pas de « Plus tard » par balayage (envois : ${actions() || 'aucun'}, butoir ${(await relanceDe('e1')).prochaine})`);
    verifier(!err.length, `Plus tard : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M7 : la case d'une échéance passe par « Échéance réglée · Annuler » 4 s ; rien n'est envoyé avant la fin du bandeau
    nouveauMonde(); const { cx, pg } = await ouvrir();
    const lab = await pg.evaluate((s) => document.querySelector(s + ' .case').getAttribute('aria-label'), ligneDe('e1'));
    await pg.click(ligneDe('e1') + ' .case'); await pg.waitForTimeout(400);
    const bandeau = await pg.evaluate(() => document.querySelector('#toast.vu')?.innerText || '');
    await pg.click('#t-annuler'); await pg.waitForTimeout(4800);
    verifier(/^Régler l’échéance/.test(lab) && /Échéance réglée[\s\S]*Annuler/.test(bandeau) && !monde.journal.length && (await relanceDe('e1')).statut === 'ouverte'
      && await pg.evaluate((s) => !!document.querySelector(s + ':not(.partie)'), ligneDe('e1')), `case d’une échéance + Annuler : rien envoyé (${actions() || 'aucun'}), échéance ${(await relanceDe('e1')).statut}`);
    await pg.click(ligneDe('e1') + ' .case'); await pg.waitForTimeout(4900);
    verifier(actions() === 'relance_reponse' && (await relanceDe('e1')).statut !== 'ouverte', `case d’une échéance sans Annuler : réglée après le bandeau (${actions()}, ${(await relanceDe('e1')).statut})`);
    await cx.close();
  }
  {
    // G3 : une file laissée par une séance hors ligne part au démarrage, avant la première lecture
    nouveauMonde();
    const { cx, pg } = await ouvrir({ init: { f: () => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('qg_file', JSON.stringify([{ action: 'faite', id: 't3' }])); } } } });
    verifier((await tacheDe('t3')).statut === 'faite' && (await pg.evaluate(() => localStorage.getItem('qg_file'))) === '[]' && !(await pg.$(ligneDe('t3'))),
      `file hors ligne vidée au démarrage : t3 ${(await tacheDe('t3')).statut}, file ${await pg.evaluate(() => localStorage.getItem('qg_file'))}`);
    // M5 : retour sur l'appli sans réseau : l'accueil affiché reste ; ouverture sans réseau : la dernière journée lue
    await pg.route('**/api/home?op=coeur&vue=jour', (r) => r.abort());
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(800);
    verifier(!!(await pg.$('#contenu .a4 .journee')), 'retour sur l’appli, lecture ratée : l’accueil affiché reste');
    await pg.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    await pg.reload(); await pg.waitForTimeout(1500);
    verifier(!!(await pg.$('#contenu .a4 .journee')) && await pg.evaluate(() => document.documentElement.classList.contains('hors-ligne')), 'ouverture hors ligne : dernière journée lue + bande « Hors ligne »');
    await cx.close();
  }
  // hors ligne simulé : navigator.onLine faux tant que « horsligne » est posé, lectures du cœur coupées
  const couper = async (pg) => {
    await pg.evaluate(() => localStorage.setItem('horsligne', '1'));
    await pg.route('**/api/home?op=coeur*', (r) => r.abort());
    await pg.reload(); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(800);
  };
  const rebrancher = async (pg) => {
    await pg.unroute('**/api/home?op=coeur*');
    await pg.evaluate(() => { localStorage.removeItem('horsligne'); Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => true }); window.dispatchEvent(new Event('online')); });
    await pg.waitForTimeout(2000);
  };
  const horsLigne = { f: () => { if (localStorage.getItem('horsligne') === '1') Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false }); } };
  {
    // M-1 : vue gardée de la veille (ouverture hors ligne le lendemain) : « Plus tard » envoie le vrai demain
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ init: horsLigne });
    await pg.evaluate(() => {
      const x = JSON.parse(localStorage.getItem('qg_dernier_jour'));
      const moins = (j) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
      x.d.aujourdhui = moins(x.d.aujourdhui); x.d.lignes = x.d.lignes.map((l) => ({ ...l, date: l.date ? moins(l.date) : l.date }));
      localStorage.setItem('qg_dernier_jour', JSON.stringify(x));
    });
    await couper(pg);
    await pg.$eval(ligneDe('t2'), (e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300); // sous la bande « Hors ligne », la ligne peut être plus bas
    await glisserGauche(pg, 't2');
    const bandeau = await pg.evaluate(() => document.querySelector('#toast.vu')?.innerText || '');
    const file = JSON.parse(await pg.evaluate(() => localStorage.getItem('qg_file')) || '[]');
    verifier(/Reporté à demain/.test(bandeau) && file.length === 1 && file[0].date === ajouterJours(auj, 1),
      `M-1 vue de la veille : « Plus tard » met ${file[0] && file[0].date} (vrai demain ${ajouterJours(auj, 1)})`);
    verifier(!err.length, `M-1 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M-2 : retour du réseau sans aucun geste : la vue gardée est relue ; elle disait « Lu le … à … »
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ init: horsLigne });
    await couper(pg);
    const bande = await pg.evaluate(() => document.querySelector('.a4 .horsligne')?.innerText || '');
    await monde.base.modifier('qg_taches', 't3', { statut: 'faite', fait_le: maintenant }); // faite ailleurs entre-temps
    await rebrancher(pg);
    const t3 = !!(await pg.$(ligneDe('t3'))), coupe = await pg.evaluate(() => document.documentElement.classList.contains('hors-ligne'));
    verifier(/Lu le .+ à \d+ h \d{2}/.test(bande) && !t3 && !coupe && !monde.journal.length,
      `M-2 retour réseau sans geste : bande « ${bande.replace(/\s+/g, ' ')} », t3 encore affichée ${t3}, envois ${actions() || 'aucun'}`);
    verifier(!err.length, `M-2 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M-4 : échéance réglée puis appli en arrière-plan pendant les 4 s : un seul envoi tout de suite, file vide
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    const cacher = (h) => pg.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await pg.click(ligneDe('e1') + ' .case'); await pg.waitForTimeout(500);
    await cacher(true); await pg.waitForTimeout(800);
    const tot = actions();
    await cacher(false); await pg.waitForTimeout(5000); // au-delà des 4 s du bandeau : le minuteur d'origine ne repart pas
    const file = await pg.evaluate(() => localStorage.getItem('qg_file'));
    verifier(tot === 'relance_reponse' && actions() === 'relance_reponse' && (file === null || file === '[]') && (await relanceDe('e1')).statut !== 'ouverte' && !(await pg.$(ligneDe('e1') + ':not(.partie)')),
      `M-4 arrière-plan pendant les 4 s : envoyé aussitôt (${tot || 'rien'}), en tout ${actions()}, file ${file}, échéance ${(await relanceDe('e1')).statut}`);
    verifier(!err.length, `M-4 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // G-1 : un « ajouter » en file, serveur lent (> 5 s), retour sur l'appli et « online » pendant l'envoi : une seule création
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await pg.evaluate(() => localStorage.setItem('qg_file', JSON.stringify([{ action: 'ajouter', texte: 'Acheter du pain inventé' }])));
    monde.lent = 6500;
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(300);
    await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    await pg.waitForTimeout(7500); monde.lent = 0;
    await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); }); await pg.waitForTimeout(1500);
    const n = monde.journal.filter((j) => j.action === 'ajouter').length, file = await pg.evaluate(() => localStorage.getItem('qg_file'));
    verifier(n === 1 && file === '[]', `G-1 serveur lent : « ajouter » envoyé ${n} fois (attendu 1), file ${file}`);
    verifier(!err.length, `G-1 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M-a, M-b : « online » annoncé mais la lecture échoue encore : la vue gardée reste, avec sa bande « Lu le … · mise à jour… »
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ init: horsLigne });
    await couper(pg);
    await pg.evaluate(() => { localStorage.removeItem('horsligne'); Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => true }); window.dispatchEvent(new Event('online')); });
    await pg.waitForTimeout(1500);
    const v = await pg.evaluate(() => { const h = document.querySelector('.a4.vue-gardee .horsligne'); return { journee: !!document.querySelector('.a4.vue-gardee .journee'), erreur: !!document.querySelector('.a4 .etat'), bande: h && getComputedStyle(h).display !== 'none' ? h.innerText : '' }; });
    verifier(v.journee && !v.erreur && /Lu le .+ · mise à jour/.test(v.bande), `M-a/M-b online puis échec : vue gardée ${v.journee}, écran d’erreur ${v.erreur}, bande « ${v.bande.replace(/\s+/g, ' ')} »`);
    verifier(!err.length, `M-a : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // M-c : après un 401, retour sur l'appli et « online » ne redessinent pas la connexion : le mot de passe tapé reste
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await pg.evaluate(() => localStorage.setItem('qg_file', JSON.stringify([{ action: 'faite', id: 't2' }])));
    await pg.route('**/api/home?op=coeur*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForSelector('main.connexion #mdp', { timeout: 5000 });
    await pg.fill('#mdp', 'essai-local');
    await pg.evaluate(() => { localStorage.setItem('qg_file', JSON.stringify([{ action: 'faite', id: 't3' }])); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    await pg.waitForTimeout(1000);
    const val = await pg.evaluate(() => document.querySelector('#mdp')?.value);
    verifier(val === 'essai-local' && !(await pg.evaluate(() => localStorage.getItem('qg_dernier_jour'))), `M-c 401 puis retour : mot de passe tapé ${val === 'essai-local' ? 'conservé' : 'effacé'}, vue gardée effacée`);
    verifier(!err.length, `M-c : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // F5 : une erreur 500 ne dit pas « Pas de réseau »
    nouveauMonde();
    const cx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await cx.newPage();
    await pg.route('**/api/home?op=coeur&vue=jour', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boum"}' }));
    await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
    await pg.goto(URL_); await pg.waitForSelector('.a4 .etat', { timeout: 15000 });
    const t = await pg.evaluate(() => document.querySelector('.a4 .etat').innerText);
    verifier(!/Pas de réseau/.test(t) && /500/.test(t), `erreur 500 : « ${t.replace(/\s+/g, ' ').slice(0, 90)} »`);
    await cx.close();
  }
  {
    // Liste façon Things (08/12) : 26 longues tâches dont 15 en retard ; « En retard (15) » replié, 8 tâches puis « Voir les N autres » ;
    // toucher une ligne la déplie en carte : l'adresse web du texte et « Ouvrir le mail » sont deux liens ; un 2e toucher la referme
    nouveauMonde(); const bm = monde.base;
    for (let i = 1; i <= 26; i++) await bm.inserer('qg_taches', { id: 'L' + i, statut: 'ouverte', titre: `Tâche inventée numéro ${i} avec un titre long qui ne tient pas sur une seule ligne du téléphone`, date: i <= 15 ? ajouterJours(auj, -3) : auj, cree_le: maintenant,
      ...(i === 20 ? { detail: 'Voir https://exemple.test/devis pour le détail', mail_lien: 'https://outlook.office365.com/owa/?ItemID=AAAAinvente&exvsurl=1' } : { detail: 'Note inventée très longue '.repeat(8) }) });
    const { cx, pg, err } = await ouvrir();
    const m = await pg.evaluate(() => ({ retard: document.querySelector('.a4 .sec-retard')?.innerText.replace(/\s+/g, ' ') || '', ferme: document.querySelector('.a4 .retard-liste')?.hidden,
      voirPlus: document.querySelector('.a4 .voir-plus')?.innerText || '', visibles: [...document.querySelectorAll('.a4 .jour-liste > .tache')].filter((li) => li.offsetHeight > 0).length,
      hLigne: document.querySelector('.a4 .jour-liste > .tache')?.offsetHeight || 0 }));
    verifier(/En retard\s*\(?1[5-7]/.test(m.retard) && m.ferme === true && /^Voir les \d+ autres$/.test(m.voirPlus) && m.visibles === 8 && m.hLigne >= 44 && m.hLigne <= 64,
      `liste : « ${m.retard} » repliée ${m.ferme}, « ${m.voirPlus} », ${m.visibles} lignes visibles, ligne de ${m.hLigne} px`);
    await pg.click('.a4 .voir-plus'); await pg.waitForTimeout(300);
    const l20 = '.a4 .tache[data-id="L20"]';
    await pg.click(l20 + ' .corps'); await pg.waitForTimeout(500);
    const pli = await pg.evaluate((s) => { const li = document.querySelector(s); const a = li?.querySelector('.pli a[href^="https://exemple.test"]');
      return { ouverte: li?.classList.contains('ouverte'), web: a ? a.target + ' ' + a.rel : '', mail: !!li?.querySelector('.pli [data-p="mail"]'), nb: document.querySelectorAll('.a4 .tache.ouverte').length }; }, l20);
    verifier(pli.ouverte && pli.web === '_blank noopener' && pli.mail && pli.nb === 1, `carte dépliée : adresse web (${pli.web}), « Ouvrir le mail » ${pli.mail}, ${pli.nb} pli ouvert`);
    await pg.screenshot({ path: path.join(DOSSIER, 'carte-depliee.png') });
    await pg.click(l20 + ' .corps'); await pg.waitForTimeout(400);
    verifier(!(await pg.evaluate((s) => document.querySelector(s)?.classList.contains('ouverte'), l20)), 'carte : un 2e toucher la referme');
    verifier(!err.length, `carte : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // AGE5 : téléphone à l'heure de Thaïlande : « Dans N min » compté à l'heure de Paris
    const dans30 = new Date(Date.now() + 30 * 60000);
    const jourP = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(dans30);
    if (jourP === auj) {
      nouveauMonde([{ id: 'v9', titre: 'Rendez-vous inventé', debut: `${auj}T${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dans30)}`, journee: false }]);
      const { cx, pg } = await ouvrir({ tz: 'Asia/Bangkok' });
      const t = await pg.evaluate(() => document.querySelector('.a4 .rdv small')?.textContent || '');
      verifier(/^Dans (29|30) min$/.test(t), `Bangkok : rendez-vous « ${t} » (attendu Dans 30 min, heure de Paris)`);
      await cx.close();
    } else console.log('-- Bangkok : sauté (minuit à Paris dans moins de 30 min)');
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
