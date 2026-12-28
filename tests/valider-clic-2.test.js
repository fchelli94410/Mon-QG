// Lot valider-clic-2 (étape 48, fiche docs/lancements/LOT-valider-clic-2.json) : bouton « Valider » de la page, dans Chromium, relié à la vraie
// route sur une base en mémoire ; et reprises du lot valider-clic-1 (corps illisible, rangement de nuit). Montants inventés, en centimes, aucune
// vraie année. Sans Chromium, la partie écran est sautée ici, refusée en recette. CAPTURES=<dossier> : images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import '../public/valider-annee-regles.js';
import { opValider } from '../api/_compta_valider.js';
import { CLES, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { cleFin, cleJeu, creerFaits } from '../api/_faits.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { cleValidation } from '../compta/preuves/journal-fige.js';
import { AN, CALCUL, MAINTENANT, MAJ, PF, mondePret } from './aide-calcul/monde-valider.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).ValiderAnnee, FICHE = cleValidation('LMNP', AN), ICI = { entite: 'lmnp', an: AN };
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 }, DOUTE = /On ne sait pas encore si la validation est enregistrée\./;
const fiche = async (/** @type {any} */ m) => (await m.st.lire([FICHE])).get(FICHE) ?? null, copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const deps = (/** @type {any} */ m, o = {}) => ({ guard: () => true, isLoggedIn: () => true, maintenant: MAINTENANT, depot: m.depot, faits: m.faits, stockage: m.st, porte: async () => {}, reglages: PF, ...o });

/** @type {any} */ let nav; /** @type {any} */ let serveur; let base = '';
/** post, get : remplacent la réponse (n = rang de la demande, 1 = première) @type {any} */ const etat = {};
before(async () => {
  if (!chromium) return;
  const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ s, /** @type {any} */ x, t = 'application/json') => { if (res.destroyed) return; res.writeHead(s, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    if (u.pathname === '/api/home') {
      const vrai = async (o = {}) => { const avant = [console.log, console.warn]; let r = /** @type {any} */ (null); console.log = console.warn = () => {}; try { await opValider(req, res, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = [s, copie(c)]; }, ...deps(etat.m, o) }); } finally { [console.log, console.warn] = avant; } return r; };
      const post = req.method === 'POST', liste = post ? etat.posts : etat.gets; liste.push(req.headers['content-type'] || ''); const f = post ? etat.post : etat.get, r = f ? await f(vrai, liste.length) : await vrai();
      if (r === 'coupe') { res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '500' }); res.write('{"ok":'); return setTimeout(() => req.socket.destroy(), 30); } // coupée en route : sans en-tête, Chromium renvoie lui-même la demande
      return r === 'muet' ? undefined : rendre(r[0], r[1], r[2]);
    }
    if (u.pathname.startsWith('/api/')) return rendre(200, { entites: [{ id: 'lmnp', nom: 'Location meublée', type: 'location' }] });
    const f = u.pathname === '/valider-annee' ? '/valider-annee.html' : u.pathname;
    try { return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]); } catch { return rendre(404, 'absent', 'text/plain'); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null))); base = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (serveur) { serveur.closeAllConnections(); serveur.close(); } if (nav) await nav.close(); });

/** page ouverte ; dit : confirmations vues ; accepter : réponse donnée à chacune */
async function ouvrir(/** @type {any} */ m, { largeur = 390, get = /** @type {any} */ (null), post = /** @type {any} */ (null), accepter = true, horloge = false } = {}) {
  Object.assign(etat, { m, get, post, gets: [], posts: [] });
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: largeur < 700, hasTouch: largeur < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]), s = { p, dit: /** @type {string[]} */ ([]), accepter };
  p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message)); p.on('dialog', async (/** @type {any} */ d) => { s.dit.push(d.message()); await (s.accepter ? d.accept() : d.dismiss()); });
  if (horloge) await p.clock.install();
  await p.goto(`${base}/valider-annee?e=lmnp&an=${AN}`); await p.waitForSelector('.resume, .attente[role=alert]');
  return Object.assign(s, { tag: () => p.textContent('.resume .tag'), bas: () => p.textContent('.bas p'), actif: () => p.locator('.bas button').isEnabled(), clic: () => p.click('.bas button'),
    image: async (/** @type {string} */ n) => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${n}-${largeur}.png` }); }, fermer: async () => { assert.deepEqual(erreurs, []); await ctx.close(); } });
}
const alerte = (/** @type {any} */ s) => s.p.waitForSelector('.bas p[role=alert]');

for (const largeur of [390, 1440]) test(`VC2-E1 ${largeur} : confirmation, un seul POST avec le calcul affiché, « Validée » en moins de 5 s, papiers de la fiche ; Entrée et double clic ne renvoient rien`, saut, async () => {
  const m = await mondePret(undefined, 2, 3); let lache = /** @type {any} */ (null); const s = await ouvrir(m, { largeur, post: async (/** @type {any} */ vrai) => { await new Promise((ok) => { lache = ok; }); return vrai(); } });
  assert.deepEqual([await s.tag(), await s.actif(), await s.bas()], ['Prêt à valider', true, 'L’appli demande une confirmation. C’est définitif.']); assert.match(await s.p.textContent('.attendu'), /3 lignes, pas prouvées.*Reste à prouver tant que la preuve manque\./); await s.image('valider-pret');
  await s.p.evaluate(() => { const b = /** @type {any} */ (document.querySelector('.bas button')); b.click(); b.click(); }); await s.p.waitForFunction(() => /Validation en cours…/.test(document.querySelector('.bas')?.textContent || '')); assert.equal(await s.actif(), false); assert.deepEqual(await s.p.evaluate(() => [document.activeElement?.textContent, document.activeElement?.getAttribute('role')]), ['Validation en cours…', 'status']);
  await s.p.evaluate(() => { const b = /** @type {any} */ (document.querySelector('.bas button')); b.disabled = false; b.click(); b.disabled = true; }); assert.equal(s.dit.length, 1, 'gardé même sans le bouton grisé'); await s.p.locator('.bas button').click({ force: true }); await s.p.keyboard.press('Enter'); await s.image('valider-en-cours');
  assert.deepEqual(s.dit, [`Valider ${AN} ? C’est définitif : les écritures de ${AN} ne changeront plus.`]); while (!lache) await new Promise((ok) => { setTimeout(ok, 10); });
  const t = performance.now(); lache(); await s.p.waitForSelector('.page.valide'); assert.ok(performance.now() - t < 5000); assert.deepEqual([await s.tag(), etat.posts, etat.gets.length], ['Validée', ['application/json'], 2]);
  const f = await fiche(m), texte = await s.p.textContent('main'); assert.deepEqual([f.papiers.nombre, f.papiers.montant], [3, 2703]); assert.match(texte, /le 6 février 2032/); assert.match(texte, /Papier attendu au jour de la validation3 lignes · 27,03/); assert.doesNotMatch(texte, /Ne bloque pas|ne bloque pas/); // inventé
  assert.equal(await s.p.locator('.bas').count(), 0); assert.equal(await s.p.evaluate(() => document.activeElement?.classList.contains('resume')), true, 'focus gardé'); assert.ok(await s.p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0); await s.image('valider-validee'); await s.fermer();
});

test('VC2-E2 : confirmation annulée : aucun POST, page et focus gardés ; un nouveau clic redemande', saut, async () => {
  const m = await mondePret(), s = await ouvrir(m, { accepter: false }); await s.p.focus('.bas button'); await s.p.keyboard.press('Enter');
  assert.deepEqual([s.dit.length, etat.posts.length, await s.tag(), await s.actif(), await s.p.evaluate(() => /** @type {any} */ (document.activeElement).dataset.a)], [1, 0, 'Prêt à valider', true, 'valider']);
  s.accepter = true; await s.clic(); await s.p.waitForSelector('.page.valide'); assert.deepEqual([s.dit.length, etat.posts.length], [2, 1]); await s.fermer();
});

test('VC2-E3 : journal changé, ou point qui bloque depuis l’affichage : phrase du serveur et état d’aujourd’hui ; un nouveau clic envoie le nouveau calcul', saut, async () => {
  const m = await mondePret(), s = await ouvrir(m), d = 'd'.repeat(64);
  for (const [i, x] of [m.x.v, m.x.comp, m.x.cases].entries()) await m.depot.etatEcrire(CLES(AN)[i], { ...x, calcul: d }); await m.depot.etatEcrire(`base-journal-controle:${AN}`, { ...m.x.controle, calcul: d });
  await s.clic(); await alerte(s); assert.match(await s.bas(), /Le journal a changé depuis l’affichage, rien n’est enregistré\./); assert.deepEqual([await s.tag(), await s.actif(), etat.posts.length, await fiche(m)], ['Prêt à valider', true, 1, null]);
  await s.clic(); await s.p.waitForSelector('.page.valide'); assert.equal(etat.posts.length, 2); await s.fermer();
  const n = await mondePret(), b = await ouvrir(n); await n.depot.etatEcrire(CLES(AN)[0], { ...n.x.v, raisons: [...n.x.v.raisons, { code: 'liasse-perimee' }] }); await b.clic(); await alerte(b);
  assert.match(await b.bas(), /Des points bloquent encore cette année/); assert.deepEqual([await b.tag(), await b.actif(), await fiche(n)], ['Brouillon', false, null]); await b.fermer();
});

test('VC2-E4 : réponse perdue, illisible, 503 « à vérifier », ou 200 sans fiche : la relecture décide ; sinon « on ne sait pas encore », et un second clic est possible', saut, async () => {
  for (const [nom, rep] of /** @type {[string, any][]} */ ([['coupée', 'coupe'], ['illisible', [200, 'x', 'text/html']], ['à vérifier', [503, { ok: false, code: 'a-verifier', message: 'La validation n’a pas pu être vérifiée.' }]], ['200 seul', [200, { ok: true }]], ['page d’erreur', [504, '<html>', 'text/html']]])) {
    const m = await mondePret(), s = await ouvrir(m, { post: async (/** @type {any} */ vrai, /** @type {number} */ n) => (n === 1 ? rep : vrai()) }); await s.clic(); await alerte(s); assert.match(await s.bas(), DOUTE, nom); assert.deepEqual([await s.tag(), await s.actif()], ['Prêt à valider', true], nom); if (nom === 'coupée') await s.image('valider-doute');
    await s.clic(); await s.p.waitForSelector('.page.valide'); await s.fermer();
    const k = await mondePret(), e = await ouvrir(k, { post: async (/** @type {any} */ vrai) => { await vrai(); return rep; } }); await e.clic(); await e.p.waitForSelector('.page.valide'); assert.equal(await e.tag(), 'Validée', nom); await e.fermer();
  }
  const m = await mondePret(), s = await ouvrir(m, { post: async () => 'muet', horloge: true }); await s.clic(); await s.p.waitForFunction(() => /en cours/.test(document.querySelector('.bas')?.textContent || '')); await s.p.clock.fastForward(61000); await alerte(s); assert.match(await s.bas(), DOUTE); await s.fermer();
});

test('VC2-E5 : relecture ratée, illisible ou refusée après le POST : jamais « Validée » ; « Réessayer » relit sans renvoyer', saut, async () => {
  for (const [nom, rep, phrase] of /** @type {[string, any, RegExp][]} */ ([['coupée', 'coupe', /On ne sait pas encore.*Le serveur ne répond pas/], ['illisible', [200, 'x', 'text/html'], /On ne sait pas encore.*illisible/], ['base', [503, { error: 'base', message: 'La base ne répond pas, réessayez.' }], /On ne sait pas encore.*La base ne répond pas/], ['409', [409, { code: 'journal-valide-different', message: 'Le journal gardé n’est plus le journal validé.' }], /n’est plus le journal validé/]])) {
    const m = await mondePret(), s = await ouvrir(m, { get: async (/** @type {any} */ vrai, /** @type {number} */ n) => (n === 2 ? rep : vrai()) }); await s.clic(); await s.p.waitForSelector('.attente[role=alert]');
    assert.match(await s.p.textContent('.attente'), phrase, nom); assert.doesNotMatch(await s.p.textContent('#app'), /Validée/, nom); assert.equal(await s.p.locator('.bas').count(), 0, nom);
    assert.equal(await s.p.evaluate(() => document.activeElement?.className), 'attente', nom); await s.p.click('[data-a="encore"]'); await s.p.waitForSelector('.page.valide'); assert.equal(await s.p.evaluate(() => document.activeElement?.classList.contains('resume')), true, nom); assert.equal(etat.posts.length, 1, nom); await s.fermer();
  }
});

test('VC2-E8 : demande perdue puis relecture ratée : le doute reste dit après « Réessayer », jusqu’au clic suivant', saut, async () => {
  const m = await mondePret(), s = await ouvrir(m, { post: async (/** @type {any} */ vrai, /** @type {number} */ n) => (n === 1 ? 'coupe' : vrai()), get: async (/** @type {any} */ vrai, /** @type {number} */ n) => (n === 2 ? [503, { message: 'La base ne répond pas, réessayez.' }] : vrai()) });
  await s.clic(); await s.p.waitForSelector('[data-a="encore"]'); await s.p.click('[data-a="encore"]'); await alerte(s); assert.match(await s.bas(), DOUTE); assert.equal(etat.posts.length, 1); await s.clic(); await s.p.waitForSelector('.page.valide'); assert.doesNotMatch(await s.p.textContent('main'), DOUTE); await s.fermer();
});

test('VC2-E9 : validée ailleurs avec un AUTRE calcul : « Validée » et la phrase du serveur, en alerte', saut, async () => {
  const m = await mondePret(), s = await ouvrir(m), d = 'd'.repeat(64);
  for (const [i, x] of [m.x.v, m.x.comp, m.x.cases].entries()) await m.depot.etatEcrire(CLES(AN)[i], { ...x, calcul: d }); await m.depot.etatEcrire(`base-journal-controle:${AN}`, { ...m.x.controle, calcul: d });
  await opValider({ url: '/x', method: 'POST', headers: { host: 'a', origin: 'https://a', 'content-type': 'application/json' }, body: { e: 'lmnp', an: AN, calcul: d } }, {}, { send: () => {}, ...deps(m) }); const garde = copie(await fiche(m)); assert.ok(garde);
  await s.clic(); await s.p.waitForSelector('.page.valide'); assert.match(await s.p.textContent('main [role=alert]'), /Cette année est déjà validée, avec un autre calcul que celui affiché\./); assert.deepEqual(await fiche(m), garde); await s.image('valider-autre-calcul'); await s.fermer();
});

test('VC2-E6 : validée ailleurs, même calcul : date de la première fois ; 401 : la phrase de la page et son lien ; 403, 423 : phrase du serveur', saut, async () => {
  const m = await mondePret(), s = await ouvrir(m); await opValider({ url: '/x', method: 'POST', headers: { host: 'a', origin: 'https://a', 'content-type': 'application/json' }, body: { e: 'lmnp', an: AN, calcul: CALCUL } }, {}, { send: () => {}, ...deps(m, { maintenant: new Date('2032-02-05T10:00:00Z') }) });
  const garde = copie(await fiche(m)); await s.clic(); await s.p.waitForSelector('.page.valide'); assert.match(await s.p.textContent('.resume'), /le 5 février 2032/); assert.deepEqual(await fiche(m), garde); await s.fermer();
  const f = await mondePret(), a = await ouvrir(f, { post: async (/** @type {any} */ vrai) => vrai({ isLoggedIn: () => false }) }); await a.clic(); await a.p.waitForSelector('.attente[role=alert]'); const t = await a.p.textContent('.attente'); assert.match(t, /Reconnectez-vous à Mon QG/); assert.doesNotMatch(t, /Seule la personne/); assert.equal(await a.p.locator('.attente a').count(), 1); assert.equal(await fiche(f), null); await a.fermer();
  const v = await mondePret(), b = await ouvrir(v, { post: async (/** @type {any} */ vrai) => vrai({ porte: async () => { throw new Error('x'); } }) }); await b.clic(); await alerte(b); assert.match(await b.bas(), /La sauvegarde est trop vieille/); assert.equal(await fiche(v), null); await b.fermer();
});

test('VC2-1 règles : demande seulement d’une année prête de la location meublée, avec un calcul lisible ; phrase sous le bouton', async () => {
  const m = await mondePret(); /** @type {any} */ let c; const log = console.log; console.log = () => {}; try { await opValider({ url: `/x?e=lmnp&an=${AN}`, method: 'GET', headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ _s, /** @type {any} */ x) => { c = copie(x); }, ...deps(m) }); } finally { console.log = log; }
  assert.deepEqual(R.demande(R.lire(c, ICI), ICI), { e: 'lmnp', an: AN, calcul: CALCUL }); const { calcul, ...sans } = c; assert.equal(calcul, CALCUL);
  assert.equal(R.demande(R.lire(sans, ICI), ICI), null); assert.match(R.sousBouton(sans, ICI), /validation impossible/); for (const x of ['', 'abc', 'C'.repeat(64), 7, null]) assert.equal(R.lire({ ...c, calcul: x }, ICI), null, String(x));
  const Z = { entite: 'zeta', an: AN }, z = R.lire({ ...c, entite: 'ZETA' }, Z); assert.ok(z); assert.equal(R.demande(z, Z), null); assert.match(R.sousBouton(z, Z), /Valider une société n’est pas encore possible/);
  assert.equal(R.demande({ ...c, etat: 'bloque' }, ICI), null); assert.equal(R.demande({ ...c, etat: 'valide' }, ICI), null); assert.equal(R.demande(null, ICI), null);
  const ok = { version: 'x', entite: 'LMNP', an: AN, maj: MAJ, controle_le: null, etat: 'valide', valide_le: '2032-02-06', lignes: null, groupes: [] };
  assert.equal(R.lire({ ...ok, papiers: null }, ICI).papiers, null); assert.equal(R.lire(ok, ICI).papiers, null, 'réponse d’avant'); assert.equal(R.lire({ ...ok, papiers: c.papiers }, ICI).papiers, c.papiers);
  for (const x of [7, {}, { ...c.papiers, montant: 'x', mesure: 'mesure' }]) { const v = R.lire({ ...ok, papiers: x }, ICI); assert.deepEqual([v.papiers, v.papiers_illisibles], [null, true]); }
  assert.equal(R.lire({ ...ok, papiers: null, groupes: [1] }, ICI), null);
  for (const [statut, code] of [[403, 'autre-site'], [409, 'deja-autre-calcul'], [423, 'sauvegarde'], [503, 'ecriture-ratee']]) assert.equal(R.apresClic({ statut, corps: { code, message: 'dite' } }), 'dite', String(code)); for (const r of [null, { statut: 503, corps: { code: 'a-verifier', message: 'x' } }, { statut: 409, corps: { message: 'x' } }, { statut: 500, corps: null }, { statut: 200, corps: { ok: true, code: 'x', message: 'x' } }]) assert.equal(R.apresClic(r), R.DOUTE);
});

test('VC2-E7 : papiers de la fiche de forme inconnue : « Validée », aucun nombre, la phrase', saut, async () => {
  const m = await mondePret(undefined, 1, 2), s = await ouvrir(m, { get: async (/** @type {any} */ vrai, /** @type {number} */ n) => { const r = await vrai(); return n === 1 ? r : [r[0], { ...r[1], papiers: { nombre: 98765 } }]; } }); await s.clic(); await s.p.waitForSelector('.page.valide');
  const t = await s.p.textContent('main'); assert.match(t, /Papiers attendus de la validation : illisibles\./); assert.doesNotMatch(t, /98/); await s.fermer();
});

test('VC2-2 : corps que la plateforme ne sait pas lire, ou trop grand une fois lu : 400, rien d’écrit, aucune exception', async () => {
  const m = await mondePret(), T = { host: 'a', origin: 'https://a', 'content-type': 'application/json' }, log = console.log; console.log = () => {};
  try {
    for (const req of [Object.defineProperty({ url: '/x', method: 'POST', headers: T }, 'body', { get() { throw new Error('Invalid JSON'); } }), { url: '/x', method: 'POST', headers: T, body: { e: 'l'.repeat(1100), an: AN, calcul: CALCUL } }, { url: '/x', method: 'POST', headers: T, body: `${JSON.stringify({ e: 'lmnp', an: AN, calcul: CALCUL })}${' '.repeat(1100)}` }]) {
      /** @type {any} */ let r; await opValider(req, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = [s, c.code]; }, ...deps(m) }); assert.deepEqual(r, [400, 'demande-illisible']);
    }
  } finally { console.log = log; }
  assert.equal(await fiche(m), null);
});

test('VC2-3 : vrai rangement de nuit : refusé sur l’année validée (« journal-fige-refuse »), accepté sur la même année non validée', async () => {
  const S1 = 'a'.repeat(64), B = [{ id: `BA|${S1}|1#0`, compte: 'BA', releve: S1, rang: 1, date: `${AN}-02-03`, montant: -500, libelle: 'ZORGLUB' }]; // inventé
  const CFG = { ...require('../config/journal-entites.json').lmnp, comptes: { BA: '512910' }, journaux: { BA: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} }, CFGC = { regles: [{ id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }], prets: [], quotesParts: {} }; // inventé
  const nuit = async (/** @type {any} */ m) => {
    const faits = creerFaits(m.st), depot = m.depot; depot.faits = faits;
    const jeu = async (/** @type {string} */ mot, /** @type {any} */ v) => { const cle = cleJeu(mot, AN, v); await faits.ajouter([[cle, v], [cleFin(mot, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); };
    await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: B }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [] });
    await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts([]), lignes: [{ id: B[0].id, compte: 'BA', date: B[0].date, date_achat: null, montant: -500, regle: 'charge', type: 'lmnp', pcg: '614000', bien: null, statut: 'classee', pieces: [] }] }); // inventé
    await jeu('releves', { complet: true, comptes: [{ compte: 'ba', banque: 'BA', solde_ouverture: 2000, solde_31_12: 1500, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: `${AN}-01-01`, au: `${AN}-12-31`, ancien: 2000, nouveau: 1500 }] }] }); // inventé
    return rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: B }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG });
  };
  const temoin = await mondePret(), t = await nuit(temoin); assert.equal(t.ok, true, JSON.stringify(t)); assert.notEqual((await temoin.depot.etatLire(CLES(AN)[0])).calcul, CALCUL);
  const m = await mondePret(), log = console.log; console.log = () => {}; try { await opValider({ url: '/x', method: 'POST', headers: { host: 'a', origin: 'https://a', 'content-type': 'application/json' }, body: { e: 'lmnp', an: AN, calcul: CALCUL } }, {}, { send: () => {}, ...deps(m) }); } finally { console.log = log; }
  assert.ok(await fiche(m)); const avant = await Promise.all(CLES(AN).map((c) => m.depot.etatLire(c))), r = await nuit(m); assert.deepEqual([r.ok, r.code, r.fige], [false, 'journal-fige-refuse', true]); assert.deepEqual(await Promise.all(CLES(AN).map((c) => m.depot.etatLire(c))), avant);
});
