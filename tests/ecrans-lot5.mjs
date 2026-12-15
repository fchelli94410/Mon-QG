// Lot 5 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot5.mjs [dossier des captures]
// Accès « Dossiers (n) » de l'accueil, page Dossiers (É5), fiche d'un dossier (Fait, Annuler, carte dépliée, Échap), « Dossier
// fini » (Annuler 4 s = rien envoyé), question en grand (É4). Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base
// en mémoire ; données inventées, aucun réseau. Une réponse à la question n'est JAMAIS passée au cœur : le faux serveur la note
// seulement (aucune vraie question n'existe ici). Harnais repris de tests/ecrans-lot2.mjs.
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

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot5');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => { throw new Error('Notion ne doit jamais être lu au lot 5'); };
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const maintenant = new Date().toISOString();
const DA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const fiche = (id, titre, detail = '') => ({ id, url: null, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: false }, 'Détail': { rich_text: [{ plain_text: detail }] } } });
const QUESTION = { id: 'q-inventee', titre: 'As-tu déjà reçu le devis inventé ?', qui: 'Société Exemple', objet: 'Devis inventé', quand: '04/12', oui: 'Je ferme l’attente.', non: 'Je prépare une relance.', choix: ['Oui', 'Non'], lien_ouvrir: 'https://exemple.test/doc', lien_genre: 'document' };
let monde;
const nouveauMonde = async ({ copiees = true } = {}) => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: auj, dossier_id: DA.replace(/-/g, ''), cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Étape inventée en retard', date: ajouterJours(auj, -2), dossier_id: DA, cree_le: maintenant },
      { id: 't3', statut: 'faite', titre: 'Étape inventée déjà faite', date: ajouterJours(auj, -4), fait_le: maintenant, dossier_id: DA },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée sans dossier', date: auj, cree_le: maintenant }
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -6), prochaine: ajouterJours(auj, 3), dossier_id: 'b-2' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(auj, -1), prochaine: ajouterJours(auj, 3), dossier_id: DA }
    ]
  });
  if (copiees) {
    await base.etatEcrire('fiches:import', { le: maintenant, importees: 3 });
    await base.etatEcrire('fiche:' + DA, fiche(DA, 'Dossier inventé A', 'Où on en est : RÉGLÉ inventé\nProchaine étape : Étape inventée écrite ; autre chose\n☐ Relevé inventé | mots: releve invente | depuis 2026-11-25')); // C146
    await base.etatEcrire('fiche:b-2', fiche('b-2', 'Dossier inventé qui attend'));
    await base.etatEcrire('fiche:c-3', fiche('c-3', 'Dossier inventé vide'));
  }
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [], lent: {}, question: null };
  return monde;
};
await nouveauMonde();

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      if (a) monde.journal.push(a);
      if (monde.lent[a ? a.action : vue]) await new Promise((ok) => setTimeout(ok, monde.lent[a ? a.action : vue]));
      let r;
      if (a && a.action === 'repondre') r = { ok: true, message: 'Noté (faux serveur : rien n’est passé au cœur)' }; // jamais une vraie réponse
      else r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: monde.question ? [monde.question] : [], questions_en_attente: monde.question ? 1 : 0, manque: (r.manque || []).filter((m) => m.source !== 'D1' && m.source !== 'D6'), alertes_robots: [] };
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
  if (o.reglages) await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), o.reglages);
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(900);
  return { cx, pg, err };
};
const versDossiers = async (pg) => { await pg.click('.a4 .carte.acces [data-vue="projets"]'); await pg.waitForSelector('#contenu .dos4-page:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(900); };
const texte = (pg, sel) => pg.evaluate((x) => document.querySelector(x)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);
const debordement = (pg, sel) => pg.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className).slice(0, 3), sel);

try {
  {
    // D5-E1 accès « Dossiers 1 » ; D5-E2 squelette sans chiffre ; D5-E3 3 groupes, « À toi » ouvert, autres repliés ; anneau rempli
    await nouveauMonde(); const { cx, pg, err } = await ouvrir();
    verifier(/Dossiers\s*1/.test(await texte(pg, '.a4 .carte.acces [data-vue="projets"]')), `D5-E1 accès de l’accueil : « ${await texte(pg, '.a4 .carte.acces [data-vue="projets"]')} »`);
    monde.lent.dossiers4 = 1200;
    await pg.click('.a4 .carte.acces [data-vue="projets"]'); await pg.waitForTimeout(300);
    const sq = await pg.evaluate(() => document.querySelector('#contenu .dos4-page.charge')?.textContent ?? 'absent');
    verifier(sq !== 'absent' && !/\d/.test(sq), 'D5-E2 page en lecture : squelette sans chiffre');
    await pg.waitForSelector('#contenu .dos4-page:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(1600); monde.lent = {};
    const m = await pg.evaluate(() => ({
      titre: document.querySelector('.dos4-page .titre')?.innerText.replace(/\s+/g, ' ') || '',
      plis: [...document.querySelectorAll('.dos4-page [data-pli]')].map((x) => `${x.innerText.replace(/\s+/g, ' ').trim()}:${x.getAttribute('aria-expanded')}`),
      visibles: [...document.querySelectorAll('.dos4-page .dossier4')].filter((x) => x.getClientRects().length).map((x) => x.querySelector('.t').innerText),
      anneau: document.querySelector('.dos4-page .jauge-mini') ? getComputedStyle(document.querySelector('.dos4-page .jauge-mini')).strokeDashoffset : 'absent',
      v4: document.body.classList.contains('v4')
    }));
    verifier(/Dossiers/.test(m.titre) && /1 en cours/.test(m.titre), `D5-E3 titre : « ${m.titre} »`);
    verifier(m.plis.join('|') === 'À toi 1:true|En attente 1:false|Pas encore lancé 1:false', `D5-E3 groupes : ${m.plis.join(' | ')}`);
    verifier(m.visibles.join('|') === 'Dossier inventé A', `D5-E3 seul « À toi » est déplié : ${m.visibles.join(', ')}`);
    verifier(m.anneau !== 'absent' && parseFloat(m.anneau) < 125, `D5-E4 l’anneau se remplit à l’ouverture (dashoffset ${m.anneau})`);
    verifier(m.v4, 'D5-E5 la page est en style v4');
    verifier(!(await debordement(pg, '.dos4-page .dossier4, .dos4-page .titre')).length, 'D5-E6 rien ne déborde');
    await pg.click('.dos4-page [data-pli="en_attente"]'); await pg.waitForTimeout(300);
    verifier(/Attend Société Exemple depuis 6 jours/.test(await texte(pg, '#g-en_attente')), `D5-E7 « En attente » se déplie : « ${await texte(pg, '#g-en_attente')} »`);
    await pg.screenshot({ path: path.join(DOSSIER, 'dossiers.png') });
    // fiche d'un dossier : tâches (retard d'abord), attente, déjà fait ; focus sur le titre ; liste derrière inerte
    await pg.click('.dos4-page .dossier4[data-dossier="' + DA + '"]'); await pg.waitForSelector('.dos4 #dossier-titre:not([aria-busy])', { timeout: 8000 }); await pg.waitForTimeout(700);
    const f = await pg.evaluate(() => ({
      titre: document.querySelector('.dos4 #dossier-titre')?.innerText,
      ids: [...document.querySelectorAll('.dos4 .afaire-liste > .tache')].map((li) => li.dataset.id),
      att: document.querySelector('.dos4 .attente4')?.innerText.replace(/\s+/g, ' '),
      deja: /Étape inventée déjà faite/.test(document.querySelector('.dos4')?.innerText || ''),
      ensuite: /La prochaine chose à faire Étape inventée en retard/.test((document.querySelector('.dos4 .groupe')?.innerText || '').replace(/\s+/g, ' ')),
      focus: document.activeElement?.id, inert: !!document.querySelector('#contenu')?.closest('[inert]')
    }));
    verifier(f.titre === 'Dossier inventé A' && f.focus === 'dossier-titre', `D5-F1 fiche : « ${f.titre} », focus ${f.focus}`);
    verifier(f.ids.join(',') === 't2,t1' && f.ensuite, `D5-F2 tâches retard d’abord (${f.ids.join(',')}), « La prochaine chose à faire » ${f.ensuite}`);
    verifier(await pg.evaluate(() => { const d = document.querySelector('.dos4 .d-notes'); return !!d && !d.open && !d.querySelector('.note').checkVisibility({ contentVisibilityAuto: true }); }), 'C146 : notes de Claude repliées');
    verifier(/Agence Test/.test(f.att || '') && f.deja, `D5-F3 attente « ${f.att} », déjà fait ${f.deja}`);
    verifier(f.inert, 'D5-F4 page entière : la liste derrière est inerte');
    await pg.screenshot({ path: path.join(DOSSIER, 'fiche-dossier.png') });
    // carte dépliée d'une tâche du dossier (façon Things)
    await pg.click('.dos4 .tache[data-id="t1"] .corps'); await pg.waitForTimeout(400);
    verifier(!!(await pg.$('.dos4 .tache.ouverte [data-p="fait"]')), 'D5-F5 toucher une tâche du dossier déplie sa carte');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    verifier(!!(await pg.$('.dos4')) && !(await pg.$('.dos4 .tache.ouverte')), 'D5-F6 Échap ferme d’abord la carte, la fiche reste');
    // Fait appuyé deux fois : un seul envoi ; Annuler remet
    monde.journal.length = 0;
    await pg.evaluate(() => { const c = document.querySelector('.dos4 .tache[data-id="t1"] .case'); c.click(); setTimeout(() => c.click(), 80); });
    await pg.waitForTimeout(700);
    verifier(actions('faite').length === 1, `D5-F7 Fait deux fois : ${actions('faite').length} envoi`);
    verifier(!/Journée finie/.test(await texte(pg, 'body')), 'D5-F8 jamais « Journée finie » dans un dossier');
    await pg.click('#t-annuler'); await pg.waitForTimeout(900);
    verifier(actions('annuler').length === 1 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'ouverte', 'D5-F9 Annuler remet la tâche');
    // Dossier fini puis Annuler dans les 4 s : rien n'est envoyé
    monde.journal.length = 0;
    await pg.click('.dos4 [data-finir]'); await pg.waitForTimeout(500); await pg.click('#t-annuler'); await pg.waitForTimeout(4600);
    verifier(actions('dossier_fini').length === 0, `D5-F10 Dossier fini annulé : ${actions('dossier_fini').length} envoi`);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);
    const apres = await pg.evaluate(() => ({ ouverte: !!document.querySelector('.dos4'), inert: !!document.querySelector('#contenu')?.closest('[inert]'), focus: document.activeElement?.dataset?.dossier || '' }));
    verifier(!apres.ouverte && !apres.inert && apres.focus, `D5-F11 Échap ferme la fiche, le focus revient sur le dossier (${JSON.stringify(apres)})`);
    verifier(!err.length, `Dossiers : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // Dossier fini envoyé après 4 s ; ordinateur : la fiche s'ouvre à droite, la liste reste lisible
    await nouveauMonde(); const { cx, pg, err } = await ouvrir({ vue: { width: 1280, height: 860 } });
    await versDossiers(pg);
    await pg.click('.dos4-page .dossier4[data-dossier="' + DA + '"]'); await pg.waitForSelector('.dos4 [data-finir]', { timeout: 8000 }); await pg.waitForTimeout(500);
    const cote = await pg.evaluate(() => ({ cote: document.querySelector('.dos4')?.classList.contains('cote'), inert: !!document.querySelector('#contenu')?.closest('[inert]'), x: document.querySelector('.dos4')?.getBoundingClientRect().left }));
    verifier(cote.cote && !cote.inert && cote.x > 600, `D5-F12 ordinateur : fiche à droite (${JSON.stringify(cote)})`);
    await pg.screenshot({ path: path.join(DOSSIER, 'dossier-ordinateur.png') });
    monde.journal.length = 0;
    await pg.click('.dos4 [data-finir]'); await pg.waitForTimeout(5200);
    verifier(actions('dossier_fini').length === 1, `D5-F13 Dossier fini envoyé une fois après 4 s (${actions('dossier_fini').length})`);
    verifier((await monde.base.un('qg_relances', 'id', 'r2')).statut === 'fermee' && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'ouverte', 'D5-F14 attente fermée, tâches jamais fermées');
    verifier(!err.length, `Ordinateur : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // DON1 : fiches pas copiées : « ? » sur l'accueil et message clair sur la page ; sombre et texte grand : rien ne déborde
    await nouveauMonde({ copiees: false }); const { cx, pg, err } = await ouvrir({ theme: 'dark', reglages: { apparence: 'sombre', taille: 26 } });
    verifier(/Dossiers\s*\?/.test(await texte(pg, '.a4 .carte.acces [data-vue="projets"]')), 'D5-E8 fiches illisibles : « Dossiers ? », jamais 0');
    await versDossiers(pg);
    verifier(/\? en cours/.test(await texte(pg, '.dos4-page .titre')) && /pas encore copiés/.test(await texte(pg, '.dos4-page [role="alert"]')), 'D5-E9 page : « ? en cours » et message en clair');
    await nouveauMonde();
    await pg.click('.dos4-page [data-actualiser-page]'); await pg.waitForSelector('.dos4-page .dossier4', { timeout: 8000 }); await pg.waitForTimeout(500);
    verifier(!(await debordement(pg, '.dos4-page .dossier4, .dos4-page .titre')).length, 'D5-E10 sombre, texte agrandi : rien ne déborde');
    await pg.screenshot({ path: path.join(DOSSIER, 'dossiers-sombre-grand.png') });
    verifier(!err.length, `Sombre : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // É4 : la question en grand (fausse question, réponse jamais passée au cœur)
    await nouveauMonde(); monde.question = QUESTION; const { cx, pg, err } = await ouvrir({ tz: 'Asia/Bangkok' });
    await pg.click('.a4 [data-ouvrir-q]'); await pg.waitForSelector('.q4 #question-titre', { timeout: 5000 }); await pg.waitForTimeout(500);
    const q = await pg.evaluate(() => ({ etapes: document.querySelector('.q4 .q-etapes')?.innerText, titre: document.querySelector('.q4 .q-grand')?.innerText, champs: [...document.querySelectorAll('.q4 .champ small')].map((x) => x.innerText), lien: document.querySelector('.q4 .lien')?.innerText.trim(), focus: document.activeElement?.id, inert: !!document.querySelector('#contenu')?.closest('[inert]'), pied: document.querySelector('.q4 .pied')?.getBoundingClientRect().bottom <= innerHeight + 1 }));
    verifier(/Question 1 sur 2/.test(q.etapes) && /devis inventé/.test(q.titre) && q.focus === 'question-titre', `Q-E1 « ${q.etapes} », « ${q.titre} », focus ${q.focus}`);
    verifier(q.champs.join('|') === 'De|Quoi|Si tu dis Oui|Si tu dis Non' && q.lien === 'Ouvrir le document', `Q-E2 champs ${q.champs.join(', ')} ; lien « ${q.lien} »`);
    verifier(q.inert && q.pied, `Q-E3 page entière (accueil inerte ${q.inert}), Oui / Non visibles en bas (${q.pied})`);
    await pg.screenshot({ path: path.join(DOSSIER, 'question.png') });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    verifier(!(await pg.$('.q4')) && (await pg.evaluate(() => document.activeElement?.hasAttribute('data-ouvrir-q'))), 'Q-E4 Échap ferme, le focus revient sur « En savoir plus »');
    await pg.click('.a4 [data-ouvrir-q]'); await pg.waitForSelector('.q4 .pied'); await pg.waitForTimeout(300);
    monde.journal.length = 0;
    await pg.evaluate(() => { const x = document.querySelector('.q4 .pied [data-choix="pas claire"]'); x.click(); setTimeout(() => x.click(), 80); });
    await pg.waitForTimeout(1200);
    const rep = actions('repondre');
    verifier(rep.length === 1 && rep[0].choix === 'pas claire' && rep[0].id === 'q-inventee', `Q-E5 un seul envoi « pas claire » (${JSON.stringify(rep)}) ; faux serveur, rien passé au cœur`);
    verifier(!(await pg.$('.q4')), 'Q-E6 la question se ferme après la réponse');
    verifier(!err.length, `Question : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
} finally { await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close(); }

console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); }
console.log('Tout est bon.');
process.exit(0);
