// Lot 6 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot6.mjs [dossier des captures]
// Réponses prêtes (carte, Modifier, Pas de réponse et Annuler), Fait tout seul (carte, Annuler), À savoir (carte, J'ai tout vu,
// question au bout), puis téléphone / ordinateur, clair / sombre, texte à 200 %, Paris / Bangkok. Vrai code de l'écran (public/)
// et vrai cœur (api/_coeur) sur une base en mémoire, faux Outlook ; données inventées, aucun réseau. Harnais de ecrans-lot2.mjs.
// public/pages6.css n'est pas encore lié dans index.html (l'intégrateur le fait) : le harnais l'ajoute à la page servie.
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
import { enHtml } from '../api/_coeur/relanceBrouillon.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot6');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => [];
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const maintenant = new Date().toISOString();
const corps = (t) => `<html><head></head><body>${enHtml(t)}<div>Signature inventée</div><div>De : Exemple</div></body></html>`;
let monde;
const nouveauMonde = async ({ jourPlus = {} } = {}) => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Répondre à l’agence inventée', date: auj, cree_le: maintenant, source_id: 'outlook:m1' },
      { id: 't2', statut: 'ouverte', titre: 'Répondre au plombier inventé', date: auj, cree_le: maintenant, source_id: 'outlook:m2' },
      { id: 't3', statut: 'ouverte', titre: 'Tâche inventée remise à plus tard', date: null, cree_le: maintenant }
    ],
    qg_relances: [],
    qg_historique: [
      { id: 'h1', table_nom: 'qg_taches', element_id: 't3', action: 'fait_seul', avant: { date: ajouterJours(auj, -9) }, apres: { titre: 'Tâche inventée remise à plus tard', retard: 9 }, quand: maintenant },
      { id: 'h2', table_nom: 'qg_taches', element_id: 'tx', action: 'fait_seul', avant: { date: ajouterJours(auj, -20) }, apres: { titre: 'Autre tâche inventée', retard: 20 }, quand: `${ajouterJours(auj, -1)}T09:00:00Z` }
    ]
  });
  await base.etatEcrire('brouillon:b1', { tache: 't1', titre: 'Visite inventée', cree: `${ajouterJours(auj, -1)}T08:00:00Z` });
  await base.etatEcrire('brouillon:b2', { tache: 't2', titre: 'Devis inventé', cree: `${auj}T06:00:00Z` });
  const messages = {
    b1: { subject: 'RE: Visite inventée', isDraft: true, webLink: 'https://outlook.office365.com/owa/?ItemID=AAMkB1&exvsurl=1', toRecipients: [{ emailAddress: { name: 'Agence Inventée', address: 'agence@exemple.test' } }], body: { content: corps('Bonjour,\n\nDemain à 10:00, c’est parfait.\n\nBonne journée.') } },
    b2: { subject: 'RE: Devis inventé', isDraft: true, webLink: 'https://outlook.office365.com/owa/?ItemID=AAMkB2&exvsurl=1', toRecipients: [{ emailAddress: { name: 'Plombier Inventé', address: 'plombier@exemple.test' } }], body: { content: corps('Bonjour,\n\nMerci pour le devis.') } },
    m1: { from: { emailAddress: { name: 'Agence Inventée' } }, bodyPreview: 'Elle propose une visite demain à 10:00.', receivedDateTime: `${ajouterJours(auj, -1)}T07:30:00Z` },
    m2: { from: { emailAddress: { name: 'Plombier Inventé' } }, bodyPreview: 'Voici le devis pour la fuite.', receivedDateTime: `${auj}T05:30:00Z` }
  };
  const outlookAppels = [];
  lecteurs.outlook = async () => ({
    lire: async (chemin) => { outlookAppels.push('GET'); const id = decodeURIComponent(chemin.split('/messages/')[1].split('?')[0]); return messages[id] ? { statut: 200, json: messages[id] } : { statut: 404 }; },
    ecrire: async (chemin, c) => { outlookAppels.push('PATCH'); const id = decodeURIComponent(chemin.split('/messages/')[1]); messages[id] = { ...messages[id], body: c.body }; return { statut: 200 }; }
  });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [], messages, outlookAppels, jourPlus };
  return monde;
};

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let c = '';
      for await (const b of req) c += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(c || '{}') : null;
      if (a) monde.journal.push(a);
      let r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [], manque: [], alertes_robots: [], ...monde.jourPlus };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    let data = await readFile(new URL('../public' + f, import.meta.url));
    if (f === '/index.html' && !String(data).includes('pages6.css')) data = String(data).replace('</head>', '<link rel="stylesheet" href="/pages6.css"></head>');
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
  if (o.reglages) await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), o.reglages);
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(700);
  return { cx, pg, err };
};
const attendre = async (pg, sel) => { await pg.waitForSelector(sel, { timeout: 15000 }); await pg.waitForTimeout(400); };
const deborde = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

try {
  {
    // R-E3 à R-E7 : Réponses prêtes, du compteur de l'accueil jusqu'aux gestes
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    const nbAccueil = await pg.evaluate(() => document.querySelector('.a4 [data-reponses] .nb')?.textContent);
    await pg.click('.a4 [data-reponses]'); await attendre(pg, '#contenu .reponses6:not(.charge)');
    const m = await pg.evaluate(() => ({ titre: document.querySelector('.reponses6 .titre')?.innerText.replace(/\s+/g, ' '), lignes: [...document.querySelectorAll('.rp')].map((li) => li.querySelector('.rp-de').textContent), carteCachee: [...document.querySelectorAll('.rp-carte')].every((c) => c.hidden), v4: document.body.classList.contains('v4') }));
    verifier(nbAccueil === '2' && /Réponses prêtes 2/.test(m.titre), `R-E3 même nombre sur l’accueil (${nbAccueil}) et la page (« ${m.titre} »)`);
    verifier(JSON.stringify(m.lignes) === JSON.stringify(['Agence Inventée', 'Plombier Inventé']) && m.carteCachee && m.v4, `R-E3 une ligne par réponse, la plus ancienne d’abord, cartes fermées : ${m.lignes.join(' | ')}`);
    const hLigne = await pg.evaluate(() => document.querySelector('.rp .rp-ligne').getBoundingClientRect().height);
    verifier(hLigne >= 44 && hLigne <= 110, `R-E3 ligne fine mais touchable (${Math.round(hLigne)} px)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'reponses-liste.png') });
    await pg.click('.rp[data-id="b1"] .rp-ligne'); await pg.waitForTimeout(300);
    const carte = await pg.evaluate(() => { const li = document.querySelector('.rp[data-id="b1"]'); return { ouverte: !li.querySelector('.rp-carte').hidden, exp: li.querySelector('.rp-ligne').getAttribute('aria-expanded'), texte: li.querySelector('.apercu')?.innerText, bref: li.querySelector('.rp-carte .groupe')?.innerText.replace(/\s+/g, ' '), boutons: [...li.querySelectorAll('.rp-actions button')].map((x) => x.textContent.trim()) }; });
    verifier(carte.ouverte && carte.exp === 'true' && /Demain à 10:00/.test(carte.texte) && /visite demain/.test(carte.bref), `R-E4 la carte : mail reçu en bref et réponse entière (« ${String(carte.texte).slice(0, 40)} »)`);
    verifier(JSON.stringify(carte.boutons) === JSON.stringify(['Ouvrir dans Outlook', 'Modifier', 'Pas de réponse']), `R-E4 les 3 gestes, aucun « Envoyer » : ${carte.boutons.join(' | ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, 'reponses-carte.png') });
    // Modifier : le texte part dans le brouillon, jamais envoyé
    await pg.click('.rp[data-id="b1"] [data-rp-modifier]'); await pg.waitForTimeout(200);
    const focus = await pg.evaluate(() => document.activeElement?.classList.contains('rp-texte'));
    await pg.fill('.rp[data-id="b1"] .rp-texte', 'Bonjour,\n\nDemain à 11:00 plutôt.\n\nBonne journée.');
    await pg.click('.rp[data-id="b1"] [data-rp-garder]'); await pg.click('.rp[data-id="b1"] [data-rp-garder]').catch(() => {}); await pg.waitForTimeout(800);
    const apres = await pg.evaluate(() => ({ texte: document.querySelector('.rp[data-id="b1"] .apercu')?.innerText, zone: document.querySelector('.rp[data-id="b1"] .rp-modif').hidden }));
    verifier(focus && actions('reponse_modifier').length === 1 && /11:00/.test(apres.texte) && apres.zone, `R-E5 Modifier : un seul envoi (${actions('reponse_modifier').length}), texte à jour à l’écran, zone refermée`);
    verifier(/11:00/.test(monde.messages.b1.body.content) && monde.messages.b1.body.content.includes('Signature inventée'), 'R-E5 le brouillon Outlook a la nouvelle réponse, le reste est gardé');
    // Pas de réponse, puis Annuler
    await pg.click('.rp[data-id="b2"] .rp-ligne'); await pg.waitForTimeout(200);
    await pg.click('.rp[data-id="b2"] [data-rp-pas]'); await pg.waitForTimeout(500);
    const pas = await pg.evaluate(() => ({ cachee: document.querySelector('.rp[data-id="b2"]').hidden, n: document.querySelector('.reponses6 [data-compteur]').textContent, toast: document.querySelector('#toast')?.innerText }));
    verifier(pas.cachee && pas.n === '1' && /Annuler/.test(pas.toast) && actions('reponse_pas').length === 1, `R-E6 Pas de réponse : la ligne sort, compteur ${pas.n}, « Annuler » proposé`);
    await pg.click('#t-annuler'); await pg.waitForTimeout(900);
    const ann = await pg.evaluate(() => ({ cachee: document.querySelector('.rp[data-id="b2"]').hidden, n: document.querySelector('.reponses6 [data-compteur]').textContent }));
    verifier(!ann.cachee && ann.n === '2' && actions('reponse_pas').filter((x) => x.annuler).length === 1, `R-E6 Annuler : la ligne revient, compteur ${ann.n}`);
    const lien = (await monde.base.etats('brouillon:b2'))[''];
    verifier(!lien.abandonne, 'R-E6 le lien est remis (rien de perdu)');
    verifier(!monde.journal.some((j) => /envo|send|supprim|effac/i.test(j.action)) && monde.outlookAppels.every((x) => x === 'GET' || x === 'PATCH'), 'R-E7 aucun envoi, aucun effacement demandé');
    await pg.click('.reponses6 [data-retour]'); await attendre(pg, '#contenu .a4 .journee');
    verifier(!err.length, `Réponses prêtes : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // F-E2 : Fait tout seul depuis l'accès de l'accueil, carte, Annuler une fois
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    await pg.click('.a4 [data-vue="faitseul"]'); await attendre(pg, '#contenu .faitseul6:not(.charge)');
    const m = await pg.evaluate(() => ({ titre: document.querySelector('.faitseul6 .titre')?.innerText.replace(/\s+/g, ' '), jours: [...document.querySelectorAll('.faitseul6 .section h2')].map((h) => h.textContent), lignes: document.querySelectorAll('.auto').length, heure: document.querySelector('.auto .h')?.textContent, vert: getComputedStyle(document.querySelector('.auto-corps svg')).color }));
    verifier(/Fait tout seul 2 actions/.test(m.titre) && m.jours[0] === 'Aujourd’hui' && m.jours[1] === 'Hier' && m.lignes === 2 && /^\d\d:\d\d$/.test(m.heure), `F-E2 « ${m.titre} », jours ${m.jours.join(' / ')}, heure ${m.heure}`);
    await pg.click('.auto[data-fs="h1"] .auto-corps'); await pg.waitForTimeout(200);
    const pli = await pg.evaluate(() => document.querySelector('.auto[data-fs="h1"] .auto-pli').innerText);
    verifier(/9 jours/.test(pli), `F-E2 la carte dit pourquoi (« ${pli.slice(0, 50)} »)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'fait-tout-seul.png') });
    await pg.click('.auto[data-fs="h1"] [data-defaire]'); await pg.click('.auto[data-fs="h1"] [data-defaire]').catch(() => {}); await pg.waitForTimeout(800);
    const ann = await pg.evaluate(() => ({ annulee: document.querySelector('.auto[data-fs="h1"]').classList.contains('annulee'), titre: document.querySelector('.faitseul6 .titre')?.innerText.replace(/\s+/g, ' ') }));
    const t3 = await monde.base.un('qg_taches', 'id', 't3');
    verifier(ann.annulee && actions('annuler_fait_seul').length === 1 && /1 action/.test(ann.titre) && t3.date === ajouterJours(auj, -9), `F-E3 Annuler : un seul envoi, ligne barrée, « ${ann.titre} », tâche remise à sa date (${t3.date})`);
    verifier(!err.length, `Fait tout seul : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // S-E4 : À savoir depuis la ligne bleue, carte, Reconnecter Outlook, question au bout, J'ai tout vu
    await nouveauMonde({ jourPlus: { manque: [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }], alertes_robots: [{ robot: 'tri', texte: 'Robot des mails arrêté' }], questions: [{ id: 'q1', titre: 'Le mail reçu est-il la réponse attendue ?', qui: 'Exemple', choix: ['Oui', 'Non'] }] } });
    const { cx, pg, err } = await ouvrir();
    const avant = await pg.evaluate(() => { const l = document.querySelector('.a4 .ligne-bleue'), q = document.querySelector('.a4 .question'); return l && q ? !!(l.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING) : null; });
    await pg.click('.a4 .ligne-bleue'); await attendre(pg, '#contenu .asavoir6');
    const m = await pg.evaluate(() => ({ titre: document.querySelector('.asavoir6 .titre')?.innerText.replace(/\s+/g, ' '), infos: document.querySelectorAll('.info').length, outlook: !!document.querySelector('.asavoir6 > .btn-large.outlook-co'), dernier: [...document.querySelectorAll('.asavoir6 > *')].filter((x) => !x.classList.contains('tirer') && !x.classList.contains('annonce')).pop()?.className, choix: document.querySelectorAll('.asavoir6 .question [data-choix]').length }));
    verifier(avant === true && /À savoir 2 infos/.test(m.titre) && m.infos === 2 && m.outlook, `S-E4 « ${m.titre} », ${m.infos} infos, Reconnecter Outlook ${m.outlook}`);
    verifier(/question/.test(m.dernier || '') && m.choix === 2, `S-E4 la page finit par la question du jour (${m.dernier}), Oui et Non à un appui`);
    await pg.click('.info[data-i="1"] .info-corps'); await pg.waitForTimeout(200);
    const pli = await pg.evaluate(() => document.querySelector('.info[data-i="1"] .info-pli').innerText);
    verifier(/robot/i.test(pli), `S-E4 la carte explique (« ${pli.slice(0, 50)} »)`);
    await pg.screenshot({ path: path.join(DOSSIER, 'a-savoir.png'), fullPage: true });
    await pg.click('[data-tout-vu]'); await attendre(pg, '#contenu .a4 .journee');
    const ordre = await pg.evaluate(() => { const l = document.querySelector('.a4 .ligne-bleue'), q = document.querySelector('.a4 .question'); return l && q ? !!(q.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING) : null; });
    verifier(ordre === true, 'S-E5 « J’ai tout vu » : la ligne bleue passe après la question (MES4)');
    verifier(!err.length, `À savoir : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  // X-E1 : ordinateur et téléphone, clair et sombre, texte à 200 %, Bangkok : rien ne déborde, aucun texte coupé
  for (const o of [{ nom: 'ordinateur-sombre', vue: { width: 1280, height: 860 }, theme: 'dark' }, { nom: 'telephone-200', reglages: { taille: 200 } }, { nom: 'bangkok-contraste', tz: 'Asia/Bangkok', reglages: { contraste: true } }]) {
    await nouveauMonde({ jourPlus: { manque: [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }] } });
    const { cx, pg, err } = await ouvrir(o);
    for (const [acces, page] of [['[data-reponses]', '.reponses6'], ['[data-vue="faitseul"]', '.faitseul6'], ['.ligne-bleue', '.asavoir6']]) {
      await pg.click(`.a4 ${acces}`); await attendre(pg, `#contenu ${page}:not(.charge)`);
      if (page === '.reponses6') { await pg.click('.rp .rp-ligne'); await pg.waitForTimeout(250); }
      if (page === '.faitseul6') { await pg.click('.auto .auto-corps'); await pg.waitForTimeout(250); }
      if (page === '.asavoir6') { await pg.click('.info .info-corps'); await pg.waitForTimeout(250); }
      const hors = await pg.evaluate((p) => [...document.querySelectorAll(`${p} .carte *`)].filter((x) => x.getClientRects().length && getComputedStyle(x).position !== 'absolute').filter((x) => { const c = x.closest('.carte').getBoundingClientRect(), r = x.getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1); }).map((x) => x.className || x.tagName).slice(0, 3), page);
      verifier(!hors.length, `X-E1 ${o.nom} ${page} : rien ne sort des cartes (${hors.join(', ')})`);
      const d = await deborde(pg);
      const coupe = await pg.evaluate((p) => [...document.querySelectorAll(`${p} .titre span, ${p} .rp-objet, ${p} .auto .t, ${p} .info .t`)].some((x) => getComputedStyle(x).textOverflow !== 'ellipsis' && x.scrollWidth > x.clientWidth + 2), page);
      verifier(!d && !coupe, `X-E1 ${o.nom} ${page} : rien ne déborde (${d}), aucun texte coupé (${coupe})`);
      await pg.screenshot({ path: path.join(DOSSIER, `${o.nom}${page.replace('.', '-')}.png`) });
      await pg.click(`${page} [data-retour]`); await attendre(pg, '#contenu .a4 .journee');
    }
    verifier(!err.length, `X-E1 ${o.nom} : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
