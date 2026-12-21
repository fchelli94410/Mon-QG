// DC09 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-8jours.mjs [dossier des captures]
// Résumé et 8 jours de l’ordinateur à 1 903 × 1 000 et 1 269 × 900 (?pc8=1) : 8 colonnes, survol façon Trello (rond, crayon, contour
// bleu : C102, C103), cocher sans effacer (ECR24), barre de menu en bas (C103), hauteur des colonnes et défilement (C108), glisser
// vers un autre jour (TAC11), + Ajouter une action en bas et entre deux (ECR26, C104), fiche au milieu (C105) avec Fait en haut
// (ECR42), titre et description écrits sur place (ECR43), rendez-vous (C106), bande Archiver (ECR25), aucune erreur JavaScript,
// aucun défilement de la page. Harnais de tests/ecrans-lot8.mjs.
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
import { MESURE, LARGEUR } from './contraste.mjs';

let pw = null;
try { pw = createRequire(import.meta.url)('playwright'); } catch { /* pas dans ce dossier */ }
if (!pw) try { pw = createRequire(new URL('../../code/package.json', import.meta.url))('playwright'); } catch { /* ni dans la copie code/ */ }
if (!pw) { console.log('Playwright absent : test sauté'); process.exit(0); }

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-8jours');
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
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant },
      ...Array.from({ length: 24 }, (_, i) => ({ id: 'l' + i, statut: 'ouverte', titre: 'Tâche inventée de la longue liste n° ' + (i + 1), date: ajouterJours(auj, 3), cree_le: maintenant })) // C108 : une colonne longue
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
      if (!a && monde.lent) await new Promise((ok) => setTimeout(ok, monde.lent)); // C143 : réseau lent simulé
      let r;
      if (a && a.action === 'repondre') r = { ok: true, message: 'Noté (faux serveur : rien n’est passé au cœur)' }; // jamais une vraie réponse
      else r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      if (!a && vue === 'jour') r = { ...r, rendez_vous: [], agenda: 'ok', questions: [QUESTION], questions_en_attente: 1, manque: [], alertes_robots: ['Alerte inventée : la box a redémarré cette nuit'] };
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : /\.\w+$/.test(u.pathname) ? u.pathname : u.pathname + '.html'; // comme vercel.json : /a-toi → a-toi.html
    const data = await readFile(new URL('../public' + f, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/?pc8=1`;
const echecs = [];
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };
const b = await pw.chromium.launch();
for (const vue of [{ width: 1903, height: 1000 }, { width: 1269, height: 900 }]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: vue, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage();
  const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  const L = `${vue.width} px`;
  await pg.goto(URL_); await pg.waitForSelector('.h8-col', { timeout: 15000 }); await pg.waitForTimeout(500);
  verifier((await pg.locator('.h8-col').count()) === 8, `${L} : 8 colonnes`);
  verifier(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${L} : la page ne défile pas de côté (seule la planche défile)`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-${vue.width}.png`) });
  // C102, C103 : rond et crayon seulement au passage du curseur, contour bleu ; carte faite = coche verte
  const c1 = '.h8-carte[data-id="t1"]';
  verifier(await pg.locator(`${c1} [data-cocher]`).isVisible(), `${L} C122 (H3, accord de Franck du 14/12) : rond toujours visible dans la colonne Aujourd’hui`);
  verifier(!(await pg.locator('.h8-carte[data-id="t4"] [data-cocher]').isVisible()), `${L} C102 : ailleurs, rond caché sans le curseur`);
  const zone = await pg.locator(`${c1} [data-cocher]`).boundingBox();
  verifier(!!zone && zone.width >= 24 && zone.height >= 24, `${L} C122 (H2) : zone du rond d’au moins 24 × 24 px`);
  verifier(await pg.locator('.h8-reperes [data-point]').count() === 8, `${L} C122 (H5, ECR32) : 8 repères sous la planche`);
  await pg.hover(`${c1} .h8-t`); await pg.waitForTimeout(250);
  verifier(await pg.locator(`${c1} [data-cocher]`).isVisible() && await pg.locator(`${c1} [data-crayon]`).isVisible(), `${L} C102 : rond et crayon au passage du curseur`);
  verifier(/56, 139, 255/.test(await pg.locator(c1).evaluate((e) => getComputedStyle(e).boxShadow)), `${L} C103 : contour bleu au passage du curseur`);
  const fs14 = await pg.evaluate(() => [getComputedStyle(document.querySelector('.h8-t')).fontSize, getComputedStyle(document.documentElement).fontSize]);
  verifier(Math.abs(parseFloat(fs14[0]) - parseFloat(fs14[1]) * 0.941) < 0.05 && parseFloat(fs14[0]) >= 15.9, `${L} C122 (H1, accord de Franck du 14/12) : cartes à 16 px (0.941 de la taille de base, réglage ECR15 : ${fs14.join(' / ')})`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-survol-${vue.width}.png`) });
  // ECR24 : cocher n'efface pas
  await pg.click(`${c1} [data-cocher]`); await pg.waitForTimeout(600);
  verifier(await pg.locator('.h8-carte[data-id="t1"].faite').count() === 1, `${L} ECR24 : la carte cochée reste`);
  await pg.waitForTimeout(400); verifier(await pg.evaluate(() => { const l = document.querySelector('.h8-carte[data-id="t1"]').parentElement; return [...l.querySelectorAll('.h8-carte')].at(-1).dataset.id === 't1'; }), `${L} C146 : la carte cochée passe en fin de liste`);
  verifier((await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `${L} ECR24 : faite dans le cœur`);
  await pg.mouse.move(5, 300); await pg.waitForTimeout(200);
  verifier(await pg.locator(`${c1} [data-cocher]`).isVisible(), `${L} C103 : une carte faite garde sa coche verte sans le curseur`);
  // C103 : barre de menu en bas, plus de menu à gauche ; C108 : hauteur des colonnes, défilement dedans et de côté
  const bb = await pg.locator('.h8-barre').boundingBox();
  verifier(!!bb && bb.y + bb.height > vue.height - 40 && bb.y > vue.height - 120 && (await pg.locator('.h8-menu').count()) === 0, `${L} C103 : menu dans une barre en bas`);
  verifier(await pg.locator('.h8-barre [aria-current="true"]', { hasText: '8 jours' }).count() === 1, `${L} C103 : page active en bleu`);
  const pl = await pg.locator('#h8-planche').boundingBox();
  verifier(pl.x < 40 && pl.width > vue.width - 80, `${L} C103 : les 8 jours prennent toute la largeur`);
  const longue = await pg.locator(`.h8-col[data-jour="${ajouterJours(auj, 3)}"]`).evaluate((c) => { const r = c.getBoundingClientRect(), l = c.querySelector('.h8-cartes'); return { bas: r.bottom, h: r.height, defile: l.scrollHeight > l.clientHeight + 5, ajout: c.querySelector('[data-ajout]').getBoundingClientRect().bottom }; });
  const courte = await pg.locator(`.h8-col[data-jour="${ajouterJours(auj, 4)}"]`).evaluate((c) => c.getBoundingClientRect().height);
  verifier(courte < longue.h - 100, `${L} C108 : une colonne courte est plus basse qu’une longue (${Math.round(courte)} < ${Math.round(longue.h)})`);
  verifier(longue.bas <= bb.y && longue.ajout <= bb.y && longue.defile, `${L} C108 (${JSON.stringify(longue)} menu ${Math.round(bb.y)}) : la longue s’arrête au-dessus du menu, ses cartes défilent dedans, « + Ajouter une action » visible`);
  verifier(await pg.locator('#h8-planche').evaluate((p) => p.scrollWidth > p.clientWidth && getComputedStyle(p).overflowX === 'auto'), `${L} C108 : la planche défile à l’horizontale`);
  // C166 : une carte cochée se prend aussi : lâchée ailleurs elle revient, lâchée sur la bande du bas elle est archivée (ECR25)
  {
    const n0 = monde.journal.length, prendre = async () => { const q = await pg.locator(c1).boundingBox(); await pg.mouse.move(q.x + 60, q.y + 12); await pg.mouse.down(); await pg.mouse.move(q.x + 90, q.y + 40, { steps: 5 }); };
    await prendre(); await pg.mouse.move(vue.width / 2, vue.height / 2, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(500);
    verifier(await pg.locator(`.h8-col.auj ${c1}`).count() === 1 && monde.journal.length === n0, `${L} C166 : carte cochée lâchée ailleurs = elle revient, rien d'écrit`);
    await prendre(); const bande = await pg.locator('#h8-archive').isVisible(); await pg.mouse.move(vue.width / 2, vue.height - 35, { steps: 10 }); await pg.waitForTimeout(100); await pg.mouse.up(); await pg.waitForTimeout(700);
    verifier(bande && !(await pg.locator(c1).count()) && monde.journal.at(-1).action === 'archiver' && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `${L} C166, ECR25 : carte cochée lâchée sur « archiver » = sortie de l'écran, toujours faite`);
    await pg.click('#t-annuler'); await pg.waitForTimeout(900);
    verifier(await pg.locator(`${c1}.faite`).count() === 1, `${L} C166 : « Annuler » la remet, cochée`);
  }
  // C183 : un rendez-vous est en tête, mais une tâche se pose au-dessus de lui et lui-même descend ; l'ordre reste après relecture ; jamais dans un autre jour
  {
    const colD = `.h8-col[data-jour="${demain}"]`, ordreD = () => pg.locator(`${colD} .h8-carte`).evaluateAll((l) => l.map((x) => x.dataset.id));
    const tirer = async (id, vers) => { const q = await pg.locator(`${colD} .h8-carte[data-id="${id}"]`).boundingBox(); await pg.mouse.move(q.x + 60, q.y + 12); await pg.mouse.down(); await pg.mouse.move(q.x + 70, q.y + 24, { steps: 4 }); await pg.mouse.move(vers.x, vers.y, { steps: 12 }); await pg.waitForTimeout(200); await pg.mouse.up(); await pg.waitForTimeout(900); };
    const o0 = await ordreD(), r0 = await pg.locator(`${colD} .h8-carte[data-genre="rdv"]`).boundingBox();
    await tirer('t4', { x: r0.x + 60, y: r0.y + 3 }); const o1 = await ordreD();
    verifier(o0[0] === 'e1' && o1[0] === 't4' && o1[1] === 'e1', `${L} C183 : une tâche se pose au-dessus d'un rendez-vous (${o0} -> ${o1})`);
    await pg.reload(); await pg.waitForSelector(`${colD} .h8-carte`); await pg.waitForTimeout(500);
    verifier((await ordreD())[0] === 't4', `${L} C183 : l'ordre est gardé après avoir rouvert la page`);
    const h = await pg.locator(`${colD} .h8-carte[data-id="t4"]`).boundingBox(); await tirer('e1', { x: h.x + 60, y: h.y + 3 });
    verifier((await ordreD())[0] === 'e1' && monde.journal.at(-1).rdv === true, `${L} C183 : un rendez-vous change de place dans son jour`);
    const ailleurs = await pg.locator(`.h8-col[data-jour="${ajouterJours(auj, 2)}"]`).boundingBox(); if (ailleurs) await tirer('e1', { x: ailleurs.x + 40, y: ailleurs.y + 80 });
    verifier((await ordreD()).includes('e1'), `${L} C183 : un rendez-vous ne change pas de jour`);
  }
  // TAC11 : glisser t4 (demain) vers J+2
  const cible = ajouterJours(auj, 2);
  await pg.locator(`.h8-col[data-jour="${cible}"]`).scrollIntoViewIfNeeded(); await pg.waitForTimeout(400);
  const de = await pg.locator('.h8-carte[data-id="t4"]').boundingBox();
  const vers = await pg.locator(`.h8-col[data-jour="${cible}"] .h8-cartes`).boundingBox();
  await pg.mouse.move(de.x + de.width / 2, de.y + de.height / 2); await pg.mouse.down(); await pg.mouse.move(de.x + de.width / 2 + 20, de.y + de.height / 2 + 15, { steps: 3 });
  await pg.mouse.move(vers.x + 40, vers.y + 10, { steps: 12 }); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const im = window.__im = []; const f = () => { const q = document.querySelector('.h8-fantome') || document.querySelector('.h8-carte[data-id="t4"]'), r = q && q.getBoundingClientRect(); im.push(r ? [r.left, r.top] : null); if (im.length < 50) requestAnimationFrame(f); }; f(); });
  await pg.mouse.up(); await pg.waitForTimeout(900);
  const sauts = await pg.evaluate(() => window.__im.map((p, i, l) => (i && (!p || !l[i - 1]) ? 999 : i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0)));
  verifier(Math.max(...sauts) < 60, `${L} C165 : la carte lâchée glisse à sa place, sans saut ni disparition (${Math.round(Math.max(...sauts))} px au plus par image)`);
  verifier((await monde.base.un('qg_taches', 'id', 't4')).date === cible, `${L} TAC11 : la carte glissée a la date du jour visé`);
  verifier(monde.journal.some((a) => a.action === 'glisser' && a.id === 't4' && a.jour === cible), `${L} TAC11 : action glisser envoyée`);
  await pg.locator('#h8-planche').evaluate((p) => { p.scrollLeft = 0; }); await pg.waitForTimeout(300);
  // ECR26, C104 : « + Ajouter une action » en bas
  verifier(await pg.locator(`.h8-col[data-jour="${auj}"] [data-ajout]`).textContent() === '+ Ajouter une action', `${L} C104 : « + Ajouter une action »`);
  await pg.click(`.h8-col[data-jour="${auj}"] [data-ajout]`); await pg.fill('.h8-form textarea', 'Carte inventée ajoutée'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(900);
  const nt = (await monde.base.lire('qg_taches')).find((t) => /Carte inventée ajoutée/i.test(t.titre));
  verifier(!!nt && nt.date === auj, `${L} ECR26 : action ajoutée au jour de la colonne`);
  // C104 : ajouter entre deux (ligne pointillée et « + » au survol), l'action prend cette place
  const col0 = `.h8-col[data-jour="${auj}"]`;
  const deuxieme = pg.locator(`${col0} .h8-carte`).nth(1);
  const idSous = await deuxieme.getAttribute('data-id');
  await deuxieme.locator('[data-entre]').hover(); await pg.waitForTimeout(200);
  verifier(await deuxieme.locator('[data-entre] b').isVisible(), `${L} C104 : petit « + » entre deux cartes au survol`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-entre-${vue.width}.png`) });
  await deuxieme.locator('[data-entre]').click(); await pg.fill(`${col0} .h8-form textarea`, 'Action inventée entre deux'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(1500);
  const ordre = await pg.locator(`${col0} .h8-carte`).evaluateAll((l) => l.map((x) => x.querySelector('.h8-t').textContent));
  const ie = ordre.findIndex((t) => /Action inventée entre deux/.test(t));
  const titreSous = (await monde.base.un('qg_taches', 'id', idSous) || await monde.base.un('qg_relances', 'id', idSous) || {}).titre;
  verifier(ie === 1 && (!titreSous || ordre[2].includes(titreSous)), `${L} C104 : l’action ajoutée entre deux garde sa place (${ordre.slice(0, 3).join(' | ')})`);
  // C105, ECR27 : la fiche au milieu de l'écran ; ECR42 : Fait en haut ; C97 : « Sources »
  await pg.click('.h8-carte[data-id="t3"] .h8-t'); await pg.waitForSelector('.h8-fiche [data-desc]'); await pg.waitForSelector('.h8-fiche summary'); await pg.waitForTimeout(300);
  const fb = await pg.locator('.h8-f-boite').boundingBox();
  verifier(Math.abs(fb.x + fb.width / 2 - vue.width / 2) < 30, `${L} C105 : fiche au milieu de l’écran`);
  verifier(await pg.locator('.h8-fiche summary', { hasText: 'Sources' }).count() === 1, `${L} C97 : un seul lien « Sources » en bas`);
  const pb = await pg.locator('.h8-fiche [data-principal]').boundingBox();
  verifier(!!pb && pb.y >= 0 && pb.y + pb.height <= vue.height, `${L} ECR42 : bouton principal (Fait) visible sans défiler`);
  verifier(await pg.locator('.h8-fiche [data-archiver]').isVisible(), `${L} ECR42 : Archiver visible`);
  verifier(await pg.locator('.h8-fiche', { hasText: 'Commentaires et activité' }).count() === 1, `${L} C105 : Commentaires et activité`);
  await pg.screenshot({ path: path.join(DOSSIER, `8jours-fiche-${vue.width}.png`) });
  // ECR43 : écrire le titre (Entrée), Échap annule, la description (appui ailleurs enregistre ; Échap annule)
  const t3 = 'Tâche inventée sans dossier, avec un titre assez long pour tenir sur deux lignes';
  await pg.click('.h8-fiche [data-titre]'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Titre inventé réécrit'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  verifier((await monde.base.un('qg_taches', 'id', 't3')).titre === t3 && await pg.locator('.h8-fiche').count() === 1, `${L} ECR43 : Échap annule le titre (fiche restée ouverte)`);
  await pg.click('.h8-fiche [data-titre]'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Titre inventé réécrit'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(600);
  verifier((await monde.base.un('qg_taches', 'id', 't3')).titre === 'Titre inventé réécrit', `${L} ECR43 : titre écrit sur place, Entrée enregistre (cœur)`);
  verifier((await pg.locator('.h8-carte[data-id="t3"] .h8-t').textContent()).includes('Titre inventé réécrit'), `${L} ECR43 : la carte montre le nouveau titre`);
  await pg.click('.h8-fiche [data-desc] p'); await pg.keyboard.type(' Ajout inventé.'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  verifier(!monde.journal.some((a) => a.action === 'description'), `${L} ECR43 : Échap annule la description`);
  await pg.click('.h8-fiche [data-desc] p'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Description inventée par Franck'); await pg.click('.h8-fiche .h8-f-g > .h8-titre2'); await pg.waitForTimeout(600);
  const dsc = (await monde.base.etats('desc:t3'))[''];
  verifier(!!dsc && dsc.texte === 'Description inventée par Franck' && (await pg.locator('.h8-fiche [data-desc]').textContent()).includes('Description inventée par Franck'), `${L} ECR43 : description écrite sur place, appui ailleurs enregistre`);
  // ECR25 : archiver depuis la fiche
  await pg.click('.h8-fiche [data-archiver]'); await pg.waitForTimeout(700);
  verifier((await monde.base.un('qg_taches', 'id', 't3')).statut === 'supprimee', `${L} ECR25 : archivée (rien de supprimé)`);
  // C106 : un rendez-vous ouvre la même fiche (au lieu d'Outlook directement)
  await pg.click('.h8-carte[data-genre="rdv"] .h8-t'); await pg.waitForSelector('.h8-fiche .h8-f-titre'); await pg.waitForTimeout(300);
  verifier((await pg.locator('.h8-fiche .h8-f-titre').textContent()).includes('Visite inventée') && await pg.locator('.h8-fiche [data-archiver], .h8-fiche [data-titre]').count() === 0, `${L} C106 : le rendez-vous ouvre sa fiche`);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  verifier(await pg.locator('.h8-fiche').count() === 0, `${L} : Échap ferme la fiche`);
  // Résumé
  await pg.click('#h8-nav [data-aller="resume"]'); await pg.waitForSelector('.h8-table'); 
  verifier(await pg.locator('.h8-table tbody tr').count() === 5, `${L} ECR21 : 5 genres au Résumé`);
  await pg.screenshot({ path: path.join(DOSSIER, `resume-${vue.width}.png`) });
  // C143 (utilisateur, 15/12 : « zéro latence… comme Trello… sinon je n'utiliserai pas l'application ») : chaque onglet et chaque fiche
  // s'affichent en moins de 150 ms, même quand le serveur met 400 ms (ce qui est déjà connu s'affiche tout de suite, puis se met à jour)
  {
    const onglets = await pg.$$eval('#h8-nav [data-aller]', (l) => [...new Set(l.map((x) => x.dataset.aller))]);
    for (const v of onglets) { await pg.evaluate((v) => document.querySelector(`#h8-nav [data-aller="${v}"]`).click(), v); await pg.waitForLoadState('networkidle'); await pg.waitForFunction(() => !/Chargement|aria-busy="true"/.test(document.querySelector('#contenu').innerHTML)); await pg.waitForTimeout(700); } // 1re lecture finie (À savoir peut dépasser 700 ms)
    monde.lent = 400; const temps = [];
    for (const v of [...onglets.slice(0, -1), 'huit']) {
      const t = await pg.evaluate((v) => new Promise((ok) => { const c = document.querySelector('#contenu'), avant = c.innerHTML, t0 = performance.now(); document.querySelector(`#h8-nav [data-aller="${v}"]`).click();
        const fin = () => { const h = c.innerHTML; if (h !== avant && !/Chargement|aria-busy="true"/.test(h)) ok(Math.round(performance.now() - t0)); else if (performance.now() - t0 > 3000) ok(9999); else requestAnimationFrame(fin); }; fin(); }), v);
      temps.push([v, t]); await pg.waitForTimeout(500);
    }
    await pg.waitForSelector('.h8-carte .h8-t');
    const tf = await pg.evaluate(() => new Promise((ok) => { const t0 = performance.now(); document.querySelector('.h8-carte[data-genre="tache"] .h8-t').click(); const fin = () => (document.querySelector('.h8-fiche .h8-f-titre') && document.querySelector('.h8-fiche .h8-f-titre').textContent.trim() ? ok(Math.round(performance.now() - t0)) : performance.now() - t0 > 3000 ? ok(9999) : requestAnimationFrame(fin)); fin(); }));
    temps.push(['fiche', tf]); monde.lent = 0; await pg.keyboard.press('Escape');
    verifier(temps.every(([, t]) => t < 150), `${L} C143 : onglets et fiche en moins de 150 ms avec un serveur à 400 ms (${temps.map(([v, t]) => `${v} ${t} ms`).join(', ')})`);
  }
  verifier(!err.length, `${L} : aucune erreur JavaScript ${err.join(' | ')}`);
  await cx.close();
}
// C145 : le parcours sur l'ordinateur : chaque page, chaque bouton visible touché sur une page neuve ; aucune erreur, le menu reste
// touchable, et « précédent » du navigateur ramène à l'écran d'avant (jamais hors de l'appli)
{
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage(); let err = []; pg.on('pageerror', (e) => err.push(e.message)); cx.on('page', (p) => { if (p !== pg) p.close().catch(() => {}); });
  const ouvrir = async (v) => { await nouveauMonde(); await pg.goto('about:blank'); await pg.goto(URL_); await pg.waitForSelector('#h8-nav [data-aller]'); await pg.waitForTimeout(250); if (v) { await pg.evaluate((x) => document.querySelector(`#h8-nav [data-aller="${x}"]`).click(), v); await pg.waitForTimeout(450); } };
  await ouvrir();
  const vues = await pg.$$eval('#h8-nav [data-aller]', (l) => [...new Set(l.map((x) => x.dataset.aller))]);
  const BOUTONS = () => [...document.querySelectorAll('#contenu button, #contenu [role="button"], #contenu li .t, #h8-nav .h8-plus, #h8-nav [data-plus]')].filter((x) => x.getClientRects().length && !x.disabled && !x.closest('[inert]'));
  for (const v of vues) {
    await ouvrir(v); const n = await pg.evaluate(`(${BOUTONS})().length`), soucis = [];
    await pg.screenshot({ path: path.join(DOSSIER, `parcours-pc-${v}.png`) });
    for (let i = 0; i < Math.min(n, 45); i++) {
      err = []; await ouvrir(v);
      const quoi = await pg.evaluate(`(() => { const x = (${BOUTONS})()[${i}]; if (!x) return ''; const t = (x.getAttribute('aria-label') || x.textContent).trim().slice(0, 40); x.scrollIntoView({ block: 'center' }); x.click(); return t; })()`);
      await pg.waitForTimeout(350);
      await pg.waitForFunction(() => document.querySelector('#contenu').textContent.trim(), null, { timeout: 3000 }).catch(() => {}); // le dessin d'attente n'a pas de texte
      const z = await pg.evaluate(() => ({ vide: !document.querySelector('#contenu').textContent.trim(), large: document.scrollingElement.scrollWidth > innerWidth + 1 })).catch((e) => ({ erreur: e.message.slice(0, 80) }));
      if (err.length || z.erreur || z.vide || z.large) soucis.push(`« ${quoi} » : ${JSON.stringify({ ...z, err })}`);
    }
    verifier(!soucis.length, `C145 PC parcours ${v} : ${n} boutons, aucune erreur ${soucis.slice(0, 8).join(' ; ')}`);
  }
  // la fiche répond sans attendre le serveur (4 s), et une note commencée pendant la lecture se met à la suite de celle d'avant
  await ouvrir('huit'); await pg.waitForSelector('.h8-carte[data-genre="tache"] .h8-t'); monde.lent = 4000;
  await pg.click('.h8-carte[data-genre="tache"] .h8-t'); await pg.waitForSelector('.h8-fiche [data-fermer]'); await pg.waitForTimeout(200); await pg.click('.h8-fiche [data-fermer]'); await pg.waitForTimeout(200);
  verifier(!await pg.locator('.h8-fiche').count(), 'C145 PC : × répond sans attendre le serveur'); monde.lent = 0;
  await ouvrir('huit'); await pg.waitForSelector('.h8-carte[data-genre="tache"] .h8-t'); const idm = await pg.locator('.h8-carte[data-genre="tache"]').first().getAttribute('data-id');
  await agir({ action: 'mot', id: idm, texte: 'Note d’avant' }, monde.c); monde.lent = 1500;
  await pg.click(`.h8-carte[data-id="${idm}"] .h8-t`); await pg.waitForSelector('.h8-fiche [data-mot]'); await pg.fill('.h8-fiche [data-mot]', 'Note tapée tôt'); await pg.waitForTimeout(2200); monde.lent = 0; await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
  const mots = monde.journal.filter((x) => x.action === 'mot').map((x) => x.texte); verifier(mots.length === 1 && mots[0] === 'Note d’avant\nNote tapée tôt', `C145 PC : note tapée pendant la lecture gardée à la suite (${JSON.stringify(mots)})`);
  // « précédent » : la fiche, puis la page d'avant
  await ouvrir(); const nav = (v) => pg.click(`#h8-nav [data-aller="${v}"]`), actif = () => pg.evaluate(() => document.querySelector('#h8-nav [aria-current="true"]').dataset.aller);
  await nav('huit'); await pg.waitForSelector('.h8-carte .h8-t'); await nav('projets'); await pg.waitForTimeout(500); await nav('huit'); await pg.waitForSelector('.h8-carte[data-genre="tache"] .h8-t'); await pg.waitForTimeout(400);
  await pg.click('.h8-carte[data-genre="tache"] .h8-t'); await pg.waitForSelector('.h8-fiche .h8-f-titre'); await pg.goBack().catch(() => {}); await pg.waitForTimeout(700);
  const p1 = !await pg.locator('.h8-fiche').count() && await actif() === 'huit';
  await pg.goBack().catch(() => {}); await pg.waitForTimeout(700); const p2 = await actif().catch(() => 'sortie');
  verifier(p1 && p2 === 'projets', `C145 PC : « précédent » ferme la fiche (${p1}), puis revient à la page d’avant (${p2})`);
  await cx.close();
}
// C144 : un compteur du bandeau ouvre sa liste en fenêtre ; Fait, Annuler, Archiver, fiche par-dessus, Échap
{
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('.h8-col'); await pg.waitForTimeout(600);
  const b8 = '.h8-bandeau [data-compteur="taches"]', nombre = () => pg.locator(b8 + ' b').textContent().then(Number);
  const visibles = () => pg.evaluate(() => [...document.querySelectorAll('.cp-carte')].filter((x) => x.getClientRects().length).length);
  const n0 = await nombre(); await pg.click(b8); await pg.waitForSelector('.cp-carte');
  verifier(await visibles() === n0, `C144 PC : « ${n0} Tâches » ouvre ses ${n0} cartes`);
  await pg.screenshot({ path: path.join(DOSSIER, 'c144-pc.png') });
  await pg.click('.cp-carte[data-id="t1"] [data-geste="fait"]'); await pg.waitForTimeout(700);
  verifier(await visibles() === n0 - 1 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', 'C144 PC : Fait');
  await pg.click('#toast button'); await pg.waitForTimeout(800);
  verifier(await visibles() === n0 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'ouverte', 'C144 PC : Annuler');
  await pg.click('.cp-carte[data-id="t3"] .cp-titre'); await pg.waitForSelector('.h8-fiche'); await pg.waitForTimeout(400);
  const dessus = await pg.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 200).closest('.h8-fiche'));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  verifier(dessus && await visibles() === n0, 'C144 PC : la fiche par-dessus, Échap ramène à la liste');
  await pg.click('.cp-carte[data-id="t3"] [data-geste="archiver"]'); await pg.waitForTimeout(800);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  verifier(!await pg.locator('.compteur-page').count() && await nombre() === n0 - 1, 'C144 PC : Archiver, Échap ferme, le compteur suit');
  verifier(!err.length, 'C144 PC : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C152 : serveur lent de 4 s : l'ordinateur montre tout de suite la dernière lecture (avec son heure), même celle d'hier, puis la remplace
{
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('.h8-carte'); await pg.waitForTimeout(500);
  monde.lent = 4000;
  for (const [nom, vieillir] of [['du jour', false], ['d’hier', true]]) {
    if (vieillir) await pg.evaluate(() => { const v = JSON.parse(localStorage.getItem('qg_tel_huit')), h = (j) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }; v.d.aujourdhui = h(v.d.aujourdhui); v.d.jours.forEach((j) => { j.date = h(j.date); }); v.lu = new Date(Date.parse(v.lu) - 864e5).toISOString(); localStorage.setItem('qg_tel_huit', JSON.stringify(v)); });
    const t0 = Date.now(); await pg.reload(); await pg.waitForSelector('.h8-carte', { timeout: 9000 }); const ms = Date.now() - t0, bande = await pg.locator('#h8-lu').isVisible();
    const colonnes = await pg.locator('.h8-col').count();
    if (vieillir) await pg.screenshot({ path: path.join(DOSSIER, 'c152-pc-hier.png') });
    verifier(ms < 2500 && bande && colonnes === (vieillir ? 7 : 8), `C152 PC : vue gardée ${nom} affichée en ${ms} ms, son heure dite (${bande}), ${colonnes} jours`);
    await pg.waitForFunction(() => !document.querySelector('#h8-lu'), null, { timeout: 9000 });
    verifier(await pg.locator('.h8-col').count() === 8 && await pg.locator('.h8-carte').count() > 0, `C152 PC : la lecture du serveur remplace la vue ${nom}`);
  }
  // relecture G1 : une carte cochée pendant la lecture reste cochée quand la réponse arrive
  await pg.reload(); await pg.waitForSelector('.h8-carte[data-id="t1"]'); monde.lent = 1500; await pg.click('.h8-carte[data-id="t1"] [data-cocher]');
  await pg.waitForFunction(() => !document.querySelector('#h8-lu'), null, { timeout: 12000 });
  verifier(await pg.locator('.h8-carte[data-id="t1"].faite').count() === 1, 'C152 PC : cochée pendant la lecture, elle reste cochée'); monde.lent = 4000;
  // relecture N2 : un champ d'ajout resté ouvert ne bloque pas le menu
  await pg.click('.h8-col [data-ajout]'); await pg.evaluate(() => document.querySelector('#h8-nav [data-aller="resume"]').click()); await pg.waitForTimeout(300);
  verifier(await pg.locator('.h8-resume').count() === 1, 'C152 PC : Résumé s’ouvre même avec un champ d’ajout ouvert');
  await pg.evaluate(() => document.querySelector('#h8-nav [data-aller="huit"]').click()); await pg.waitForSelector('.h8-col');
  // ouvrir une autre page pendant l'attente : elle reste
  await pg.reload(); await pg.waitForSelector('.h8-carte'); monde.lent = 0; await pg.click('#h8-nav [data-aller="attends"]'); await pg.waitForTimeout(5500);
  verifier(!await pg.locator('.h8-col').count() && await pg.locator('#contenu .attends4').count() === 1, 'C152 PC : la page ouverte pendant l’attente n’est pas remplacée par les 8 jours');
  verifier(!err.length, 'C152 PC : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C173 (ECR15) : contraste de chaque page de l'ordinateur, Windows en clair puis en sombre, et « Sombre » gardé dans les réglages
for (const [nom, scheme, regl] of [['clair', 'light', {}], ['sombre', 'dark', {}], ['réglage sombre', 'light', { apparence: 'sombre' }]]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 1903, height: 1000 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: /** @type {any} */ (scheme) });
  await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), regl);
  const pg = await cx.newPage(); await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  const mesurer = async (p) => { await pg.waitForTimeout(900); const l = await pg.evaluate(MESURE, false); verifier(!l.length, `C173 ${nom}, ${p} : tout texte se lit ${l.slice(0, 4).join(' | ')}`); };
  const ouvrir = async () => { await pg.goto('about:blank'); await pg.goto(URL_); await pg.waitForSelector('.h8-carte'); };
  await ouvrir(); await mesurer('8 jours');
  await pg.click('.h8-carte[data-id="t3"] .h8-t'); await pg.waitForSelector('.h8-fiche [data-desc]'); await mesurer('fiche'); await ouvrir();
  for (const v of ['resume', 'rdv', 'attends', 'reponses', 'projets', 'idees', 'programme', 'asavoir', 'faitseul', 'reglages']) {
    await pg.evaluate((w) => /** @type {any} */ (document.querySelector(`#h8-nav [data-aller="${w}"]`)).click(), v); await pg.waitForTimeout(600); await mesurer(v);
  }
  await cx.close();
}
// C176 (ECR2, É9) : l'accueil à toutes les largeurs, texte à 100, 150 et 200 %
for (const taille of [100, 150, 200]) for (const [width, height] of [[1000, 860], [1280, 860], [1903, 1000]]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width, height }, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'light' });
  await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), { taille });
  const pg = await cx.newPage(); await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('.h8-carte'); await pg.waitForTimeout(900);
  const l = await pg.evaluate(LARGEUR); verifier(!l.length, `C176 (ECR2) ${width} × ${height}, ${taille} % : l'accueil tient ${l.slice(0, 4).join(' | ')}`);
  await cx.close();
}
await Promise.race([b.close(), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections?.(); s.close(); // sous Windows, la fermeture de Chromium peut ne jamais rendre la main
console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); } else { console.log('Tout est bon.'); process.exit(0); }
