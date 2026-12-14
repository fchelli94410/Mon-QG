// Lot 3 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot3.mjs [dossier des captures]
// J'attends (écran 08), carte dépliée façon Things, fiche d'une attente (12) et d'une échéance (13) : Reçu / Plus attendu après
// le bandeau « Annuler » (rien n'est envoyé si Annuler est touché), un seul envoi par appui, ordinateur (fiche à droite), erreur,
// texte piégé, heure de Thaïlande. Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en mémoire ; données
// inventées, aucun réseau. Harnais repris de tests/ecrans-lot2.mjs.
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

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot3');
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
const rel = (id, objet, envoye, prochaine, plus = {}) => ({ id, objet, genre: 'attente', statut: 'ouverte', envoye_le: ajouterJours(auj, envoye), prochaine: ajouterJours(auj, prochaine), version: 1, cree_le: maintenant, source: 'tri', ...plus });
const nouveauMonde = (relances, kv = { 'relance-brouillon:r1': { prochaine: auj, le: auj, lien: 'https://exemple.test/brouillon' } }) => {
  const base = baseMemoire({
    qg_taches: [{ id: 't1', statut: 'ouverte', titre: 'Tâche inventée du jour', date: auj, cree_le: maintenant }],
    qg_relances: relances || [
      rel('r2', 'Attestation inventée', -4, 1, { contact: 'Agence Exemple' }),
      rel('r1', 'Devis inventé du carreleur', -9, 0, { contact: 'Entreprise Exemple (site) <x@exemple.test>' }),
      rel('r3', 'Caution inventée', -2, 3),
      rel('e1', 'Payer une facture inventée', -30, 1, { genre: 'echeance' })
    ]
  });
  for (const [k, v] of Object.entries(kv)) base.kv.set(k, v);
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
const versAttends = async (pg) => { await pg.click('.a4 .carte.acces [data-attends]'); await pg.waitForSelector('#contenu .attends4:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(500); };
const ATTENTE = 4900; // bandeau « Annuler » (4 s) + 300 ms, puis l'envoi
const texte = (pg, sel) => pg.evaluate((x) => document.querySelector(x)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);


try {
  {
    // J-E1 squelette sans chiffre ; J-E2 titre, ordre (la plus ancienne en haut), « 9 j », relance prête, pas d'échéance
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    monde.lent.attente = 1200;
    await pg.click('.a4 .carte.acces [data-attends]'); await pg.waitForTimeout(300);
    const sq = await pg.evaluate(() => document.querySelector('#contenu .attends4.charge')?.textContent ?? 'absent');
    verifier(sq !== 'absent' && !/\d/.test(sq), `J-E1 J’attends en lecture : squelette sans chiffre`);
    await pg.waitForSelector('#contenu .attends4:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(400); monde.lent = {};
    const m = await pg.evaluate(() => ({
      titre: document.querySelector('.attends4 .titre')?.innerText.replace(/\s+/g, ' ') || '',
      ids: [...document.querySelectorAll('.attends-liste > .attente4')].map((li) => li.dataset.id),
      jours: document.querySelector('.attente4[data-id="r1"] .jours')?.innerText || '',
      s: document.querySelector('.attente4[data-id="r1"] .s')?.innerText || '',
      prete: /1 relance prête dans Outlook/.test(document.querySelector('.attends4').innerText),
      grand: Math.max(...[...document.querySelectorAll('.attends-liste *')].map((x) => parseFloat(getComputedStyle(x).fontSize))),
      v4: document.body.classList.contains('v4')
    }));
    verifier(/J’attends/.test(m.titre) && /3/.test(m.titre), `J-E2 titre et nombre : « ${m.titre} »`);
    verifier(JSON.stringify(m.ids) === '["r1","r2","r3"]', `J-E2 la plus ancienne en haut, sans échéance : ${m.ids.join(',')}`);
    verifier(m.jours === '9 j' && /Entreprise Exemple/.test(m.s) && !/x@exemple/.test(m.s) && /Relance prête/.test(m.s), `J-E2 ligne fine : « ${m.s} » · « ${m.jours} »`);
    verifier(m.prete && m.v4, 'J-E2 « 1 relance prête dans Outlook », style v4');
    verifier(m.grand <= 20, `J-E3 rien d’écrit en gros dans la liste (plus grande taille ${m.grand} px)`);
    // relecture C122 (G1) : au téléphone, aucune ligne ne prend la version ordinateur, toutes les lignes sont faites pareil
    const tel = await pg.evaluate(() => {
      const li = [...document.querySelectorAll('.attends-liste > .attente4')];
      return { pc: document.querySelectorAll('.attends4 .h8-att, .attends4 .h8-recu, .attends4 .h8-etiq, .attends4 .h8-cote').length, larg: innerWidth,
        formes: [...new Set(li.map((x) => [x.className.replace(/\s*(due|ouverte)\b/g, ''), x.querySelectorAll('button').length, !!x.querySelector('.jours')].join('|')))] };
    });
    verifier(tel.larg === 390 && tel.pc === 0 && tel.formes.length === 1, `J-E2 téléphone 390 : aucune ligne ordinateur (${tel.pc}), lignes identiques : ${tel.formes.join(' / ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'attends.png') });
    // J-E4 la ligne touchée se déplie : détail, liens, actions
    await pg.click('.attente4[data-id="r1"] .corps'); await pg.waitForTimeout(300);
    const pli = await pg.evaluate(() => [...document.querySelectorAll('.attente4.ouverte .pli [data-p]')].map((b) => b.dataset.p));
    verifier(['fiche', 'recu', 'relance', 'abandon'].every((x) => pli.includes(x)), `J-E4 carte dépliée : ${pli.join(', ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'attends-carte.png') });
    // J-E5 Reçu : la ligne part, le nombre suit, rien n'est envoyé avant la fin du bandeau, puis un seul envoi
    monde.journal.length = 0;
    await pg.evaluate(() => { const x = document.querySelector('.attente4.ouverte [data-p="recu"]'); x.click(); setTimeout(() => x.isConnected && x.click(), 80); });
    await pg.waitForTimeout(600);
    const pendant = await pg.evaluate(() => ({ n: document.querySelector('.attends4 [data-compteur]')?.innerText, partie: document.querySelector('.attente4[data-id="r1"]')?.classList.contains('partie'), annuler: !!document.querySelector('#toast #t-annuler') }));
    verifier(pendant.n === '2' && pendant.partie && pendant.annuler && !actions('relance_reponse').length, `J-E5 Reçu : nombre ${pendant.n}, ligne partie ${pendant.partie}, Annuler ${pendant.annuler}, envoi avant la fin du bandeau ${actions('relance_reponse').length}`);
    await pg.waitForTimeout(ATTENTE);
    verifier(actions('relance_reponse').length === 1 && (await monde.base.un('qg_relances', 'id', 'r1')).statut === 'fermee', `J-E5 après le bandeau : ${actions('relance_reponse').length} envoi, attente fermée`);
    // J-E6 Plus attendu puis Annuler : rien n'est envoyé, la ligne revient
    monde.journal.length = 0;
    await pg.click('.attente4[data-id="r2"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.attente4.ouverte [data-p="abandon"]'); await pg.waitForTimeout(400);
    await pg.click('#toast #t-annuler'); await pg.waitForTimeout(ATTENTE);
    const remis = await pg.evaluate(() => ({ ici: !document.querySelector('.attente4[data-id="r2"]')?.classList.contains('partie'), n: document.querySelector('.attends4 [data-compteur]')?.innerText }));
    verifier(!actions('relance_abandon').length && remis.ici && (await monde.base.un('qg_relances', 'id', 'r2')).statut === 'ouverte', `J-E6 Annuler : ${actions('relance_abandon').length} envoi, ligne revenue ${remis.ici}, nombre ${remis.n}`);
    verifier(!err.length, `J’attends : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // A-E1 fiche d'une attente : titre, focus, histoire, pas de « Plus tard », fond inerte ; A-E2 Plus attendu = un envoi après le bandeau
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await versAttends(pg);
    await pg.click('.attente4[data-id="r1"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.attente4.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-recu]', { timeout: 5000 }); await pg.waitForTimeout(500);
    const f = await pg.evaluate(() => ({ titre: document.querySelector('.attente-fiche #fiche-titre')?.innerText || '', focus: document.activeElement?.id, texte: document.querySelector('.attente-fiche').innerText,
      inert: !!document.querySelector('#contenu')?.closest('[inert]'), relance: !!document.querySelector('.attente-fiche [data-relance]') }));
    verifier(/carreleur/.test(f.titre) && f.focus === 'fiche-titre', `A-E1 fiche : « ${f.titre} », focus ${f.focus}`);
    verifier(/Ce qui s’est passé/.test(f.texte) && /Demande envoyée/.test(f.texte) && /Relance prête dans Outlook/.test(f.texte) && !/Plus tard/.test(f.texte), 'A-E1 histoire de l’attente, pas de « Plus tard »');
    verifier(f.relance && /rien ne part sans toi/.test(f.texte), 'A-E1 brouillon prêt : « Ouvrir la relance (Outlook) », rien ne part sans toi');
    verifier(f.inert, 'A-E1 page entière : la liste derrière est inerte');
    await pg.screenshot({ path: path.join(DOSSIER, 'fiche-attente.png') });
    monde.journal.length = 0;
    await pg.evaluate(() => { const x = document.querySelector('.attente-fiche [data-abandon]'); x.click(); setTimeout(() => x.isConnected && x.click(), 80); });
    await pg.waitForTimeout(500);
    const apres = await pg.evaluate(() => ({ ferme: !document.querySelector('.attente-fiche'), partie: document.querySelector('.attente4[data-id="r1"]')?.classList.contains('partie'), inert: !!document.querySelector('#contenu')?.closest('[inert]') }));
    verifier(apres.ferme && apres.partie && !apres.inert, `A-E2 Plus attendu : fiche fermée ${apres.ferme}, ligne partie ${apres.partie}, page plus inerte ${!apres.inert}`);
    await pg.waitForTimeout(ATTENTE);
    const r1 = await monde.base.un('qg_relances', 'id', 'r1');
    verifier(actions('relance_abandon').length === 1 && r1.statut === 'fermee' && r1.ferme_raison === 'abandon', `A-E2 un seul envoi (${actions('relance_abandon').length}), attente fermée « ${r1.ferme_raison} », rien de supprimé`);
    // A-E3 Préparer la relance (sans Outlook ici) : un seul envoi, message honnête
    await pg.click('.attente4[data-id="r2"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.attente4.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-preparer]', { timeout: 5000 }); await pg.waitForTimeout(400);
    monde.journal.length = 0;
    await pg.evaluate(() => { const x = document.querySelector('.attente-fiche [data-preparer]'); x.click(); x.click(); });
    await pg.waitForTimeout(1200);
    verifier(actions('brouillon_relance').length === 1, `A-E3 Préparer la relance deux fois : ${actions('brouillon_relance').length} envoi`);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    verifier(!(await pg.evaluate(() => !!document.querySelector('.attente-fiche'))), 'A-E3 Échap ferme la fiche');
    verifier(!err.length, `fiche attente : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // E-E1 accueil : l'échéance de demain → carte → « Voir le détail » → fiche échéance ; Continuer → Appeler ; E-E2 C'est réglé
    nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await pg.waitForSelector('.a4 .tache[data-id="e1"]', { timeout: 5000 }).catch(() => {});
    const la = await pg.evaluate(() => !!document.querySelector('.a4 .tache[data-id="e1"]'));
    verifier(la, 'E-E1 l’échéance de demain est dans la journée (GAR3)');
    await pg.click('.a4 .tache[data-id="e1"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.a4 .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-regle]', { timeout: 5000 }); await pg.waitForTimeout(400);
    const e = await pg.evaluate(() => document.querySelector('.attente-fiche').innerText);
    verifier(/Payer une facture inventée/.test(e) && /Demain, dernier délai/.test(e) && /Date limite/.test(e) && !/Plus tard/.test(e), `E-E1 fiche échéance : « ${e.replace(/\s+/g, ' ').slice(0, 90)} »`);
    await pg.screenshot({ path: path.join(DOSSIER, 'fiche-echeance.png') });
    monde.journal.length = 0;
    await pg.click('.attente-fiche [data-continuer]'); await pg.click('.attente-fiche [data-comment="appel"]'); await pg.waitForTimeout(1200);
    const c = actions('continuer')[0] || {};
    const tache = (await monde.base.lire('qg_taches', { statut: 'ouverte' })).find((t) => /^Appeler/.test(t.titre));
    verifier(c.comment === 'appel' && tache && tache.date === ajouterJours(auj, 1), `E-E1 Continuer → Appeler : tâche « ${tache && tache.titre} » pour demain`);
    await cx.close();
    // E-E2 C'est réglé : un envoi après le bandeau (relance_reponse sur l'échéance)
    nouveauMonde(); const o2 = await ouvrir();
    await o2.pg.click('.a4 .tache[data-id="e1"] .corps'); await o2.pg.waitForTimeout(300);
    await o2.pg.click('.a4 .tache.ouverte [data-p="fiche"]'); await o2.pg.waitForSelector('.attente-fiche [data-regle]', { timeout: 5000 }); await o2.pg.waitForTimeout(300);
    monde.journal.length = 0;
    await o2.pg.click('.attente-fiche [data-regle]'); await o2.pg.waitForTimeout(500);
    verifier(!actions('relance_reponse').length, 'E-E2 C’est réglé : rien d’envoyé pendant le bandeau');
    await o2.pg.waitForTimeout(ATTENTE);
    verifier(actions('relance_reponse').length === 1 && (await monde.base.un('qg_relances', 'id', 'e1')).statut === 'fermee', 'E-E2 après le bandeau : échéance réglée (un envoi)');
    verifier(!err.length && !o2.err.length, `échéance : aucune erreur JavaScript ${[...err, ...o2.err].join(' | ')}`);
    await o2.cx.close();
  }
  {
    // O-E1 ordinateur : fiche à droite, la liste reste lisible, Échap ferme
    nouveauMonde(); const { cx, pg, err } = await ouvrir({ vue: { width: 1280, height: 860 } });
    await versAttends(pg);
    await pg.click('.attente4[data-id="r3"] .corps'); await pg.waitForTimeout(300);
    await pg.click('.attente4.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-recu]'); await pg.waitForTimeout(500);
    const cote = await pg.evaluate(() => ({ cote: document.querySelector('.attente-fiche')?.classList.contains('cote'), x: Math.round(document.querySelector('.attente-fiche')?.getBoundingClientRect().left || 0), inert: !!document.querySelector('#contenu')?.closest('[inert]') }));
    await pg.screenshot({ path: path.join(DOSSIER, 'attends-1280.png') });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    verifier(cote.cote && cote.x >= 400 && !cote.inert && !(await pg.evaluate(() => !!document.querySelector('.attente-fiche'))), `O-E1 1280 px : fiche à droite (x ${cote.x}), liste lisible, Échap la ferme`);
    verifier(!err.length, `O-E1 : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // X-E1 erreur 500 ; X-E2 objet piégé ; X-E3 heure de Thaïlande ; sombre et texte agrandi (captures)
    nouveauMonde(); const { cx, pg } = await ouvrir();
    monde.panne.attente = true; await pg.click('.a4 .carte.acces [data-attends]'); await pg.waitForTimeout(1500);
    const t = await texte(pg, '#contenu');
    verifier(/n’arrive pas à lire/.test(t) && /Réessayer/.test(t), `X-E1 erreur 500 : « ${t.slice(0, 70)} »`);
    monde.panne = {}; await cx.close();
    nouveauMonde([rel('x1', '<img src=x onerror="window.__pirate=1">', -3, 2)], {});
    const o2 = await ouvrir({ tz: 'Asia/Bangkok', theme: 'dark', taille: 200 });
    await versAttends(o2.pg);
    const r = await o2.pg.evaluate(() => ({ img: document.querySelectorAll('.attends4 img').length, pirate: !!window.__pirate, jours: document.querySelector('.attente4[data-id="x1"] .jours')?.innerText }));
    verifier(!r.img && !r.pirate, 'X-E2 objet piégé affiché comme du texte');
    verifier(r.jours === '3 j', `X-E3 Bangkok : « ${r.jours} » (jour de Paris)`);
    await o2.pg.screenshot({ path: path.join(DOSSIER, 'attends-sombre-grand.png') });
    verifier(!o2.err.length, `X : aucune erreur JavaScript ${o2.err.join(' | ')}`);
    await o2.cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
