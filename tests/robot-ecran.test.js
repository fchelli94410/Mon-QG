// Lot robot-ecran-2 (23/12/2026, étape 49, É-E8, C196) : le robot d'écran voit un écran cassé. Vraies pages, vrai navigateur, serveur
// local, réponses inventées, de la même forme que dans tests/ecrans-gardes.test.js.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ECRANS, CASSE, estAppel, defautReponse } from '../robots/ecrans-gardes.mjs';
import { passer, bilan, entrer } from '../robots/ecrans.mjs';
import { lecturePermise } from '../api/_session_ecran.js';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: !chromium && 'Chromium absent', timeout: 300000 };
const lire = (/** @type {string} */ f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const inventaire = JSON.parse(lire('config/inventaire.json')), vercel = JSON.parse(lire('vercel.json'));
const COURTES = Object.fromEntries(vercel.rewrites.filter((/** @type {any} */ r) => !r.source.startsWith('/api')).map((/** @type {any} */ r) => [r.source, r.destination]));
const adresseDe = (/** @type {any} */ a) => `${a.chemin}?${new URLSearchParams(a.avec)}`;

test('table : exactement les écrans « gardée » de l’inventaire, chaque adresse ouvre le bon fichier', () => {
  const gardes = Object.entries(inventaire.ecrans).filter(([a, k]) => inventaire.raisons[k].statut === 'gardée' && !a.startsWith('/')).map(([a]) => a).sort();
  assert.deepEqual(ECRANS.map((e) => e.fichier).sort(), gardes);
  for (const e of ECRANS) { const c = e.adresse.split('?')[0]; assert.equal('public' + (COURTES[c] || c).split('?')[0], e.fichier); }
  assert.ok(ECRANS.some((e) => e.fichier === CASSE && e.appels.some((a) => a.code === 200)));
});

test('table : chaque lecture attendue en 200 est permise à la session du robot, chaque 403 est refusée ; chaque écran a une preuve', () => {
  for (const e of ECRANS) {
    for (const a of e.appels) assert.equal(lecturePermise({ method: 'GET', url: adresseDe(a) }), a.code === 200, adresseDe(a));
    assert.ok(e.repere || e.appels.some((a) => a.code === 403), e.fichier);
  }
});

test('reconnaître un appel : paramètres exacts, la copie datée ne vaut pas la lecture directe', () => {
  const a = ECRANS.find((e) => e.fichier === 'public/compta.html').appels[3], u = 'https://x';
  assert.equal(estAppel(u + '/api/compta-etat?s=lmnp', a), true); assert.equal(estAppel(u + '/api/compta-etat?s=lmnp&an=2025', a), true);
  for (const q of ['s=lmnp&copie=1', 's=lmnp&vue=photo', 's=liste', 's=lmnp&s=lmnp', '']) assert.equal(estAppel(`${u}/api/compta-etat?${q}`, a), false, q);
  assert.equal(estAppel(u + '/api/home?s=lmnp', a), false);
});

test('juger une réponse : code exact, JSON entier, aucun champ d’erreur', () => {
  assert.equal(defautReponse(200, '{"a":1}', 200), ''); assert.equal(defautReponse(200, '{"erreur":null}', 200), ''); assert.equal(defautReponse(403, '', 403), '');
  for (const [c, b, a] of /** @type {[number, string, number][]} */ ([[500, '{}', 200], [200, '{"a":', 200], [200, '', 200], [200, 'null', 200], [200, '{"erreur":"x"}', 200], [200, '{"photoErreur":"x"}', 200], [200, '{"biensErreur":"x"}', 200], [200, '{"cashflowErreur":"x"}', 200], [500, '', 403], [200, '{}', 403], [401, '', 403]])) assert.notEqual(defautReponse(c, b, a), '', `${c} ${b}`);
});

test('bilan : vert seulement si tout est ouvert et bon ; essai « casse » jamais vert, et dit quand il n’a rien vu', () => {
  assert.deepEqual(bilan({ total: 9, ouverts: 9, casses: [] }, false), { bon: true, vu: true });
  for (const r of [{ total: 9, ouverts: 8, casses: [] }, { total: 9, ouverts: 9, casses: ['x'] }, { total: 0, ouverts: 0, casses: [] }]) assert.equal(bilan(r, false).bon, false);
  assert.deepEqual(bilan({ total: 9, ouverts: 9, casses: [CASSE] }, true), { bon: false, vu: true });
  assert.deepEqual(bilan({ total: 9, ouverts: 9, casses: ['x'] }, true), { bon: false, vu: false });
});

// ---------- Vraies pages dans Chromium ----------
const JOUR = '2031-03-04';
const HUIT = { aujourd_hui: JOUR, aujourdhui: JOUR, jours: [{ date: JOUR, cartes: [] }], questions: [], a_savoir: [] };
/** réponse normale, listes vides partout. @param {URL} u */
function normale(u) {
  const q = u.searchParams, op = q.get('op'), s = q.get('s');
  if (u.pathname === '/api/compta-etat') {
    if (s === 'reglages') return { code: 403, corps: { error: 'lecture_seule' } };
    if (s === 'liste') return { corps: { entites: [{ id: 'lmnp', nom: 'Location inventée', type: 'location', annees: [2031] }, { id: 'soc', nom: 'Société inventée', type: 'societeIS', annees: [2031] }] } };
    if (q.get('copie')) return { corps: { copieAbsente: true } };
    if (q.get('vue') === 'fraicheur') return { corps: { groupes: [], retards: 0 } };
    if (q.get('vue') === 'photo') return { corps: { an: 2031, biens: [{ id: 'b1', nom: 'Bien inventé' }], echeances: [] } };
    return { corps: { annee: 2031, entite: s } };
  }
  if (op === 'coeur') return { corps: q.get('vue') === 'huit' ? HUIT : {} };
  if (op === 'a-toi') return { corps: { ouvertes: [], compteur: { total: 0, faites: 0 } } };
  if (op === 'papiers-a-valider') return { corps: { papiers: [], banque: null } };
  if (op === 'pieces-recherche') return { corps: { domaine: 'lmnp', an: 2031, outils: [], filtres: { q: '', bien: '', mois: '', type: '' }, compte: { fiche: 0, suivis: 0, 'à vérifier': 0, 'sans fiche': 0 }, source: '', choix: { biens: [], mois: [], types: [] }, parFournisseur: [], parMois: [], parBien: [], lignes: [], sansFiche: [] } };
  return { code: 403, corps: { error: 'lecture_seule' } };
}
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' });
/** @type {any} */ let serveur, nav, base, change = null, fichierAbsent = '', ajout = '', codePage = 200;
/** @type {{ methode: string, url: string, cookie: string }[]} */ let recus = [];
const cwd = process.cwd(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ecrans-'));
before(async () => {
  if (!chromium) return;
  serveur = http.createServer((req, res) => {
    const u = new URL(String(req.url), 'http://x'); recus.push({ methode: String(req.method), url: String(req.url), cookie: String(req.headers.cookie || '') });
    if (u.pathname.startsWith('/api/')) {
      const r = (change && change(u)) || normale(u); if (r.muet) return;
      if (r.lent) { setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(normale(u).corps)); }, r.lent); return; }
      res.writeHead(r.code || 200, { 'Content-Type': 'application/json' }); res.end(r.brut !== undefined ? r.brut : JSON.stringify(r.corps)); return;
    }
    const f = (COURTES[u.pathname] || u.pathname).split('?')[0];
    if (f === fichierAbsent) { res.writeHead(404); res.end(); return; }
    try { const d = fs.readFileSync(new URL('../public' + f, import.meta.url)); const page = f.endsWith('.html'); res.writeHead(page ? codePage : 200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(page ? String(d).replace('</body>', () => ajout + '</body>') : d); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  base = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch(); process.chdir(tmp);
});
after(async () => { process.chdir(cwd); fs.rmSync(tmp, { recursive: true, force: true }); if (nav) await nav.close(); if (serveur) { serveur.closeAllConnections(); serveur.close(); } });
const cookie = { name: 'qg_ecran', value: 'invente' }, delais = { reponses: 1500, repere: 700, entre: 20, total: 240000 };
const de = (/** @type {string[]} */ ...f) => ECRANS.filter((e) => f.includes(e.fichier));
/** @param {any} o */ async function tour({ rend = null, absent = '', html = '', code = 200, ecrans = ECRANS, ...o } = {}) {
  change = rend; fichierAbsent = absent; ajout = html; codePage = code; recus = []; fs.rmSync('captures', { recursive: true, force: true });
  const r = await passer(nav, { base, cookie, delais, ecrans, ...o }); return { ...r, journal: fs.readFileSync('captures/ecrans.txt', 'utf8') };
}
const OUVERTS = ECRANS.filter((e) => e.appels.some((a) => a.code === 200) && !e.appels.some((a) => a.code !== 200));

test('les 10 écrans, listes vides comprises : tous bons, une seule ouverture chacun, aucun POST, tri et image jamais demandés', saut, async () => {
  const r = await tour();
  assert.deepEqual(r.casses, [], r.journal); assert.equal(r.ouverts, 10); assert.equal(r.total, 10);
  assert.doesNotMatch(r.journal, /1re ouverture/);
  assert.deepEqual(recus.filter((x) => x.methode !== 'GET' || /\/api\/tri|papier-image/.test(x.url)), []);
  assert.ok(recus.filter((x) => x.url.startsWith('/api/')).every((x) => x.cookie.includes('qg_ecran=invente')));
  assert.deepEqual(fs.readdirSync('captures'), ['ecrans.txt'], 'aucune image d’un écran bon');
});

test('essai « casse » : seul l’écran choisi est cassé, aux deux ouvertures, sans que le serveur ait changé', saut, async () => {
  const r = await tour({ casse: true, ecrans: de(CASSE, 'public/siri.html') });
  assert.deepEqual(r.casses, [CASSE]); assert.match(r.journal, /1re ouverture/);
  assert.equal(recus.some((x) => /op=a-toi/.test(x.url)), false); assert.ok(fs.readdirSync('captures').some((f) => f.endsWith('.png')));
});

for (const [nom, rend] of /** @type {[string, any][]} */ ([['500', { code: 500, corps: {} }], ['réponse coupée', { brut: '{"a":' }], ['champ erreur en 200', { corps: { erreur: 'x' } }], ['serveur muet', { muet: true }]])) {
  test(`chaque écran ouvert : ${nom} = cassé, repère absent`, saut, async () => {
    const r = await tour({ rend: () => rend, ecrans: OUVERTS });
    assert.deepEqual(r.casses, OUVERTS.map((e) => e.fichier), r.journal);
    if (nom !== 'champ erreur en 200') assert.equal((r.journal.match(/CASSÉ.*repère de contenu absent/g) || []).length, OUVERTS.length, r.journal);
  });
}

test('serveur froid : raté une fois puis bon = bon', saut, async () => {
  let n = 0;
  const r = await tour({ ecrans: de(CASSE), rend: (/** @type {URL} */ u) => (u.searchParams.get('op') === 'a-toi' && n++ === 0 ? { code: 500, corps: {} } : null) });
  assert.deepEqual(r.casses, []); assert.match(r.journal, /1re ouverture/);
});

test('script absent, texte technique, page sans son appel : cassé', saut, async () => {
  const js = fs.readFileSync(path.join(cwd, 'public/compta.html'), 'utf8').match(/src="(\/compta\.js)/)[1];
  assert.deepEqual((await tour({ ecrans: de('public/compta.html'), absent: js })).casses, ['public/compta.html']);
  assert.deepEqual((await tour({ ecrans: de(CASSE), html: '<p>NaN €</p>' })).casses, [CASSE]);
  assert.deepEqual((await tour({ ecrans: de(CASSE), rend: () => ({ corps: { ouvertes: [{ id: 'd', texte: 'undefined\nb\nc', lien: '/' }], compteur: { total: 1, faites: 0 } } }) })).casses, [], 'mot venu des données de l’utilisateur');
  const a = de(CASSE)[0], sans = { ...a, appels: [...a.appels, { chemin: '/api/home', avec: { op: 'jamais' }, code: 200, sans: [] }] };
  const r = await tour({ ecrans: [sans] }); assert.deepEqual(r.casses, [CASSE]); assert.match(r.journal, /jamais arrivé/);
});

test('compta : copie à l’écran mais lecture directe ratée = cassé ; lecture lente = attendue', saut, async () => {
  const c = de('public/compta.html'), copie = { copie: '2031-03-01T08:00:00Z', annee: 2031, entite: 'lmnp' };
  const r = await tour({ ecrans: c, rend: (/** @type {URL} */ u) => (u.searchParams.get('s') !== 'lmnp' || u.searchParams.get('vue') ? null : u.searchParams.get('copie') ? { corps: copie } : { code: 500, corps: {} }) });
  assert.deepEqual(r.casses, ['public/compta.html'], r.journal);
  const l = await tour({ ecrans: c, rend: (/** @type {URL} */ u) => (u.searchParams.get('vue') === 'photo' && !u.searchParams.get('copie') ? { lent: 900 } : null) });
  assert.deepEqual(l.casses, [], l.journal); assert.doesNotMatch(l.journal, /1re ouverture/);
});

test('écran refusé exprès : 403 exact = bon ; 500 ou ouvert par erreur = cassé', saut, async () => {
  const s = de('public/sites.html', 'public/siri.html');
  for (const rend of [{ code: 500, corps: {} }, { code: 200, corps: { cle: 'x', sites: [], colonnes: [], modules: [] } }]) assert.deepEqual((await tour({ ecrans: s, rend: () => rend })).casses, s.map((e) => e.fichier));
});

test('le bandeau rouge des pannes de robots ne compte pas comme écran cassé', saut, async () => {
  const r = await tour({ ecrans: de('public/index.html'), rend: (/** @type {URL} */ u) => (u.searchParams.get('vue') === 'huit' ? { corps: { ...HUIT, pannes_robots: [{ robot: 'Robot d’écran (lecture seule)', depuis: '2031-03-04', genre: 'panne' }] } } : null) });
  assert.deepEqual(r.casses, [], r.journal);
});

test('temps du passage fini : les écrans restants ne sont pas ouverts, donc jamais vert', saut, async () => {
  const r = await tour({ delais: { ...delais, total: 1 } }); assert.ok(r.ouverts < r.total); assert.equal(bilan(r, false).bon, false);
});

test('entrée refusée ou jeton absent : exception, jamais un vert', async () => {
  const vrai = globalThis.fetch;
  try {
    const rep = (/** @type {number} */ status, /** @type {string} */ c) => ({ status, headers: new Headers(c ? { 'set-cookie': c } : {}), json: async () => ({ value: 'j' }) });
    globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => rep(200, u.includes('/api/login') ? 'qg_ecran=9.a; Path=/; HttpOnly' : ''));
    assert.deepEqual(await entrer('https://x', { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://g?a=1' }), { name: 'qg_ecran', value: '9.a' });
    globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => rep(u.includes('/api/login') ? 401 : 200, ''));
    await assert.rejects(entrer('https://x', { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://g?a=1' }), /entrée refusée/);
  } finally { globalThis.fetch = vrai; }
  await assert.rejects(entrer('https://x', {}));
});

test('chaque protection compte : script qui plante (écrans refusés et Notifications compris), message d’erreur visible, autre lecture en 500, page pas en 200', saut, async () => {
  const plante = await tour({ ecrans: de(CASSE, 'public/siri.html', 'public/notifications.html'), html: '<script>throw new Error("x")</script>' });
  assert.deepEqual(plante.casses.length, 3, plante.journal); assert.match(plante.journal, /erreur JavaScript/);
  for (const bloc of ['<p class="err">x</p>', '<p class="erreur">x</p>', '<div class="etat" role="alert">x</div>', '<div class="attente" role="alert">x</div>', '<div id="attente-max">x</div>']) {
    assert.deepEqual((await tour({ ecrans: de(CASSE), html: bloc })).casses, [CASSE], bloc);
    assert.deepEqual((await tour({ ecrans: de(CASSE), html: bloc.replace('>', ' hidden>') })).casses, [], 'bloc caché : ' + bloc);
  }
  const autre = await tour({ ecrans: de(CASSE), html: '<script>fetch("/api/home?op=autre")</script>', rend: (/** @type {URL} */ u) => (u.searchParams.get('op') === 'autre' ? { code: 502, corps: {} } : null) });
  assert.deepEqual(autre.casses, [CASSE]); assert.match(autre.journal, /code 502/);
  assert.deepEqual((await tour({ ecrans: de(CASSE), code: 503 })).casses, [CASSE]);
});

test('rien ne sort : POST bloqué, autre site jamais appelé', saut, async () => {
  let dehors = 0; const autre = http.createServer((_q, r) => { dehors++; r.end(); }); await new Promise((ok) => autre.listen(0, '127.0.0.1', () => ok(null)));
  try {
    const port = /** @type {any} */ (autre.address()).port;
    const r = await tour({ ecrans: de(CASSE), html: `<script>fetch("/api/home?op=a-toi",{method:"POST",body:"{}"}).catch(()=>{});fetch("http://127.0.0.1:${port}/").catch(()=>{})</script>` });
    assert.match(r.journal, /bloqué : POST/); assert.deepEqual(recus.filter((x) => x.methode !== 'GET'), []); assert.equal(dehors, 0); assert.deepEqual(r.casses, []);
  } finally { autre.close(); }
});

test('« casse » et « pages » ensemble : refusé en rouge avant tout lancement', () => {
  const y = lire('.github/workflows/ecran.yml'), bloc = y.slice(y.indexOf("if [ -n \"$PAGES\" ] && [ \"$CASSE\" = oui ]")).split('\n')[0];
  assert.match(bloc, /; exit 1; fi$/); assert.ok(y.indexOf(bloc) < y.indexOf('node ecran'));
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'refus-')); fs.mkdirSync(path.join(d, 'captures'));
  const code = (/** @type {string} */ PAGES, /** @type {string} */ CASSE_) => spawnSync('bash', ['-c', bloc], { cwd: d, env: { PATH: process.env.PATH, PAGES, CASSE: CASSE_ } }).status;
  assert.deepEqual([code('/lmnp', 'oui'), code('', 'oui'), code('/lmnp', 'non')], [1, 0, 0]);
  fs.rmSync(d, { recursive: true, force: true });
});
