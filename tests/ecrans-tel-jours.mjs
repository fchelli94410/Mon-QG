// C123 et C124 dans un vrai navigateur (Chromium), hors de npm test : node tests/ecrans-tel-jours.mjs [dossier des captures]
// L'iPhone (« ?tel=1 », body.tel) à 390 × 844 et 430 × 932, texte à 100 % et 200 % : 8 pages de jour (ECR33) avec les points
// (ECR32), le point du jour marqué, mêmes cartes et mêmes nombres que la vue « huit » (celle des 8 jours de l'ordinateur), aucun
// titre coupé (A1), cibles d'au moins 44 px, rien sous le « + » ni sous les points (A4), 4 onglets (B1), rond = Fait et la carte
// reste (ECR24), carte = fiche pleine page (F2) avec « Fait » en tête et « Demain », Plus (B3), J'attends avec « Reçu » (J1),
// Ajouter avec son bouton pleine largeur (J2), aucune erreur JavaScript. Données inventées, faux cœur en mémoire (jamais Notion).
// C124 : panneaux du modèle Trello de Franck, glisser-déposer prouvé au doigt (vrais événements tactiles), césure, dossier ouvert à 200 %.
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

const DOSSIER = process.argv[2] || path.join(os.tmpdir(), 'ecrans-tel-jours');
mkdirSync(DOSSIER, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
process.env.TEST_SANS_RESEAU = '1';
lecteurs.idees = async () => [{ id: '55555555-5555-5555-5555-555555555555', titre: 'Voyage inventé au Japon', genre: 'Idée', detail: '', lien: null, cree: '2026-07-01T09:00:00Z' }]; // M3 : une idée à ouvrir
lecteurs.projets = async () => { throw new Error('Notion ne doit jamais être lu'); };
lecteurs.ia = async () => null;
lecteurs.cascade = async () => ({});
lecteurs.outlook = async () => ({ lire: async () => ({ statut: 404 }), ecrire: async () => ({ statut: 404 }) });

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const demain = ajouterJours(auj, 1);
const maintenant = new Date().toISOString();
const DA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const fiche = (id, titre) => ({ id, url: null, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: false } } });
let monde;
const nouveauMonde = async () => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: auj, dossier_id: DA, cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Étape inventée en retard', date: ajouterJours(auj, -2), dossier_id: DA, cree_le: maintenant },
      { id: 't3', statut: 'ouverte', titre: 'Rembourser la caution inventée de l’appartement de la rue Imaginaire, avec un titre vraiment très long pour tenir sur trois lignes', date: auj, cree_le: maintenant },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant },
      { id: 't6', statut: 'ouverte', titre: 'Carte inventée à glisser', date: auj, cree_le: maintenant },
      { id: 't5', statut: 'faite', titre: 'Tâche inventée déjà faite', date: auj, cree_le: maintenant, faite_le: maintenant },
      ...Array.from({ length: 9 }, (_, i) => ({ id: 'l' + i, statut: 'ouverte', titre: 'Tâche inventée de la longue liste n° ' + (i + 1), date: ajouterJours(auj, 3), cree_le: maintenant }))
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -6), prochaine: auj, version: 1, cree_le: maintenant, source: 'tri' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(auj, -1), prochaine: ajouterJours(auj, 3), dossier_id: DA, version: 1, cree_le: maintenant, source: 'tri' }
    ],
    qg_historique: []
  });
  await base.etatEcrire('fiches:import', { le: maintenant, importees: 1 });
  await base.etatEcrire('fiche:' + DA, fiche(DA, 'Dossier inventé A'));
  lecteursAgenda.rdv = async (debut, fin) => ({ evenements: [{ id: 'e1', titre: 'Visite inventée de l’appartement', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false }].filter((e) => e.debut.slice(0, 10) >= debut && e.debut.slice(0, 10) <= fin), agenda: 'ok' });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [] };
  return monde;
};

const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      if (a) monde.journal.push(a);
      const r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : u.pathname;
    const data = await readFile(new URL('../public' + f, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end(String(e.message)); }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${s.address().port}/?tel=1`;
const echecs = [];
// relecture C123 (G1, M2) : dans la page, aucun texte coupé (« … », lignes cachées) et aucune ligne de texte posée sur une autre
const TEXTES_SURS = (sel) => {
  const r0 = document.querySelector(sel); if (!r0) return ['page absente ' + sel];
  const pb = [], boites = [];
  for (const e of r0.querySelectorAll('*')) {
    if (!e.offsetParent || e.closest('[hidden],[aria-hidden="true"],.menu,.horsligne')) continue;
    const c = getComputedStyle(e);
    const propre = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!propre.length) continue;
    if (c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) pb.push('« … » ' + e.textContent.trim().slice(0, 30));
    if (c.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 2) pb.push('coupé ' + e.textContent.trim().slice(0, 30));
    for (const n of propre) { const rg = document.createRange(); rg.selectNodeContents(n); for (const b of rg.getClientRects()) if (b.width > 1 && b.height > 1) boites.push({ b, n, t: n.textContent.trim().slice(0, 25) }); }
  }
  for (let i = 0; i < boites.length; i++) for (let j = i + 1; j < boites.length; j++) {
    const a = boites[i], z = boites[j]; if (a.n === z.n) continue;
    const m = (r) => ({ h: r.top + r.height * 0.2, b: r.bottom - r.height * 0.2 }), ma = m(a.b), mz = m(z.b); // le cœur de la ligne : la boîte de police dépasse une ligne serrée
    const x = Math.min(a.b.right, z.b.right) - Math.max(a.b.left, z.b.left), y = Math.min(ma.b, mz.b) - Math.max(ma.h, mz.h);
    if (x > 2 && y > 3) pb.push(`« ${a.t} » sur « ${z.t} »`);
  }
  return pb.slice(0, 6);
};
const verifier = (ok, msg) => { if (!ok) echecs.push(msg); console.log(`${ok ? 'ok ' : 'NON'} ${msg}`); };
const b = await pw.chromium.launch();
for (const vue of [{ width: 390, height: 844 }, { width: 430, height: 932 }]) {
  for (const taille of [100, 200]) {
    await nouveauMonde();
    const cx = await b.newContext({ viewport: vue, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await cx.addInitScript((t) => { localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})); localStorage.setItem('qg_idees', JSON.stringify({ fait: new Date().toISOString().slice(0, 10) })); }, taille); // pas de revue des idées proposée pendant le test
    const pg = await cx.newPage();
    const err = []; pg.on('pageerror', (e) => err.push(String(e.stack || e.message).split('\n').slice(0, 3).join(' ')));
    await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
    const L = `${vue.width} px, texte ${taille} %`;
    await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-jour', { timeout: 15000 }); await pg.waitForTimeout(600);
    verifier(await pg.evaluate(() => document.body.classList.contains('tel') && !document.body.classList.contains('pc8')), `${L} : body.tel posé, pas l’ordinateur`);
    // P1 : 8 pages, 8 points, le point du jour marqué
    verifier(await pg.locator('.jt-jour').count() === 8, `${L} P1 (ECR33) : 8 pages de jour`);
    verifier(await pg.locator('.jt-points button').count() === 8 && await pg.locator('.jt-points button').first().getAttribute('aria-current') === 'true', `${L} ECR32 : 8 points, celui d’aujourd’hui marqué`);
    // mêmes cartes et mêmes nombres que la vue « huit » (les 8 jours de l'ordinateur)
    const h = await lireVue('huit', {}, monde.c);
    const ecran = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour')].map((x) => ({ date: x.dataset.date, ids: [...x.querySelectorAll('.jt-carte[data-id]')].map((c) => c.dataset.id).sort(), nb: x.querySelector('.jt-nb').textContent })));
    const memes = h.jours.every((j, i) => ecran[i] && ecran[i].date === j.date && JSON.stringify(ecran[i].ids) === JSON.stringify(j.cartes.filter((c) => c.genre !== 'rdv').map((c) => c.id).sort())
      && ecran[i].nb === String(j.cartes.filter((c) => !c.faite).length));
    verifier(memes, `${L} P1 : mêmes cartes et même nombre de cartes que la vue huit (${ecran[0].nb})`);
    verifier(await pg.locator('.jt-jour').first().locator('.jt-sous', { hasText: 'encore' }).count() === 1, `${L} C1 : « encore N à faire » en une ligne discrète sous l’en-tête d’Aujourd’hui`);
    // C124 : la présentation du tableau Trello de Franck
    const tr = await pg.evaluate(() => { const l = [...document.querySelectorAll('.jt-jour')], a = l[0].getBoundingClientRect(), b = l[1].getBoundingClientRect(), c = l[0].querySelector('.jt-carte[data-id]'); return { fond: getComputedStyle(l[0]).backgroundColor, page: getComputedStyle(document.body).backgroundColor, rayon: parseFloat(getComputedStyle(l[0]).borderTopLeftRadius), large: Math.round(a.width), voisin: Math.round(b.left), w: innerWidth, h2: l.map((s) => s.querySelector('.jt-tete h2').textContent), menu: l.every((s) => s.querySelector('.jt-tete .jt-nb') && s.querySelector('.jt-tete [data-menu]')), ajout: l.every((s) => s.querySelector('.jt-ajout').textContent === '+ Ajouter une carte' && s.lastElementChild.classList.contains('jt-ajout')), carte: getComputedStyle(c).backgroundColor, ombre: getComputedStyle(c).boxShadow !== 'none', groupes: document.querySelectorAll('.jt-groupe, .jt-jour h3').length, snap: getComputedStyle(document.querySelector('#jt-jours')).scrollSnapType }; });
    verifier(tr.fond !== tr.page && tr.rayon >= 12 && tr.large >= tr.w - 60 && tr.large <= tr.w - 30 && tr.voisin < tr.w && tr.carte === 'rgb(255, 255, 255)' && tr.ombre && /x mandatory/.test(tr.snap), `${L} C124 : un panneau gris arrondi par jour, presque pleine largeur, le voisin dépasse, cartes blanches ombrées, page par page (${tr.large}/${tr.w}, voisin à ${tr.voisin}, ${tr.fond})`);
    verifier(tr.h2.every((x) => /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d{1,2}$/.test(x)) && tr.menu && tr.ajout && tr.groupes === 0 && (([r, v, bl]) => Math.min(r, v, bl) >= 235 && r - bl <= 12)((tr.page.match(/\d+/g) || []).map(Number)), `${L} C124 : en-tête « ${tr.h2[0]} » avec nombre et « ··· », « + Ajouter une carte » en bas, plus de groupes, fond crème de l’appli (${tr.page}, pas le rose de Trello)`);
    // A1 : aucun titre ni sous-ligne coupés (pas de « … », pas de ligne cachée), pas de défilement de côté de la page
    const coupes = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour')].slice(0, 2).flatMap((x) => [...x.querySelectorAll('.jt-carte .t, .jt-carte .d')])
      .filter((e) => { const c = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || c.textOverflow === 'ellipsis' || (c.webkitLineClamp && c.webkitLineClamp !== 'none'); }).map((e) => e.textContent));
    verifier(!coupes.length, `${L} A1 : 0 titre coupé ${coupes.join(' | ')}`);
    const rdvL = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour')].slice(0, 2).flatMap((x) => [...x.querySelectorAll('.jt-carte.g-rdv')]).map((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.querySelector('.t').getBoundingClientRect().width), Math.round(e.closest('.jt-jour').getBoundingClientRect().width), e.querySelector('.jt-et.h').textContent, (() => { const rg = document.createRange(); rg.selectNodeContents(e.querySelector('.jt-et.h')); return new Set([...rg.getClientRects()].map((x) => Math.round(x.top))).size === 1; })()]));
    verifier(rdvL.length > 0 && rdvL.every(([l, t, w, hh, uneLigne]) => l >= w - 24 && t >= 150 && hh === '10 h' && uneLigne), `${L} : rendez-vous = une carte du panneau, titre lisible, heure en étiquette (${JSON.stringify(rdvL)})`);
    // relecture C123 (après 2) : un titre coupé en fin de ligne l'est avec un trait d'union (page en français)
    const cesure = await pg.evaluate(() => ({ lang: document.documentElement.lang, sans: [...document.querySelectorAll('.jt-carte .t, .jt-tete h2')].filter((e) => getComputedStyle(e).hyphens !== 'auto').length }));
    verifier(cesure.lang === 'fr' && !cesure.sans, `${L} : césure française (hyphens: auto) sur tous les titres des cartes et des jours, rendez-vous compris (${cesure.sans} sans)`);
    verifier(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${L} : la page ne défile pas de côté`);
    const fs = await pg.evaluate(() => Math.min(...[...document.querySelectorAll('.jt-jour:first-child .jt-carte .t')].map((e) => parseFloat(getComputedStyle(e).fontSize))));
    verifier(fs >= 18.9, `${L} A2 : titres d’au moins 19 px (${fs} px)`);
    // cibles d'au moins 44 px
    const petites = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour:first-child :is(.jt-rond, .jt-menu-b, .jt-ajout), .jt-points button, .onglets button')]
      .filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return [e.className || e.textContent, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, hh]) => w < 44 || hh < 44));
    verifier(!petites.length, `${L} : cibles d’au moins 44 × 44 px ${JSON.stringify(petites)}`);
    // A4 : ni « + » rond ni ancien bouton micro sur la page des jours ; le bas de la page passe au-dessus des points
    verifier(await pg.locator('.a4 .plus:visible, #ajouter:visible').count() === 0, `${L} A4 : aucun bouton flottant sur la page des jours`);
    const bas = await pg.evaluate(() => { const j = document.querySelector('.jt-jour'), d = j.getBoundingClientRect(), p = document.querySelector('.jt-points').getBoundingClientRect(); return [Math.round(d.bottom), Math.round(p.top)]; });
    verifier(bas[0] <= bas[1] + 1, `${L} A4 : le panneau du jour (et « + Ajouter une carte ») finit au-dessus des points (${bas.join(' ≤ ')})`);
    // B1 : 4 onglets
    const onglets = await pg.evaluate(() => [...document.querySelectorAll('#onglets button')].filter((x) => x.offsetParent !== null).map((x) => [...x.querySelectorAll('span')].filter((y) => getComputedStyle(y).display !== 'none').map((y) => y.textContent).join('').trim()));
    verifier(JSON.stringify(onglets) === JSON.stringify(['Jours', 'J’attends', 'Dossiers', 'Plus']), `${L} B1 : 4 onglets visibles sur l’accueil (${onglets.join(', ') || (taille > 100 ? 'libellés cachés à 200 %' : '')})` + (taille > 100 ? ' (à 200 % : icônes seules, noms gardés pour la lecture)' : ''));
    await pg.screenshot({ path: path.join(DOSSIER, `jours-${vue.width}-${taille}.png`) });
    // C124 : glisser-déposer au doigt (vrais événements tactiles de Chromium : appui long, glisser, lâcher), comme Trello
    const cdp = await cx.newCDPSession(pg);
    const toucher = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
    const centre = async (sel) => { const bb = await pg.locator(sel).boundingBox(); return [bb.x + bb.width / 2, bb.y + Math.min(bb.height / 2, 30)]; };
    const glisser = async (de, chemin) => { await toucher('touchStart', [de]); await pg.waitForTimeout(450); for (const [x, y, w] of chemin) { await toucher('touchMove', [[x, y]]); await pg.waitForTimeout(w || 30); } await toucher('touchEnd', []); await pg.waitForTimeout(900); };
    const ordreDe = (i) => pg.evaluate((k) => [...document.querySelectorAll('.jt-jour')[k].querySelectorAll('.jt-liste > .jt-carte[data-id]')].map((c) => c.dataset.id), i);
    const recharge = async () => { await pg.reload(); await pg.waitForSelector('.a4.jt:not(.charge) .jt-jour', { timeout: 15000 }); await pg.waitForTimeout(600); };
    const avantG = await ordreDe(0);
    const de = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]'), haut = await centre('.jt-jour:first-child .jt-liste > .jt-carte:first-child');
    await glisser(de, Array.from({ length: 10 }, (_, k) => [de[0], de[1] + (haut[1] - 24 - de[1]) * (k + 1) / 10]));
    const ordreG = await ordreDe(0), envoi1 = monde.journal.filter((a) => a.action === 'glisser').pop();
    verifier(avantG.indexOf('t6') > 0 && ordreG[0] === 't6' && !!envoi1 && envoi1.id === 't6' && envoi1.jour === auj && envoi1.ids[0] === 't6', `${L} C124 : appui long + glisser vers le haut = carte réordonnée dans le jour, action « glisser » du cœur (${avantG.join(',')} → ${ordreG.join(',')})`);
    await recharge();
    verifier((await ordreDe(0))[0] === 't6', `${L} C124 : après rechargement, la carte reste en tête du jour (${(await ordreDe(0)).join(',')})`);
    const de2 = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]');
    await glisser(de2, [[de2[0] + 30, de2[1]], [vue.width / 2 + 60, de2[1]], [vue.width - 12, de2[1], 900], [vue.width - 70, de2[1] + 6, 300], [vue.width / 2, de2[1] + 200, 300]]);
    const t6 = await monde.base.un('qg_taches', 'id', 't6'), envoi2 = monde.journal.filter((a) => a.action === 'glisser').pop();
    verifier(t6.date === demain && envoi2.jour === demain && envoi2.ids.includes('t6'), `${L} C124 : carte amenée au bord droit = posée dans le jour suivant (cœur : ${t6.date}, ordre envoyé ${envoi2.ids.join(',')})`);
    await pg.waitForTimeout(4500); // le bandeau « Annuler » passe
    await recharge();
    verifier((await ordreDe(1)).includes('t6') && !(await ordreDe(0)).includes('t6'), `${L} C124 : après rechargement, la carte est dans Demain (${(await ordreDe(1)).join(',')})`);
    await pg.screenshot({ path: path.join(DOSSIER, `glisse-${vue.width}-${taille}.png`) });
    // changer de jour : le point suit
    await pg.click('.jt-points button:nth-child(2)'); await pg.waitForTimeout(900);
    verifier(await pg.locator('.jt-points button:nth-child(2)').getAttribute('aria-current') === 'true', `${L} ECR32 : le 2e point est marqué sur la page de demain`);
    await pg.screenshot({ path: path.join(DOSSIER, `demain-${vue.width}-${taille}.png`) });
    await pg.click('.jt-points button:nth-child(1)'); await pg.waitForTimeout(900);
    // P2 : toucher le rond = Fait, la carte reste
    await pg.click('.jt-jour:first-child .jt-carte[data-id="t1"] [data-cocher]'); await pg.waitForTimeout(700);
    verifier(await pg.locator('.jt-carte[data-id="t1"].faite').count() === 1 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `${L} ECR24 : rond = Fait (cœur), la carte reste cochée`);
    // F1, F2 : toucher la carte = fiche pleine page, « Fait » en tête, « Demain »
    await pg.click('.jt-jour:first-child .jt-carte[data-id="t3"] .corps'); await pg.waitForSelector('.ficheTel [data-principal]', { timeout: 5000 }); await pg.waitForTimeout(300);
    const fp = await pg.locator('.ficheTel [data-principal]').boundingBox();
    verifier(!!fp && fp.y + fp.height <= vue.height && fp.width >= vue.width - 60, `${L} F2 : « Fait » pleine largeur, visible sans défiler`);
    verifier(await pg.locator('.ficheTel [data-archiver]', { hasText: 'Archiver cette action' }).count() === 1 && await pg.locator('.ficheTel', { hasText: 'Effacer' }).count() === 0, `${L} F2 : « Archiver cette action » remplace « Effacer »`);
    await pg.screenshot({ path: path.join(DOSSIER, `fiche-${vue.width}-${taille}.png`) });
    await pg.click('.ficheTel [data-demain]'); await pg.waitForTimeout(900);
    verifier((await monde.base.un('qg_taches', 'id', 't3')).date === demain && await pg.locator('.ficheTel').count() === 0, `${L} F2 : « Demain » déplace (cœur) et ferme la fiche`);
    // P1 : la fiche d'une tâche en retard dit le retard
    await pg.waitForSelector('.a4.jt .jt-carte[data-id="t2"]'); await pg.waitForTimeout(400);
    await pg.click('.jt-jour:first-child .jt-carte[data-id="t2"] .corps'); await pg.waitForSelector('.ficheTel .ft-puce'); await pg.waitForTimeout(300);
    verifier(/En retard de 2 jours/.test(await pg.locator('.ficheTel .ft-puce').textContent()), `${L} F2 : la puce dit « En retard de 2 jours »`);
    await pg.click('.ficheTel [data-fermer]'); await pg.waitForTimeout(300);
    // J2 : Ajouter avec son bouton pleine largeur ; le ✓ et Siri partent
    await pg.click('.jt-jour:first-child .jt-ajout'); await pg.waitForSelector('#feuille .ajout-tel'); await pg.waitForTimeout(300);
    const aj = await pg.locator('#feuille .ajout-tel').boundingBox();
    verifier(!!aj && aj.width >= vue.width - 80 && aj.height >= 52 && !(await pg.locator('#feuille .siri-ligne').isVisible()), `${L} J2 : bouton « Ajouter » pleine largeur, Siri parti dans Plus`);
    await pg.screenshot({ path: path.join(DOSSIER, `ajouter-${vue.width}-${taille}.png`) });
    await pg.click('#feuille .f-fermer'); await pg.waitForTimeout(400);
    // B3 : Plus
    await pg.click('#onglets [data-vue="plus"]'); await pg.waitForSelector('.plus-tel:not(.charge)'); await pg.waitForTimeout(300);
    verifier(await pg.locator('.plus-tel a[href="/siri.html"]').count() === 1 && await pg.locator('.plus-tel [data-vue="reglages"]').count() === 1 && await pg.locator('.plus-tel [data-vue="rdv"]').count() === 1, `${L} B3 : Plus montre Agenda, Siri, Réglages`);
    await pg.screenshot({ path: path.join(DOSSIER, `plus-${vue.width}-${taille}.png`) });
    await pg.click('.plus-tel [data-vue="idees"]'); await pg.waitForSelector('.idees7'); await pg.waitForTimeout(400);
    verifier(/‹ Plus/.test(await pg.locator('.idees7 .nav .retour4').textContent()), `${L} B2 : une page ouverte par-dessus dit « ‹ Plus »`);
    if (await pg.locator('.idees7 [data-idee-id]').count()) {
      await pg.click('.idees7 [data-idee-id]'); await pg.waitForTimeout(500);
      const rs = await pg.evaluate(() => [...document.querySelectorAll('#contenu .ft-retour')].filter((x) => x.offsetParent).map((x) => x.textContent));
      verifier(rs.length === 1 && rs[0] === '‹ Idées', `${L} M3 : une idée ouverte, un seul retour « ‹ Idées » (${rs.join(', ')})`);
      await pg.click('#contenu .ft-retour'); await pg.waitForSelector('.idees7 [data-idee-id]'); await pg.waitForTimeout(300);
    } else verifier(false, `${L} M3 : le monde de test devrait avoir une idée`);
    await pg.click('.idees7 .nav .retour4'); await pg.waitForSelector('.plus-tel'); 
    // J1 : J'attends
    await pg.click('#onglets [data-vue="attends"]'); await pg.waitForSelector('.attends4:not(.charge)'); await pg.waitForTimeout(300);
    verifier(await pg.locator('.attends4 [data-recu]').count() === 2 && await pg.locator('.attends4 .section', { hasText: 'À relancer aujourd’hui' }).count() === 1, `${L} J1 : « À relancer aujourd’hui », « Reçu » sur chaque ligne`);
    verifier(!(await pg.locator('.attends4 > .nav').isVisible()), `${L} B2 : J’attends sans « ‹ » ni « ··· »`);
    const ta = await pg.evaluate(TEXTES_SURS, '.attends4');
    verifier(!ta.length, `${L} G1 : J’attends, rien de coupé ni de superposé ${ta.join(' | ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, `attends-${vue.width}-${taille}.png`) });
    // M2, F1, F5 : Tout voir depuis Plus ; M1 : Un jour au nouveau style
    await pg.click('#onglets [data-vue="plus"]'); await pg.waitForSelector('.plus-tel:not(.charge)'); await pg.waitForTimeout(300);
    await pg.click('.plus-tel [data-vue="faire"]'); await pg.waitForSelector('.tout4:not(.charge)'); await pg.waitForTimeout(500);
    const tv = await pg.evaluate(TEXTES_SURS, '.tout4');
    verifier(!tv.length, `${L} M2 : Tout voir, rien de coupé ni de superposé ${tv.join(' | ')}`);
    verifier(!(await pg.locator('.tout4 nav.acces').isVisible()) && await pg.locator('#onglets [data-vue="plus"][aria-current="true"]').count() === 1, `${L} F5, F1 : Tout voir sans « Ailleurs » (dans Plus), onglet Plus allumé`);
    await pg.screenshot({ path: path.join(DOSSIER, `toutvoir-${vue.width}-${taille}.png`) });
    await pg.click('.tout4 .nav .retour4'); await pg.waitForSelector('.plus-tel:not(.charge)'); await pg.waitForTimeout(300);
    await pg.click('.plus-tel [data-vue="unjour"]'); await pg.waitForSelector('.unjour-tel:not(.charge)'); await pg.waitForTimeout(400);
    const uj = await pg.evaluate(() => ({ retour: (document.querySelector('.unjour-tel .nav .retour4') || {}).textContent || '', titre: getComputedStyle(document.querySelector('.unjour-tel .titre')).color, fond: getComputedStyle(document.body).backgroundColor, ancien: !!document.querySelector('#contenu .resume .tuiles') }));
    const tu = await pg.evaluate(TEXTES_SURS, '.unjour-tel');
    verifier(/‹ Plus/.test(uj.retour) && !uj.ancien && uj.titre !== 'rgb(0, 0, 0)' && !tu.length && await pg.locator('#onglets [data-vue="plus"][aria-current="true"]').count() === 1, `${L} M1 : « Un jour » au style du téléphone, retour « ‹ Plus » (${uj.retour}, ${uj.titre}) ${tu.join(' | ')}`);
    await pg.screenshot({ path: path.join(DOSSIER, `unjour-${vue.width}-${taille}.png`) });
    // D1 : Dossiers
    await pg.click('#onglets [data-vue="projets"]'); await pg.waitForSelector('.dos4-page:not(.charge)'); await pg.waitForTimeout(300);
    verifier(await pg.locator('.dos4-page .titre .compteur').count() === 0, `${L} D1 : plus de « N en cours » en double`);
    await pg.screenshot({ path: path.join(DOSSIER, `dossiers-${vue.width}-${taille}.png`) });
    // relecture C123 (après 2) : le dossier ouvert aligné à gauche comme les autres pages, l'anneau entièrement visible
    await pg.click(`.dos4-page [data-dossier="${DA}"]`); await pg.waitForSelector('.dos4.page #dossier-titre:not([aria-busy])', { timeout: 5000 }); await pg.waitForTimeout(500);
    const dg = await pg.evaluate(() => {
      const gauche = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); return Math.round(Math.min(...[...rg.getClientRects()].map((x) => x.left))); };
      const sec = document.querySelector('.dos4.page'), an = sec.querySelector('.dos-tete .mini-anneau').getBoundingClientRect(), ti = sec.querySelector('#dossier-titre').getBoundingClientRect();
      return { retour: gauche(sec.querySelector('.ft-retour')), sections: [...sec.querySelectorAll('.sec-dos h2')].map(gauche), anneau: [Math.round(an.left), Math.round(an.right), Math.round(an.top), Math.round(an.bottom)], titre: Math.round(ti.left), large: innerWidth, texte: (() => { const rg = document.createRange(); rg.selectNodeContents(sec.querySelector('.dos-tete .mini-anneau b')); return Math.round(rg.getBoundingClientRect().width); })() };
    });
    verifier(dg.retour <= 32 && dg.sections.length >= 2 && dg.sections.every((x) => x <= 32), `${L} : dossier ouvert, « ‹ Dossiers » et les titres de section à gauche (${dg.retour}, ${dg.sections.join(', ')})`);
    verifier(dg.anneau[0] >= 8 && dg.anneau[1] <= dg.large - 8 && dg.anneau[1] <= dg.titre && dg.texte <= dg.anneau[1] - dg.anneau[0] - 8, `${L} : dossier ouvert, anneau entièrement visible, « 0/2 » dedans, à gauche du titre (${dg.anneau.join(', ')} ; texte ${dg.texte} ; titre ${dg.titre})`);
    await pg.screenshot({ path: path.join(DOSSIER, `dossier-ouvert-${vue.width}-${taille}.png`) });
    verifier(!err.length, `${L} : aucune erreur JavaScript ${err.join(' | ')}`);
    await cx.close();
  }
}
await Promise.race([b.close(), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections?.(); s.close(); // sous Windows, la fermeture de Chromium peut ne jamais rendre la main
console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); } else { console.log('Tout est bon.'); process.exit(0); }
