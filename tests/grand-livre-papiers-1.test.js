// Lot grand-livre-papiers-1 (28/12/2026, fiche docs/lancements/LOT-grand-livre-papiers-1.json) : papier de chaque écriture dans le grand livre de la
// location meublée : vraie route (api/_compta_grand_livre.js), puis la vraie page dans Chromium à 390 et 1440, base en mémoire à DELAI_BASE_MS
// (hypothèse, non vérifiée en ligne). Tout est inventé, en centimes. Sans Chromium, la partie écran est sautée ici, refusée en recette.
// CAPTURES=<dossier> : garde les images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import { opComptaEtat } from '../api/_compta_etat.js';
import { opGrandLivre } from '../api/_compta_grand_livre.js';
import { sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { csvGrandLivre, grandLivre } from '../compta/faits/grand-livre.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { AN, BANQUE, CALCUL, CB, CFG, EMPREINTE, ID, MAJ, base, copie, lireJson, monde, releve } from './aide-calcul/location-inventee.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).GrandLivre;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 }, LIMITE_MS = 5000, DELAI_BASE_MS = 200, ICI = { entite: 'lmnp', an: AN };
const AUCUN = 'aucun papier relié', HORS = 'aucun papier relié ; cette écriture ne touche ni charge ni produit', NON_CONTROLE = 'papier non contrôlé ici', NON_LUS = 'papiers non lus : recharge la page';

/** la vraie route @returns {Promise<{ statut: number, corps: any, texte?: string }>} */
async function route(/** @type {any} */ b, suite = '') {
  /** @type {any} */ const r = { statut: 0, corps: null }, res = { statusCode: 0, setHeader() {}, end: (/** @type {string} */ t) => { r.statut = res.statusCode; r.texte = t; } }, garde = [console.log, console.warn];
  console.log = console.warn = () => {};
  try { await opGrandLivre({ url: `/api/home?op=grand-livre-lmnp&an=${AN}${suite}`, method: 'GET', headers: {} }, res, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r.statut = s; r.corps = copie(c); }, guard: () => true, depot: b.depot, faits: b.faits, ...(b.delais || {}) }); } finally { [console.log, console.warn] = garde; }
  return r;
}
/** numéro de la seule écriture de ce libellé */
const num = (/** @type {any} */ x, /** @type {RegExp} */ lib) => { const e = x.v.journal.ecritures.filter((/** @type {any} */ y) => lib.test(y.lib)); assert.equal(e.length, 1, String(lib)); return e[0].num; };
const refraichir = (/** @type {any} */ x) => { x.v.sources = copie({ ...x.v.sources, ...sourcesComparees({ cl: x.cl, verdicts: verdictsDuJeu(x.bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: CFG, biensConnus: BIENS_LMNP }) }); return x; };

test('GPA-1 : papier relié : nom et identifiant ; tous montrés, une fois ; candidat, inconnu, double, sans fiche, contrat, protégé : dits, rien dans « papiers »', async () => {
  const x = refraichir(monde((y) => { y.fiches.push({ id: ID('R'), nom: 'secret-deux.pdf', dossier: 'essai', erreur: 'quarantaine : trop gros' }); y.bruts.verdicts.find((/** @type {any} */ v) => v.ligne.endsWith('|5#0')).pieces.push(`${ID('R')}#1`); }));
  const b = await base([x]), r = await route(b), p = (/** @type {RegExp} */ n) => r.corps.papiers[num(x, n)]; assert.equal(r.statut, 200, JSON.stringify(r.corps)); assert.equal(r.corps.papiers_non_lus, false);
  assert.deepEqual(p(/onerror/), [{ id: ID('A'), nom: 'Facture <b>eau</b>.pdf' }, { id: ID('B'), nom: 'Facture deux.pdf' }]);
  assert.deepEqual([3, 4, 5, 6, 7, 8, 11, 12].map((n) => p(new RegExp(`^RELEVE ${n}$`))), [AUCUN, 'papier relié, pas ouvrable ici', 'papier protégé', 'papier à revoir', 'papier à revoir', 'papier relié, pas ouvrable ici', AUCUN, AUCUN].map((dit) => [{ dit }]), 'deux papiers protégés : dit une fois');
  assert.deepEqual([p(/^RELEVE 10$/), r.corps.comptes.flatMap((/** @type {any} */ c) => c.lignes).filter((/** @type {any} */ l) => l.num === num(x, /^RELEVE 10$/) && l.statut === 'à prouver').map((/** @type {any} */ l) => l.raison)], [[{ id: ID('B'), nom: 'Facture deux.pdf' }], ['période non lue']], 'papier relié et ligne sans preuve : les deux');
  assert.doesNotMatch(JSON.stringify(r.corps.papiers), new RegExp(`${ID('Q')}|${ID('R')}|${ID('Z')}|${ID('C')}|secret|candidate|doc:|${EMPREINTE}|\\|`));
  assert.equal(b.lues.fiches.length, 1); const nums = new Set(x.v.journal.ecritures.map((/** @type {any} */ e) => e.num)); assert.deepEqual(new Set(Object.keys(r.corps.papiers)), nums, 'chaque écriture a sa réponse');
});

test('GPA-2 : sans verdict : relevé ou carte d\'une charge = aucun ; ni charge ni produit, dit ; compte d\'attente = aucun ; référence de la liste fermée ; sinon non contrôlé', async () => {
  const x = monde(undefined, { plus: [20, 21, 22, 23, 24, 25].map((n) => releve(n, -400, /** @type {any} */ (undefined), { statut: undefined, raison: 'à classer' })) }); // inventé
  /** la ligne en face de la banque passe au compte donné, balance comprise */
  const versCompte = (/** @type {string} */ lib, /** @type {string} */ vers) => { const B2 = x.v.journal.balance; for (const l of x.v.journal.ecritures.find((/** @type {any} */ e) => e.lib === lib).lignes) if (l.compte !== CB) { const de = B2[l.compte], n = l.statut === 'prouve' ? 0 : 1; B2[vers] = { ...de, debit: l.debit, credit: l.credit, solde: l.debit - l.credit, a_prouver: n }; de.debit -= l.debit; de.credit -= l.credit; de.solde -= l.debit - l.credit; de.a_prouver -= n; l.compte = vers; } };
  versCompte('RELEVE 20', CFG.virement_interne); versCompte('RELEVE 24', CFG.carte); versCompte('RELEVE 25', '467100'); versCompte('RELEVE 22', '218400'); versCompte('RELEVE 23', '164900');
  const r = await route(await base([x])), d = (/** @type {RegExp} */ n) => r.corps.papiers[num(x, n)].map((/** @type {any} */ p) => p.dit); assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([20, 23, 24, 21, 22, 25].map((n) => d(new RegExp(`^RELEVE ${n}$`))), [[HORS], [HORS], [HORS], [AUCUN], [AUCUN], [AUCUN]], 'virement, prêt, prélèvement de la carte ; attente, meuble payé, autre tiers : le papier peut manquer'); assert.deepEqual(d(/^ACHAT CARTE$/), [AUCUN]);
  assert.match(String(x.v.journal.ecritures.find((/** @type {any} */ e) => e.lib === 'RELEVE 21').lignes.map((/** @type {any} */ l) => l.compte)), /47/, 'compte d’attente : jamais « ni charge ni produit »');
  assert.deepEqual(d(/^gerant/), ['Référence du journal, papier non contrôlé ici : Compte rendu du gérant 02/2031, bien un']); for (const n of [/^plateforme/, /^sans$/, /^interets/]) assert.deepEqual(d(n), [NON_CONTROLE]);
  const an = x.v.journal.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture'); assert.deepEqual(r.corps.papiers[an.num], [{ dit: NON_CONTROLE }]);
});

test('GPA-3 : même écriture ouverte depuis une case : même réponse mot pour mot', async () => {
  const x = monde(), b = await base([x]), gl = (await route(b)).corps.papiers;
  /** @type {any} */ const r = await new Promise((ok, non) => { opComptaEtat({ url: `/api/compta-etat?s=lmnp&vue=cases-prouvees&an=${AN}&case=242&jeu=${CALCUL}`, method: 'GET', headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ _s, /** @type {any} */ c) => ok(copie(c)), guard: () => true, location: { depot: b.depot, faits: b.faits } }).catch(non); });
  const E = Object.values(r.ecritures).flat(); assert.ok(E.length > 15); for (const e of /** @type {any[]} */ (E)) assert.deepEqual(e.papiers, gl[e.num], e.lib);
});

test('GPA-4 : aucun nombre ni statut ne change ; csv identique, sans lire une fiche ; journal à recalculer : aucun papier lu', async () => {
  const x = monde(), b = await base([x]), { papiers, papiers_non_lus, ...reste } = (await route(b)).corps; assert.ok(papiers && papiers_non_lus === false); assert.deepEqual(reste, copie(grandLivre(x.v, AN)));
  const c = await base([x]), f = await route(c, '&format=csv'); assert.deepEqual([f.statut, f.texte, c.lues.fiches.length], [200, csvGrandLivre(grandLivre(x.v, AN)), 0]);
  const p = await base([monde((y) => { y.liasse.maj = 'autre'; })]), q = await route(p); assert.deepEqual([q.statut, q.corps.code, q.corps.papiers, p.lues.fiches.length], [409, 'a-recalculer', undefined, 0]);
});

test('GPA-5 : fiches en panne ou muettes : grand livre montré, seuls les papiers reliés sont « non lus » ; base en panne : 503', async () => {
  for (const fiches of ['panne', 'muettes']) { const x = monde(), b = /** @type {any} */ (await base([x], { ms: 0, fiches })); b.delais = { delaiFichesMs: 40 }; const r = await route(b); assert.deepEqual([r.statut, r.corps.papiers_non_lus, r.corps.papiers[num(x, /onerror/)], r.corps.papiers[num(x, /^RELEVE 3$/)]], [200, true, [{ dit: NON_LUS }], [{ dit: AUCUN }]]); }
  assert.equal((await route(await base([monde()], { ms: 0, panne: true }))).statut, 503);
});

test('GPA-6 : page : « papiers » absent, incomplet ou de forme inconnue = réponse illisible ; société : pas encore montré ; lien et textes', async () => {
  const bon = (await route(await base([monde()]))).corps, n = Object.keys(bon.papiers)[0]; assert.ok(R.lire(bon, ICI));
  for (const f of [(/** @type {any} */ x) => { delete x.papiers; }, (/** @type {any} */ x) => { delete x.papiers[n]; }, (/** @type {any} */ x) => { x.papiers[n] = []; }, (/** @type {any} */ x) => { x.papiers[n] = [{}]; }, (/** @type {any} */ x) => { x.papiers[n] = [{ id: 'a/b', nom: 'x' }]; }, (/** @type {any} */ x) => { x.papiers[n] = [{ id: 'ab', nom: 3 }]; }, (/** @type {any} */ x) => { x.papiers[n] = [{ dit: '' }]; }]) { const x = copie(bon); f(x); assert.equal(R.lire(x, ICI), null, String(f)); }
  const l = { num: 'X' }, dits = (/** @type {any} */ ...p) => R.papiers({ papiers: { X: p } }, l);
  assert.deepEqual(R.papiers({}, l), ['pas encore montré ici']); assert.deepEqual(dits({ id: 'A!1', nom: null }), [{ lien: '/api/home?op=pieces-ouvrir&id=A!1', texte: 'ouvrir le document' }]);
  assert.deepEqual(dits({ dit: AUCUN }, { dit: 'papier protégé' }, { dit: NON_LUS }), [AUCUN, 'protégé', 'non lus : recharge la page']);
});

// ——— la vraie page
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
/** @type {any} */ let nav; /** @type {any} */ let serveur; /** @type {any} */ let B; let racine = '', lectures = 0; const LONG = `Facture-${'tres-longue-'.repeat(12)}.pdf`;
before(async () => {
  if (!chromium) return;
  const X = refraichir(monde((x) => { x.fiches[1].nom = LONG; }, { plus: Array.from({ length: 1780 }, (_, i) => ({ id: `${BANQUE}|${EMPREINTE}|${100 + i}`, compte: BANQUE, date: `${AN}-${String(4 + i % 9).padStart(2, '0')}-15`, montant: i % 2 ? -(6000 + i) : 60000 + i, regle: i % 2 ? 'eau' : 'loyer', statut: 'reliee', libelle: `SUITE ${i}` })) }));
  B = await base([X], { ms: DELAI_BASE_MS });
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    try {
      if (u.searchParams.get('op') === 'pieces-ouvrir') { await new Promise((ok) => setTimeout(ok, DELAI_BASE_MS)); return rendre(200, `<title>piece</title><p>pièce ouverte ${encodeURIComponent(String(u.searchParams.get('id')))}</p>`, 'text/html; charset=utf-8'); }
      if (u.pathname === '/api/home') { lectures++; const r = await route(B); return rendre(r.statut, r.corps); }
      if (u.pathname.startsWith('/api/')) return rendre(200, { entites: [] });
      const f = u.pathname === '/grand-livre' ? '/grand-livre.html' : u.pathname; return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  racine = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (nav) await nav.close(); if (serveur) { serveur.closeAllConnections(); serveur.close(); } });
const duree = async (/** @type {() => Promise<any>} */ f) => { const t = performance.now(); await f(); return performance.now() - t; };

for (const largeur of [390, 1440]) test(`GPA-E1 ${largeur} : page, ligne et papier ouverts en moins de 5 s chacun ; même papier sous la charge et sous la banque ; aucun appel au clic`, saut, async () => {
  lectures = 0; const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]); p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  const t = await duree(async () => { await p.goto(`${racine}/grand-livre?e=lmnp&an=${AN}`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-c="606100"]'); }); assert.ok(t < LIMITE_MS, `page en ${Math.round(t)} ms`);
  const ligne = async (/** @type {string} */ compte) => { await p.click(`[data-c="${compte}"]`); const d = await duree(async () => { await p.locator(`[data-l^="${compte}|"]`, { hasText: 'onerror' }).click(); await p.waitForSelector('.det a'); }); assert.ok(d < LIMITE_MS, `ligne en ${Math.round(d)} ms`); return p.locator('.det a').allTextContents(); };
  assert.deepEqual(await ligne('606100'), ['Facture <b>eau</b>.pdf', LONG]); assert.equal(await p.locator('.det b, .det img').count(), 0);
  assert.ok((await p.locator('.det a').evaluateAll((/** @type {any[]} */ a) => a.map((x) => x.getBoundingClientRect().height))).every((/** @type {number} */ h) => h >= 44)); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'déborde');
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/gpa-${largeur}.png` });
  const o = await duree(async () => { const [n] = await Promise.all([ctx.waitForEvent('page'), p.locator('.det a').first().click()]); await n.waitForSelector(`text=pièce ouverte ${ID('A')}`); await n.close(); }); assert.ok(o < LIMITE_MS, `papier en ${Math.round(o)} ms`);
  await p.click('[data-c="606100"]'); assert.deepEqual(await ligne(CB), ['Facture <b>eau</b>.pdf', LONG]);
  await p.locator(`[data-l^="${CB}|"]`, { has: p.locator('b', { hasText: /^RELEVE 5$/ }) }).click(); assert.match(String(await p.textContent('.det')), /Papierprotégé/); assert.equal(await p.locator('.det a').count(), 0);
  assert.equal(lectures, 1); assert.deepEqual(erreurs, []); await ctx.close();
});
