// Lot 8 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-lot8.mjs [dossier des captures]
// L'ordinateur (ECR19, spec É9, maquette v4 écran 18, décision C75) : toutes les pages v4 à 1 440 × 900, 1 000 × 800 et // inventé
// 999 × 800 (F-E14), sans et avec fiche ouverte, en clair et en sombre avec le texte agrandi (200 %). On vérifie : deux
// colonnes dès 1 000 px (la liste à gauche, la fiche ou la colonne de l'accueil à droite), rien ne se superpose (onglets dès
// 1 100 px compris), aucun défilement horizontal, la liste ne bouge pas quand une fiche s'ouvre, une seule fiche à la fois,
// Échap, « Retour » de la fiche et « Retour » de la page ferment la fiche quel que soit son type (tâche, attente, dossier,
// question). Vrai code de l'écran (public/) et vrai cœur (api/_coeur) sur une base en mémoire ; données inventées, aucun réseau ;
// aucune réponse n'est envoyée à la question. Harnais repris de tests/ecrans-lot5.mjs et tests/ecrans-lot6.mjs.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { lireVue, agir, lecteurs } from '../api/_coeur/api.js';
import { lecteursAgenda } from '../api/_coeur/agendaVue.js';
import { ajouterJours } from '../api/_coeur/dates.js';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-lot8');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [];
lecteurs.projets = async () => { throw new Error('Notion ne doit jamais être lu'); };
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});
lecteurs.outlook = async () => ({ lire: async () => ({ statut: 404 }), ecrire: async () => ({ statut: 404 }) });

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const demain = ajouterJours(auj, 1);
const maintenant = new Date().toISOString();
const DA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const fiche = (id, titre) => ({ id, url: null, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: false } } });
const QUESTION = { id: 'q-inventee', titre: 'As-tu déjà reçu le devis inventé ?', qui: 'Société Exemple', objet: 'Devis inventé', quand: '04/12', oui: 'Je ferme l’attente.', non: 'Je prépare une relance.', choix: ['Oui', 'Non'] };
let monde;
const nouveauMonde = async () => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: auj, dossier_id: DA, cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Étape inventée en retard', date: ajouterJours(auj, -2), dossier_id: DA, cree_le: maintenant },
      { id: 't3', statut: 'ouverte', titre: 'Tâche inventée sans dossier, avec un titre assez long pour tenir sur deux lignes', date: auj, cree_le: maintenant },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant }
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -6), prochaine: ajouterJours(auj, 3), version: 1, cree_le: maintenant, source: 'tri' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(auj, -1), prochaine: ajouterJours(auj, 3), dossier_id: DA, version: 1, cree_le: maintenant, source: 'tri' }
    ],
    qg_historique: [
      { id: 'h1', table_nom: 'qg_taches', element_id: 'tx', action: 'fait_seul', avant: { date: ajouterJours(auj, -9) }, apres: { titre: 'Tâche inventée rangée toute seule', retard: 9 }, quand: maintenant }
    ]
  });
  await base.etatEcrire('fiches:import', { le: maintenant, importees: 2 });
  await base.etatEcrire('fiche:' + DA, fiche(DA, 'Dossier inventé A'));
  await base.etatEcrire('fiche:b-2', fiche('b-2', 'Dossier inventé qui attend'));
  lecteursAgenda.rdv = async (debut, fin) => ({ evenements: [{ id: 'e1', titre: 'Visite inventée', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false }].filter((e) => e.debut.slice(0, 10) >= debut && e.debut.slice(0, 10) <= fin), agenda: 'ok' });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [] };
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
      let r;
      if (a && a.action === 'repondre') r = { ok: true, message: 'Noté (faux serveur : rien n’est passé au cœur)' }; // jamais une vraie réponse
      else r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [QUESTION], questions_en_attente: 1, manque: [], alertes_robots: ['Alerte inventée : la box a redémarré cette nuit'] };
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
let nbOk = 0;
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); else nbOk++; console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };

// les pages v4 : comment y aller depuis l'accueil, ce qu'on attend, et la fiche qu'on peut y ouvrir
const PAGES = {
  jour: { pret: '#contenu .a4 .journee', fiche: 'tache' },
  faire: { clic: '.a4 .carte.acces [data-vue="faire"]', pret: '#contenu .tout4:not(.charge)', fiche: 'tache' },
  attends: { clic: '.a4 .carte.acces [data-attends]', pret: '#contenu .attends4:not(.charge)', fiche: 'attente' },
  rdv: { clic: '.a4 .carte.acces [data-vue="rdv"]', pret: '#contenu .agenda4:not(.charge):not(.date4)', fiche: null },
  date: { clic: '.a4 .carte.acces [data-vue="rdv"]', puis: `.agenda4 .semaine [data-date="${auj}"]`, pret: '#contenu .date4:not(.charge)', fiche: 'tache' },
  projets: { clic: '.a4 .carte.acces [data-vue="projets"]', pret: '#contenu .dos4-page:not(.charge)', fiche: 'dossier' },
  reponses: { clic: '.a4 .carte.acces [data-reponses]', pret: '#contenu .reponses6:not(.charge)', fiche: null },
  asavoir: { clic: '.a4 .ligne-bleue', pret: '#contenu .asavoir6:not(.charge)', fiche: null },
  faitseul: { clic: '.a4 .carte.acces [data-vue="faitseul"]', pret: '#contenu .faitseul6:not(.charge)', fiche: null }
};
const b = await pw.chromium.launch();
const contexte = async (vue, sombreGrand) => {
  const cx = await b.newContext({ viewport: vue, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: sombreGrand ? 'dark' : 'light' });
  await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), sombreGrand ? { apparence: 'sombre', taille: 200 } : {});
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  return { cx, pg, err };
};
const aller = async (pg, nom) => {
  const p = PAGES[nom];
  await pg.goto(URL_); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(700);
  // 2e relecture C80 : le lien de l'accueil peut encore bouger (animation d'ouverture) : on attend qu'il soit visible, et un clic resté sans effet est relancé une fois
  if (p.clic) { await pg.waitForSelector(p.clic, { state: 'visible', timeout: 15000 }); await pg.click(p.clic, { timeout: 8000 }).catch(() => pg.waitForTimeout(500).then(() => pg.click(p.clic, { timeout: 8000 }))); await pg.waitForTimeout(300); }
  if (p.puis) { await pg.waitForSelector('#contenu .agenda4:not(.charge)', { timeout: 15000 }); await pg.waitForTimeout(400); await pg.click(p.puis); }
  await pg.waitForSelector(p.pret, { timeout: 15000 }); await pg.waitForTimeout(900);
};
// ouvre une fiche du type donné depuis la page affichée ; rend le sélecteur de la fiche ouverte
const ouvrirFiche = async (pg, genre) => {
  if (genre === 'tache') {
    await pg.click('#contenu .tache[data-id="t3"] .corps'); await pg.waitForTimeout(350);
    await pg.click('#contenu .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.fiche4 [data-fait]', { timeout: 8000 });
  } else if (genre === 'attente') {
    await pg.click('#contenu .attente4[data-id="r1"] .corps'); await pg.waitForTimeout(350);
    await pg.click('#contenu .attente4.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-recu]', { timeout: 8000 });
  } else if (genre === 'dossier') {
    await pg.click(`#contenu .dossier4[data-dossier="${DA}"]`); await pg.waitForSelector('.dos4 #dossier-titre:not([aria-busy])', { timeout: 8000 });
  } else if (genre === 'question') {
    await pg.click('#contenu [data-ouvrir-q]'); await pg.waitForSelector('.q4 #question-titre', { timeout: 8000 });
  }
  await pg.waitForTimeout(600);
};
// mesures : défilement horizontal, rectangles de la liste, de la colonne de droite (fiche ou colonne de l'accueil), des onglets
const mesurer = (pg) => pg.evaluate(() => {
  const r = (e) => { if (!e) return null; const x = e.getBoundingClientRect(); return x.width && x.height ? { g: Math.round(x.left), d: Math.round(x.right), h: Math.round(x.top), w: Math.round(x.width) } : null; };
  const vu = (e) => e && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' ? e : null;
  const fiches = [...document.querySelectorAll('.fiche4')];
  const cote = document.querySelector('#contenu .a4-cote');
  return {
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    liste: r(document.querySelector('#contenu > .a4')), largeur: document.documentElement.clientWidth,
    fiche: r(fiches[fiches.length - 1]), fiches: fiches.map((f) => f.className.replace(/\ba4 fiche4 /, '')), cote: r(vu(cote) && getComputedStyle(cote).display !== 'contents' ? cote : null),
    question: r(document.querySelector('#contenu .a4-q')), onglets: r(vu(document.querySelector('#onglets'))),
    ouvertes: document.querySelectorAll('.fiche4.cote:not(.dos4)').length, vue: document.body.className,
    retour: !!document.querySelector('#contenu [data-retour]'), grand: document.documentElement.classList.contains('grand')
  };
});
const recouvre = (a, c) => a && c && a.d > c.g + 1 && c.d > a.g + 1;

const TAILLES = [{ width: 1440, height: 900 }, { width: 1000, height: 800 }, { width: 999, height: 800 }];
try {
  for (const vue of TAILLES) {
    for (const sombreGrand of [false, true]) {
      const deux = vue.width >= 1000, mode = `${vue.width}${sombreGrand ? ' sombre 200 %' : ''}`;
      const { cx, pg, err } = await contexte(vue, sombreGrand);
      for (const [nom, p] of Object.entries(PAGES)) {
        await nouveauMonde();
        await aller(pg, nom);
        const m = await mesurer(pg);
        const cap = `${nom}-${vue.width}${sombreGrand ? '-sombre-grand' : ''}`;
        await pg.screenshot({ path: path.join(DOSSIER, cap + '.png') });
        verifier(!m.deborde, `${mode} ${nom} : aucun défilement horizontal`);
        verifier(!sombreGrand || m.grand, `${mode} ${nom} : texte agrandi actif`);
        if (deux) {
          verifier(m.liste && m.liste.d <= m.largeur - Math.min(440, vue.width * 0.42) + 1, `${mode} ${nom} : la liste reste à gauche (bord droit ${m.liste && m.liste.d})`);
          verifier(!recouvre(m.liste, m.onglets), `${mode} ${nom} : la liste ne passe pas sous les onglets${m.onglets ? ` (onglets 0-${m.onglets.d}, liste dès ${m.liste.g})` : ''}`);
          if (vue.width < 1100) verifier(!m.onglets, `${mode} ${nom} : pas d’onglets sous 1 100 px`);
          else verifier(!!m.onglets, `${mode} ${nom} : onglets à gauche dès 1 100 px`);
          if (nom === 'jour') verifier(m.cote && m.question && m.question.g >= m.liste.d && !recouvre(m.liste, m.cote), `${mode} accueil : question du jour, « À savoir » et accès dans la colonne de droite (écran 18)`);
        } else {
          verifier(!m.cote && (nom !== 'jour' || (m.question && m.question.g < m.liste.d)), `${mode} ${nom} : écran du téléphone (une colonne, F-E14)`);
        }
        const genres = [p.fiche, nom === 'jour' ? 'question' : null].filter(Boolean);
        for (const genre of genres) {
          await ouvrirFiche(pg, genre);
          const f = await mesurer(pg);
          await pg.screenshot({ path: path.join(DOSSIER, `${cap}-fiche-${genre}.png`) });
          verifier(!f.deborde, `${mode} ${nom} + fiche ${genre} : aucun défilement horizontal`);
          if (deux) {
            verifier(f.fiches.length === 1 && /\bcote\b/.test(f.fiches[0]), `${mode} ${nom} + fiche ${genre} : une seule fiche, à droite (${f.fiches.join(' | ')})`);
            verifier(f.fiche && f.liste && !recouvre(f.liste, f.fiche) && !recouvre(f.fiche, f.onglets), `${mode} ${nom} + fiche ${genre} : rien ne se superpose (liste ${f.liste && f.liste.g}-${f.liste && f.liste.d}, fiche ${f.fiche && f.fiche.g}-${f.fiche && f.fiche.d})`);
            verifier(f.liste && m.liste && f.liste.g === m.liste.g && f.liste.d === m.liste.d, `${mode} ${nom} + fiche ${genre} : la liste ne bouge pas`);
            if (nom === 'jour') verifier(!f.cote, `${mode} accueil + fiche ${genre} : la fiche prend la place de la colonne de l’accueil`);
          } else {
            verifier(f.fiches.length === 1 && /\bpage\b/.test(f.fiches[0]) && f.fiche && f.fiche.g <= 0 && f.fiche.w >= vue.width - 20, `${mode} ${nom} + fiche ${genre} : page entière comme sur le téléphone (${f.fiches.join(' | ')})`);
          }
          // Échap ferme la fiche, quel que soit son type ; puis « Retour » de la fiche ; puis « Retour » de la page (ordinateur)
          await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
          verifier(!(await pg.$('.fiche4')), `${mode} ${nom} : Échap ferme la fiche ${genre}`);
          await ouvrirFiche(pg, genre);
          await pg.click('.fiche4 .nav [data-fermer]'); await pg.waitForTimeout(500);
          verifier(!(await pg.$('.fiche4')), `${mode} ${nom} : « Retour » de la fiche ${genre} la ferme`);
          if (deux && f.retour) {
            await ouvrirFiche(pg, genre);
            await pg.click('#contenu [data-retour]'); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(500);
            verifier(!(await pg.$('.fiche4')) && (await pg.evaluate(() => document.body.classList.contains('v-jour') && !/fiche-cote|dossier-cote|question-cote/.test(document.body.className))),
              `${mode} ${nom} : « Retour » de la page ferme la fiche ${genre} et revient à l’accueil`);
            await aller(pg, nom);
          }
        }
      }
      verifier(!err.length, `${mode} : aucune erreur JavaScript ${err.join(' | ')}`);
      await cx.close();
    }
  }
  {
    // une seule fiche à la fois (1 440 px) : une attente ouverte depuis Tout voir remplace la fiche d'une tâche ; dans un dossier, // inventé
    // la fiche d'une tâche s'ouvre par-dessus la fiche du dossier, Échap ferme la tâche puis le dossier ; changer de page ferme tout
    await nouveauMonde();
    const { cx, pg, err } = await contexte({ width: 1440, height: 900 }, false);
    await aller(pg, 'faire');
    await ouvrirFiche(pg, 'tache');
    await pg.click('#contenu .tache[data-id="r1"] .corps').catch(() => {}); await pg.waitForTimeout(350);
    if (await pg.$('#contenu .tache.ouverte[data-id="r1"] [data-p="fiche"]')) {
      await pg.click('#contenu .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.attente-fiche [data-recu]', { timeout: 8000 }); await pg.waitForTimeout(500);
      const f = await mesurer(pg);
      verifier(f.fiches.length === 1 && /attente-fiche/.test(f.fiches[0]), `une seule fiche : l’attente remplace la tâche (${f.fiches.join(' | ')})`);
    } else verifier(true, 'une seule fiche : aucune attente dans Tout voir aujourd’hui (rien à comparer)');
    await aller(pg, 'projets');
    await ouvrirFiche(pg, 'dossier');
    await pg.click('.dos4 .tache[data-id="t1"] .corps'); await pg.waitForTimeout(350);
    await pg.click('.dos4 .tache.ouverte [data-p="fiche"]'); await pg.waitForSelector('.fiche4:not(.dos4) [data-fait]', { timeout: 8000 }); await pg.waitForTimeout(500);
    const d = await mesurer(pg);
    verifier(d.fiches.length === 2 && d.ouvertes === 1, `dossier + tâche : la tâche par-dessus le dossier (${d.fiches.join(' | ')})`);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    const d1 = await mesurer(pg);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    const d2 = await mesurer(pg);
    verifier(d1.fiches.length === 1 && /dos4/.test(d1.fiches[0]) && d2.fiches.length === 0, `Échap ferme la tâche, puis le dossier (${d1.fiches.join(' | ')} → ${d2.fiches.length})`);
    await ouvrirFiche(pg, 'dossier');
    await pg.click('#onglets [data-vue="jour"]'); await pg.waitForSelector('#contenu .a4 .journee', { timeout: 15000 }); await pg.waitForTimeout(500);
    const j = await mesurer(pg);
    verifier(!j.fiches.length && !!j.cote, `changer de page par les onglets ferme la fiche du dossier ; la colonne de l’accueil revient (${j.fiches.length})`);
    await ouvrirFiche(pg, 'question');
    await ouvrirFiche(pg, 'tache');
    const q = await mesurer(pg);
    verifier(q.fiches.length === 1 && !/q4/.test(q.fiches[0]), `la fiche d’une tâche remplace la question en grand (${q.fiches.join(' | ')})`);

    // relecture du lot 8 : cocher dans la liste la tâche dont la fiche est ouverte à droite ferme la fiche (un seul « faite »)
    await nouveauMonde();
    await aller(pg, 'faire');
    await ouvrirFiche(pg, 'tache');
    await pg.click('#contenu .tache[data-id="t3"] .case'); await pg.waitForTimeout(800);
    const c = await mesurer(pg);
    verifier(!c.fiches.length && !/fiche-cote|fiche-page/.test(c.vue), `coche dans la liste : la fiche de la tâche se ferme (${c.fiches.join(' | ')})`);
    await pg.waitForTimeout(4800);
    const faites = monde.journal.filter((x) => x.action === 'faite' && x.id === 't3').length;
    verifier(faites === 1, `coche dans la liste : un seul « faite » envoyé (${faites})`);
    // redimensionner avec une fiche ouverte : passer sous 1 000 px la ferme ; rouverte, elle prend la page entière
    await nouveauMonde();
    await aller(pg, 'faire');
    await ouvrirFiche(pg, 'tache');
    await pg.setViewportSize({ width: 999, height: 800 }); await pg.waitForTimeout(600);
    const r1 = await mesurer(pg);
    verifier(!r1.fiches.length && !/fiche-cote|fiche-page/.test(r1.vue) && !r1.deborde, `passer à 999 px ferme la fiche ouverte à droite (${r1.fiches.join(' | ')})`);
    await ouvrirFiche(pg, 'tache');
    const r2 = await mesurer(pg);
    verifier(r2.fiches.length === 1 && /\bpage\b/.test(r2.fiches[0]), `rouverte à 999 px : page entière (${r2.fiches.join(' | ')})`);
    await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(600);
    const r3 = await mesurer(pg);
    verifier(!r3.fiches.length && !(await pg.evaluate(() => [...document.body.children].some((x) => x.inert))), `repasser à 1 440 px ferme la fiche en page, rien ne reste inerte (${r3.fiches.join(' | ')})`); // inventé
    verifier(!monde.journal.some((x) => x.action === 'repondre'), 'aucune réponse envoyée à la question');
    verifier(!err.length, `une seule fiche : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // J'attends au téléphone (390 px) : le titre de chaque attente se voit, la colonne du texte a une largeur
    await nouveauMonde();
    const { cx, pg, err } = await contexte({ width: 390, height: 844 }, false);
    await aller(pg, 'attends');
    const t = await pg.evaluate(() => [...document.querySelectorAll('#contenu .attends4 .attente4')].map((li) => {
      const c = li.querySelector('.corps'), x = li.querySelector('.corps .t');
      const rc = c ? c.getBoundingClientRect() : { width: 0 }, rx = x ? x.getBoundingClientRect() : { width: 0, height: 0 };
      return { w: Math.round(rc.width), t: x ? x.textContent : '', vu: rx.width > 0 && rx.height > 0 && getComputedStyle(x).visibility !== 'hidden' };
    }));
    await pg.screenshot({ path: path.join(DOSSIER, 'attends-390.png') });
    verifier(t.length === 2 && t.every((x) => x.w > 0 && x.vu && x.t), `J’attends au téléphone : titres visibles, .corps large (${t.map((x) => `${x.t} ${x.w} px`).join(' | ')})`);
    verifier(!err.length, `J’attends au téléphone : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // C80 (ECR19, ECR20 point 7) : fiche ouverte à droite (1 200 px), la fenêtre passe à 900 px : la fiche se ferme et le focus
    // clavier revient sur la ligne qui l'avait ouverte, comme Échap ou ✕ (tâche, puis attente)
    for (const [genre, ligne] of [['tache', '.tache[data-id="t3"]'], ['attente', '.attente4[data-id="r1"]']]) {
      await nouveauMonde();
      const { cx, pg, err } = await contexte({ width: 1200, height: 800 }, false);
      await aller(pg, genre === 'tache' ? 'faire' : 'attends');
      await ouvrirFiche(pg, genre);
      const avant = await mesurer(pg);
      await pg.setViewportSize({ width: 900, height: 800 }); await pg.waitForTimeout(600);
      const f = await pg.evaluate((sel) => { const a = document.activeElement; return { ligne: !!(a && a.closest && a.closest('#contenu ' + sel)), quoi: a ? `${a.tagName}.${a.className}` : 'rien', fiches: document.querySelectorAll('.fiche4').length }; }, ligne);
      verifier(avant.fiches.length === 1 && f.fiches === 0 && f.ligne, `C80 1 200 → 900 px : fiche ${genre} fermée, le focus revient sur sa ligne (${f.quoi})`);
      verifier(!err.length, `C80 focus ${genre} : aucune erreur JavaScript ${err.join(' | ')}`);
      await cx.close();
    }
  }
  {
    // C80 : de 1 100 à 1 316 px, la colonne des onglets s'élargit avec la fenêtre ; la liste ne saute plus (avant : 206 px d'un coup)
    const { cx, pg, err } = await contexte({ width: 1099, height: 800 }, false);
    for (const nom of ['jour', 'faire']) {
      await nouveauMonde();
      await aller(pg, nom);
      const g = {};
      for (const w of [1099, 1100, 1101, 1149, 1150, 1316, 1440]) {
        await pg.setViewportSize({ width: w, height: 800 }); await pg.waitForTimeout(150);
        g[w] = await pg.evaluate(() => {
          const o = document.querySelector('#onglets'), l = document.querySelector('#contenu > .a4').getBoundingClientRect();
          const vu = getComputedStyle(o).display !== 'none' && getComputedStyle(o).visibility !== 'hidden';
          return { l: Math.round(l.left), w: Math.round(l.width), o: vu ? Math.round(o.getBoundingClientRect().width) : 0 };
        });
      }
      const pas = [[1099, 1100], [1100, 1101], [1149, 1150]].map(([a, c]) => Math.abs(g[c].l - g[a].l));
      verifier(pas.every((x) => x <= 2), `C80 ${nom} : la liste glisse sans saut autour de 1 100 px (écarts ${pas.join(', ')} px ; gauche ${[1099, 1100, 1101, 1149, 1150].map((w) => g[w].l).join(' → ')})`);
      verifier(g[1099].o === 0 && g[1100].o === 0 && g[1149].o === 0 && g[1150].o === 50 && g[1316].o === 216 && g[1440].o === 216, `C80 ${nom} : onglets cachés sous 1 150 px, puis 50 → 216 px (${[1100, 1150, 1316, 1440].map((w) => g[w].o).join(', ')})`);
      verifier(g[1316].l === 226 && g[1440].l === 288 && g[1440].w === 640 && g[1099].l === 10 && g[1099].w === 640, `C80 ${nom} : états extrêmes inchangés (999-1099 px : liste à 10 ; 1 316 px : 226 ; 1 440 px : 288, 640 px de large)`); // inventé
    }
    verifier(!err.length, `C80 onglets : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
  {
    // C80 (ECR20 point 5) : au téléphone (375 px), balayer vers la droite depuis les 24 premiers px d'une page = la flèche retour ;
    // hors de la bande, c'est le balayage d'une ligne ; rien à la souris ; rien avec les animations réduites ; la fiche aussi
    const toucher = async (cx, pg, x0, x1, y, pendant = null) => {
      const cdp = await cx.newCDPSession(pg);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y }] }); await pg.waitForTimeout(16); if (i === 4 && pendant) await pendant(); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach(); await pg.waitForTimeout(700);
    };
    const telephone = async (reduit) => {
      const cx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', reducedMotion: reduit ? 'reduce' : 'no-preference' });
      const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
      await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
      return { cx, pg, err };
    };
    const ou = (pg) => pg.evaluate(() => ({ accueil: document.body.classList.contains('v-jour'), tout: !!document.querySelector('#contenu .tout4:not(.charge)'), fiches: document.querySelectorAll('.fiche4').length }));
    const yLigne = (pg) => pg.evaluate(() => { const r = document.querySelector('#contenu .tache[data-id="t3"] .tache-in').getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
    await nouveauMonde();
    const { cx, pg, err } = await telephone(false);
    await aller(pg, 'faire');
    let y = await yLigne(pg);
    await toucher(cx, pg, 22, 300, y); // part de la zone commune (bande du bord ET ligne, x entre 20 et 24 px) : relecture C80 F8
    let o = await ou(pg);
    const fait = monde.journal.some((x) => x.action === 'faite');
    verifier(o.accueil && !o.tout && !fait, `C80 375 px : balayer depuis le bord gauche de Tout voir revient à l’accueil, la ligne touchée n’est pas faite (accueil ${o.accueil})`);
    await aller(pg, 'faire');
    await toucher(cx, pg, 40, 330, 300); // hors de la bande : pas de retour
    o = await ou(pg);
    verifier(o.tout && !o.accueil, 'C80 375 px : un balayage qui part à 40 px ne fait pas retour');
    await pg.mouse.move(4, 300); await pg.mouse.down(); await pg.mouse.move(300, 300, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(600);
    o = await ou(pg);
    verifier(o.tout && !o.accueil, 'C80 375 px : à la souris, rien');
    y = await yLigne(pg);
    await toucher(cx, pg, 120, 360, y); // le balayage d'une ligne, hors de la bande, marche toujours (droite = Fait)
    const partie = await pg.evaluate(() => { const li = document.querySelector('#contenu .tache[data-id="t3"]'); return !li || li.classList.contains('partie') || li.classList.contains('faite'); });
    verifier(partie && (await ou(pg)).tout, 'C80 375 px : hors de la bande, balayer une ligne vers la droite la fait toujours');
    await nouveauMonde();
    await aller(pg, 'faire');
    await ouvrirFiche(pg, 'tache');
    await toucher(cx, pg, 6, 300, 400);
    o = await ou(pg);
    verifier(o.fiches === 0 && o.tout, `C80 375 px : balayer depuis le bord ferme la fiche d’une tâche, Tout voir reste (${o.fiches} fiche)`);
    // relecture C80 (M1) : pendant le geste, la page suit le doigt mais le + fixe ne bouge pas (avant : transform sur #contenu, + sous l'écran)
    await nouveauMonde();
    await aller(pg, 'faire');
    const rect = (sel) => pg.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top) }; }, sel);
    const plus0 = await rect('#contenu .a4 .plus'), titre0 = await rect('#contenu .tout4 .nav');
    let plus1 = null, titre1 = null;
    await toucher(cx, pg, 6, 106, 300, async () => { plus1 = await rect('#contenu .a4 .plus'); titre1 = await rect('#contenu .tout4 .nav'); });
    verifier(plus1 && plus1.x === plus0.x && plus1.y === plus0.y && titre1.x > titre0.x + 20, `C80 M1 375 px : pendant le geste, la page glisse (${titre0.x} → ${titre1 && titre1.x}) et le + ne bouge pas (${JSON.stringify(plus0)} → ${JSON.stringify(plus1)})`);
    verifier((await ou(pg)).tout, 'C80 M1 375 px : un geste court (moins d’un tiers) ne fait pas retour');
    verifier(await pg.evaluate(() => !document.getElementById('contenu').style.left && !document.getElementById('contenu').style.position && !document.getElementById('contenu').style.transform), 'C80 M1 : la page est remise en place après le geste');
    // relecture C80 (M3) : un geste qui part d'une zone de saisie, ou pendant une saisie, ne fait jamais retour
    await pg.evaluate(() => document.querySelector('#contenu .tout4 .nav').insertAdjacentHTML('afterend', '<div class="rp-modif essai-c80"><textarea class="rp-texte" style="margin:0;width:100%"></textarea></div><input class="essai-c80b" style="margin-left:60px">'));
    const yTexte = await pg.evaluate(() => { const r = document.querySelector('.essai-c80 textarea').getBoundingClientRect(); return Math.round(r.top + 20); });
    await toucher(cx, pg, 6, 300, yTexte);
    verifier((await ou(pg)).tout, 'C80 M3 375 px : un balayage qui part d’une zone de saisie (réponse en cours de modification) ne fait pas retour');
    await pg.evaluate(() => { document.querySelector('.essai-c80').remove(); document.querySelector('.essai-c80b').focus(); });
    await toucher(cx, pg, 6, 300, 600);
    verifier((await ou(pg)).tout, 'C80 M3 375 px : pendant une saisie (champ de texte avec le focus), le bord ne fait pas retour');
    await pg.evaluate(() => document.querySelector('.essai-c80b').remove());
    // relecture C80 (F5) : #feuille ouverte, le bord ne fait rien (comme « tirer »)
    await pg.evaluate(() => { document.getElementById('feuille').hidden = false; });
    await toucher(cx, pg, 6, 300, 300);
    verifier((await ou(pg)).tout, 'C80 F5 375 px : quand #feuille est ouverte, le bord ne fait pas retour');
    await pg.evaluate(() => { document.getElementById('feuille').hidden = true; });
    await toucher(cx, pg, 6, 300, 300);
    verifier((await ou(pg)).accueil, 'C80 F5 375 px : feuille refermée, le bord refait retour');
    // relecture C80 (M2) : un geste qui part du bord sur le bandeau de la semaine ne fait qu'une action : le retour (pas de semaine changée)
    await aller(pg, 'rdv');
    const lus = []; const noter = (q) => { if (/vue=agenda/.test(q.url())) lus.push(q.url()); }; pg.on('request', noter);
    const ySem = await pg.evaluate(() => { const r = document.querySelector('#contenu .agenda4 .semaine').getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
    await toucher(cx, pg, 6, 300, ySem);
    pg.off('request', noter);
    verifier((await ou(pg)).accueil && lus.length === 0, `C80 M2 375 px : depuis le bord, sur le bandeau de la semaine, seulement le retour (accueil ${(await ou(pg)).accueil}, lectures de l’agenda ${lus.length})`);
    await aller(pg, 'rdv');
    pg.on('request', noter);
    await toucher(cx, pg, 60, 300, ySem);
    await pg.waitForTimeout(500); pg.off('request', noter);
    verifier(!(await ou(pg)).accueil && lus.length >= 1, `C80 M2 375 px : hors de la bande, glisser le bandeau change toujours de semaine (${lus.length} lecture)`);
    verifier(!err.length, `C80 bord : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
    {
      // 2e relecture C80 (M1) : vrai téléphone émulé (isMobile : la page déborde = elle dézoome). Pendant le geste, le + ne bouge pas
      // et innerHeight ne change pas (avant : 812 → 1 029 px, le + sortait de l'écran) ; fermer une tâche ouverte par-dessus un dossier
      // ne laisse remonter aucun « Transition was aborted »
      await nouveauMonde();
      const m = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
      await m.addInitScript(() => { window.__rejets = []; addEventListener('unhandledrejection', (e) => window.__rejets.push(String(e.reason && (e.reason.message || e.reason)))); });
      const mp = await m.newPage(); const merr = []; mp.on('pageerror', (e) => merr.push(e.message));
      await mp.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
      const erreurs = []; await mp.route('**/api/**op=erreur**', (r) => { erreurs.push(r.request().postData() || ''); r.fulfill({ status: 200, body: '{}' }); });
      await aller(mp, 'faire');
      const mesure = () => mp.evaluate(() => { const r = document.querySelector('#contenu .a4 .plus').getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), h: innerHeight, w: innerWidth }; });
      const avant = await mesure(); let pendant = null;
      await toucher(m, mp, 6, 116, 300, async () => { pendant = await mesure(); });
      verifier(pendant && pendant.x === avant.x && pendant.y === avant.y && pendant.h === avant.h && pendant.w === avant.w, `C80 M1 téléphone émulé (isMobile) : pendant le geste, le + ne bouge pas et innerHeight ne change pas (${JSON.stringify(avant)} → ${JSON.stringify(pendant)})`);
      verifier(await mp.evaluate(() => !document.documentElement.style.overflowX && !document.body.style.overflowX && !document.getElementById('contenu').style.left), 'C80 M1 téléphone émulé : débordement rendu et page remise en place après le geste');
      await toucher(m, mp, 6, 300, 300);
      verifier((await ou(mp)).accueil, 'C80 M1 téléphone émulé : le retour par le bord marche toujours');
      await aller(mp, 'projets');
      await ouvrirFiche(mp, 'dossier');
      await mp.click('.dos4 .tache[data-id="t1"] .corps'); await mp.waitForTimeout(350);
      await mp.click('.dos4 .tache.ouverte [data-p="fiche"]'); await mp.waitForSelector('.fiche4:not(.dos4) [data-fait]', { timeout: 8000 }); await mp.waitForTimeout(500);
      await toucher(m, mp, 6, 300, 400); // fermée par le bord (comme sur l'iPhone), pas par la flèche
      const apresTache = await mp.evaluate(() => [...document.querySelectorAll('.fiche4')].map((f) => f.className).join(' | '));
      verifier(apresTache.split(' | ').length === 1 && /dos4/.test(apresTache), `C80 F12 téléphone : le bord ferme la tâche, le dossier reste (${apresTache})`);
      await toucher(m, mp, 6, 300, 400);
      const rejets = await mp.evaluate(() => window.__rejets);
      const trans = [...rejets, ...merr, ...erreurs].filter((x) => /Transition/i.test(x));
      verifier(!trans.length, `C80 F12 téléphone : fermer une tâche ouverte par-dessus un dossier ne laisse remonter aucune erreur de transition (${trans.join(' | ')})`);
      // 2e relecture C80 : un 2e doigt posé pendant le geste l'annule ; après avoir lâché, la page est remise en place
      await aller(mp, 'faire');
      {
        const cdp = await m.newCDPSession(mp);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 6, y: 300 }] });
        for (let i = 1; i <= 4; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 6 + 15 * i, y: 300 }] }); await mp.waitForTimeout(16); }
        const decale = await mp.evaluate(() => document.getElementById('contenu').style.left);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 66, y: 300 }, { x: 200, y: 500 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 80, y: 300 }, { x: 210, y: 500 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach(); await mp.waitForTimeout(500);
        const st = await mp.evaluate(() => { const c = document.getElementById('contenu').style; return { pos: c.position, left: c.left, ox: document.documentElement.style.overflowX + document.body.style.overflowX }; });
        verifier(decale && !st.pos && !st.left && !st.ox && (await ou(mp)).tout, `C80 téléphone émulé : un 2e doigt pendant le geste l'annule, page remise en place (pendant ${decale}, après ${JSON.stringify(st)})`);
      }
      verifier(!merr.length, `C80 téléphone émulé : aucune erreur JavaScript ${merr.join(' | ')}`);
      await m.close();
    }
    await nouveauMonde();
    const r = await telephone(true);
    await aller(r.pg, 'faire');
    await toucher(r.cx, r.pg, 6, 300, 300);
    o = await ou(r.pg);
    verifier(o.tout && !o.accueil, 'C80 375 px, animations réduites : le bord ne fait rien, la flèche reste');
    await ouvrirFiche(r.pg, 'tache');
    await toucher(r.cx, r.pg, 6, 300, 400);
    o = await ou(r.pg);
    verifier(o.fiches === 1, 'C80 375 px, animations réduites : la fiche ne se ferme pas par le bord');
    verifier(!r.err.length, `C80 bord réduit : aucune erreur JavaScript ${r.err.join(' | ')}`);
    await r.cx.close();
  }
} finally { // b.close() peut rester bloqué sous Windows (comme ecrans-lot5)
  await Promise.race([b.close().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections(); s.close();
}
console.log(`\n${nbOk} ok, ${echecs.length} NON ; captures dans ${DOSSIER}`);
if (echecs.length) { console.log('ÉCHECS :\n- ' + echecs.join('\n- ')); process.exit(1); }
process.exit(0);
