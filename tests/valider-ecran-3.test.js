// Lot valider-ecran-3 (28/12/2026, fiche docs/lancements/LOT-valider-ecran-3.json) : écran 3 « prêt » de la maquette validée : contrôles lus
// dans le journal et sa comparaison (jamais déduits du jugement), papiers attendus, bouton encore grisé ; règles, puis la page dans Chromium à
// 390 et 1440. Montants inventés, en centimes. Sans Chromium, la partie écran est sautée ici, refusée en recette. CAPTURES=<dossier> : images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import '../public/valider-annee-regles.js';
import { grandLivre } from '../compta/faits/grand-livre.js';
import { choixLus, controlesLus, lectureValider } from '../compta/preuves/valider-annee.js';
import { AN, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).ValiderAnnee;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 };
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x)), ICI = { entite: 'lmnp', an: AN }, LE = '2032-02-05T05:40:00.000Z', FIN = `${AN}-12-31`, NN = '\u202f', NBSP = '\u00a0';
const HORS = 'opérations sur des comptes non suivis : non vues, à prouver', PAP = { vu: 'papier attendu', nombre: 1236, montant: 1234500 }, NON = { vu: HORS, nombre: 1, montant: 0, mesure: false }; // inventé
const JOURNAL = () => /** @type {any} */ ({ journal: { controles: { equilibre: true }, controles_banque: { soldes: [{ compte: 'a', date: FIN, egal: true }, { compte: 'b', date: FIN, egal: true }] }, prets: [{ pret: 'p', ecart_restant_du: 0 }], raisons: [{ code: 'sans-justificatif', nombre: 12 }] } }); // inventé
const COMPARE = () => /** @type {any} */ ({ comparaison: { comptes: [{ sans_cause: { nombre: 0 } }, { sans_cause: { nombre: 0 } }], resultat: { sans_cause: 0 }, compteurs: { sans_cause: 0 } } });
const GL = grandLivre(journalLmnp(), AN);
const lecture = (/** @type {any} */ o = {}) => copie(lectureValider({ entite: 'LMNP', an: AN, gl: GL, rechercheLue: true, controle_le: LE, controles: controlesLus(JOURNAL(), COMPARE(), AN), choix: 12, jugement: { raisons: [], en_attente: { nombre: 0, par_raison: [PAP] } }, ...o }));
const par = (/** @type {any[]} */ par_raison) => ({ jugement: { raisons: [], en_attente: { nombre: 0, par_raison } } });

test('VE3-1 : quatre contrôles lus ; un seul absent, faux, daté d’un autre jour ou de forme inconnue : aucun', () => {
  assert.deepEqual(controlesLus(JOURNAL(), COMPARE(), AN)?.map((x) => [x.id, x.juste]), [['banque', true], ['equilibre', true], ['emprunts', true], ['expert', true]]);
  for (const [nom, casse] of /** @type {[string, (j: any, c: any) => void][]} */ ([['solde faux', (j) => { j.controles_banque.soldes[1].egal = false; }], ['solde d’un autre jour', (j) => { j.controles_banque.soldes[0].date = `${AN}-11-30`; }], ['aucun solde', (j) => { j.controles_banque.soldes = []; }], ['banque absente', (j) => { delete j.controles_banque; }],
    ['déséquilibre', (j) => { j.controles.equilibre = false; }], ['équilibre non dit', (j) => { delete j.controles.equilibre; }], ['écart d’emprunt', (j) => { j.prets[0].ecart_restant_du = 1; }], ['écart d’emprunt non mesuré', (j) => { j.prets[0].ecart_restant_du = null; }], ['emprunts non dits', (j) => { delete j.prets; }],
    ['écart sans cause d’un compte', (_j, c) => { c.comptes[1].sans_cause.nombre = 1; }], ['écart sans cause du résultat', (_j, c) => { c.resultat.sans_cause = -3; }], ['aucun compte comparé', (_j, c) => { c.comptes = []; }], ['résultat absent', (_j, c) => { delete c.resultat; }]])) {
    const v = JOURNAL(), c = COMPARE(); casse(v.journal, c.comparaison); assert.equal(controlesLus(v, c, AN), null, nom);
  }
  for (const c of [null, undefined, {}, { erreur: 'fec-absent' }]) assert.equal(controlesLus(JOURNAL(), c, AN), null, 'comparaison non lue');
  assert.equal(controlesLus(null, COMPARE(), AN), null); assert.equal(controlesLus(JOURNAL(), COMPARE(), AN + 1), null, 'autre année');
});

test('VE3-2 : aucun emprunt : dit sans coche ; le compteur « sans_cause » n’est pas lu ; champs lus = champs exigés par le juge', () => {
  const v = JOURNAL(); v.journal.prets = []; assert.deepEqual(controlesLus(v, COMPARE(), AN)?.[2], { id: 'emprunts', juste: false, texte: 'Aucun emprunt dans le journal.' });
  const c = COMPARE(); c.comparaison.compteurs.sans_cause = 9; assert.ok(controlesLus(JOURNAL(), c, AN));
  const forme = readFileSync(new URL('../config/forme-journaux.json', import.meta.url), 'utf8');
  for (const champ of ['.journal.controles.equilibre', '.journal.controles_banque.soldes[].egal', '.journal.prets[].ecart_restant_du', '.comparaison.comptes[].sans_cause.nombre', '.comparaison.resultat.sans_cause']) assert.ok(forme.includes(`"${champ}": {`), champ);
});

test('VE3-3 : dépenses sans facture tranchées : nombre du journal ; absent = aucune ; illisible = null', () => {
  const avec = (/** @type {any} */ raisons) => choixLus({ journal: { raisons } }), S = (/** @type {any} */ nombre) => ({ code: 'sans-justificatif', nombre });
  assert.deepEqual([avec([S(12)]), avec([{ code: 'x', nombre: 3 }]), avec([])], [12, 0, 0]); for (const x of [[S(0)], [S('2')], [S(undefined)], [S(1), S(2)], null]) assert.equal(avec(x), null, JSON.stringify(x)); assert.equal(choixLus(null), null);
});

test('VE3-4 : « prêt » porte contrôles et choix ; l’un non lu : « Contrôle non lu », seulement s’il n’y a aucune autre raison', () => {
  const p = lecture(); assert.deepEqual([p.etat, p.controles.length, p.choix], ['pret', 4, 12]); assert.equal(R.lire(p, ICI), p);
  for (const o of [{ controles: null }, { choix: null }]) { const b = lecture(o), r = b.groupes.flatMap((/** @type {any} */ g) => g.raisons.map((/** @type {any} */ x) => [g.id, x.texte, x.nombre])); assert.deepEqual([b.etat, r], ['bloque', [['appli', 'Contrôle non lu', null]]]); assert.equal('controles' in b, false); assert.ok(R.lire(b, ICI)); }
  const autre = lecture({ controles: null, jugement: { raisons: [{ ou: 'journal', champ: '.x', exige: 'e', vu: 'zz', nombre: 1 }], en_attente: { par_raison: [] } } }); assert.deepEqual([autre.etat, autre.groupes.flatMap((/** @type {any} */ g) => g.raisons).length], ['bloque', 1]);
  for (const x of [null, [], p.controles.slice(1), [...p.controles, p.controles[0]], p.controles.map((/** @type {any} */ c, /** @type {number} */ i) => (i ? c : { ...c, juste: false })), p.controles.map((/** @type {any} */ c) => ({ ...c, texte: '' }))]) assert.equal(R.lire({ ...p, controles: x }, ICI), null, 'contrôles refusés');
  for (const x of [null, -1, 1.5, '2', undefined]) assert.equal(R.lire({ ...p, choix: x }, ICI), null, String(x));
});

test('VE3-5 : espaces des milliers ; singulier et pluriel', () => {
  assert.deepEqual([0, 999, 1000, 1234567].map(R.nombre), ['0', '999', `1${NN}000`, `1${NN}234${NN}567`]); assert.equal(R.parts({ prouvees: 1240, reprises: 0, a_prouver: 0 })[0].dit, `1${NN}240 prouvées selon le journal`);
  assert.equal(R.papiers(lecture()).tete, `1${NN}236 lignes · 12${NN}345,00${NBSP}€`);
  assert.deepEqual([R.choix({ choix: 0 }), R.choix({ choix: 1 }), R.choix({ choix: 1200 })], ['', '1 dépense sans facture tranchée par choix écrit, comptée ou non.', `1${NN}200 dépenses sans facture tranchées par choix écrit, comptées ou non.`]);
});

/** @type {any} */ let nav; /** @type {any} */ let serveur; let base = ''; const etat = { rep: /** @type {any} */ (null), urls: /** @type {string[]} */ ([]) };
before(async () => {
  if (!chromium) return;
  const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {any} */ x, t = 'application/json') => { res.writeHead(200, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    if (u.pathname.startsWith('/api/')) { etat.urls.push(`${req.method} ${u.pathname}`); return rendre(u.pathname === '/api/home' ? etat.rep : { entites: [{ id: 'lmnp', nom: 'Location meublée', type: 'location' }] }); }
    const f = u.pathname === '/valider-annee' ? '/valider-annee.html' : u.pathname;
    try { return rendre(await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]); } catch { res.writeHead(404); return res.end(); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null))); base = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (serveur) { serveur.closeAllConnections(); serveur.close(); } if (nav) await nav.close(); });
/** ouvre la page sur une réponse, vérifie qu'elle ne déborde pas, rend le texte @param {any} rep @param {number} largeur @param {(p: any, t: string) => Promise<any>} f */
async function vue(rep, largeur, f, image = '') {
  Object.assign(etat, { rep, urls: [] });
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: largeur < 700, hasTouch: largeur < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message)); await p.goto(`${base}/valider-annee?e=lmnp&an=${AN}`); await p.waitForSelector('.resume');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'déborde');
  if (image && process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${image}-${largeur}.png`, fullPage: true });
  await f(p, await p.textContent('#app')); assert.deepEqual(erreurs, []); assert.ok(etat.urls.every((u) => u.startsWith('GET '))); await ctx.close();
}

for (const largeur of [390, 1440]) test(`VE3-E1 ${largeur} : « prêt » avec papiers attendus : trois nombres lus, papiers, contrôles cochés, effet du bouton ; bouton grisé`, saut, () => vue(lecture(par([PAP, NON])), largeur, async (p, t) => {
  assert.equal(await p.textContent('.resume .tag'), 'Prêt à valider'); const l = lecture().lignes; assert.equal((await p.textContent('.n')).trim(), `${l.prouvees} ligne${l.prouvees > 1 ? 's' : ''} prouvée${l.prouvees > 1 ? 's' : ''} sur ${l.total}`);
  assert.deepEqual(await p.locator('.groupe h2').allTextContents(), ['Papier attendu', 'Contrôlé par l’appli', 'Ce que fait « Valider »']); assert.match(await p.textContent('.attendu'), /papier attendu1\s236 lignes, pas prouvées12\s345,00.*montant non mesuré.*Pas dans une déclaration tant que le papier manque\./); assert.match(t, /hors motifs non mesurés/);
  assert.equal(await p.locator('.controles .ok i').count(), 4); assert.match(t, /12 dépenses sans facture tranchées par choix écrit, comptées ou non\./); assert.match(t, new RegExp(`Les écritures de ${AN} sont figées.*Rien n’est envoyé aux impôts\\.`)); assert.match(t, /À relire avant de valider/); assert.doesNotMatch(t, /Réponse attendue|L’appli s’en occupe|arrive\.\s*L’écran/);
  assert.equal(await p.locator('.bas button').isDisabled(), true); await p.locator('.bas button').click({ force: true }); assert.match(await p.textContent('.bas'), /Le bouton arrive\./); assert.equal(etat.urls.length, 2, 'aucun appel de plus');
  await p.evaluate(() => window.scrollTo(0, 1e6)); const [fin, bas] = await Promise.all(['.fin', '.bas'].map((x) => p.locator(x).boundingBox())); assert.ok(fin.y + fin.height <= bas.y, 'fin cachée');
}, 'pret'));

test('VE3-E2 : aucun papier ; motif non mesuré seul ; recherche non lue ; aucun emprunt : jamais « 0 ligne », ni « 0,00 », ni coche à vide', saut, async () => {
  await vue(lecture(par([])), 390, async (p, t) => { assert.equal(await p.locator('.attendu').count(), 0); assert.match(t, /Aucune ligne comptée en papier attendu\./); assert.doesNotMatch(t, /\b0 ligne|0,00/); });
  await vue(lecture(par([NON])), 390, async (p, t) => { assert.match(await p.textContent('.attendu'), /Pas prouvé.*montant non mesuré/); assert.doesNotMatch(t, /\b0 ligne|1 ligne,|0,00|Aucune ligne comptée/); }, 'pret-non-mesure');
  await vue(lecture({ rechercheLue: false, ...par([]) }), 390, async (_p, t) => { assert.match(t, /Pas mesuré/); assert.doesNotMatch(t, /0,00|Aucune ligne/); });
  const v = JOURNAL(); v.journal.prets = []; await vue(lecture({ controles: controlesLus(v, COMPARE(), AN), choix: 0 }), 390, async (p, t) => { assert.equal(await p.locator('.controles .ok i').count(), 3); assert.equal(await p.locator('.controles .so i').count(), 0); assert.match(await p.textContent('.controles .so'), /Aucun emprunt/); assert.doesNotMatch(t, /sans facture tranchée/); });
});

test('VE3-E3 : clavier : ce qui reçoit le focus n’est jamais sous la barre du bas', saut, async () => {
  const raisons = Array.from({ length: 24 }, (_, i) => ({ ou: 'journal', champ: '.x', exige: `exigé ${i}`, vu: `code-${i}`, nombre: 1 })); // inventé
  await vue(lecture({ jugement: { raisons, en_attente: { par_raison: [] } } }), 390, async (p) => { for (let i = 0; i < 26; i += 1) { await p.keyboard.press('Tab'); const bas = await p.evaluate(() => { const a = document.activeElement, b = document.querySelector('.bas'); return !a || !b || a === document.body || a.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1; }); assert.ok(bas, `focus ${i} caché`); } });
});
