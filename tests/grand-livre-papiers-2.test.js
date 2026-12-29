// Lot grand-livre-papiers-2 (29/12/2026, fiche docs/lancements/LOT-grand-livre-papiers-2.json) : papier de chaque écriture dans le grand livre d'une
// société : vraie route (api/_compta_grand_livre.js), vraie recherche du lien (api/_compta_piece_doc.js), puis la vraie page dans Chromium à 390 et
// 1440, base en mémoire à DELAI_BASE_MS par lecture. Tout est inventé, en centimes. Sans Chromium, la partie écran est sautée ici, refusée en recette.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import { opGrandLivreEntite } from '../api/_compta_grand_livre.js';
import { lienPieceDoc } from '../api/_compta_piece_doc.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { SOCIETES_TENUES } from '../api/_config.js';
import { csvGrandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { douteuse } from '../compta/faits/journal-entite.js';
import { AN, jeuSociete } from './aide-calcul/grand-livre-journaux.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).GrandLivre;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 }, LIMITE_MS = 5000, DELAI_BASE_MS = 200;
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const s = String(SOCIETES_TENUES.find((/** @type {any} */ x) => x.typeCompta === 'societeIS').id), E = s.toUpperCase(), CFG = require('../config/journal-entites.json').entites[E];
const BANQUE = String(Object.values(CFG.comptes)[0]), CODE = CFG.journaux[Object.keys(CFG.comptes)[0]].code, INTERNE = String(CFG.virement_interne), LE = '2032-01-05T10:00:00.000Z', ICI = { entite: s, an: AN };
const doc = (/** @type {number} */ n, lecteur = 'essai-v1') => `doc:${String(n).padStart(2, '0').repeat(32)}:${lecteur}`, fait = (/** @type {number} */ n, t = 'essai') => `fait:${t}:${String(n).padStart(2, '0').repeat(32)}:o1:essai-v1`;
const AUCUN = 'aucun papier relié', HORS = 'aucun papier relié ; cette écriture ne touche ni charge ni produit', NON_CONTROLE = 'papier non contrôlé ici', FICHE = 'papier relié, pas ouvrable ici', PROTEGE = 'papier protégé', NON_LUS = 'papiers non lus : recharge la page';
const LU = 'papier lu, pas ouvrable ici', CITE = 'papier cité, mais ne suffit pas à prouver', TOTAL = 'total de l’année seulement, versement pas imprimé', TITRES = 'relevé de titres, contrôle pas montré ici';

/** ajoute des écritures à un journal rangé, balance comprise @param {any} v @param {any[]} plus { lib, lignes: [compte, débit, crédit, preuve, statut][], origine } */
function ajouter(v, plus) {
  plus.forEach(({ lib, lignes, origine = 'banque' }, i) => {
    const L = lignes.map(([compte, debit, credit, preuve = null, statut = 'reliee']) => ({ compte, aux: undefined, debit, credit, statut, raison: statut === 'a-prouver' ? 'raison inventée' : undefined, lettrage: null, preuve }));
    v.ecritures.push({ ...v.ecritures[0], journal: origine === 'banque' ? CODE : 'OD', num: `Z${i}`, date: `${AN}-0${4 + i % 5}-1${i % 9}`, source: `z|${i}`, piece: null, lib, origine, lignes: L });
    for (const l of L) { const b = v.balance[l.compte] ??= { ...v.balance['627000'], debit: 0, credit: 0, solde: 0, a_prouver: 0, statut: 'prouve' }; b.debit += l.debit; b.credit += l.credit; b.solde += l.debit - l.credit; if (douteuse(l)) { b.a_prouver++; b.statut = 'a-prouver'; } }
  });
  return v;
}
const paiement = (/** @type {string} */ lib, /** @type {any} */ preuve, statut = 'reliee', compte = '627000') => ({ lib, lignes: [[BANQUE, 0, 100], [compte, 100, 0, preuve, statut]] });
const LONG = `Facture-${'tres-longue-'.repeat(12)}.pdf`;
/** [libellé, preuves, ce que la route doit rendre] : un par cas de la fiche */
const D = (/** @type {number} */ n, /** @type {string | null} */ nom) => ({ doc: doc(n), nom }), dit = (/** @type {string} */ x) => ({ dit: x });
const CAS = /** @type {[any, any[]][]} */ ([
  [paiement('UN DOC', `${fait(1)} ${doc(1)}`), [D(1, 'Facture <b>eau</b>.pdf')]],
  [{ lib: 'PLUSIEURS', lignes: [[BANQUE, 0, 200], ['627000', 100, 0, `${doc(2)} ${doc(1)}`], ['627000', 100, 0, `${doc(1)} ${doc(2)}`]] }, [D(2, LONG), D(1, 'Facture <b>eau</b>.pdf')]],
  [paiement('CITE', `contrat-lu assureur|${doc(1)} ${doc(1)}`, 'a-prouver'), [dit(CITE), D(1, 'Facture <b>eau</b>.pdf')]],
  [{ lib: 'LES DEUX', lignes: [[BANQUE, 0, 200], ['627000', 100, 0, doc(1), 'a-prouver'], ['627000', 100, 0, doc(1)]] }, [D(1, 'Facture <b>eau</b>.pdf')]],
  [paiement('TOTAL', `total-annuel epargne ${doc(1)}`), [dit(TOTAL), D(1, 'Facture <b>eau</b>.pdf')]],
  [paiement('TITRES', `${fait(4, 'historique-titres')} ${doc(4, 'historique-titres-v1')}`), [dit(TITRES), { doc: doc(4, 'historique-titres-v1'), nom: 'Titres.pdf' }]],
  [paiement('CESSIONS', doc(5, 'releve-cessions-v1')), [dit(TITRES), dit(FICHE)]],
  [paiement('FAIT', `${fait(6)} ${fait(7)}`), [dit(LU)]],
  [paiement('FAIT TITRES', fait(4, 'historique-titres')), [dit(TITRES), dit(LU)]],
  [{ lib: 'DEUX SANS FICHE', lignes: [[BANQUE, 0, 200], ['627000', 100, 0, doc(8)], ['627000', 100, 0, doc(9), 'a-prouver']] }, [dit(FICHE), dit(CITE), dit(FICHE)]],
  [paiement('ENREGISTRE', 'enregistre:zeta:2031:recu:abc ligne-banque:1'), [dit(LU)]],
  [paiement('FAIT CITE', fait(6), 'a-prouver'), [dit(CITE), dit(LU)]],
  [{ lib: 'MELANGE', lignes: [[BANQUE, 0, 200], ['627000', 100, 0, doc(1), 'a-prouver'], ['627000', 100, 0, fait(6)]] }, [dit(LU), dit(CITE), D(1, 'Facture <b>eau</b>.pdf')]],
  [{ lib: 'DEUX PREUVES', lignes: [[BANQUE, 0, 200], ['627000', 100, 0, doc(1)], ['627000', 100, 0, fait(6)]] }, [D(1, 'Facture <b>eau</b>.pdf'), dit(LU)]],
  [paiement('CLE AN', 'AN-2030 AN12'), [dit(NON_CONTROLE)]],
  [paiement('SANS', null, 'a-prouver'), [dit(AUCUN)]], [paiement('ATTENTE', null, 'a-prouver', '471000'), [dit(AUCUN)]], [paiement('TIERS', null, 'reliee', '401000'), [dit(AUCUN)]], [paiement('PLACEMENT', null, 'a-prouver', '503000'), [dit(AUCUN)]],
  [paiement('INTERNE', null, 'reliee', INTERNE), [dit(HORS)]], [paiement('EMPRUNT', null, 'reliee', '164900'), [dit(HORS)]],
  [{ lib: 'OD SANS', origine: 'od', lignes: [['627000', 100, 0], ['471000', 0, 100]] }, [dit(NON_CONTROLE)]],
  [paiement('SANS FICHE', doc(8)), [dit(FICHE)]], [paiement('SANS ID', doc(9)), [dit(FICHE)]], [paiement('ID ABIME', doc(10)), [dit(FICHE)]], [paiement('CLE COURTE', 'doc:0123456789ab:essai-v1'), [dit(FICHE)]],
  [paiement('LOCATAIRE', `${doc(11)} ${doc(12)}`), [dit(PROTEGE)]], [paiement('NOM VIDE', doc(13)), [D(13, null)]], [paiement('NOM BLANC', doc(14)), [D(14, null)]],
]);
const FICHES = /** @type {[string, any][]} */ ([[doc(1), 'Facture <b>eau</b>.pdf', 'ID!1'], [doc(2), LONG, 'ID!2'], [doc(4, 'historique-titres-v1'), 'Titres.pdf', 'ID!4'], [doc(5, 'releve-cessions-v1'), 'Cessions.pdf', undefined], [doc(9), 'x.pdf', undefined], [doc(10), 'x.pdf', 'a/b'], [doc(11), 'Carte identité locataire secret.pdf', 'ID!11'], [doc(12), 'Carte identité locataire secret deux.pdf', 'ID!12'], [doc(13), '', 'ID!13'], [doc(14), '   ', 'ID!14']].map(([c, nom, id]) => [String(c), { nom, sources: id ? [id] : [] }]));
const journal = (/** @type {any[]} */ plus = [], change = (/** @type {any} */ _v) => {}) => { const v = ajouter(copie(jeuSociete(E)), [...CAS.map(([c]) => c), ...plus]); change(v); return v; };
/** base en mémoire : le jeu, sa fin, les fiches */
function monde(/** @type {any} */ v, { ms = 0, fiches = 'ok' } = {}) {
  const brut = stockageMemoire(), lues = /** @type {string[][]} */ ([]), attendre = () => new Promise((ok) => setTimeout(ok, ms)), jeu = cleJeu(`journal-${s}`, AN, v), m = new Map(FICHES);
  const st = { ...brut, async lire(/** @type {string[]} */ c) { if (ms) await attendre(); if (c.some((x) => x.startsWith('doc:'))) { lues.push(c); if (fiches === 'panne') throw new Error('base 503'); if (fiches === 'autre') return /** @type {any} */ ({}); if (fiches === 'muettes') return new Promise(() => {}); return new Map(c.filter((x) => m.has(x)).map((x) => [x, m.get(x)])); } return brut.lire(c); }, async tranche(/** @type {any[]} */ ...a) { if (ms) await attendre(); return /** @type {any} */ (brut).tranche(...a); } };
  return { v, jeu, lues, st, faits: creerFaits(/** @type {any} */ (st)), pret: brut.inserer([[jeu, v], [cleFin(`journal-${s}`, AN, new Date(LE)), { jeu }]]) };
}
/** la vraie route @returns {Promise<{ statut: number, corps: any, texte?: string }>} */
async function route(/** @type {any} */ b, suite = '', delaiFichesMs = 40) {
  await b.pret; /** @type {any} */ const r = { statut: 0, corps: null }, res = { statusCode: 0, setHeader() {}, end: (/** @type {string} */ t) => { r.statut = res.statusCode; r.texte = t; } }, garde = [console.log, console.warn];
  console.log = console.warn = () => {};
  try { await opGrandLivreEntite({ url: `/api/home?op=grand-livre-entite&s=${s}&an=${AN}${suite}`, method: 'GET', headers: {} }, res, { send: (/** @type {any} */ _r, /** @type {number} */ c, /** @type {any} */ x) => { r.statut = c; r.corps = copie(x); }, guard: () => true, faits: b.faits, stockage: b.st, delaiFichesMs }); } finally { [console.log, console.warn] = garde; }
  return r;
}
const papiers = (/** @type {any} */ r, /** @type {any} */ v, /** @type {string} */ lib) => r.corps.papiers[v.ecritures.find((/** @type {any} */ e) => e.lib === lib).num];

test('GPS-1 : chaque cas : liens, phrases, une fois chacun ; une réponse par écriture ; ni nom protégé, ni clé, ni empreinte hors des liens', async () => {
  const b = monde(journal()), r = await route(b); assert.equal(r.statut, 200, JSON.stringify(r.corps)); assert.equal(r.corps.papiers_non_lus, false);
  for (const [c, attendu] of CAS) assert.deepEqual(papiers(r, b.v, c.lib), attendu, c.lib);
  assert.deepEqual(new Set(Object.keys(r.corps.papiers)), new Set(b.v.ecritures.map((/** @type {any} */ e) => e.num)));
  const an = b.v.ecritures.find((/** @type {any} */ e) => e.origine === 'ouverture'); assert.deepEqual(r.corps.papiers[an.num], [dit(NON_CONTROLE)]);
  assert.doesNotMatch(JSON.stringify(Object.values(r.corps.papiers).flat().map((/** @type {any} */ p) => ({ ...p, doc: undefined }))), /secret|doc:|fait:|enregistre:|[0-9a-f]{12,}|ID!/);
  assert.equal(b.lues.length, 1, 'fiches lues en un appel'); assert.ok(!b.lues[0].includes('doc:0123456789ab:essai-v1'), 'clé trop courte : jamais demandée');
});

test('GPS-2 : journal rangé sans les preuves des lignes : « non contrôlé ici » partout, aucune fiche lue', async () => {
  for (const x of [undefined, false]) { const b = monde(journal([], (v) => { v.preuves_lignes = x; })), r = await route(b); assert.equal(r.statut, 200); for (const p of Object.values(r.corps.papiers)) assert.deepEqual(p, [dit(NON_CONTROLE)]); assert.equal(b.lues.length, 0); }
});

test('GPS-3 : nombres et statuts inchangés ; csv identique, sans lire une fiche ; journal illisible : aucun papier', async () => {
  const b = monde(journal()), r = await route(b), { papiers: P, papiers_non_lus, ...reste } = r.corps, g = grandLivreEntite({ cle: b.jeu, valeur: b.v, le: LE }, AN, E, { cfg: CFG, gel: { etat: 'absente' } });
  assert.ok(P && papiers_non_lus === false); assert.equal(g.code, null); assert.deepEqual(reste, copie(g));
  const c = monde(journal()), f = await route(c, '&format=csv'); assert.deepEqual([f.statut, f.texte, c.lues.length], [200, csvGrandLivre(g), 0]);
  const p = monde(journal([], (v) => { v.balance['627000'].debit++; })), q = await route(p); assert.deepEqual([q.statut, q.corps.papiers, p.lues.length], [409, undefined, 0]);
});

test('GPS-4 : fiches en panne ou muettes : grand livre montré, seuls les liens sont « non lus » ; base en panne : 503', async () => {
  for (const fiches of ['panne', 'muettes', 'autre']) { const b = monde(journal(), { fiches }), r = await route(b); assert.deepEqual([r.statut, r.corps.papiers_non_lus, papiers(r, b.v, 'UN DOC'), papiers(r, b.v, 'SANS'), papiers(r, b.v, 'FAIT')], [200, true, [dit(NON_LUS)], [dit(AUCUN)], [dit(LU)]]); assert.deepEqual(papiers(r, b.v, 'CITE'), [dit(NON_LUS)]); }
  const b = monde(journal()); b.st.tranche = async () => { throw new Error('base 503'); }; assert.equal((await route({ ...b, faits: creerFaits(/** @type {any} */ (b.st)) })).statut, 503);
});

test('GPS-5 : page : lien de la société et de l’année affichées, ouvert par la vraie recherche ; forme inconnue = réponse illisible ; absent = pas encore montré', async () => {
  const b = monde(journal()), r = (await route(b)).corps, g = R.lire(r, ICI); assert.ok(g);
  const [x] = R.papiers(g, { num: b.v.ecritures.find((/** @type {any} */ e) => e.lib === 'UN DOC').num }, s), u = new URL(x.lien, 'http://x'); assert.equal(x.texte, 'Facture <b>eau</b>.pdf');
  assert.deepEqual([u.pathname, Object.fromEntries(u.searchParams)], ['/api/compta-etat', { s, an: String(AN), vue: 'piece-doc', doc: doc(1) }]);
  /** la règle des sociétés de la route api/_compta_etat.js */ const estSociete = (/** @type {string} */ y) => SOCIETES_TENUES.some((/** @type {any} */ z) => z.id === y && z.typeCompta === 'societeIS');
  const l = await lienPieceDoc({ s: String(u.searchParams.get('s')), an: Number(u.searchParams.get('an')), doc: String(u.searchParams.get('doc')) }, { faits: b.faits, lireCles: (c) => /** @type {any} */ (b.st).lire(c), estSociete, jeton: async () => 'j', fetch: /** @type {any} */ (async () => new Response(JSON.stringify({ webUrl: 'https://o.exemple.test/a', name: 'Facture.pdf', parentReference: { path: '/drive/root:/Comptes' } }))) });
  assert.deepEqual(l, { url: 'https://o.exemple.test/a' });
  assert.deepEqual(R.papiers(g, { num: b.v.ecritures.find((/** @type {any} */ e) => e.lib === 'NOM VIDE').num }, s)[0].texte, 'ouvrir le document'); assert.deepEqual(R.papiers(g, { num: b.v.ecritures.find((/** @type {any} */ e) => e.lib === 'FAIT CITE').num }, s), ['cité, mais ne suffit pas à prouver', 'lu, pas ouvrable ici']);
  const n = Object.keys(r.papiers)[0];
  for (const f of [(/** @type {any} */ y) => { delete y.papiers[n]; }, (/** @type {any} */ y) => { y.papiers = []; }, (/** @type {any} */ y) => { y.papiers = null; }, (/** @type {any} */ y) => { y.papiers[n] = []; }, (/** @type {any} */ y) => { y.papiers[n] = [{ doc: 'doc:abc:x', nom: 'x' }]; }, (/** @type {any} */ y) => { y.papiers[n] = [{ doc: `${doc(1)}&s=autre`, nom: 'x' }]; }, (/** @type {any} */ y) => { y.papiers[n] = [{ doc: doc(1), nom: 3 }]; }, (/** @type {any} */ y) => { y.papiers[n] = [{ id: 'ID!1', nom: 'x' }]; }]) { const y = copie(r); f(y); assert.equal(R.lire(y, ICI), null, String(f)); }
  const y = copie(r); delete y.papiers; assert.deepEqual(R.papiers(R.lire(y, ICI), { num: n }, s), ['pas encore montré ici']);
});

test('GPS-6 : comptes sans facture attendue : ceux des réglages de la société, banque du cabinet comprise', async () => {
  const { papiersEntite } = await import('../compta/preuves/papiers-entite.js'), un = (/** @type {string[]} */ comptes, /** @type {any} */ cfg) => papiersEntite({ preuves_lignes: true, ecritures: [{ num: 'A', origine: 'banque', lignes: comptes.map((compte) => ({ compte, statut: 'reliee', preuve: null })) }] }, cfg).A[0].dit;
  const cfg = { comptes: { a: '512777' }, virement_interne: '581777', banque_cabinet: { compte: '512888' } };
  assert.deepEqual([un(['512777', '581777'], cfg), un(['512888', '512777'], cfg), un(['512777', '512999'], cfg), un(['512888', '512777'], { ...cfg, banque_cabinet: undefined })], [HORS, HORS, AUCUN, AUCUN]);
});

// ——— la vraie page
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
/** @type {any} */ let nav; /** @type {any} */ let serveur; let racine = '', lectures = 0;
before(async () => {
  if (!chromium) return;
  const B = monde(journal(Array.from({ length: 600 }, (_, i) => paiement(`SUITE ${i}`, doc(1 + i % 2))), (v) => { v.ecritures.at(-1).lib = 'DERNIER'; }), { ms: DELAI_BASE_MS });
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    try {
      if (u.searchParams.get('vue') === 'piece-doc') { await new Promise((ok) => setTimeout(ok, DELAI_BASE_MS)); return rendre(200, `<title>piece</title><p>pièce ouverte ${u.searchParams.get('doc')}</p>`, 'text/html; charset=utf-8'); }
      if (u.pathname === '/api/home') { lectures++; const r = await route(B, '', 5000); return rendre(r.statut, r.corps); }
      if (u.pathname.startsWith('/api/')) return rendre(200, { entites: [] });
      const f = u.pathname === '/grand-livre' ? '/grand-livre.html' : u.pathname; return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  racine = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (nav) await nav.close(); if (serveur) { serveur.closeAllConnections(); serveur.close(); } });
const duree = async (/** @type {() => Promise<any>} */ f) => { const t = performance.now(); await f(); return performance.now() - t; };

for (const largeur of [390, 1440]) test(`GPS-E1 ${largeur} : page, ligne et papier ouverts en moins de 5 s chacun ; même papier sous la charge et sous la banque ; aucun appel au clic`, saut, async () => {
  lectures = 0; const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]); p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  const t = await duree(async () => { await p.goto(`${racine}/grand-livre?e=${s}&an=${AN}`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-c="627000"]'); }); assert.ok(t < LIMITE_MS, `page en ${Math.round(t)} ms`);
  const ouvrir = async (/** @type {string} */ compte, /** @type {string} */ lib) => { await p.fill('.rech', lib); const l = p.locator(`[data-l^="${compte}|"]`, { has: p.locator('b', { hasText: new RegExp(`^${lib}$`) }) }).first(); if (!await l.count()) await p.click(`[data-c="${compte}"]`); const d = await duree(async () => { await l.click(); await p.waitForSelector('.det'); }); assert.ok(d < LIMITE_MS, `ligne en ${Math.round(d)} ms`); return { liens: await p.locator('.det a').allTextContents(), texte: String(await p.textContent('.det')) }; };
  assert.deepEqual((await ouvrir('627000', 'PLUSIEURS')).liens, [LONG, 'Facture <b>eau</b>.pdf']); assert.equal(await p.locator('.det b, .det img').count(), 0);
  assert.ok((await p.locator('.det a').evaluateAll((/** @type {any[]} */ a) => a.map((x) => x.getBoundingClientRect().height))).every((/** @type {number} */ h) => h >= 44)); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'déborde');
  const o = await duree(async () => { const [n] = await Promise.all([ctx.waitForEvent('page'), p.locator('.det a').last().click()]); await n.waitForSelector(`text=pièce ouverte ${doc(1)}`); await n.close(); }); assert.ok(o < LIMITE_MS, `papier en ${Math.round(o)} ms`);
  const c = await ouvrir('627000', 'CITE'); if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/gps-${largeur}.png` });
  assert.match(c.texte, /Papiercité, mais ne suffit pas à prouver\s*Facture <b>eau<\/b>\.pdf/); assert.deepEqual(c.liens, ['Facture <b>eau</b>.pdf']);
  assert.deepEqual((await ouvrir(BANQUE, 'UN DOC')).liens, ['Facture <b>eau</b>.pdf']);
  assert.equal(lectures, 1); assert.deepEqual(erreurs, []); await ctx.close();
});
