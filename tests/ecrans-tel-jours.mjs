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
import { MESURE, LARGEUR } from './contraste.mjs';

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
const plusTard = new Date(Date.now() + 60000).toISOString(); // C136 : la carte à glisser n'est pas la 1re (les retards sont en bas)
const encorePlusTard = new Date(Date.now() + 120000).toISOString();
const DA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const fiche = (id, titre) => ({ id, url: null, properties: { Type: { select: { name: 'Projet' } }, 'Élément': { title: [{ plain_text: titre }] }, 'Archivé': { checkbox: false } } });
let monde;
const nouveauMonde = async (opt = {}) => {
  const base = baseMemoire({
    qg_taches: [
      { id: 't1', statut: 'ouverte', titre: 'Envoyer le relevé inventé', date: auj, dossier_id: DA, cree_le: maintenant },
      { id: 't2', statut: 'ouverte', titre: 'Étape inventée en retard', date: ajouterJours(auj, -2), dossier_id: DA, cree_le: maintenant },
      { id: 't3', statut: 'ouverte', titre: 'Rembourser la caution inventée de l’appartement de la rue Imaginaire, avec un titre vraiment très long pour tenir sur trois lignes', date: auj, cree_le: encorePlusTard },
      { id: 't4', statut: 'ouverte', titre: 'Tâche inventée de demain', date: demain, cree_le: maintenant },
      { id: 't6', statut: 'ouverte', titre: 'Carte inventée à glisser', date: auj, cree_le: plusTard },
      { id: 't5', statut: 'faite', titre: 'Tâche inventée déjà faite', date: auj, cree_le: maintenant, faite_le: maintenant },
      ...(opt.beaucoup ? Array.from({ length: 45 }, (_, i) => ({ id: 'v' + i, statut: 'ouverte', titre: 'Envoyer à la société inventée n° ' + (i + 1) + ' le dossier complet', date: ajouterJours(auj, -3), cree_le: maintenant })) : []),
      ...Array.from({ length: 9 }, (_, i) => ({ id: 'l' + i, statut: 'ouverte', titre: 'Tâche inventée de la longue liste n° ' + (i + 1), date: ajouterJours(auj, 3), cree_le: maintenant }))
    ],
    qg_relances: [
      { id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', envoye_le: ajouterJours(auj, -6), prochaine: auj, version: 1, cree_le: maintenant, source: 'tri' },
      { id: 'r2', statut: 'ouverte', genre: 'attente', objet: 'Pièce inventée', contact: 'Agence Test', envoye_le: ajouterJours(auj, -1), prochaine: ajouterJours(auj, 3), dossier_id: DA, version: 1, cree_le: maintenant, source: 'tri' }
    ],
    qg_historique: [],
    qg_questions: opt.beaucoup ? [{ id: 'q1', cle: 'mr:q1', statut: 'ouverte', posee_le: auj, cree_le: maintenant, choix: ['Oui', 'Non'], texte: 'Ce mail de Société Exemple du 10/12 est la réponse pour « Devis inventé » ?', action: { type: 'meme_relance', existant: 'r1', donnees: { contact: 'Société Exemple' } }, contexte: {} }] : []
  });
  await base.etatEcrire('fiches:import', { le: maintenant, importees: 1 });
  await base.etatEcrire('fiche:' + DA, fiche(DA, 'Dossier inventé A'));
  lecteursAgenda.rdv = async (debut, fin) => ({ evenements: [{ id: 'e1', titre: 'Visite inventée de l’appartement', debut: `${demain}T10:00`, fin: `${demain}T11:00`, journee: false }].filter((e) => e.debut.slice(0, 10) >= debut && e.debut.slice(0, 10) <= fin), agenda: 'ok' });
  monde = { base, c: coeur({ base, qui: 'test', juge: async () => ({ verdict: 'different' }), choisir: async () => null }), journal: [] };
  return monde;
};

let lent = 0, lentFiche = 0; // C127 : serveur lent à l'ouverture (ms) ; C134 : fiche lente à préparer (ms)
const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/home' && u.searchParams.get('op') === 'coeur') {
      if (lent && req.method === 'GET') await new Promise((ok) => setTimeout(ok, lent));
      let corps = '';
      for await (const b of req) corps += b;
      const vue = u.searchParams.get('vue') || 'jour';
      if (lentFiche && vue === 'fiche8') await new Promise((ok) => setTimeout(ok, lentFiche));
      const a = req.method === 'POST' ? JSON.parse(corps || '{}') : null;
      if (a) monde.journal.push(a);
      const r = a ? await agir(a, monde.c) : await lireVue(vue, Object.fromEntries(u.searchParams), monde.c);
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r));
    }
    if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    const f = u.pathname === '/' ? '/index.html' : /\.\w+$/.test(u.pathname) ? u.pathname : u.pathname + '.html'; // comme vercel.json : /a-toi → a-toi.html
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
    const sousA = await pg.locator('.jt-jour.auj .jt-sous').textContent(), retardA = h.jours[0].cartes.filter((c) => c.genre !== 'rdv' && c.retard > 0 && !c.faite).length;
    verifier(sousA === (retardA ? `Aujourd’hui · ${retardA} en retard` : 'Aujourd’hui'), `${L} M3 : une ligne courte sous l’en-tête, un seul nombre ailleurs (« ${sousA} »)`);
    // relecture 4 (F2) : le coach, une seule ligne ; rien s'il redit la 1re carte à faire ; trop long = coupé par la phrase, jamais « … »
    const co = await pg.evaluate(async () => {
      const prem = document.querySelector('.jt-jour.auj .jt-carte[data-id]:not(.faite) .t').textContent.replace(/^● /, ''), p0 = document.querySelector('.jt-jour.auj .jt-coach');
      const src = [...document.scripts].map((x) => x.src).concat([...performance.getEntriesByType('resource')].map((x) => x.name)).find((u) => /jours-tel\.js\?v=/.test(u));
      const { ajusterCoach } = await import(src), essai = (t) => { const p = document.createElement('p'); p.className = 'jt-coach'; p.textContent = t; document.querySelector('.jt-jour.auj').appendChild(p); ajusterCoach(p); const r = { cache: p.hidden, texte: p.textContent, une: p.getBoundingClientRect().height <= parseFloat(getComputedStyle(p).lineHeight) * 1.5, deborde: p.scrollWidth > p.clientWidth + 1 }; p.remove(); return r; };
      return { prem, present: !!p0 && !p0.hidden, texte: p0 ? p0.textContent : '', autres: document.querySelectorAll('.jt-jour:not(.auj) .jt-coach').length, court: essai('Tout est fait.'), long: essai('Rien de prévu aujourd’hui : profite bien de cette journée tranquille, ou ajoute une action si tu veux.'), trop: essai('Commence par « ' + 'une très longue carte inventée '.repeat(4) + '» : en retard de 2 jours.') };
    });
    verifier(!co.present && !co.autres, `${L} F2 : le coach redit la 1re carte (« ${co.prem} ») = pas affiché (${co.texte || 'rien'}) ; jamais sur les autres jours`);
    verifier(!co.court.cache && co.court.une && !co.court.deborde && co.court.texte === 'Tout est fait.', `${L} F2 : phrase courte du coach sur une ligne (« ${co.court.texte} »)`);
    verifier(co.long.cache || (co.long.une && !co.long.deborde && co.long.texte === 'Rien de prévu aujourd’hui.' && !/…/.test(co.long.texte)), `${L} F2 : phrase trop longue coupée par la phrase, une ligne, sans « … » (« ${co.long.cache ? 'cachée' : co.long.texte} »)`);
    verifier(co.trop.cache, `${L} F2 : 1re phrase encore trop longue = coach caché, rien de coupé au milieu d'un mot`);
    const bf = await pg.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#onglets [data-vue="attends"] .tel-badge')).fontSize));
    verifier(bf >= 16, `${L} F1 : badge de J’attends lisible (${bf} px, 16 au moins)`);
    const badge = await pg.locator('#onglets [data-vue="attends"] .tel-badge').textContent().catch(() => '');
    verifier(badge === String(h.tuiles.attends) && h.tuiles.attends > 0 && (await pg.locator('#onglets [data-vue="attends"]').getAttribute('aria-label')) === `J’attends, ${h.tuiles.attends}`, `${L} M2 : badge doux « ${badge} » sur l’onglet J’attends (vue huit : ${h.tuiles.attends})`);
    // C124 : la présentation du tableau Trello de Franck
    const tr = await pg.evaluate(() => { const violet = getComputedStyle(document.body).backgroundImage, l = [...document.querySelectorAll('.jt-jour')], a = l[0].getBoundingClientRect(), b = l[1].getBoundingClientRect(), c = l[0].querySelector('.jt-carte[data-id]'); return { violet, fond: getComputedStyle(l[0]).backgroundColor, page: getComputedStyle(document.body).backgroundColor, rayon: parseFloat(getComputedStyle(l[0]).borderTopLeftRadius), large: Math.round(a.width), voisin: Math.round(b.left), w: innerWidth, h2: l.map((s) => s.querySelector('.jt-tete h2').textContent), menu: l.every((s) => s.querySelector('.jt-tete .jt-nb') && s.querySelector('.jt-tete [data-menu]')), ajout: l.every((s) => s.querySelector('.jt-ajout').textContent === '+ Ajouter une carte' && (s.lastElementChild.classList.contains('jt-ajout') || (s.classList.contains('auj') && s.lastElementChild.previousElementSibling.classList.contains('jt-ajout')))), carte: getComputedStyle(c).backgroundColor, ombre: getComputedStyle(c).boxShadow !== 'none', groupes: document.querySelectorAll('.jt-groupe, .jt-jour h3').length, snap: getComputedStyle(document.querySelector('#jt-jours')).scrollSnapType }; });
    verifier(tr.fond !== tr.page && tr.rayon >= 12 && tr.large >= tr.w - 60 && tr.large <= tr.w - 30 && tr.voisin < tr.w && tr.carte === 'rgb(255, 255, 255)' && tr.ombre && /x mandatory/.test(tr.snap), `${L} C124 : un panneau gris arrondi par jour, presque pleine largeur, le voisin dépasse, cartes blanches ombrées, page par page (${tr.large}/${tr.w}, voisin à ${tr.voisin}, ${tr.fond})`);
    verifier(tr.h2.every((x) => /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d{1,2}$/.test(x)) && tr.menu && tr.ajout && tr.groupes === 0 && /rgb\(108, 79, 163\)/.test(tr.violet || ''), `${L} C124 : en-tête « ${tr.h2[0]} » avec nombre et « ··· », « + Ajouter une carte » en bas, plus de groupes, fond violet comme Trello (C137) (${tr.page}, pas le rose de Trello)`);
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
    // B1 : 4 onglets, et le micro au milieu (C145)
    const onglets = await pg.evaluate(() => [...document.querySelectorAll('#onglets button')].filter((x) => x.offsetParent !== null).map((x) => [...x.querySelectorAll('span')].filter((y) => getComputedStyle(y).display !== 'none').map((y) => y.textContent).join('').trim()));
    verifier(JSON.stringify(onglets) === JSON.stringify(['Jours', 'J’attends', 'Ajouter', 'Dossiers', 'Plus']), `${L} B1 : 4 onglets visibles sur l’accueil (${onglets.join(', ') || (taille > 100 ? 'libellés cachés à 200 %' : '')})` + (taille > 100 ? ' (à 200 % : icônes seules, noms gardés pour la lecture)' : ''));
    await pg.screenshot({ path: path.join(DOSSIER, `jours-${vue.width}-${taille}.png`) });
    // C124 : glisser-déposer au doigt (vrais événements tactiles de Chromium : appui long, glisser, lâcher), comme Trello
    const cdp = await cx.newCDPSession(pg);
    const toucher = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
    const centre = async (sel) => { await pg.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest' })); await pg.waitForTimeout(250); const bb = await pg.locator(sel).boundingBox(); return [bb.x + bb.width / 2, bb.y + Math.min(bb.height / 2, 30)]; };
    const boite = async (sel) => pg.locator(sel).boundingBox(); // sans faire défiler
    const enHaut = () => pg.evaluate(() => { document.querySelectorAll('.jt-liste').forEach((l) => { l.scrollTop = 0; }); });
    const glisser = async (de, chemin) => { await toucher('touchStart', [de]); await pg.waitForTimeout(450); for (const [x, y, w] of chemin) { await toucher('touchMove', [[x, y]]); await pg.waitForTimeout(w || 30); } await toucher('touchEnd', []); await pg.waitForTimeout(900); };
    const ordreDe = (i) => pg.evaluate((k) => [...document.querySelectorAll('.jt-jour')[k].querySelectorAll('.jt-liste > .jt-carte[data-id]')].map((c) => c.dataset.id), i);
    const recharge = async () => { await pg.reload(); await pg.waitForSelector('.a4.jt:not(.charge) .jt-jour', { timeout: 15000 }); await pg.waitForTimeout(600); };
    const avantG = await ordreDe(0);
    await enHaut(); const haut = await centre('.jt-jour:first-child .jt-liste > .jt-carte:first-child'), de = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]');
    { const lt = await pg.evaluate(() => document.querySelector('.jt-jour.auj .jt-liste').getBoundingClientRect().top), cible = Math.max(lt + 6, haut[1] - 24); // C136 : on tient en haut de la colonne le temps qu'elle remonte (Trello)
      await glisser(de, [...Array.from({ length: 10 }, (_, k) => [de[0], de[1] + (cible - de[1]) * (k + 1) / 10]), [de[0], cible, 1800]]); }
    const ordreG = await ordreDe(0), envoi1 = monde.journal.filter((a) => a.action === 'glisser').pop();
    verifier(avantG.indexOf('t6') > 0 && ordreG[0] === 't6' && !!envoi1 && envoi1.id === 't6' && envoi1.jour === auj && envoi1.ids[0] === 't6', `${L} C124 : appui long + glisser vers le haut = carte réordonnée dans le jour, action « glisser » du cœur (${avantG.join(',')} → ${ordreG.join(',')})`);
    await recharge();
    verifier((await ordreDe(0))[0] === 't6', `${L} C124 : après rechargement, la carte reste en tête du jour (${(await ordreDe(0)).join(',')})`);
    // relecture C124 (F1) : réordonner dans le jour propose « Annuler », qui remet l'ordre d'avant
    {
      await enHaut(); const av = await ordreDe(0), d1 = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]'), b2 = await boite('.jt-jour:first-child .jt-liste > .jt-carte[data-id]:nth-child(2)');
      await glisser(d1, Array.from({ length: 8 }, (_, k) => [d1[0], d1[1] + (b2.y + b2.height * 0.75 - d1[1]) * (k + 1) / 8]));
      const ap = await ordreDe(0), vu = await pg.locator('#t-annuler').waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false); // PC chargé : le bandeau peut tarder
      if (vu) { await pg.click('#t-annuler'); await pg.waitForTimeout(1200); }
      const dern = monde.journal.filter((a) => a.action === 'glisser').pop() || { ids: [] };
      verifier(ap.indexOf('t6') > 0 && vu && JSON.stringify(dern.ids) === JSON.stringify(av.filter(Boolean)), `${L} F1 : réordonner propose « Annuler », qui renvoie l'ordre d'avant (${av.join(',')} → ${ap.join(',')} → ${dern.ids.join(',')})`);
      await recharge();
      verifier((await ordreDe(0))[0] === 't6', `${L} F1 : après Annuler et rechargement, l'ordre d'avant est revenu (${(await ordreDe(0)).join(',')})`);
    }
    // relecture C124 (F2, G1) : doigt immobile près du bas = la colonne défile seule ; lâchée hors des jours = la carte revient, rien n'est écrit
    {
      await enHaut(); const av = await ordreDe(0), n0 = monde.journal.length, d1 = await pg.locator('.jt-jour:first-child .jt-carte[data-id="r1"]').evaluate((e) => { e.closest('.jt-liste').scrollTop = 0; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + Math.min(b.height / 2, 30)]; });
      const lb = await pg.evaluate(() => { const l = document.querySelector('.jt-jour.auj .jt-liste'); const r = l.getBoundingClientRect(); return { bas: r.bottom, deborde: l.scrollHeight > l.clientHeight + 4 }; });
      await toucher('touchStart', [d1]); await pg.waitForTimeout(450);
      for (let k = 1; k <= 6; k++) { await toucher('touchMove', [[d1[0], d1[1] + (lb.bas - 20 - d1[1]) * k / 6]]); await pg.waitForTimeout(30); }
      await pg.waitForTimeout(1600); // C135 : comme Trello, le défilement démarre doucement (1,2 s)
      const defile = await pg.evaluate(() => document.querySelector('.jt-jour.auj .jt-liste').scrollTop);
      if (lb.deborde) verifier(defile > 20, `${L} F2 : doigt immobile près du bas de la colonne = elle défile seule (${defile} px)`);
      const ong = await pg.locator('#bandeau-tel').boundingBox(); // C156 : en bas, la zone « Archiver » couvre les onglets ; on lâche sur « Ma journée »
      for (const y of [ong.y + 10, ong.y + ong.height / 2]) { await toucher('touchMove', [[vue.width / 2, y]]); await pg.waitForTimeout(60); }
      await pg.waitForTimeout(300); await toucher('touchEnd', []); await pg.waitForTimeout(900);
      const etat = await pg.evaluate(() => ({ f: document.querySelectorAll('.jt-fantome').length, t: document.querySelectorAll('.jt-carte.trou').length, g: document.querySelectorAll('.a4.jt.glisse').length }));
      const ap = await ordreDe(0);
      verifier(!etat.f && !etat.t && !etat.g && monde.journal.length === n0 && JSON.stringify(ap) === JSON.stringify(av), `${L} G1 : lâchée hors des jours = la carte revient à sa place, rien d’écrit, rien de figé (${JSON.stringify(etat)}, ${JSON.stringify(monde.journal.slice(n0))})`);
      await pg.screenshot({ path: path.join(DOSSIER, `lacher-onglets-${vue.width}-${taille}.png`) });
      const q = await centre('.jt-jour:first-child .jt-carte[data-id="t1"] .corps');
      await toucher('touchStart', [q]); await pg.waitForTimeout(60); await toucher('touchEnd', []); await pg.waitForSelector('.ficheTel', { timeout: 5000 }).catch(() => null);
      verifier(await pg.locator('.ficheTel').count() === 1 && monde.journal.length === n0, `${L} G1 : le toucher suivant ouvre bien la fiche, sans envoi`);
      await pg.click('.ficheTel [data-fermer]'); await pg.waitForTimeout(400);
      // mise en arrière-plan pendant le glisser : le geste se termine proprement, rien n'est écrit
      await enHaut(); const d2 = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]');
      await toucher('touchStart', [d2]); await pg.waitForTimeout(450); await toucher('touchMove', [[d2[0], d2[1] + 60]]); await pg.waitForTimeout(100);
      await pg.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await pg.waitForTimeout(200); await toucher('touchEnd', []); await pg.waitForTimeout(600);
      verifier(!(await pg.locator('.jt-fantome, .jt-carte.trou').count()) && monde.journal.length === n0 && JSON.stringify(await ordreDe(0)) === JSON.stringify(av), `${L} G1 : appli mise en arrière-plan pendant le glisser = carte remise, rien d'écrit`);
    }
    // C183 : un rendez-vous se prend à l'appui long et descend sous une tâche de son jour ; « Annuler » le remet en tête ; aucun Calendrier ouvert
    {
      await recharge(); const D = `.jt-jour[data-date="${demain}"]`, tousD = () => pg.locator(`${D} .jt-liste > .jt-carte`).evaluateAll((l) => l.map((x) => x.dataset.id || x.dataset.rdvid));
      const av = await tousD(), r1 = await centre(`${D} .jt-carte[data-rdvid="e1"]`), t2 = await boite(`${D} .jt-liste > .jt-carte:nth-child(2)`);
      await glisser(r1, Array.from({ length: 8 }, (_, k) => [r1[0], r1[1] + (t2.y + t2.height * 0.9 - r1[1]) * (k + 1) / 8]));
      const ap = await tousD(), dern = monde.journal.filter((x) => x.action === 'glisser').pop() || {};
      verifier(av[0] === 'e1' && ap.indexOf('e1') === 1 && dern.rdv === true && dern.jour === demain, `${L} C183 : rendez-vous descendu sous une tâche (${av.join(',')} -> ${ap.join(',')})`);
      await recharge(); verifier((await tousD()).indexOf('e1') === 1, `${L} C183 : sa place est gardée après rechargement`);
      const r2 = await centre(`${D} .jt-carte[data-rdvid="e1"]`), t1 = await boite(`${D} .jt-liste > .jt-carte:nth-child(1)`);
      await glisser(r2, Array.from({ length: 8 }, (_, k) => [r2[0], r2[1] + (t1.y + 2 - r2[1]) * (k + 1) / 8]));
      verifier((await tousD())[0] === 'e1', `${L} C183 : remonté en tête à la main (${(await tousD()).join(',')})`);
    }
    // C141 : bouton ↙↗ = vue d'ensemble (2 jours entiers visibles), gardée au rechargement ; ↘↖ revient à un jour
    {
      await recharge(); await pg.locator('.a4.jt [data-zoom]').click(); await pg.waitForTimeout(400);
      const z = await pg.evaluate(() => { const l = [...document.querySelectorAll('.jt-jour')].map((x) => x.getBoundingClientRect()); return { entiers: l.filter((r) => r.left >= -1 && r.right <= innerWidth + 1).length, large: document.querySelector('.a4.jt').classList.contains('large') }; });
      await pg.screenshot({ path: path.join(DOSSIER, `zoom-${vue.width}-${taille}.png`) });
      await recharge(); const garde = await pg.evaluate(() => document.querySelector('.a4.jt').classList.contains('large'));
      await pg.locator('.a4.jt [data-zoom]').click(); await pg.waitForTimeout(400);
      const un = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour')].filter((x) => { const r = x.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }).length);
      verifier(z.large && z.entiers >= 2 && garde && un === 1, `${L} C141 : ↙↗ = ${z.entiers} jours entiers visibles, gardé au rechargement (${garde}) ; ↘↖ = ${un} jour`);
      await recharge();
    }
    // C140 : « + Ajouter une carte » = on écrit dans la colonne ; Entrée ajoute, le champ reste ouvert ; ✕ le ferme
    {
      await recharge(); const n0 = monde.journal.length;
      await pg.locator('.jt-jour.auj .jt-ajout').click(); await pg.waitForTimeout(200);
      const ouvert = await pg.locator('.jt-jour.auj .jt-saisie textarea').count();
      await pg.locator('.jt-jour.auj .jt-saisie textarea').fill('Appeler le plombier inventé'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(900);
      const env = monde.journal.slice(n0).find((x) => x.action === 'ajouter');
      const vu = await pg.evaluate(() => ({ carte: [...document.querySelectorAll('.jt-jour.auj .jt-liste .t')].some((t) => /plombier inventé/.test(t.textContent)), champ: !!document.querySelector('.jt-jour.auj .jt-saisie textarea'), vide: (document.querySelector('.jt-jour.auj .jt-saisie textarea') || {}).value === '' }));
      verifier(ouvert === 1 && !!env && env.texte === 'Appeler le plombier inventé' && vu.carte && vu.champ && vu.vide, `${L} C140 : écrit dans la colonne + Entrée = carte ajoutée (${env ? env.action : 'rien'}), champ resté ouvert et vidé`);
      await pg.locator('.jt-jour.auj .jt-saisie-x').click(); await pg.waitForTimeout(400);
      verifier(!(await pg.locator('.jt-saisie').count()) && await pg.locator('.jt-jour.auj .jt-ajout').isVisible(), `${L} C140 : ✕ referme le champ, « + Ajouter une carte » revient`);
      await pg.waitForTimeout(1500); await recharge();
    }
    // C135 : lâchée, la carte vole jusqu'à sa place (0,33 à 0,55 s, comme Trello) au lieu d'apparaître d'un coup
    {
      await recharge(); await enHaut(); const d1 = await centre('.jt-jour:first-child .jt-carte[data-id="t1"]');
      await toucher('touchStart', [d1]); await pg.waitForTimeout(450); await toucher('touchMove', [[d1[0] + 20, d1[1] + 40]]); await pg.waitForTimeout(80); await toucher('touchMove', [[d1[0] + 40, d1[1] + 50]]); await pg.waitForTimeout(80);
      await toucher('touchEnd', []); await pg.waitForTimeout(90);
      const vole = await pg.locator('.jt-fantome.pose').count(); await pg.waitForTimeout(800);
      verifier(vole === 1 && !(await pg.locator('.jt-fantome, .jt-carte.trou').count()), `${L} C135 : carte lâchée = elle vole à sa place puis redevient la carte (${vole})`);
      await pg.waitForTimeout(4200); await recharge();
    }
    // C131 : tenir une tâche fait apparaître « Archiver » en bas ; lâchée dessus = archivée (action du cœur), « Annuler » la remet
    // C156 : une relance aussi (même zone, fermée « abandon » puis remise)
    for (const id of ['t1', 'r1']) {
      await recharge(); await enHaut(); const n0 = monde.journal.length, d1 = await centre(`.jt-jour:first-child .jt-carte[data-id="${id}"]`);
      await toucher('touchStart', [d1]); await pg.waitForTimeout(450); await toucher('touchMove', [[d1[0], d1[1] - 10]]); await pg.waitForTimeout(80);
      const z = await pg.locator('.jt-poubelle').boundingBox();
      for (let k = 1; k <= 6; k++) { await toucher('touchMove', [[d1[0], d1[1] + (z.y + z.height / 2 - d1[1]) * k / 6]]); await pg.waitForTimeout(40); }
      const allume = await pg.locator('.a4.jt.sur-poubelle').count();
      await pg.screenshot({ path: path.join(DOSSIER, `poubelle-${id}-${vue.width}-${taille}.png`) });
      await toucher('touchEnd', []); await pg.waitForTimeout(900);
      const env = monde.journal.slice(n0), vu = await pg.locator('#t-annuler').isVisible();
      verifier(z.height >= 44 && allume === 1 && env.some((a) => a.action === 'archiver' && a.id === id) && !(await pg.locator(`.jt-carte[data-id="${id}"]`).count()) && vu, `${L} C131 ${id} : carte lâchée sur « Archiver » = archivée, « Annuler » proposé (${env.map((a) => a.action).join(',')})`);
      if (vu) { await pg.click('#t-annuler'); await pg.waitForTimeout(1200); }
      verifier(monde.journal.slice(n0).some((a) => a.action === 'desarchiver' && a.id === id), `${L} C131 ${id} : « Annuler » remet la carte`);
      await recharge();
    }
    // C133 (« pas aussi fluide que dans Trello ») : 4 preuves. Doigt qui tremble = carte quand même soulevée ; le jour voisin dépasse ;
    // les autres cartes glissent (animation) ; près du bord, les jours défilent en continu (pas de saut). Lâchée sur les onglets : rien.
    {
      await recharge(); await enHaut(); const n0 = monde.journal.length, d1 = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]');
      const voisin = await pg.evaluate(() => { const r = document.querySelectorAll('.jt-jour')[1].getBoundingClientRect(); return innerWidth - r.left; });
      await toucher('touchStart', [d1]); await pg.waitForTimeout(120); await toucher('touchMove', [[d1[0] + 7, d1[1] + 6]]); await pg.waitForTimeout(330);
      const leve = await pg.locator('.jt-fantome').count();
      const b0 = await boite('.jt-jour:first-child .jt-liste > .jt-carte[data-id]:nth-child(3)'); // vers le bas : les cartes du dessus remontent
      const l0 = await boite('.jt-jour:first-child .jt-liste'); // C177 : le doigt reste dans la liste, jamais sur la zone « Archiver » en dessous
      await toucher('touchMove', [[d1[0], Math.min(b0.y + b0.height, l0.y + l0.height) - 4]]); await pg.waitForTimeout(40);
      const anime = await pg.evaluate(() => [...document.querySelectorAll('.jt-jour:first-child .jt-carte')].some((c) => c.getAnimations().length > 0));
      const pp = () => pg.evaluate(() => document.querySelector('#jt-jours').scrollLeft);
      const x0 = await pp(); await toucher('touchMove', [[vue.width - 6, d1[1]]]);
      const pas = []; for (let k = 0; k < 5; k++) { await pg.waitForTimeout(120); pas.push(await pp()); }
      const montee = pas.every((v, k) => v >= (k ? pas[k - 1] : x0)) && pas[4] > x0 + 20, sauts = pas.map((v, k) => v - (k ? pas[k - 1] : x0));
      const ong = await pg.locator('#onglets').boundingBox();
      await toucher('touchCancel', []); await pg.waitForTimeout(900);
      verifier(leve === 1, `${L} C133 : doigt qui tremble de 9 px pendant l'appui = carte soulevée quand même`);
      verifier(voisin >= 16, `${L} C133 : le jour d'après dépasse de ${Math.round(voisin)} px (on voit où va la carte)`);
      verifier(anime, `${L} C133 : les autres cartes glissent pour faire la place (animation), elles ne sautent pas`);
      verifier(montee && Math.max(...sauts) < 200, `${L} C133 : au bord, les jours défilent en continu, sans saut (${sauts.map(Math.round).join(', ')} px)`);
      verifier(monde.journal.length === n0 && !(await pg.locator('.jt-fantome, .jt-carte.trou').count()), `${L} C133 : lâchée sur les onglets après défilement = rien d'écrit`);
      await recharge();
    }
    // relecture C124 (M1) : colonne plus longue que le panneau = fondu et « ↓ N autres » ; à 200 %, au moins 2 cartes entières visibles
    {
      const m = await pg.evaluate(() => { const l = document.querySelector('.jt-jour.auj .jt-liste'); l.scrollTop = 0; l.dispatchEvent(new Event('scroll')); const r = l.getBoundingClientRect(), c = [...l.children].filter((x) => x.offsetParent); const cachees = c.filter((x) => x.getBoundingClientRect().bottom > r.bottom + 2).length, entieres = c.filter((x) => { const b = x.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }).length; const e = l.nextElementSibling; return { cachees, entieres, texte: e.hidden ? '' : e.textContent, suite: l.classList.contains('suite') }; });
      verifier(m.cachees > 0 ? m.suite && m.texte === `↓ ${m.cachees} ${m.cachees > 1 ? 'autres' : 'autre'}` : !m.texte, `${L} M1 : « ${m.texte || 'rien'} » et fondu quand la colonne continue (${m.cachees} cachées)`);
      verifier(m.entieres >= 2, `${L} M1 : au moins 2 cartes entières visibles dans le panneau d'aujourd'hui (${m.entieres})`);
      if (taille > 100) { const hg = await pg.evaluate(() => { const j = document.querySelector('.jt-jour.auj'), l = j.querySelector('.jt-liste'), c = l.querySelector('.jt-carte:not(.deja) .t'); return { haut: Math.round(l.getBoundingClientRect().top - document.getElementById('bandeau-tel').getBoundingClientRect().bottom), carte: parseFloat(getComputedStyle(c).fontSize), base: parseFloat(getComputedStyle(document.documentElement).fontSize) }; });
        verifier(hg.haut <= 80 && hg.carte >= hg.base, `${L} F3 : en mode grand, en-tête et marges réduits (cartes à ${hg.haut} px sous le bandeau, 80 au plus), titres des cartes non réduits (${hg.carte} px)`); }
      const fin = await pg.evaluate(async () => { const l = document.querySelector('.jt-jour.auj .jt-liste'); l.scrollTop = l.scrollHeight; await new Promise((ok) => setTimeout(ok, 200)); return l.nextElementSibling.hidden; });
      verifier(fin, `${L} M1 : en bas de la colonne, « ↓ N autres » disparaît (mis à jour au défilement)`);
      await pg.evaluate(() => { document.querySelector('.jt-jour.auj .jt-liste').scrollTop = 0; });
    }
    await enHaut(); const de2 = await centre('.jt-jour:first-child .jt-carte[data-id="t6"]');
    { // C135 : comme dans Trello, on tient la carte au bord jusqu'à voir Demain, puis on la lâche dedans
      const larg = await pg.evaluate(() => document.querySelectorAll('.jt-jour')[1].offsetWidth), x00 = await pg.evaluate(() => document.querySelector('#jt-jours').scrollLeft);
      await toucher('touchStart', [de2]); await pg.waitForTimeout(450);
      for (const [x, y] of [[de2[0] + 30, de2[1]], [vue.width / 2 + 60, de2[1]], [vue.width - 12, de2[1]]]) { await toucher('touchMove', [[x, y]]); await pg.waitForTimeout(30); }
      for (let k = 0; k < 60 && (await pg.evaluate(() => document.querySelector('#jt-jours').scrollLeft)) - x00 < larg * 0.55; k++) await pg.waitForTimeout(40);
      await toucher('touchMove', [[vue.width / 2, de2[1] + 6]]); await pg.waitForTimeout(250); await toucher('touchMove', [[vue.width / 2, de2[1] + 200]]); await pg.waitForTimeout(250);
      await toucher('touchEnd', []); await pg.waitForTimeout(900);
    }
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
    await pg.waitForTimeout(300); verifier(await pg.evaluate(() => document.querySelector('.jt-jour:first-child .jt-liste').lastElementChild.dataset.id === 't1'), `${L} C146 : la carte cochée passe en fin de liste`);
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
    await pg.click('.jt-jour:first-child [data-menu]'); await pg.click('.jt-jour:first-child .jt-menu [data-ajout]'); await pg.waitForSelector('#feuille .ajout-tel'); // C140 : la page Ajouter (micro) par « ··· » await pg.waitForTimeout(300);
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
// C127 (Franck, 14/12 : « l'ouverture est assez longue 7 seconde ») : les 8 jours gardés d'aujourd'hui s'affichent tout de suite,
// puis la lecture du serveur (ici lente de 4 s) les remplace ; un geste fait sur la vue gardée est bien envoyé
{
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-carte'); await pg.waitForTimeout(500);
  lent = 4000;
  const t0 = Date.now(); await pg.reload(); await pg.waitForSelector('.a4.jt.vue-gardee .jt-carte', { timeout: 3000 }).catch(() => {});
  const vite = Date.now() - t0, gardee = await pg.locator('.a4.jt.vue-gardee .jt-carte').count();
  const bande = await pg.locator('.a4.jt.vue-gardee .hl-maj').isVisible().catch(() => false);
  verifier(gardee > 0 && vite < 2500 && bande, `C127 : ouverture avec serveur lent, les cartes gardées tout de suite (${vite} ms, ${gardee} cartes, bande « mise à jour » ${bande})`);
  await pg.waitForSelector('.a4.jt:not(.vue-gardee) .jt-carte', { timeout: 8000 }).catch(() => {});
  verifier(await pg.locator('.a4.jt.vue-gardee').count() === 0 && await pg.locator('.a4.jt .jt-carte').count() > 0, 'C127 : la lecture du serveur remplace la vue gardée');
  lent = 0;
  // vue gardée d'un jour incohérent : jamais montrée (C152 : celle d'hier est remise au jour, tests/jours-gardes.test.js)
  await pg.evaluate(() => { const v = JSON.parse(localStorage.getItem('qg_tel_huit')); v.d.aujourdhui = '2000-01-01'; localStorage.setItem('qg_tel_huit', JSON.stringify(v)); });
  lent = 1500; await pg.reload(); await pg.waitForTimeout(400);
  verifier(await pg.locator('.a4.jt.vue-gardee').count() === 0, 'C127 : une vue gardée trop ancienne n’est pas montrée');
  await pg.waitForSelector('.a4.jt:not(.charge) .jt-carte', { timeout: 8000 }); lent = 0;
  // C152 (relecture N1) : « Reçu » coché puis appli quittée avant la fin d'« Annuler » : au retour la page se remet à jour
  const rc = pg.locator('.jt-carte[data-genre="relance"]:not(.faite) [data-cocher], .jt-carte[data-genre="echeance"]:not(.faite) [data-cocher]').first();
  if (await rc.count()) {
    await rc.evaluate((x) => x.click()); await pg.waitForTimeout(200);
    const cacher = (h) => pg.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await cacher(true); await pg.waitForTimeout(300); await cacher(false); await pg.waitForTimeout(2500);
    verifier(await pg.locator('.jt-carte[data-envoi]').count() === 0, 'C152 : reçu puis appli quittée : la page est bien relue au retour');
  } else verifier(false, 'C152 : aucune relance ou échéance à cocher dans le jeu');
  verifier(!err.length, 'C127 : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C134 (14/12 : « les cartes sont beaucoup trop longues à s'ouvrir ») : le serveur met 2,5 s à préparer une fiche ; les fiches du jour
// affiché se préparent en fond, donc toucher une carte montre sa fiche (titre et ce que Claude a compris) en moins de 0,6 s
{
  await nouveauMonde(); lentFiche = 2500;
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-carte'); await pg.waitForTimeout(9000);
  const t0 = Date.now(); await pg.tap('.jt-jour:first-child .jt-carte[data-id="t1"] .corps');
  await pg.waitForSelector('.ficheTel .ft-corps', { timeout: 6000 }).catch(() => {});
  const vite = Date.now() - t0, titre = await pg.locator('.ficheTel #fiche-titre').count();
  verifier(titre === 1 && vite < 600, `C134 : fiche préparée d'avance, ouverte en ${vite} ms (serveur 2,5 s)`);
  await pg.click('.ficheTel [data-fermer]'); await pg.waitForTimeout(300);
  lentFiche = 0; verifier(!err.length, 'C134 : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C128 (Franck, 14/12, capture : « on comprend rien et on voit pas les icônes ») : 50 cartes dont 42 en retard + une question,
// texte à 200 % : les cartes d'abord (au moins 2 entières avec leur rond), la question en un petit bouton qui ouvre sa page Oui / Non
for (const taille of [100, 200]) {
  await nouveauMonde({ beaucoup: true });
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await cx.addInitScript((t) => localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})), taille);
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-carte'); await pg.waitForTimeout(600);
  const m = await pg.evaluate(() => {
    const p = document.querySelector('.jt-jour.auj'), l = p.querySelector('.jt-liste').getBoundingClientRect();
    const entieres = [...p.querySelectorAll('.jt-carte')].filter((c) => { const r = c.getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; });
    const ronds = entieres.filter((c) => { const r = c.querySelector('.jt-rond').getBoundingClientRect(); return r.width >= 20 && r.height >= 20; }).length;
    return { entieres: entieres.length, ronds, grosseQ: !!p.querySelector('.carte.question'), bouton: (p.querySelector('.jt-infos [data-ouvrir-q]') || {}).textContent || '' };
  });
  verifier(m.entieres >= (taille > 100 ? 1 : 3) && m.ronds === m.entieres && !m.grosseQ && !m.bouton, `C128 : ${taille} %, ${m.entieres} cartes entières avec leur rond, aucune question à l’écran (C130 : Claude y répond)`);
  await pg.screenshot({ path: path.join(DOSSIER, `c128-${taille}.png`) });
  const ob = await pg.evaluate(() => { const b = document.querySelector('#onglets [data-vue="jour"]'), r = b.getBoundingClientRect(); return { h: Math.round(r.height), t: parseFloat(getComputedStyle(b).fontSize), i: Math.round(b.querySelector('svg').getBoundingClientRect().width) }; });
  verifier(ob.h >= 44 && ob.h <= 60 && (taille > 100 || ob.t <= 14) && ob.i <= 28, `C130 : barre d’onglets fine (${ob.h} px de haut, nom ${ob.t} px, icône ${ob.i} px)`);
  { // C135 : curseur visible à droite de la colonne ; le tirer tout en bas amène la colonne en bas, toutes les cartes sont là
    const bb = await pg.locator('.jt-jour.auj .jt-barre').boundingBox(), nb = await pg.evaluate(() => document.querySelectorAll('.jt-jour.auj .jt-liste > .jt-carte').length);
    if (bb) { await pg.mouse.move(bb.x + bb.width / 2, bb.y + 10); await pg.mouse.down(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height - 2, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(200); }
    const fin = await pg.evaluate(() => { const l = document.querySelector('.jt-jour.auj .jt-liste'); return l.scrollHeight - l.clientHeight - l.scrollTop; });
    verifier(!!bb && bb.width >= 16 && nb >= 45 && fin < 8, `C135 : ${taille} %, curseur de colonne visible (${bb ? Math.round(bb.height) : 0} px), tiré en bas = fin de la colonne (${Math.round(fin)} px restants, ${nb} cartes)`);
    await pg.screenshot({ path: path.join(DOSSIER, `c135-curseur-${taille}.png`) });
  }
  verifier(!err.length, 'C128 : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C144 : toucher un compteur ouvre sa liste ; Fait, Demain, Archiver, Annuler, la fiche par-dessus, retour ; la même liste depuis un autre onglet
for (const taille of [100, 200]) {
  await nouveauMonde();
  await monde.base.inserer('qg_taches', { id: 'mx', statut: 'ouverte', titre: 'Traiter le mail « Facture inventée »', date: auj, detail: 'Mail de Exemple <a@exemple.test> : « Facture inventée »', mail_lien: 'https://exemple.test/mail', cree_le: maintenant, source: 'tri' });
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await cx.addInitScript((t) => localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})), taille);
  const pg = await cx.newPage(); const err = []; pg.on('pageerror', (e) => err.push(e.message));
  await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-carte'); await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(DOSSIER, `c144-jours-${taille}.png`) });
  const nombre = () => pg.locator('#bandeau-tel [data-compteur="taches"] b').textContent().then(Number);
  const visibles = () => pg.evaluate(() => [...document.querySelectorAll('.cp-carte')].filter((x) => x.getClientRects().length).length);
  const n0 = await nombre(), t0 = Date.now();
  await pg.tap('#bandeau-tel [data-compteur="taches"]'); await pg.waitForSelector('.compteur-page .cp-carte'); const ms = Date.now() - t0;
  verifier(await visibles() === n0 && (await pg.locator('#cp-titre').textContent()).startsWith(`${n0} tâche`) && ms < 400, `C144 ${taille} % : « ${n0} Tâches » ouvre ses ${n0} cartes en ${ms} ms`);
  const petits = await pg.evaluate(() => [...document.querySelectorAll('.compteur-page button')].filter((x) => { const r = x.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
  const textes = await pg.evaluate(TEXTES_SURS, '.cp-liste');
  verifier(!petits && !textes.length, `C144 ${taille} % : boutons d’au moins 44 px, aucun texte coupé ${textes.join(' ; ')}`);
  await pg.screenshot({ path: path.join(DOSSIER, `c144-liste-${taille}.png`) });
  await pg.tap('.cp-carte[data-id="t1"] [data-geste="fait"]'); await pg.waitForTimeout(700);
  verifier(await visibles() === n0 - 1 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `C144 ${taille} % : Fait enlève la carte et l’écrit`);
  await pg.tap('#toast button'); await pg.waitForTimeout(900);
  verifier(await visibles() === n0 && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'ouverte', `C144 ${taille} % : Annuler la remet`);
  await pg.tap('.cp-carte[data-id="t2"] [data-geste="demain"]'); await pg.waitForTimeout(700);
  const d2 = (await monde.base.un('qg_taches', 'id', 't2')).date; await pg.tap('#toast button'); await pg.waitForTimeout(900);
  verifier(d2 === demain && (await monde.base.un('qg_taches', 'id', 't2')).date === ajouterJours(auj, -2), `C144 ${taille} % : Demain déplace ; Annuler remet la date d’avant`);
  await pg.tap('.cp-carte[data-id="t6"] [data-geste="archiver"]'); await pg.waitForTimeout(900);
  verifier(await visibles() === n0 - 1 && (await monde.base.un('qg_taches', 'id', 't6')).statut !== 'ouverte', `C144 ${taille} % : Archiver`);
  await pg.tap('.cp-carte[data-id="t1"] .cp-titre'); await pg.waitForSelector('.ficheTel'); await pg.waitForTimeout(500);
  const dessus = await pg.evaluate(() => !!document.elementFromPoint(195, 300).closest('.ficheTel'));
  await pg.tap('.ficheTel [data-fermer]'); await pg.waitForTimeout(400);
  verifier(dessus && await visibles() === n0 - 1, `C144 ${taille} % : le titre ouvre la fiche par-dessus, la fermer ramène à la liste`);
  await pg.tap('.cp-retour'); await pg.waitForTimeout(400);
  verifier(await nombre() === n0 - 1 && !await pg.locator('.compteur-page').count(), `C144 ${taille} % : retour aux jours, le compteur suit`);
  await pg.tap('#onglets [data-vue="projets"]'); await pg.waitForTimeout(900);
  await pg.tap('#bandeau-tel [data-compteur="relances"]'); await pg.waitForSelector('.cp-carte');
  await pg.screenshot({ path: path.join(DOSSIER, `c144-relances-${taille}.png`) });
  await pg.tap('.cp-carte [data-geste="fait"]'); await pg.waitForTimeout(6500);
  verifier((await monde.base.un('qg_relances', 'id', 'r1')).statut !== 'ouverte' && await visibles() === 0, `C144 ${taille} % : depuis Dossiers, « Reçu » ferme l’attente après les 4 s`);
  await pg.tap('.cp-retour');
  await pg.tap('#bandeau-tel [data-compteur="mails"]'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(DOSSIER, `c144-mails-${taille}.png`) });
  verifier(!err.length, 'C144 : aucune erreur JavaScript ' + err.join(' | '));
  await cx.close();
}
// C145 (utilisateur, 15/12 : « est-ce que tu as vraiment baladé dans les menus… on est souvent bloqué dans une page ») : le parcours.
// Chaque page est ouverte, puis chaque bouton visible est touché, un par un, sur une page neuve. Après chaque toucher : aucune erreur
// JavaScript, la barre du bas (ou la fenêtre ouverte) offre une sortie réellement touchable, et « ‹ » est touchable même après avoir défilé.
const SORTIE = async (pg) => pg.evaluate(async () => {
  const { boutonRetour, dessus } = await import([...performance.getEntriesByType('resource')].map((x) => x.name).find((u) => /\/retour\.js/.test(u)));
  const touche = (x) => { if (!x) return false; const r = x.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (x === e || x.contains(e)); };
  const feuille = !document.querySelector('#feuille').hidden, b = boutonRetour(), p = dessus();
  (p || document.scrollingElement).scrollTop = 1e6; await new Promise((ok) => setTimeout(ok, 150));
  const l = document.scrollingElement.scrollWidth > innerWidth + 1;
  const onglets = [...document.querySelectorAll('#onglets button')].filter((x) => x.getClientRects().length);
  return { feuille, retour: !b || b.id === 'fond' || touche(b), onglets: feuille || (onglets.length === 5 && onglets.every(touche)), nomRetour: b ? (b.textContent.trim() || b.getAttribute('aria-label') || b.id) : '', large: l, vide: !document.querySelector('#contenu').textContent.trim() };
});
const PARCOURS = [['jour'], ['attends'], ['projets'], ['plus'], ...['reponses', 'rdv', 'idees', 'unjour', 'asavoir', 'faitseul', 'faire', 'reglages'].map((v) => ['plus', v])];
for (const taille of process.env.SANS_PARCOURS ? [] : [100, 200]) {
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await cx.addInitScript((t) => { localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})); localStorage.setItem('qg_idees', JSON.stringify({ fait: new Date().toISOString().slice(0, 10) })); }, taille);
  const pg = await cx.newPage(); let err = []; pg.on('pageerror', (e) => err.push(e.message));
  const aller = async (p) => {
    await nouveauMonde(); await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-jour');
    if (p[0] !== 'jour') { await pg.tap(`#onglets [data-vue="${p[0]}"]`); await pg.waitForSelector('#contenu .a4:not(.charge):not(.jt)'); }
    if (p[1]) await pg.evaluate((v) => document.querySelector(v === 'asavoir' ? '#contenu [data-asavoir]' : `#contenu [data-vue="${v}"]`).click(), p[1]);
    await pg.waitForTimeout(350);
  };
  const BOUTONS = () => [...document.querySelectorAll('#bandeau-tel button, #contenu button, #contenu a, #contenu li .corps, #parler-tel')].filter((x) => x.getClientRects().length && !x.disabled && !x.closest('[inert], .jt-jour:not(.auj)') && !(x.matches('a') && x.target === '_blank'));
  for (const p of PARCOURS) {
    const nom = p.join(' > '), soucis = [];
    await aller(p);
    const n = await pg.evaluate(`(${BOUTONS})().length`);
    const s0 = await SORTIE(pg); if (!s0.retour || !s0.onglets || s0.large || s0.vide || (p[1] && !s0.nomRetour)) soucis.push(`page : ${JSON.stringify(s0)}`);
    await pg.screenshot({ path: path.join(DOSSIER, `parcours-${taille}-${p.join('-')}.png`) });
    for (let i = 0; i < n; i++) {
      err = []; await aller(p);
      const quoi = await pg.evaluate(`(() => { const x = (${BOUTONS})()[${i}]; if (!x) return ''; const t = (x.getAttribute('aria-label') || x.textContent).trim().slice(0, 40); x.scrollIntoView({ block: 'center' }); x.click(); return t; })()`);
      await pg.waitForTimeout(450);
      if (!/127\.0\.0\.1:\d+\/(\?|$)/.test(pg.url())) { if (!await pg.locator('a[href="/"]').count()) soucis.push(`« ${quoi} » : page sans retour (${pg.url()})`); continue; }
      const z = await SORTIE(pg).catch((e) => ({ erreur: e.message.slice(0, 80) }));
      if (err.length || z.erreur || !z.retour || !z.onglets || z.large || z.vide) { soucis.push(`« ${quoi} » : ${JSON.stringify({ ...z, err })}`); await pg.screenshot({ path: path.join(DOSSIER, `souci-${taille}-${p.join('-')}-${i}.png`) }); continue; }
      if (z.nomRetour) { // revenir marche vraiment : la page du dessus se ferme, ou l'on change de page
        const avant = await pg.evaluate(() => document.body.className + document.querySelector('#contenu').textContent.slice(0, 80) + document.querySelector('#feuille').hidden);
        await pg.evaluate(async () => { const { boutonRetour } = await import([...performance.getEntriesByType('resource')].map((x) => x.name).find((u) => /\/retour\.js/.test(u))); boutonRetour().click(); });
        await pg.waitForTimeout(450);
        const apres = await pg.evaluate(() => document.body.className + document.querySelector('#contenu').textContent.slice(0, 80) + document.querySelector('#feuille').hidden);
        if (avant === apres) soucis.push(`« ${quoi} » : « ${z.nomRetour} » ne fait rien`);
      }
    }
    verifier(!soucis.length, `C145 ${taille} % parcours ${nom} : ${n} boutons touchés, on peut toujours ressortir ${[...new Set(soucis)].slice(0, 12).join(' ; ')}`);
  }
  // le micro et la barre du bas restent sur une fiche ; toucher un onglet la ferme ; glisser depuis le bord gauche revient
  err = []; await aller(['jour']);
  await pg.tap('.jt-carte[data-id="t1"] .corps'); await pg.waitForSelector('.ficheTel .ft-titre'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(DOSSIER, `c145-fiche-${taille}.png`) });
  verifier(await pg.locator('.ficheTel textarea[data-mot]').count() === 1 && !await pg.locator('.ficheTel [data-desc]').count(), `C145 ${taille} % : une seule case « Notes »`);
  await pg.fill('.ficheTel [data-mot]', 'Mot inventé'); await pg.tap('#onglets [data-vue="projets"]'); await pg.waitForTimeout(700);
  verifier(!await pg.locator('.ficheTel').count() && monde.journal.some((a) => a.action === 'mot' && a.texte === 'Mot inventé'), `C145 ${taille} % : un onglet ferme la fiche et garde la note écrite`);
  await aller(['jour']); await pg.tap('.jt-carte[data-id="t1"] .corps'); await pg.waitForSelector('.ficheTel .ft-titre'); await pg.waitForTimeout(400);
  const cdp = await cx.newCDPSession(pg), doigt = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 400 }] });
  await doigt('touchStart', 6); for (const x of [40, 120, 200, 280]) { await doigt('touchMove', x); await pg.waitForTimeout(40); } await pg.waitForTimeout(150); await doigt('touchEnd'); await pg.waitForTimeout(400);
  verifier(!await pg.locator('.ficheTel').count() && await pg.locator('.jt-jour').count() === 8, `C145 ${taille} % : glisser depuis le bord gauche ferme la fiche`);
  await pg.tap('.jt-carte[data-id="t1"] .corps'); await pg.waitForSelector('.ficheTel .ft-titre'); await pg.tap('#parler-tel'); await pg.waitForSelector('#feuille.f4 #a-texte'); await pg.waitForTimeout(500);
  await pg.screenshot({ path: path.join(DOSSIER, `c145-ajouter-${taille}.png`) });
  await pg.fill('#a-texte', 'Appeler le plombier inventé demain'); await pg.tap('.ajout-tel'); await pg.waitForTimeout(1200);
  verifier(monde.journal.some((a) => a.action === 'ajouter' && /plombier/.test(a.texte)) && !err.length, `C145 ${taille} % : le micro s’ouvre même depuis une fiche, et l’ajout part ${err.join(' | ')}`);
  // la fiche répond tout de suite, même si le serveur met 4 s (fiche préparée ou non) et même sans réseau
  for (const prete of [false, true]) {
    lentFiche = prete ? 0 : 4000; await aller(['jour']); if (prete) { await pg.waitForTimeout(1500); lentFiche = 4000; }
    await pg.tap('.jt-carte[data-id="t1"] .corps'); await pg.waitForSelector('.ficheTel [data-fermer]'); await pg.waitForTimeout(250); await pg.tap('.ficheTel [data-fermer]'); await pg.waitForTimeout(250);
    verifier(!await pg.locator('.ficheTel').count() && !await pg.evaluate(() => document.querySelector('#contenu').inert), `C145 ${taille} % : « ‹ » répond sans attendre le serveur (fiche ${prete ? 'préparée' : 'en lecture'})`);
  }
  await pg.tap('.jt-carte[data-id="t1"] .corps'); await pg.waitForSelector('.ficheTel [data-principal]'); await pg.tap('.ficheTel [data-principal]'); await pg.waitForTimeout(700); lentFiche = 0;
  verifier(!await pg.locator('.ficheTel').count() && (await monde.base.un('qg_taches', 'id', 't1')).statut === 'faite', `C145 ${taille} % : « Fait » répond sans attendre le serveur`);
  await aller(['jour']); await pg.waitForTimeout(800); await cx.setOffline(true); await pg.tap('.jt-carte[data-id="t6"] .corps'); await pg.waitForSelector('.ficheTel [data-fermer]'); await pg.waitForTimeout(300); await pg.tap('.ficheTel [data-fermer]'); await pg.waitForTimeout(250);
  verifier(!await pg.locator('.ficheTel').count(), `C145 ${taille} % : sans réseau, « ‹ » marche aussi`); await cx.setOffline(false);
  await cx.close();
}
// C171 (ECR15) : contraste de chaque texte, page par page, iPhone en clair puis en sombre
for (const [nom, regl, scheme] of [['clair', {}, 'light'], ['sombre', {}, 'dark'], ['renforcé clair', { contraste: true }, 'light'], ['renforcé sombre', { contraste: true, apparence: 'sombre' }, 'light'], ['renforcé sombre auto', { contraste: true }, 'dark'], ['iPhone renforcé clair', {}, 'light'], ['iPhone renforcé sombre', {}, 'dark']]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: /** @type {any} */ (scheme), contrast: nom.startsWith('iPhone') ? 'more' : 'no-preference' });
  await cx.addInitScript((r) => { localStorage.setItem('qg_reglages', JSON.stringify(r)); localStorage.setItem('qg_idees', JSON.stringify({ fait: new Date().toISOString().slice(0, 10) })); }, regl);
  const pg = await cx.newPage(); await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  const onglet = async (v, sel) => { await pg.click(`#onglets [data-vue="${v}"]`); await pg.waitForSelector(sel); };
  const pas = async (p, fn) => {
    try { await fn(); } catch (e) { return verifier(false, `C171 ${nom}, ${p} : page pas ouverte (${e.message.split('\n')[0]})`); }
    await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(DOSSIER, `contraste-${nom}-${p}.png`) });
    const l = await pg.evaluate(MESURE, nom.includes('renforcé')); verifier(!l.length, `C171 (ECR15) ${nom}, ${p} : tout texte se lit (4,5:1, ou 3:1 en grand) ${l.slice(0, 4).join(' | ')}`);
  };
  await pas('aujourd’hui', async () => { await pg.goto(URL_); await pg.waitForSelector('.a4.jt:not(.charge) .jt-jour'); });
  await pas('fiche', async () => { await pg.click('.jt-jour:first-child .jt-carte[data-id="t3"] .corps'); await pg.waitForSelector('.ficheTel [data-principal]'); });
  await pg.click('.ficheTel [data-fermer]'); await pg.waitForTimeout(500);
  await pas('compteur', async () => { await pg.click('#bandeau-tel [data-compteur="taches"]'); await pg.waitForSelector('.compteur-page .cp-carte'); });
  await pg.evaluate(() => history.back()); await pg.waitForTimeout(500);
  await pas('saisie', () => pg.locator('.jt-jour.auj .jt-ajout').click());
  await pg.locator('.jt-jour.auj .jt-saisie-x').click();
  await pas('ajouter', async () => { await pg.click('#parler-tel'); await pg.waitForSelector('#feuille .ajout-tel'); });
  await pg.click('#feuille .f-fermer'); await pg.waitForTimeout(400);
  await pas('attends', () => onglet('attends', '.attends4:not(.charge)'));
  await pas('dossiers', () => onglet('projets', '.dos4-page:not(.charge)'));
  await pas('dossier', async () => { await pg.click(`.dos4-page [data-dossier="${DA}"]`); await pg.waitForSelector('.dos4.page #dossier-titre:not([aria-busy])'); });
  await pas('plus', () => onglet('plus', '.plus-tel:not(.charge)'));
  for (const [v, sel] of [['idees', '.idees7'], ['faire', '.tout4:not(.charge)'], ['unjour', '.unjour-tel:not(.charge)'], ['reglages', '#contenu'], ['rdv', '#contenu']]) await pas(v, async () => { await onglet('plus', '.plus-tel:not(.charge)'); await pg.click(`.plus-tel [data-vue="${v}"]`); await pg.waitForSelector(sel); });
  await cx.close();
}
// C176 (ECR2, É9) : l'accueil à toutes les largeurs, texte à 100, 150 et 200 %
for (const taille of [100, 150, 200]) for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [844, 390], [999, 860]]) {
  await nouveauMonde();
  const cx = await b.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'light' });
  await cx.addInitScript((r) => localStorage.setItem('qg_reglages', JSON.stringify(r)), { taille });
  const pg = await cx.newPage(); await pg.route('**/api/tri', (r) => r.fulfill({ status: 200, body: '{}' }));
  await pg.goto(URL_); await pg.waitForSelector('.jt-jour.auj .jt-carte'); await pg.waitForTimeout(900);
  const l = await pg.evaluate(LARGEUR); verifier(!l.length, `C176 (ECR2) ${width} × ${height}, ${taille} % : l'accueil tient ${l.slice(0, 4).join(' | ')}`);
  await cx.close();
}
await Promise.race([b.close(), new Promise((ok) => setTimeout(ok, 5000))]); s.closeAllConnections?.(); s.close(); // sous Windows, la fermeture de Chromium peut ne jamais rendre la main
console.log(`\nCaptures : ${DOSSIER}`);
if (echecs.length) { console.log(`${echecs.length} échec(s)`); process.exit(1); } else { console.log('Tout est bon.'); process.exit(0); }
