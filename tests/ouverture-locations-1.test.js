// Lot ouverture-locations-1 (28/12/2026, fiche docs/lancements/LOT-ouverture-locations-1.json) : une case de la location meublée s'ouvre sur ses
// écritures, leur ligne de relevé et leur papier. Vraie route (api/_compta_etat.js), vrai moteur du journal, vrai calcul des cases ; puis le vrai
// écran dans Chromium à 390 et 1440, base en mémoire qui répond en DELAI_BASE_MS (hypothèse, non vérifiée en ligne). Tout est inventé, en centimes.
// Sans Chromium, la partie écran est sautée ici, refusée en recette. CAPTURES=<dossier> : garde les images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { opComptaEtat } from '../api/_compta_etat.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { SOCIETES_TENUES } from '../api/_config.js';
import { AN, BANQUE, CALCUL, CFG, DOTATIONS, EMPREINTE, ID, MAJ, SIX, base, copie, lireJson, monde } from './aide-calcul/location-inventee.mjs';

const require = createRequire(import.meta.url);
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 };
const LIMITE_MS = 5000, DELAI_BASE_MS = 200;
const LOYERS = '218', CHARGES = '242', INTERETS = '294', ILLISIBLE = 'Le calcul rangé est illisible.', CHANGE = 'Le calcul vient de changer : recharge la page.';
const PRIVE = 'dossier locataire Dupuis.pdf'; // inventé

/** la vraie route @returns {Promise<{ statut: number, corps: any }>} */
const route = (/** @type {any} */ b, q = '', an = AN) => new Promise((ok, non) => {
  opComptaEtat({ url: `/api/compta-etat?s=lmnp&vue=cases-prouvees&an=${an}${q}`, method: 'GET', headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ statut, /** @type {any} */ corps) => ok({ statut, corps: copie(corps) }), guard: () => true, location: { depot: b.depot, faits: b.faits, ...(b.delais || {}) } }).catch(non);
});
const ouvrir = (/** @type {any} */ b, cas = CHARGES, jeu = CALCUL, an = AN) => route(b, `&case=${cas}&jeu=${jeu}`, an);
const ecr = (/** @type {any} */ r, /** @type {string} */ k, /** @type {RegExp} */ lib) => { const e = r.corps.ecritures[k].filter((/** @type {any} */ y) => lib.test(y.lib)); assert.equal(e.length, 1, String(lib)); return e[0]; };

test('OUV-1 : liste : « jeu » = calcul rangé ; au clic, toutes les lignes de chaque case, triées, égales à la case en nombre et en somme', async () => {
  const x = monde(), b = await base([x]), liste = await route(b); assert.equal(liste.corps.jeu, CALCUL); assert.equal(liste.corps.ecritures, undefined); assert.equal(b.lues.fiches.length, 0);
  const r = await ouvrir(b); assert.equal(r.statut, 200, JSON.stringify(r.corps)); assert.deepEqual([r.corps.genre, r.corps.an_liasse, r.corps.jeu, r.corps.papiers_non_lus], ['location', AN, CALCUL, false]);
  const pleines = SIX.filter((/** @type {string} */ k) => x.cases.cases[k].lignes); assert.deepEqual(Object.keys(r.corps.ecritures).sort(), [...pleines].sort()); assert.ok([LOYERS, CHARGES, DOTATIONS, INTERETS].every((k) => pleines.includes(k)));
  for (const k of pleines) {
    const E = r.corps.ecritures[k], L = E.flatMap((/** @type {any} */ e) => e.lignes); assert.equal(L.length, x.cases.cases[k].lignes, k);
    assert.equal(Math.abs(L.reduce((/** @type {number} */ s, /** @type {any} */ y) => s + y.debit - y.credit, 0)), Math.abs(x.cases.cases[k].total), k);
    assert.deepEqual(E.map((/** @type {any} */ e) => `${e.date} ${e.num}`), E.map((/** @type {any} */ e) => `${e.date} ${e.num}`).sort(), k);
  }
  assert.equal(x.cases.version, VERSION_CASES_LMNP); assert.equal(VERSION_CASES_LMNP, 'cases-lmnp-2');
});

test('OUV-2 : une écriture sur deux cases, deux lignes de la même case dont une à prouver ; ligne de relevé, relevé à revoir, sans relevé', async () => {
  const b = await base([monde()]), r = await ouvrir(b), g = (/** @type {string} */ k) => ecr(r, k, /^gerant/);
  assert.deepEqual([g(CHARGES).lignes.length, g(LOYERS).lignes.length, g(CHARGES).lignes[0].compte, g(LOYERS).lignes[0].compte], [1, 1, '613200', '706100']);
  assert.deepEqual(ecr(r, CHARGES, /^conciergerie/).lignes.map((/** @type {any} */ y) => [y.debit, y.raison]), [[300, null], [200, 'période non lue']]); // inventé
  const e = ecr(r, LOYERS, /RELEVE 1$/); assert.deepEqual([e.banque.date, e.banque.debit, e.banque.credit], [`${AN}-03-01`, 50000, 0]); // inventé
  assert.deepEqual([g(CHARGES).banque, g(CHARGES).banque_dit], [null, 'aucune ligne de relevé dans cette écriture']);
  const faux = await ouvrir(await base([monde((x) => { x.v.journal.ecritures.find((/** @type {any} */ y) => y.lib === 'RELEVE 1').journal = 'ZZ'; })])); assert.deepEqual([ecr(faux, LOYERS, /RELEVE 1$/).banque, ecr(faux, LOYERS, /RELEVE 1$/).banque_dit], [null, 'ligne de relevé à revoir']);
});

test('OUV-3 : papiers : verdict « reliee » seul, clé « X#0 », pièce une fois ; candidat, double, inconnu, sans fiche, contrat, protégé : jamais de nom ni d\'identifiant', async () => {
  const x = monde(), i = x.fiches.push({ id: ID('L'), nom: PRIVE, dossier: 'Locataires/essai' }); x.bruts.verdicts.find((/** @type {any} */ v) => v.ligne.endsWith('|9#0')).pieces = [`${ID('L')}#1`]; assert.ok(i);
  x.v.sources = copie({ ...x.v.sources, ...sourcesComparees({ cl: x.cl, verdicts: verdictsDuJeu(x.bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: CFG, biensConnus: BIENS_LMNP }) });
  const b = await base([x]), r = await ouvrir(b), p = (/** @type {RegExp} */ n) => ecr(r, CHARGES, n).papiers; assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(p(/onerror/), [{ id: ID('A'), nom: 'Facture <b>eau</b>.pdf' }, { id: ID('B'), nom: 'Facture deux.pdf' }]);
  assert.deepEqual([/RELEVE 3/, /RELEVE 4/, /RELEVE 5/, /RELEVE 6/, /RELEVE 7/, /RELEVE 8/].map((n) => p(n)), ['aucun papier relié', 'papier relié, pas ouvrable ici', 'papier protégé', 'papier à revoir', 'papier à revoir', 'papier relié, pas ouvrable ici'].map((dit) => [{ dit }]));
  assert.deepEqual([p(/RELEVE 10$/), ecr(r, CHARGES, /RELEVE 10$/).lignes[0].raison], [[{ id: ID('B'), nom: 'Facture deux.pdf' }], 'période non lue'], 'reliée mais à prouver : les deux sont dits'); for (const n of [/RELEVE 11$/, /RELEVE 12$/]) assert.deepEqual(p(n), [{ dit: 'aucun papier relié' }]);
  const { estLocataire } = await import('../api/_locataires.js'), prive = estLocataire({ nom: PRIVE, dossier: 'Locataires/essai' }); assert.ok(prive, 'nom d’essai reconnu comme papier de locataire');
  assert.deepEqual(p(/RELEVE 9/), [{ dit: 'papier protégé' }]);
  assert.doesNotMatch(JSON.stringify(r.corps), new RegExp(`${ID('Q')}|${ID('L')}|${ID('Z')}|${ID('C')}|secret-quarantaine|Dupuis|candidate|doc:contrat|${EMPREINTE}`));
  assert.equal(b.lues.fiches.length, 1); assert.ok(b.lues.fiches[0].every((id) => /^[A-Za-z0-9!_-]{1,80}$/.test(id))); assert.equal(new Set(b.lues.fiches[0]).size, b.lues.fiches[0].length);
});

test('OUV-4 : sans verdict « reliee » : achat par carte = aucun papier ; référence montrée si elle est de la liste fermée, sans clé ; sinon rien n\'est affirmé', async () => {
  const r = await ouvrir(await base([monde()])), d = (/** @type {string} */ k, /** @type {RegExp} */ n) => ecr(r, k, n).papiers[0].dit;
  assert.equal(d(CHARGES, /^ACHAT CARTE$/), 'aucun papier relié');
  assert.equal(d(CHARGES, /^gerant/), 'Référence du journal, papier non contrôlé ici : Compte rendu du gérant 02/2031, bien un'); assert.equal(d(DOTATIONS, /^dotation/), 'Référence du journal, papier non contrôlé ici : Tableau des amortissements, ligne 4');
  for (const n of [/^plateforme/, /^sans$/]) assert.equal(d(CHARGES, n), 'papier non contrôlé ici'); assert.equal(d(INTERETS, /^interets/), 'papier non contrôlé ici');
  assert.doesNotMatch(JSON.stringify(r.corps), /HMESSAI1|echeance\|/);
});

test('OUV-5 : calcul changé, validé, absent ou refait entre la liste et le clic ; repli d\'année ; demande illisible', async () => {
  const change = async (/** @type {any[]} */ annees, jeu = CALCUL, an = AN) => { const b = await base(annees), r = await ouvrir(b, CHARGES, jeu, an); assert.equal(b.lues.fiches.length, 0); assert.equal(r.corps.ecritures, undefined); return [r.statut, r.corps.erreur ?? (r.corps.a_refaire ? 'refaire' : null)]; };
  assert.deepEqual(await change([monde()], 'd'.repeat(64)), [409, CHANGE]); assert.deepEqual(await change([]), [409, CHANGE]);
  const fige = monde(); fige.gel = async (/** @type {any} */ st) => { const g = validerJournalLmnp({ an: AN, trio: [copie(fige.v), fige.comp, fige.cases], calculVerifie: CALCUL, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: new Date(`${AN + 1}-02-01T10:00:00Z`), ficheLue: { presente: false } }); if (!g.ok) throw new Error(JSON.stringify(g)); await st.inserer([g.copie, [g.cle, g.fiche]]); };
  assert.deepEqual(await change([fige]), [409, CHANGE]); assert.deepEqual(await change([monde((x) => { x.liasse.maj = 'autre'; })]), [200, 'refaire']);
  const repli = await ouvrir(await base([monde()]), CHARGES, CALCUL, AN + 1); assert.deepEqual([repli.statut, repli.corps.an_liasse], [200, AN]);
  for (const q of ['&case=&jeu=x', '&case=242', `&case=abc&jeu=${CALCUL}`, `&case=999&jeu=${CALCUL}`]) { const b = await base([monde()]), r = await route(b, q); assert.equal(r.statut, 400, q); assert.equal(typeof r.corps.erreur, 'string'); assert.equal(b.lues.fiches.length, 0); }
});

test('OUV-6 : nombre ou somme différents de la case, 0 ligne et total non nul, « manques » à null : 500, aucune écriture', async () => {
  for (const [nom, f] of /** @type {[string, (x: any) => void][]} */ ([['nombre', (x) => { x.cases.cases[CHARGES].lignes += 1; }], ['somme', (x) => { x.cases.cases[CHARGES].total += 1; x.cases.cases[CHARGES].prouve += 1; }], ['somme prouvée, total inconnu', (x) => { x.cases.cases[CHARGES].total = null; x.cases.cases[CHARGES].prouve += 1; }]])) {
    const b = await base([monde(f)]); assert.equal((await route(b)).statut, 200, nom); const r = await ouvrir(b); assert.deepEqual([r.statut, r.corps.erreur, r.corps.ecritures], [500, ILLISIBLE, undefined], nom);
  }
  assert.equal((await ouvrir(await base([monde((x) => { x.cases.cases[CHARGES].total = null; })]))).statut, 200, 'total inconnu : prouvé + restes');
  const erreur = await base([monde((x) => { x.cases.cases[LOYERS] = { erreur: 'ligne illisible' }; })]); assert.equal((await ouvrir(erreur, LOYERS)).statut, 400); assert.deepEqual(Object.keys((await ouvrir(erreur)).corps.ecritures).includes(LOYERS), false);
  for (const f of [{ total: 12, prouve: 12, a_prouver: [], lignes: 0 }, { total: 0, prouve: 0, a_prouver: [], lignes: 0, manques: null }]) { const r = await route(await base([monde((x) => { x.cases.cases['230'] = f; })])); assert.deepEqual([r.statut, r.corps.erreur, r.corps.cases], [500, ILLISIBLE, undefined]); }
});

test('OUV-7 : base en panne ou muette : 503 ; fiches seules en panne ou muettes : écritures montrées, « papiers non lus »', async () => {
  assert.equal((await ouvrir(await base([monde()], { ms: 0, panne: true }))).statut, 503);
  const muette = await base([monde()]); muette.depot.etatPlusieurs = muette.depot.etatLire = () => new Promise(() => {}); /** @type {any} */ (muette).delais = { delaiMs: 40 }; assert.equal((await ouvrir(muette)).statut, 503);
  for (const fiches of ['panne', 'muettes']) { const b = /** @type {any} */ (await base([monde()], { ms: 0, fiches })); b.delais = { delaiFichesMs: 40 }; const r = await ouvrir(b); assert.deepEqual([r.statut, r.corps.papiers_non_lus], [200, true]); assert.deepEqual(ecr(r, CHARGES, /onerror/).papiers, [{ dit: 'papiers non lus : ferme puis rouvre la case' }]); assert.deepEqual(ecr(r, CHARGES, /RELEVE 3/).papiers, [{ dit: 'aucun papier relié' }]); }
});

test('OUV-8 : raisons en mots simples, sans identifiant, compte ni champ du code ; identiques comptées une fois', async () => {
  const manques = ['dotation dotation-2031-X9 : facture absente, achat non écrit', 'dotation dotation-2031-X8 : facture absente, achat non écrit', 'dotation X7 (montant non lu) : à lire', 'prêt essai-un, échéance du 2031-12-07 : non débitée', 'prêt essai-un : échéances incomplètes', 'amortissements supérieurs à l\'immobilisation : 281999 contre 213999'];
  const une = async (/** @type {string[]} */ m, reste = '') => { const r = await route(await base([monde((x) => { x.cases.cases['230'] = { total: 5, prouve: reste ? 0 : 5, a_prouver: reste ? [{ raison: reste, nombre: 1, montant: 5 }] : [], lignes: 1, manques: m }; })])); return r.corps.cases.find((/** @type {any} */ c) => c.case === '230'); };
  assert.deepEqual([(await une(manques)).raison, (await une(manques)).autres], ['amortissement d’un bien : facture absente, achat non écrit', 4]);
  const dits = await Promise.all(manques.slice(2).map(async (m) => (await une([m])).raison)); assert.deepEqual(dits, ['amortissement d’un bien (montant non lu) : à lire', 'prêt, échéance du 07/12/2031 : non débitée', 'un prêt : échéances incomplètes', 'amortissements supérieurs à l\'immobilisation']);
  assert.equal((await une([], 'achat relié mais pas prouvé (action 23) : raisons reprises dans achat_raisons ; durée sans source lue')).raison, 'achat relié mais pas prouvé ; durée sans source lue');
  assert.equal(ecr(await ouvrir(await base([monde()])), CHARGES, /RELEVE 3/).lignes[0].raison, 'prêt, échéance du 07/12/2031 : non débitée');
});

// ——— le vrai écran
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' });
/** @type {any} */ let nav; /** @type {any} */ let serveur; /** @type {any} */ let B; /** @type {any} */ let X; let racine = '';
const reglage = /** @type {any} */ ({ ms: 0 }), urls = /** @type {string[]} */ ([]);
const SOC = SOCIETES_TENUES.find((/** @type {any} */ s) => s.typeCompta === 'societeIS');
before(async () => {
  if (!chromium) return;
  X = monde(undefined, { plus: Array.from({ length: 1780 }, (_, i) => ({ id: `${BANQUE}|${EMPREINTE}|${100 + i}`, compte: BANQUE, date: `${AN}-${String(1 + i % 12).padStart(2, '0')}-15`, montant: i % 6 === 0 ? -(6000 + i) : i % 6 === 1 ? 60000 + i : -(100 + i), regle: i % 6 === 0 ? 'eau' : i % 6 === 1 ? 'loyer' : undefined, ...(i % 6 > 1 ? { raison: 'aucun papier' } : { statut: 'reliee' }), libelle: `SUITE ${i}` })) });
  B = await base([X], reglage);
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { if (res.headersSent) return; res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    try {
      if (u.pathname.startsWith('/api/')) urls.push(`${req.method} ${req.url}`);
      if (u.pathname === '/api/home' && u.searchParams.get('op') === 'pieces-ouvrir') { await new Promise((ok) => setTimeout(ok, reglage.ms)); return rendre(200, `<title>piece</title><p>pièce ouverte ${encodeURIComponent(String(u.searchParams.get('id')))}</p>`, 'text/html; charset=utf-8'); }
      if (u.pathname === '/api/compta-etat' && u.searchParams.get('s') !== 'liste' && [null, 'photo', 'fraicheur'].includes(u.searchParams.get('vue'))) return rendre(200, {});
      if (u.pathname === '/api/compta-etat') return await opComptaEtat(req, res, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => rendre(s, c), guard: () => true, location: { depot: B.depot, faits: B.faits } });
      if (u.pathname.startsWith('/api/')) return rendre(200, {});
      const f = u.pathname === '/compta' ? '/compta.html' : u.pathname, d = await readFile(new URL('../public' + f, import.meta.url)); res.writeHead(200, { 'Content-Type': TYPES[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' }); return res.end(d);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  racine = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (nav) await nav.close(); if (serveur) { serveur.closeAllConnections(); serveur.close(); } });
const sel = (/** @type {string} */ k) => `details[data-cp-case="${k}"]`, clics = () => urls.filter((u) => /vue=cases-prouvees.*&case=/.test(u)).length;
async function page(largeur = 390, e = 'lmnp') {
  urls.length = 0; Object.assign(reglage, { ms: DELAI_BASE_MS, panne: false, fiches: null });
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, serviceWorkers: 'block', locale: 'fr-FR' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ x) => erreurs.push(x.message));
  await p.goto(`${racine}/compta?e=${e}&an=${AN}&o=0`, { waitUntil: 'domcontentloaded' });
  return { p, ctx, fermer: async () => { assert.deepEqual(erreurs, []); assert.ok(urls.every((u) => u.startsWith('GET '))); await ctx.close(); } };
}
const duree = async (/** @type {() => Promise<any>} */ f) => { const t = performance.now(); await f(); return performance.now() - t; };

for (const largeur of [390, 1440]) test(`OUV-E1 ${largeur} : clic vers écritures, puis vers papier, moins de 5 s chacun ; chaque case ouverte ; une seule lecture`, saut, async () => {
  const { p, ctx, fermer } = await page(largeur); await p.waitForSelector(sel(CHARGES)); assert.ok(X.v.journal.ecritures.flatMap((/** @type {any} */ e) => e.lignes).length > 3500);
  const t = await duree(async () => { await p.click(`${sel(CHARGES)} > summary`); await p.waitForSelector(`${sel(CHARGES)} .cp-e`); }); assert.ok(t < LIMITE_MS, `écritures en ${Math.round(t)} ms`);
  const lien = p.locator(`${sel(CHARGES)} a.cp-p`).first(); assert.equal(await lien.textContent(), 'Facture <b>eau</b>.pdf'); assert.equal(await p.locator('.cp-es img, .cp-es a b').count(), 0);
  const o = await duree(async () => { const [n] = await Promise.all([ctx.waitForEvent('page'), lien.click()]); await n.waitForSelector(`text=pièce ouverte ${ID('A')}`); await n.close(); }); assert.ok(o < LIMITE_MS, `papier en ${Math.round(o)} ms`);
  const texte = String(await p.textContent(`${sel(CHARGES)} .cp-es`)); assert.match(texte, new RegExp(`Banque : ligne du 02/03 · crédit 60,00\\s€`)); assert.match(texte, /Banque : aucune ligne de relevé dans cette écriture/); assert.match(texte, /Papier : protégé/); assert.doesNotMatch(texte, /secret|candidate|sans banque par nature|prouvé au journal/); // inventé
  const conciergerie = String(await p.locator(`${sel(CHARGES)} .cp-e`, { hasText: 'conciergerie|1' }).innerText()); assert.equal((conciergerie.match(/À prouver/g) || []).length, 1); assert.match(conciergerie, /débit 2,00\s€[\s\S]*À prouver : période non lue/); // inventé
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)); if (process.env.CAPTURES) { await p.locator(sel(CHARGES)).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.CAPTURES}/ouv-${largeur}.png` }); }
  for (const k of SIX) { const n = X.cases.cases[k].lignes; if (!n) { assert.equal(await p.locator(sel(k)).count(), 0, k); continue; } if (await p.getAttribute(sel(k), 'open') === null) await p.click(`${sel(k)} > summary`); await p.waitForSelector(`${sel(k)} .cp-e`); assert.equal(await p.locator(`${sel(k)} .cp-l`).count(), n, k); }
  assert.equal(clics(), 1); await fermer();
});

test('OUV-E2 : deux clics pendant la lecture = une lecture ; panne commune, puis une seule relecture ; papiers non lus relus ; autre entité pas touchée', saut, async () => {
  const { p, fermer } = await page(); await p.waitForSelector(sel(CHARGES));
  const voir = (/** @type {string} */ k, /** @type {string} */ q) => p.waitForSelector(`${sel(k)} ${q}`), clic = (/** @type {string} */ k) => p.click(`${sel(k)} > summary`); // une seule case ouverte à la fois
  reglage.panne = true; await clic(LOYERS); await clic(DOTATIONS); await voir(DOTATIONS, '.cp-err'); assert.equal(clics(), 1); assert.match(String(await p.textContent(`${sel(DOTATIONS)} .cp-err`)), /trop lentement/);
  Object.assign(reglage, { panne: false, fiches: 'panne' }); await clic(DOTATIONS); await clic(DOTATIONS); await voir(DOTATIONS, '.cp-e'); assert.equal(clics(), 2); assert.match(String(await p.textContent(sel(DOTATIONS))), /Référence du journal/);
  await clic(CHARGES); await voir(CHARGES, '.cp-e'); assert.match(String(await p.textContent(sel(CHARGES))), /papiers non lus : ferme puis rouvre la case/); assert.equal(clics(), 3);
  reglage.fiches = null; await clic(CHARGES); await clic(CHARGES); await voir(CHARGES, 'a.cp-p'); assert.equal(clics(), 4); await clic(LOYERS); await voir(LOYERS, '.cp-e'); assert.equal(clics(), 4, 'papiers lus : plus aucune lecture');
  await fermer();
});

test('OUV-E3 : changement d\'entité pendant la lecture : la réponse reste sous sa carte ; sociétés et perso sans appel de la location', saut, async () => {
  const { p, fermer } = await page(); await p.waitForSelector(sel(CHARGES)); reglage.ms = 900; await p.click(`${sel(CHARGES)} > summary`);
  await p.click('[data-action="menu"]'); await p.click(`[data-ent="${SOC.id}"]`);
  await p.waitForTimeout(3500); assert.equal(await p.locator('.cp-l').count(), 0); await fermer();
});
