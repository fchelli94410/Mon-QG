// Lot 2 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot2.mjs [dossier des captures]
// Tout voir (É2), carte dépliée façon Things puis fiche par « Modifier » (É3), feuille Ajouter (É6) : cas D, E, F de
// TESTS-LOT2 (sous-ensemble, voir le rapport du lot). Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en
// mémoire ; données inventées, aucun réseau. Harnais repris de tests/ecrans-v4.mjs.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot2');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [{ id: 'i1', titre: 'Idée inventée' }];
lecteurs.projets = async () => [{ id: 'd1', titre: 'Dossier inventé' }];
lecteurs.ia = async () => null; // pas de modèle : la lecture immédiate suffit
lecteurs.cascade = async () => ({}); // faux _cascade.modifierItem

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const maintenant = new Date().toISOString();
let monde;
const nouveauMonde = (taches) => {
  const base = baseMemoire({
    qg_taches: taches || [
      { id: 't1', statut: 'ouverte', titre: 'Tâche inventée en retard', date: ajouterJours(auj, -2), cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Rappeler le plombier inventé', date: auj, detail: 'Voir https://exemple.test/devis', cree_le: maintenant, source: 'oral' },
      { id: 't3', statut: 'ouverte', titre: 'Payer la facture inventée', date: auj, cree_le: maintenant },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: ajouterJours(auj, 1), cree_le: maintenant }
    ],
    qg_relances: []
  });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [], lent: {}, panne: {} };
  return monde;
};
nouveauMonde();

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      const cle = a ? a.action : vue;
      if (a) monde.journal.push(a);
      if (monde.lent[cle]) await new Promise((ok) => setTimeout(ok, monde.lent[cle]));
      if (monde.panne[cle]) { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end('{"message":"panne inventée"}'); }
      let r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [], manque: [], alertes_robots: [] };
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
const actions = (nom) => monde.journal.filter((j) => !nom || j.action === nom);

const b = await pw.chromium.launch();
const ouvrir = async (o = {}) => {
  const cx = await b.newContext({ viewport: o.vue || { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: o.tz || 'Europe/Paris', colorScheme: o.theme || 'light' });
  if (o.taille) await cx.addInitScript((t) => localStorage.setItem('qg_reglages', JSON.stringify({ taille: t })), o.taille);
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(900);
  return { cx, pg, err };
};
const versTout = async (pg) => { await pg.click('.a4 .carte.acces [data-vue="faire"]'); await pg.waitForSelector('#contenu .tout4:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(600); };
const texte = (pg, sel) => pg.evaluate((x) => document.querySelector(x)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);

try {
  {
    // T-E1 squelette sans chiffre ; T-E2 sections ; T-E3 même ordre que l'accueil ; T-E4 Siri ; T-E5 Idées = lien
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    const idsAccueil = await pg.evaluate(() => [...document.querySelectorAll('.a4 .afaire-liste > .tache')].map((li) => li.dataset.id));
    monde.lent.tout = 1200;
    await pg.click('.a4 .carte.acces [data-vue="faire"]'); await pg.waitForTimeout(300);
    const sq = await pg.evaluate(() => (document.querySelector('#contenu .tout4.charge') ? document.querySelector('#contenu .tout4.charge').textContent : 'absent'));
    verifier(sq !== 'absent' && !/\d/.test(sq), `T-E1 Tout voir en lecture : squelette sans chiffre (« ${sq.replace(/\s+/g, ' ').slice(0, 40)} »)`);
    await pg.waitForSelector('#contenu .tout4:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(500); monde.lent = {};
    const m = await pg.evaluate(() => ({
      titre: document.querySelector('.tout4 .titre')?.innerText.replace(/\s+/g, ' ') || '',
      sections: [...document.querySelectorAll('.tout4 .section h2, .tout4 .section .nom')].map((h) => h.innerText.trim()).filter(Boolean),
      ids: [...document.querySelectorAll('.tout4 .afaire-liste > .tache')].map((li) => li.dataset.id),
      siri: [...document.querySelectorAll('.tout4 a[href="/siri.html"]')].length,
      idees: !!document.querySelector('.tout4 [data-vue="idees"]'), ideeListee: /Idée inventée/.test(document.body.innerText)
    }));
    verifier(/Tout voir/.test(m.titre) && /3/.test(m.titre), `T-E2 titre et compteur : « ${m.titre} » (attendu 3 = retard + aujourd’hui)`);
    const ordre = ['En retard', 'Aujourd’hui', 'Demain', 'Cette semaine'].map((x) => m.sections.findIndex((y) => y.startsWith(x)));
    verifier(ordre[0] >= 0 && ordre[1] > ordre[0] && ordre[2] > ordre[1], `T-E2 sections dans l’ordre : ${m.sections.join(' | ')}`);
    verifier(JSON.stringify(m.ids) === JSON.stringify(idsAccueil), `T-E3 même ordre que l’accueil : ${m.ids.join(',')} / ${idsAccueil.join(',')}`);
    verifier(m.siri === 1, `T-E4 lien « Parler avec Siri » vers /siri.html (${m.siri})`);
    verifier(m.idees && !m.ideeListee, 'T-E5 « Idées » est un lien, aucune idée listée');
    await pg.screenshot({ path: path.join(DOSSIER, 'tout-voir.png') });
    // carte dépliée dans Tout voir, puis « Modifier » ouvre la fiche (É3)
    await pg.click('.tout4 .tache[data-id="t2"] .corps'); await pg.waitForTimeout(400);
    const pli = await pg.evaluate(() => ({ web: !!document.querySelector('.tout4 .tache.ouverte .pli a[href^="https://exemple.test"]'), fiche: !!document.querySelector('.tout4 .tache.ouverte [data-p="fiche"]') }));
    verifier(pli.web && pli.fiche, `carte dans Tout voir : lien web ${pli.web}, « Modifier » ${pli.fiche}`);
    await pg.click('.tout4 .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.fiche4 #fiche-titre', { timeout: 5000 }); await pg.waitForTimeout(800);
    const f = await pg.evaluate(() => ({ titre: document.querySelector('.fiche4 #fiche-titre')?.innerText || '', fait: !!document.querySelector('.fiche4 [data-fait]'), corail: document.querySelectorAll('.fiche4 .puce.corail').length, focus: document.activeElement?.id, inert: !!document.querySelector('#contenu')?.closest('[inert]') }));
    verifier(/plombier/.test(f.titre) && f.fait && f.corail === 0 && f.focus === 'fiche-titre', `F-E1 fiche : « ${f.titre} », Fait ${f.fait}, puce corail ${f.corail} (tâche à jour), focus ${f.focus}`);
    verifier(f.inert, 'F-E17 page entière : la liste derrière est inerte');
    await pg.screenshot({ path: path.join(DOSSIER, 'fiche.png') });
    // F-E6 Fait appuyé 2 fois en 80 ms : un seul envoi
    monde.journal.length = 0;
    await pg.evaluate(() => { const x = document.querySelector('.fiche4 [data-fait]'); x.click(); setTimeout(() => x.click(), 80); });
    await pg.waitForTimeout(1200);
    verifier(actions('faite').length === 1, `F-E6 Fait deux fois : ${actions('faite').length} envoi`);
    verifier(!err.length, `Tout voir et fiche : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // F-E2 puce corail pour une tâche en retard ; F-E7 Plus tard → Demain envoie une date absolue (M4) ; Échap ferme (F-E13 en page)
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versTout(pg);
    await pg.evaluate(() => document.querySelector('.tout4 .retard-liste')?.removeAttribute('hidden'));
    await pg.click('.tout4 .tache[data-id="t1"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.tout4 .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.fiche4 [data-fait]'); await pg.waitForTimeout(800);
    verifier((await pg.evaluate(() => document.querySelectorAll('.fiche4 .puce.corail').length)) === 1, 'F-E2 tâche en retard : une seule puce corail');
    monde.journal.length = 0;
    await pg.click('.fiche4 [data-plus-tard]'); await pg.click('.fiche4 [data-quand="semaine"]'); await pg.waitForTimeout(800); // C97 : plus de « Demain »
    const dep = actions('deplacer')[0] || {};
    verifier(/^\d{4}-\d{2}-\d{2}$/.test(dep.date || '') && dep.date > auj, `F-E7 Plus tard → Dans une semaine : deplacer ${JSON.stringify(dep.date)} (attendu la vraie date, jamais « demain »)`);
    verifier(!err.length, `F-E7 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // F-E13 ordinateur : fiche à droite, Échap la ferme
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ vue: { width: 1280, height: 860 } });
    await versTout(pg);
    await pg.click('.tout4 .tache[data-id="t3"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.tout4 .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.fiche4'); await pg.waitForTimeout(800);
    const cote = await pg.evaluate(() => ({ cote: document.querySelector('.fiche4')?.classList.contains('cote'), x: Math.round(document.querySelector('.fiche4')?.getBoundingClientRect().left || 0) }));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    const ferme = await pg.evaluate(() => !document.querySelector('.fiche4'));
    verifier(cote.cote && cote.x >= 400 && ferme, `F-E13 1280 px : fiche à droite (x ${cote.x}), Échap la ferme ${ferme}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'tout-1280.png') });
    verifier(!err.length, `F-E13 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // T-E7 erreur 500 ; T-E8 base vide
    nouveauMonde(); const { cx, pg } = await ouvrir();
    monde.panne.tout = true; await pg.click('.a4 .carte.acces [data-vue="faire"]'); await pg.waitForTimeout(1500);
    const t = await texte(pg, '#contenu');
    verifier(/n’arrive pas à lire/.test(t) && !/Pas de réseau/.test(t) && /Réessayer/.test(t), `T-E7 erreur 500 : « ${t.slice(0, 80)} »`);
    monde.panne = {}; nouveauMonde([]);
    await pg.click('#contenu .reessayer').catch(() => {}); await pg.waitForTimeout(1500);
    verifier(/Rien à faire ici/.test(await texte(pg, '#contenu')), 'T-E8 base vide : « Rien à faire ici »');
    await cx.close();
  }
  {
    // T-E19 titre piégé : aucun img créé ; T-E16 téléphone en heure de Thaïlande : la tâche du jour de Paris est dans Aujourd'hui
    nouveauMonde([{ id: 'x1', statut: 'ouverte', titre: '<img src=x onerror="window.__pirate=1">', date: auj, cree_le: maintenant }]);
    const { cx, pg } = await ouvrir({ tz: 'Asia/Bangkok' });
    await versTout(pg);
    const r = await pg.evaluate(() => ({ img: document.querySelectorAll('.tout4 .tache img').length, pirate: !!window.__pirate, retard: !!document.querySelector('.tout4 .retard-liste .tache[data-id="x1"]'), la: !!document.querySelector('.tout4 .tache[data-id="x1"]') }));
    verifier(!r.img && !r.pirate, 'T-E19 titre piégé affiché comme du texte');
    verifier(r.la && !r.retard, 'T-E16 Bangkok : tâche du jour de Paris dans Aujourd’hui');
    await cx.close();
  }
  {
    // A-E1 feuille ; A-E2 comprendre une fois, rien d'écrit ; A-E4 ✓ = ajouter avec le fuseau ; A-E5 double ✓ ; A-E6 Bangkok ; A-E10 Échap
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ tz: 'Asia/Bangkok' });
    await pg.click('[data-ajouter]'); await pg.waitForSelector('#a-texte'); await pg.waitForTimeout(300);
    const f = await pg.evaluate(() => ({ focus: document.activeElement?.id, poignee: !!document.querySelector('.poignee'), siri: !!document.querySelector('.siri-ligne a[href="/siri.html"], a.siri-ligne[href="/siri.html"]'), plus: getComputedStyle(document.querySelector('[data-ajouter]')).visibility === 'hidden' || getComputedStyle(document.querySelector('[data-ajouter]')).display === 'none' || document.querySelector('[data-ajouter]').hidden || document.querySelector('[data-ajouter]').inert }));
    verifier(f.focus === 'a-texte' && f.poignee, `A-E1 feuille Ajouter : focus ${f.focus}, poignée ${f.poignee}, Siri ${f.siri}, + caché ${f.plus}`);
    const avant = (await monde.base.lire('qg_taches')).length;
    await pg.fill('#a-texte', 'appeler le plombier inventé demain'); await pg.waitForTimeout(1500);
    const puces = await pg.evaluate(() => [...document.querySelectorAll('.puces .puce, .puces li')].map((p) => p.innerText.trim()));
    verifier(actions('comprendre').length === 1 && !actions('ajouter').length && puces.length > 0, `A-E2 « comprendre » ${actions('comprendre').length} fois, puces ${puces.join(' / ')}, aucun ajout`);
    verifier((await monde.base.lire('qg_taches')).length === avant, 'A-E3 comprendre n’écrit rien');
    await pg.evaluate(() => { const ok = document.querySelector('.rond-b.ok'); ok.click(); setTimeout(() => ok.click(), 80); });
    await pg.waitForTimeout(1500);
    const aj = actions('ajouter');
    verifier(aj.length === 1 && aj[0].fuseau === 'Asia/Bangkok', `A-E4/A-E5/A-E6 ✓ deux fois : ${aj.length} ajout, fuseau ${aj[0] && aj[0].fuseau}`);
    verifier(!(await pg.evaluate(() => !!document.querySelector('#a-texte')?.getClientRects().length)), 'A-E4 la feuille est fermée');
    await pg.click('[data-ajouter]'); await pg.waitForSelector('#a-texte'); await pg.waitForTimeout(300);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    const apres = await pg.evaluate(() => ({ ouverte: !!document.querySelector('#a-texte')?.getClientRects().length, inert: !!document.querySelector('#contenu')?.closest('[inert]') }));
    verifier(!apres.ouverte && !apres.inert, `A-E10 Échap ferme la feuille, la page n’est plus inerte (${JSON.stringify(apres)})`);
    verifier(!err.length, `Ajouter : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // A-E13 « comprendre » en erreur : la phrase sera rangée en tâche, ✓ envoie quand même
    nouveauMonde(); monde.panne.comprendre = true; const { cx, pg } = await ouvrir();
    await pg.click('[data-ajouter]'); await pg.waitForSelector('#a-texte');
    await pg.fill('#a-texte', 'une phrase inventée'); await pg.waitForTimeout(1500);
    const t = await texte(pg, '.range, .puces, .f4');
    verifier(/en tâche/.test(t), `A-E13 comprendre en panne : « ${t.slice(0, 80)} »`);
    monde.panne = {}; await pg.click('.rond-b.ok'); await pg.waitForTimeout(1200);
    verifier(actions('ajouter').length === 1, 'A-E13 ✓ envoie quand même « ajouter »');
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
