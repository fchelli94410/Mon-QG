// Lot valider-ecran-1 (28/12/2026, fiche docs/lancements/LOT-valider-ecran-1.json) : page « Valider l'année » : règles pures, puis la page dans
// Chromium à 390 et 1440, branchée sur la vraie route (api/_compta_valider.js) et un journal rangé par le vrai moteur, de la taille du plus gros
// en ligne. La base est en mémoire et répond en DELAI_BASE_MS (hypothèse, non vérifiée en ligne). Montants inventés, en centimes.
// Sans Chromium, la partie écran est sautée ici, refusée en recette. CAPTURES=<dossier> : garde les images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import '../public/valider-annee-regles.js';
import { construireJournal } from '../compta/faits/journal.js';
import { grandLivre } from '../compta/faits/grand-livre.js';
import { lectureValider } from '../compta/preuves/valider-annee.js';
import { opValider } from '../api/_compta_valider.js';
import { CLES, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { depotMemoire } from '../api/_pieces.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { AN, MAJ, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).ValiderAnnee;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 };
const LIMITE_MS = 5000, DELAI_BASE_MS = 200, NBSP = '\u00a0', ICI = { entite: 'lmnp', an: AN };
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x)), lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const GL = grandLivre(journalLmnp(), AN), A_FINIR = 'compte d\'attente, recherche du papier à faire', HORS = 'opérations sur des comptes non suivis : non vues, à prouver';
const RAISON = (/** @type {string} */ vu, nombre = 1, o = {}) => ({ ou: 'journal', champ: '.journal.x', exige: 'exigé inventé', vu, nombre, ...o });
/** réponse de la route, faite par son vrai module @param {any[]} raisons @param {any[]} par @param {any} [o] */
const rep = (raisons, par = [], o = {}) => copie(lectureValider({ entite: 'LMNP', an: AN, gl: GL, rechercheLue: true, jugement: { raisons: [RAISON('attendu non fourni', 1, { champ: 'à jour' }), ...raisons], en_attente: { nombre: 9, par_raison: par } }, ...o }));
const PAP = { vu: 'papier attendu', nombre: 2, montant: 4500 }, NON = { vu: HORS, nombre: 1, montant: 0, mesure: false }; // inventé

// ——— règles pures
test('VAE-1 : réponses de la route acceptées ; champ absent, nombre faux, autre année ou entité, état « prêt », vide non permis : illisible', () => {
  for (const x of [rep([]), rep([RAISON('decisions-refusees')], [PAP, NON]), rep([], [], { perime: true }), rep([], [], { valide_le: '2032-02-02' }), rep([], [], { rechercheLue: false })]) assert.equal(R.lire(x, ICI), x, x.etat);
  const lignesVides = { ...rep([]), lignes: null }; assert.equal(R.lire(lignesVides, ICI), lignesVides);
  assert.equal(R.lire(rep([]), { entite: 'zeta', an: AN }), null); assert.equal(R.lire(rep([]), { entite: 'lmnp', an: AN + 1 }), null);
  for (const x of [null, 'x', [], {}, { code: 'a-recalculer' }]) assert.equal(R.lire(x, ICI), null);
  for (const k of ['etat', 'entite', 'an', 'maj', 'valide_le', 'lignes', 'groupes', 'papiers']) { const x = rep([]); delete x[k]; assert.equal(R.lire(x, ICI), null, k); }
  for (const [nom, casse] of /** @type {[string, (x: any) => void][]} */ ([['prêt', (x) => { x.etat = 'pret'; }], ['date avec « bloque »', (x) => { x.valide_le = '2032-02-02'; }], ['somme fausse', (x) => { x.lignes.prouvees += 1; }], ['nombre à virgule', (x) => { x.lignes.total = 1.5; }], ['points', (x) => { x.groupes[1].points += 1; }], ['groupe en moins', (x) => { x.groupes.pop(); }],
    ['nombre de raison en texte', (x) => { x.groupes[1].raisons[0].nombre = '1'; }], ['phrase vide', (x) => { x.groupes[1].raisons[0].texte = ''; }], ['aucune raison', (x) => { x.groupes[1].raisons = []; x.groupes[1].points = 0; }], ['papiers absents, lignes lues', (x) => { x.papiers = null; }], ['montant vide', (x) => { x.papiers.montant = null; }], ['mesure inconnue', (x) => { x.papiers.mesure = 'peut-être'; }]])) { const x = rep([]); casse(x); assert.equal(R.lire(x, ICI), null, nom); }
  for (const d of [null, '2032-02-31', '02/02/2032', '2032-02-02T10:00:00Z']) assert.equal(R.lire({ ...rep([], [], { valide_le: '2032-02-02' }), valide_le: d }, ICI), null, String(d));
});

test('VAE-2 : parts lues, une part à zéro n’existe pas ; points, au singulier et au pluriel', () => {
  assert.deepEqual(R.parts({ total: 6, prouvees: 1, reprises: 0, a_prouver: 5 }), [{ couleur: 'v', nombre: 1, dit: '1 prouvée selon le journal' }, { couleur: 'o', nombre: 5, dit: '5 sans preuve' }]);
  assert.equal(R.parts({ prouvees: 0, reprises: 2, a_prouver: 0 })[0].dit, '2 reprises de l’an dernier'); assert.deepEqual([R.points({ points: 1 }), R.points({ points: 3 })], ['1 point', '3 points']);
});

test('VAE-3 : papiers attendus : mesurés, « au moins », non mesurés, recherche pas finie ; jamais un faux 0 ni « aucun papier attendu »', () => {
  const P = (/** @type {any[]} */ raisons, /** @type {any[]} */ par, o = {}) => R.papiers(rep(raisons, par, o)), finir = RAISON(A_FINIR, 4), reste = RAISON('lignes-a-prouver', 9);
  assert.deepEqual([P([], [PAP]).tete, P([], [PAP]).motifs[0]], [`2 lignes · 45,00${NBSP}€`, { texte: 'papier attendu', nombre: '2 lignes', montant: `45,00${NBSP}€` }]); assert.match(P([], [PAP]).dits.join(), /Ne bloque pas/);
  assert.equal(P([reste], [PAP]).tete, `au moins 2 lignes · 45,00${NBSP}€`); assert.equal(P([finir], [PAP]).tete, `déjà comptés : 2 lignes · 45,00${NBSP}€`);
  assert.deepEqual([P([], []), P([reste], []), P([finir], []), P([reste, finir], [])].map((x) => [x.tete, x.dits[0]]), [['', 'Aucune ligne comptée en papier attendu.'], ['', 'Pas encore compté en entier.'], ['', 'Recherche des papiers pas finie.'], ['', 'Pas encore compté en entier.']]);
  const n = P([], [NON]); assert.deepEqual([n.tete, n.motifs, n.dits], ['', [{ texte: HORS, nombre: '', montant: 'montant non mesuré' }], ['Un papier attendu ne bloque pas.']], 'motif non mesuré : ni nombre, ni montant, ni « aucune »');
  assert.equal(P([], [NON], { rechercheLue: false }).tete, 'Pas mesuré'); assert.equal(R.papiers(rep([], [], { perime: true })), null);
  for (const x of [P([], []), P([reste], []), P([finir], []), n]) assert.doesNotMatch(JSON.stringify(x), /\b0\b|0,00|aucun papier/i);
});

test('VAE-4 : adresse et lien du grand livre', () => {
  assert.deepEqual(R.adresse('', '2032-01-05'), { entite: 'lmnp', an: 2032, refus: '' }); assert.match(R.adresse('?an=1999', '2032-01-05').refus, /^Année illisible/);
  for (const e of ['perso', '"><b>']) assert.equal(R.adresse(`?e=${encodeURIComponent(e)}`, '2032-01-05').refus, 'Pas d’année à valider pour cette entité.');
  assert.equal(R.route({ entite: 'zeta', an: 2031 }), '/api/home?op=valider-annee&e=zeta&an=2031');
  const valide = rep([], [], { valide_le: '2032-02-02' }), lien = (/** @type {any} */ v, e = 'lmnp') => R.lienGrandLivre(v, { entite: e });
  assert.deepEqual([lien(rep([])), lien(rep([], [], { perime: true })), lien(valide), lien(valide, 'zeta')], [true, false, false, true]);
});

// ——— la page
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
const CFG = lireJson('config/journal-entites.json').lmnp, [BANQUE, CB] = /** @type {[string, string]} */ (Object.entries(CFG.comptes)[0]), CALCUL = 'c'.repeat(64);
/** base de la location meublée : journal de la taille du plus gros en ligne (3 570 à 3 818 lignes, compté le 28/12/2026), à jour de ses sources */
async function bases(/** @type {{ ms: number, panne: boolean }} */ reglage) {
  const { controles, ...j } = construireJournal({ an: AN, cfg: { comptes: { [BANQUE]: CB }, journaux: { [BANQUE]: CFG.journaux[BANQUE] }, contreparties: { eau: '606100', loyer: '706100' }, attente: CFG.attente, virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } },
    ouvertures: [{ compte: '210000', debit: 1000 }, { compte: '108000', credit: 1000 }],
    lignes: Array.from({ length: 1850 }, (_, i) => ({ id: `r|${i}`, compte: BANQUE, date: `${AN}-${String(1 + Math.floor(i / 160)).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`, montant: i % 3 ? -(6000 + i) : 60000 + i, regle: i % 3 === 0 ? 'loyer' : i % 3 === 1 ? 'eau' : undefined, ...(i % 3 === 2 ? { raison: 'aucun papier à ce montant' } : { statut: 'reliee' }), libelle: `SECRET ${i}` })), od: [] });
  assert.deepEqual(controles.refusees, []);
  const depot = depotMemoire([]), bruts = { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] }, cl = { cle: 'k1', valeur: { lignes: [] } };
  const sources = copie({ ...sourcesComparees({ cl, verdicts: verdictsDuJeu(bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: CFG, biensConnus: BIENS_LMNP }), releves: 'k2' });
  const v = { an: AN, maj: MAJ, calcul: CALCUL, sources, raisons: [], journal: { ...j, an: AN, statut: 'brouillon', raisons: [{ code: 'lignes-a-prouver', nombre: 5 }, { code: 'decisions-refusees', nombre: 1 }], listes: { refusees: [] } } };
  for (const [c, x] of /** @type {[string, any][]} */ ([[CLES(AN)[0], v], [CLES(AN)[2], { calcul: CALCUL, liasse_maj: MAJ }], [`base-liasse:${AN}`, { maj: MAJ }], [`base-banque:${AN}`, { maj: MAJ, lignes: [] }], [`base-liens:${AN}`, { maj: MAJ }], [`base-verdicts:${AN}`, bruts]])) await depot.etatEcrire(c, x);
  const lente = (/** @type {any} */ f) => async (/** @type {any[]} */ ...a) => { await new Promise((ok) => setTimeout(ok, reglage.ms)); if (reglage.panne) throw new Error('panne'); return f(...a); };
  return { v, depot: { etatLire: lente(depot.etatLire.bind(depot)), ...(depot.etatPlusieurs ? { etatPlusieurs: lente(depot.etatPlusieurs.bind(depot)) } : {}) }, faits: { ...creerFaits(stockageMemoire()), jeuActif: lente(async (/** @type {string} */ id) => (id === 'classement' ? cl : { cle: 'k2', valeur: {} })) } };
}
/** @type {any} */ let nav; /** @type {any} */ let serveur; /** @type {any} */ let B; let base = '';
const reglage = { ms: 0, panne: false }, etat = { forcer: /** @type {any} */ (null), liste: /** @type {any} */ (null), urls: /** @type {string[]} */ ([]) };
const LISTE = { entites: [{ id: 'lmnp', nom: 'Location meublée', type: 'location' }, { id: 'zeta', nom: 'Société Essai', type: 'societeIS' }, { id: 'perso', nom: 'Perso', type: null }] };
before(async () => {
  if (!chromium) return;
  B = await bases(reglage);
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    const garde = [console.log, console.warn];
    try {
      if (u.pathname.startsWith('/api/')) etat.urls.push(`${req.method} ${req.url}`);
      if (u.pathname === '/api/home') {
        const f = etat.forcer;
        if (f) return f === 'coupe' ? req.socket.destroy() : f === 'muet' ? undefined : f === 'en-route' ? (res.writeHead(200, { 'Content-Type': 'application/json' }), res.write('{"etat":')) : rendre(f[0], f[1], f[2]);
        console.log = console.warn = () => {};
        return await opValider(req, res, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => rendre(s, c), guard: () => true, depot: B.depot, faits: B.faits, maintenant: new Date('2032-02-05T09:00:00Z') });
      }
      if (u.pathname === '/api/compta-etat') return etat.liste ? rendre(etat.liste[0], etat.liste[1]) : rendre(200, LISTE);
      if (['/', '/compta', '/grand-livre'].includes(u.pathname)) return rendre(200, '<p>ailleurs</p>', 'text/html');
      const f = u.pathname === '/valider-annee' ? '/valider-annee.html' : u.pathname;
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return res.headersSent ? undefined : rendre(404, String(e), 'text/plain'); } finally { [console.log, console.warn] = garde; }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  base = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (serveur) { serveur.closeAllConnections(); serveur.close(); } if (nav) await nav.close(); });

async function ouvrir(suite = `?e=lmnp&an=${AN}`, { largeur = 390, forcer = /** @type {any} */ (null), liste = /** @type {any} */ (null), horloge = false } = {}) {
  Object.assign(etat, { forcer, liste, urls: [] }); reglage.panne = false;
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: largeur < 700, hasTouch: largeur < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  await p.goto(`${base}/valider-annee${suite}`, { waitUntil: 'domcontentloaded' });
  const image = async (/** @type {string} */ nom) => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}-${largeur}.png`, fullPage: false }); };
  return { p, image, fermer: async () => { assert.deepEqual(erreurs, []); assert.ok(etat.urls.every((u) => u.startsWith('GET ')), 'jamais autre chose que GET'); await ctx.close(); } };
}
const deborde = (/** @type {any} */ p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const duree = async (/** @type {() => Promise<any>} */ f) => { const t = performance.now(); await f(); return performance.now() - t; };
const hauteurs = async (/** @type {any} */ p) => assert.ok(await p.locator('button, a').evaluateAll((/** @type {any[]} */ b) => b.every((x) => x.getBoundingClientRect().height >= 44)), 'boutons et liens de 44 px');

for (const largeur of [390, 1440]) {
  test(`VAE-E1 ${largeur} : vraie route, vraie taille : page et raison ouvertes en moins de 5 s, une lecture ; nombres lus, bouton grisé sans action`, saut, async () => {
    reglage.ms = DELAI_BASE_MS; let s = /** @type {any} */ (null);
    const t = await duree(async () => { s = await ouvrir(undefined, { largeur }); await s.p.waitForSelector('.resume'); }), { p } = s, g = grandLivre(B.v, AN), texte = await p.textContent('main');
    assert.ok(t < LIMITE_MS, `page en ${Math.round(t)} ms`); assert.ok(g.lignes > 3500);
    assert.equal(await p.textContent('.resume .tag'), 'Brouillon'); assert.equal((await p.textContent('.n')).trim(), `${g.a_prouver} lignes sans preuve`);
    assert.deepEqual(await p.locator('.leg li').allTextContents(), [`${R.nombre(g.lignes - g.a_prouver - 2)} prouvées selon le journal`, '2 reprises de l’an dernier', `${g.a_prouver} sans preuve`]);
    assert.deepEqual(await p.locator('.groupe h2').allTextContents(), ['Réponse attendue', 'L’appli s’en occupe', 'Papier attendu']); assert.match(texte, /Un choix enregistré est refusé/); assert.match(texte, /Fraîcheur du journal pas entièrement contrôlée/); assert.match(texte, /Pas mesuré/);
    assert.ok(texte.includes(`Journal calculé le ${R.quand(MAJ)}`)); assert.match(R.quand(MAJ), /^\d.* 20\d\d à \d+ h \d\d$/); assert.doesNotMatch(texte, /SECRET/);
    await s.image('valider-annee');
    const o = await duree(async () => { await p.click('[data-r="appli|0"]'); await p.waitForSelector('.det'); }); assert.ok(o < LIMITE_MS, `raison en ${Math.round(o)} ms`);
    assert.match(await p.textContent('.det'), /Ce qui est contrôlé.*Ce qui est vu.*Où/); assert.equal(await p.getAttribute('[data-r="appli|0"]', 'aria-expanded'), 'true');
    await p.click('[data-r="reponse|0"]'); assert.equal(await p.locator('.det').count(), 1, 'une seule ouverte'); assert.equal(await p.evaluate(() => /** @type {any} */ (document.activeElement).dataset.r), 'reponse|0');
    await s.image('valider-annee-ouvert');
    assert.equal(await p.locator('.bas button').isDisabled(), true); assert.equal(await p.textContent('.bas button'), `Valider ${AN}`); await p.locator('.bas button').click({ force: true }); await p.keyboard.press('Enter');
    await hauteurs(p); assert.ok(await deborde(p) <= 0, 'déborde'); assert.equal(await p.getAttribute('.fin a', 'href'), `/grand-livre?e=lmnp&an=${AN}`); assert.equal(await p.getAttribute('.rond', 'href'), `/compta?e=lmnp&o=0&an=${AN}`);
    await p.evaluate(() => window.scrollTo(0, 1e6)); const [fin, bas] = await Promise.all(['.fin', '.bas'].map((x) => p.locator(x).boundingBox())); assert.ok(fin.y + fin.height <= bas.y, 'la barre du bas ne cache pas la fin'); await s.image('valider-annee-bas');
    assert.deepEqual(etat.urls.filter((u) => u.includes('/api/home')), [`GET /api/home?op=valider-annee&e=lmnp&an=${AN}`]); await s.fermer();
  });
}

test('VAE-E2 : papiers : mesurés, au moins, non mesurés, recherche pas finie ; groupe vide dit « rien » ; texte échappé, long, sans déborder', saut, async () => {
  reglage.ms = 0; const long = `<img src=x onerror=alert(1)> ${'tres-long'.repeat(40)}`;
  const vue = async (/** @type {any} */ r) => { const s = await ouvrir(undefined, { forcer: [200, r] }); await s.p.waitForSelector('.resume'); const t = await s.p.textContent('main'); assert.ok(await deborde(s.p) <= 0, 'déborde'); return { s, t }; };
  let x = await vue(rep([RAISON(long, 3)], [PAP, NON])); assert.match(x.t, /Papier attendu2 lignes · 45,00/); assert.match(x.t, /montant non mesuré/); assert.match(x.t, /hors motifs non mesurés\. Ne bloque pas/); assert.match(x.t, /Réponse attendue ?rien/); assert.equal(await x.s.p.locator('main img').count(), 0); await x.s.p.click('[data-r="appli|1"]'); assert.ok(await deborde(x.s.p) <= 0); assert.match(await x.s.p.textContent('.det'), /<img src=x/); await x.s.image('valider-annee-papiers'); await x.s.fermer();
  x = await vue(rep([RAISON('lignes-a-prouver', 9)], [PAP])); assert.match(x.t, /au moins 2 lignes/); await x.s.fermer();
  for (const [r, dit] of /** @type {[any, RegExp][]} */ ([[rep([]), /Aucune ligne comptée en papier attendu/], [rep([RAISON(A_FINIR, 4)]), /Recherche des papiers pas finie/], [rep([RAISON('lignes-a-prouver', 9)]), /Pas encore compté en entier/], [rep([], [NON]), /montant non mesuré/], [rep([], [], { rechercheLue: false }), /Pas mesuré/]])) { x = await vue(r); assert.match(x.t, dit); assert.doesNotMatch(x.t, /0,00|\b0 ligne|Aucun papier/); await x.s.fermer(); }
});

test('VAE-E3 : journal à recalculer : la seule raison, aucun nombre ; lignes non rendues ; année validée : date, légende, ni groupes ni bouton', saut, async () => {
  reglage.ms = 0; let s = await ouvrir(undefined, { forcer: [200, rep([], [], { perime: true })] }), { p } = s; await p.waitForSelector('.resume');
  assert.deepEqual(await p.locator('.groupe h2').allTextContents(), ['L’appli s’en occupe']); let t = await p.textContent('main'); assert.match(t, /Le journal est à recalculer/); assert.match(t, /Nombre de lignes non mesuré/); assert.equal(await p.locator('.barre, .n, .fin a').count(), 0); assert.doesNotMatch(t, /\b0\b|rien/); assert.equal(await p.locator('.bas button').isDisabled(), true); await s.fermer();
  s = await ouvrir(undefined, { forcer: [200, { ...rep([]), lignes: null }] }); p = s.p; await p.waitForSelector('.resume'); assert.match(await p.textContent('.resume'), /Nombre de lignes non mesuré/); assert.equal(await p.locator('.barre').count(), 0); await s.fermer();
  s = await ouvrir(undefined, { forcer: [200, rep([], [], { valide_le: '2032-02-02' })] }); p = s.p; await p.waitForSelector('.resume'); t = await p.textContent('main'); assert.match(t, /Validéele 2 février 2032/); assert.match(t, /Journal calculé le/); assert.equal(await p.locator('.leg li').count() > 0, true); assert.equal(await p.locator('.groupe, .bas, .n, .fin a').count(), 0); await s.image('valider-annee-validee'); await s.fermer();
  s = await ouvrir(`?e=zeta&an=${AN}`, { forcer: [200, { ...rep([], [], { valide_le: '2032-02-02' }), entite: 'ZETA' }] }); await s.p.waitForSelector('.fin a'); assert.equal(await s.p.getAttribute('.fin a', 'href'), `/grand-livre?e=zeta&an=${AN}`); await s.fermer();
});

test('VAE-E4 : refus, pannes, réponse illisible, session finie, adresse refusée : la phrase, aucun nombre ni bouton « Valider » ; « Réessayer » relit', saut, async () => {
  reglage.ms = 0;
  const cas = /** @type {[any, string, RegExp, boolean][]} */ ([[[409, { code: 'a-recalculer', message: 'La liasse, puis le journal, doivent d’abord être recalculés.' }], '', /doivent d’abord être recalculés/, true], [[200, { ...rep([]), etat: 'pret' }], '', /illisible/, true], [[200, 'x', 'text/html'], '', /illisible/, true], [[401, { error: 'x' }], '', /Reconnectez-vous/, false], [[403, {}], '', /ne répond pas comme prévu/, true],
    [[500, { error: 'calcul', message: 'L’appli n’a pas pu lire ce journal.' }], '', /pas pu lire ce journal/, true], [[504, '<html>', 'text/html'], '', /ne répond pas comme prévu/, true], ['coupe', '', /ne répond pas/, true], [null, `?e=inconnue&an=${AN}`, /Entité inconnue/, false], [null, '?e=perso', /Pas d’année à valider/, false], [null, '?an=1999', /Année illisible/, false], [null, '?an=2029', /jamais été calculé/, true]]);
  for (const [forcer, suite, phrase, encore] of cas) {
    const s = await ouvrir(suite || undefined, { forcer }); await s.p.waitForSelector('.attente[role=alert]'); const t = await s.p.textContent('#app'); assert.match(t, phrase); assert.doesNotMatch(t, /€|sans preuve|1999/); assert.doesNotMatch(await s.p.textContent('.attente'), /\d/); assert.equal(await s.p.locator('.bas').count(), 0); assert.equal(await s.p.locator('[data-a="encore"]').count(), encore ? 1 : 0, String(phrase)); await hauteurs(s.p); await s.fermer();
  }
  const s = await ouvrir(undefined, { forcer: [503, { message: 'La base ne répond pas, réessayez.' }] }); await s.p.waitForSelector('[data-a="encore"]'); etat.forcer = null; await s.p.click('[data-a="encore"]'); await s.p.waitForSelector('.resume'); await s.fermer();
  for (const forcer of ['muet', 'en-route']) { const m = await ouvrir(undefined, { forcer, horloge: true }); await m.p.waitForTimeout(200); await m.p.clock.fastForward(22000); await m.p.waitForSelector('.attente[role=alert]'); assert.match(await m.p.textContent('main'), /trop de temps/, forcer); await m.fermer(); }
});

test('VAE-E5 : choix de l’entité : même année, « Perso » absent, Échap referme ; liste non lue : écran montré sans choix', saut, async () => {
  reglage.ms = 0; let s = await ouvrir(); await s.p.waitForSelector('button.sel'); await s.p.click('button.sel'); assert.deepEqual(await s.p.locator('.menu a').allTextContents(), ['Location meublée', 'Société Essai']); await hauteurs(s.p);
  assert.equal(await s.p.getAttribute('.menu a:last-child', 'href'), `/valider-annee?e=zeta&an=${AN}`); await s.p.keyboard.press('Escape'); assert.equal(await s.p.locator('.menu').count(), 0); await s.fermer();
  s = await ouvrir(undefined, { liste: [500, {}] }); await s.p.waitForSelector('.resume'); assert.equal(await s.p.locator('button.sel').count(), 0); assert.match(await s.p.textContent('.sel'), /Location meublée.*Année 2031/); await s.fermer();
});

// ── lot valider-fraicheur-1 (docs/lancements/LOT-valider-fraicheur-1.json) ──────────────────────────────────────────────────────
const CONTROLES = [['banque', true], ['equilibre', true], ['emprunts', true], ['expert', true]].map(([id, juste]) => ({ id, juste, texte: `texte ${id}` })); // inventé
const LE = '2032-02-05T05:40:00.000Z', PRET = (/** @type {any[]} */ raisons = []) => copie(lectureValider({ entite: 'LMNP', an: AN, gl: GL, rechercheLue: true, controle_le: LE, controles: CONTROLES, choix: 0, jugement: { validable: !raisons.length, raisons, en_attente: { par_raison: [] } } }));
test('VFR-10 règles : heure du contrôle lisible ou réponse refusée ; « pret » sans heure, avec un point, sans lignes ou sans papiers : refusé', () => {
  const p = PRET(); assert.equal(p.etat, 'pret'); assert.equal(R.lire(p, ICI), p);
  for (const o of [{ controle_le: null }, { controle_le: undefined }, { controle_le: '2032-02-05' }, { controle_le: 7 }, { lignes: null }, { papiers: null }, { groupes: [] }, { groupes: rep([RAISON('x')]).groupes }, { valide_le: '2032-02-02' }]) assert.equal(R.lire({ ...p, ...o }, ICI), null, JSON.stringify(o).slice(0, 60));
  const b = rep([RAISON('x')]); assert.ok(R.lire({ ...b, controle_le: LE }, ICI)); assert.ok(R.lire({ ...b, controle_le: null }, ICI)); assert.equal(R.lire({ ...b, controle_le: 'hier' }, ICI), null);
});
for (const largeur of [390, 1440]) test(`VFR-E1 ${largeur} : des points bloquent : heure du contrôle sous la date du calcul ; plus rien ne bloque : l'écran « prêt », son heure, bouton encore grisé`, saut, async () => {
  reglage.ms = 0; let s = await ouvrir(undefined, { largeur, forcer: [200, { ...PRET([RAISON('x')]) }] }); await s.p.waitForSelector('.resume');
  const t = await s.p.textContent('.fin'); assert.doesNotMatch(await s.p.textContent('main'), /Fraîcheur/); assert.match(t, /Journal calculé le .*Contrôlé en entier le 5 février 2032 à 6 h 40/); assert.ok(await deborde(s.p) <= 0); await s.p.evaluate(() => window.scrollTo(0, 1e6)); await s.image('valider-annee-controle'); await s.fermer();
  s = await ouvrir(undefined, { largeur, forcer: [200, rep([RAISON('x')])] }); await s.p.waitForSelector('.resume'); assert.doesNotMatch(await s.p.textContent('main'), /Contrôlé en entier/); await s.fermer();
  s = await ouvrir(undefined, { largeur, forcer: [200, PRET()] }); await s.p.waitForSelector('.resume'); assert.equal(await s.p.textContent('.resume .tag'), 'Prêt à valider'); assert.match(await s.p.textContent('.fin'), /Contrôlé en entier le 5 février 2032 à 6 h 40/); assert.equal(await s.p.locator('.bas button').isDisabled(), true); assert.match(await s.p.textContent('.bas'), /Journal non identifié : validation impossible/); assert.ok(await deborde(s.p) <= 0); await s.image('valider-annee-pret'); await s.fermer();
});
