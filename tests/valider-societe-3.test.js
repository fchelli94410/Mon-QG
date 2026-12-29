// Lot valider-societe-3 (étape 48, cas : docs/lancements/LOT-valider-societe-3.json) : clic « Valider » d'une société, par la vraie route sur une base
// en mémoire et par la vraie page dans Chromium. Journal, montants et années inventés ; aucune vraie année.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import '../public/valider-annee-regles.js';
import { opValider } from '../api/_compta_valider.js';
import { cleFin, creerFaits, stockageMemoire } from '../api/_faits.js';
import { controlesSociete } from '../compta/preuves/valider-annee.js';
import { cleValidation, empreinteEcritures, etatGel, lireFiche, VERSION_GEL } from '../compta/preuves/journal-fige.js';
import { AN, E, MAINTENANT, journalPret, mondeSociete } from './aide-calcul/monde-valider-societe.mjs';

const R = /** @type {any} */ (globalThis).ValiderAnnee, copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x)), F = cleValidation(E, AN), X = async () => { throw new Error('secret'); };
let chromium = /** @type {any} */ (null); try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const TETES = { host: 'qg.test', origin: 'https://qg.test', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
/** vraie route @param {any} m monde @param {any} [o] */
async function route(m, { method = 'GET', corps = undefined, connecte = true, tetes = {}, ...o } = {}) {
  /** @type {any} */ const r = { dit: [] }, avant = [console.log, console.warn]; console.log = console.warn = (...a) => { r.dit.push(a.join(' ')); };
  try { await opValider({ url: `/api/home?op=valider-annee&e=${m.e}&an=${AN}`, method, headers: { ...TETES, ...tetes }, body: corps }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r.s = s; r.c = copie(c); }, guard: () => true, isLoggedIn: () => connecte, maintenant: MAINTENANT, faits: m.faits, stockage: m.st, porte: async () => {}, ...o }); } finally { [console.log, console.warn] = avant; }
  return r;
}
const page = (/** @type {any} */ m, o = {}) => route(m, o), clic = (/** @type {any} */ m, /** @type {any} */ { calcul = m.calcul, e = m.e, ...o } = {}) => route(m, { method: 'POST', corps: { e, an: AN, calcul }, ...o });
const fiche = async (/** @type {any} */ m, k = F) => (await m.st.lire([k])).get(k) ?? null;
const cles = async (/** @type {any} */ m) => [...await m.st.tranche('jeu:', 99), ...await m.st.tranche('fin:', 99)].map((/** @type {any} */ x) => x.cle).sort();
const refuse = async (/** @type {any} */ m, /** @type {any} */ o, /** @type {[number, string]} */ [s, code], nom = '') => { const avant = await cles(m), f = await fiche(m), r = await clic(m, o); assert.deepEqual([r.s, r.c.ok, r.c.code], [s, false, code], nom); assert.ok(r.c.message.length > 10, nom); assert.deepEqual([await cles(m), await fiche(m)], [avant, f], nom); return r; };
/** à l'écriture de la fiche : avant(), écriture, après() @param {any} m @param {{ avant?: () => any, apres?: () => any, sans?: boolean }} o */
const pendant = (m, { avant = () => {}, apres = () => {}, sans = false }) => { const ins = m.st.inserer.bind(m.st); m.st.inserer = async (/** @type {any} */ p) => { if (!p.some((/** @type {any} */ [k]) => k === F)) return ins(p); await avant(); const r = sans ? null : await ins(p); await apres(); return r; }; };

test('VS3-1 : société sans raison qui bloque : « prêt », contrôles lus, empreinte du jeu actif, papiers en attente ; la page accepte et demande', async () => {
  for (const [attendu, nombre, montant] of /** @type {[boolean, number, number][]} */ ([[true, 1, 40000], [false, 0, 0]])) {
    const m = await mondeSociete(undefined, { attendu }), r = await page(m); assert.deepEqual([r.s, r.c.etat, r.c.calcul, r.c.choix], [200, 'pret', m.calcul, null], JSON.stringify(r.c));
    assert.deepEqual(r.c.controles.map((/** @type {any} */ x) => [x.id, x.juste]), [['banque', true], ['equilibre', true], ['emprunts', false], ['expert', true]]); assert.deepEqual([r.c.papiers.nombre, r.c.papiers.montant], [nombre, montant]);
    const ICI = { entite: 'chelsy', an: AN }, v = R.lire(r.c, ICI); assert.ok(v); assert.deepEqual(R.demande(v, ICI), { e: 'chelsy', an: AN, calcul: m.calcul }); assert.equal(R.choix(v), ''); assert.match(R.sousBouton(v, ICI), /demande une confirmation/);
    const { calcul, ...sans } = r.c; assert.ok(calcul); assert.equal(R.demande(R.lire(sans, ICI), ICI), null); assert.match(R.sousBouton(sans, ICI), /validation impossible/);
    assert.equal(R.lire({ ...r.c, entite: 'LMNP' }, { entite: 'lmnp', an: AN }), null, 'choix non lu : refusé pour la location meublée'); assert.equal(R.lire({ ...r.c, choix: undefined }, ICI), null);
  }
});

test('VS3-2 : contrôles d\'une société : un seul faux, absent ou d\'une autre forme : null, et la route n\'est jamais « prête »', async () => {
  const v = () => journalPret(true); assert.equal(controlesSociete(v(), AN)?.length, 4); assert.equal(controlesSociete(v(), AN + 1), null);
  const faux = /** @type {[string, (v: any) => void][]} */ ([['solde faux', (x) => { x.controles.soldes_banque[1].egal = false; }], ['autre date', (x) => { x.controles.soldes_banque[0].date = `${AN}-12-30`; }], ['aucun solde', (x) => { x.controles.soldes_banque = []; }], ['solde illisible', (x) => { x.controles.soldes_banque[0] = null; }], ['déséquilibre', (x) => { x.controles.equilibre = false; }], ['équilibre absent', (x) => { delete x.controles.equilibre; }],
    ['emprunt', (x) => { x.balance['164100'] = { debit: 0, credit: 0, solde: 0, statut: 'repris-n-1', a_prouver: 0 }; }], ['comparaison absente', (x) => { x.comparaison = null; }], ['aucune ligne', (x) => { x.comparaison.lignes = []; }], ['écart sans cause', (x) => { x.comparaison.lignes[1].cause = null; }], ['écart à prouver', (x) => { x.comparaison.lignes[1].cause = 'a-prouver'; }], ['cause vide', (x) => { x.comparaison.lignes[1].cause = ' '; }], ['ligne illisible', (x) => { x.comparaison.lignes[0] = null; }], ['sans cause compté', (x) => { x.comparaison.sansCause = 1; }], ['sans cause absent', (x) => { delete x.comparaison.sansCause; }],
    ['résultat en écart', (x) => { x.comparaison.resultat_avant_is = { egal: false, cause: null, statut: 'prouve' }; }], ['résultat absent', (x) => { delete x.comparaison.resultat_avant_is; }]]);
  for (const [nom, f] of faux) {
    const x = v(); f(x); assert.equal(controlesSociete(x, AN), null, nom); const m = await mondeSociete((y) => { f(y.v); }), r = await page(m); assert.notEqual(r.c.etat, 'pret', nom); assert.equal('calcul' in r.c, false, nom); assert.equal((await clic(m)).c.ok, false, nom); assert.equal(await fiche(m), null, nom);
  }
  for (const x of [null, undefined, {}, { controles: 1 }, { ...v(), balance: null }, { ...v(), balance: [] }]) assert.equal(controlesSociete(x, AN), null);
  const depot = v(); depot.balance['165000'] = { debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 }; assert.equal(controlesSociete(depot, AN)?.length, 4, 'dépôt reçu : pas un emprunt');
  const ecart = v(); ecart.comparaison.resultat_avant_is = { egal: false, cause: 'ecarts-des-comptes', statut: 'prouve' }; assert.equal(controlesSociete(ecart, AN)?.length, 4);
  const e = await page(await mondeSociete((x) => { for (const y of x.v.ecritures) for (const l of y.lignes) if (l.compte === '101300') l.compte = '164100'; x.v.balance['164100'] = x.v.balance['101300']; delete x.v.balance['101300']; })); assert.deepEqual(e.c.groupes.flatMap((/** @type {any} */ g) => g.raisons.map((/** @type {any} */ y) => y.texte)), ['Contrôle non lu'], 'emprunt sans contrôle du reste dû');
});

test('VS3-3 : un clic : une fiche, le jeu affiché, le jour de Paris, les papiers de la page ; aucune copie ; ensuite « validée » avec ces papiers', async () => {
  for (const entite of [E, 'FCI']) for (const casse of [entite, entite.toLowerCase()]) {
    const m = await mondeSociete(undefined, { entite }), k = cleValidation(entite, AN), p = await page(m), avant = await cles(m), r = await clic(m, { e: casse });
    assert.deepEqual([r.s, r.c.ok, r.c.code, r.c.deja, r.c.valide_le], [200, true, null, false, '2032-02-06'], JSON.stringify(r.c)); assert.deepEqual(r.c.papiers, p.c.papiers); assert.deepEqual(r.dit, [`valider-annee valider ${entite} ${AN} ok`]);
    assert.deepEqual(await cles(m), avant, 'aucune copie, aucune fin'); const f = await fiche(m, k), v = (await m.st.lire([m.cle])).get(m.cle);
    assert.deepEqual(f, { version: VERSION_GEL, entite, an: AN, jour: '2032-02-06', le: MAINTENANT.toISOString(), auteur: 'utilisateur', cle: m.cle, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length, papiers: p.c.papiers }); assert.equal(lireFiche(true, f, entite, AN).etat, 'ok');
    const a = await page(m); assert.deepEqual([a.s, a.c.etat, a.c.valide_le, a.c.lignes.total, 'calcul' in a.c], [200, 'valide', '2032-02-06', p.c.lignes.total, false]); assert.deepEqual(a.c.papiers, p.c.papiers); assert.ok(R.lire(a.c, { entite: m.e, an: AN }));
  }
});

test('VS3-4 : rien d\'écrit si la page n\'est pas prête, si le journal a changé, si l\'entité ou la demande est refusée', async () => {
  const cas = /** @type {[string, (x: any) => any, string][]} */ ([['point à prouver', (x) => { x.v.statuts = [{ quoi: 'x', statut: 'a-prouver', raison: 'faute inconnue', comptes: [] }]; }, 'pas-pret'], ['contrôle d\'avant-hier', (x) => { x.t.le = '2032-02-03T05:40:00.000Z'; }, 'pas-pret'], ['trace absente', (x) => { x.t = null; }, 'pas-pret'], ['source changée', (x) => { x.v.sources.releves = `jeu:releves-chelsy:${AN}:${'e'.repeat(64)}`; }, 'pas-pret']]);
  for (const [nom, f, code] of cas) await refuse(await mondeSociete(f), {}, [409, code], nom);
  await refuse(await mondeSociete((x) => { x.t.le = `${AN}-12-30T05:40:00.000Z`; }), { maintenant: new Date(`${AN}-12-30T12:00:00Z`) }, [409, 'pas-pret'], 'année pas finie');
  const vide = stockageMemoire(); assert.deepEqual([(await clic({ e: 'chelsy', calcul: 'a'.repeat(64), st: vide, faits: creerFaits(vide) })).c.code, await fiche({ st: vide })], ['pas-calcule', null]);
  const m = await mondeSociete(); await refuse(m, { calcul: 'd'.repeat(64) }, [409, 'journal-change']);
  const muet = { faits: new Proxy({}, { get: () => X }), stockage: new Proxy({}, { get: () => X }) }; for (const e of ['zeta', '__proto__', '']) await refuse(m, { ...muet, e }, [400, 'entite'], e);
  await refuse(m, { ...muet, connecte: false }, [401, 'login']); await refuse(m, { ...muet, tetes: { origin: 'https://autre.test' } }, [403, 'autre-site']); await refuse(m, { ...muet, calcul: 'abc' }, [400, 'demande-illisible']);
  await refuse(await mondeSociete((x) => { x.v.ecritures[0].lib = 'VIR CODE 4821'; }), {}, [409, 'copie-masquee']); // inventé
});

test('VS3-5 : journal changé entre les deux lectures : aucune fiche ; validée entre-temps ailleurs : sa date', async () => {
  const m = await mondeSociete(), porte = async () => { const v = copie(m.x.v); v.regle = 'autre'; const k = await m.pose('journal-chelsy', v, '2026-01-06T10:00:00Z'); assert.notEqual(k, m.cle); }; const r = await clic(m, { porte }); assert.deepEqual([r.s, r.c.code, await fiche(m)], [409, 'journal-change', null]);
  const t = await mondeSociete(), s = await clic(t, { porte: async () => { t.faits.lire = ((l) => async (/** @type {string[]} */ c) => { const z = await l(c); z.delete(t.trace); return z; })(t.faits.lire); } }); assert.deepEqual([s.s, s.c.code, await fiche(t)], [409, 'pas-pret', null], 'trace annulée par le robot');
  const w = await mondeSociete(); await clic(w, { maintenant: new Date('2032-02-05T10:00:00Z') }); const sienne = await fiche(w), n = await mondeSociete(), a = await clic(n, { porte: async () => { await n.st.inserer([[F, sienne]]); } }); assert.deepEqual([a.s, a.c.deja, a.c.valide_le], [200, true, '2032-02-05']); assert.deepEqual(await fiche(n), sienne);
});

test('VS3-6 : deux fois, ensemble, à la suite ou sur deux serveurs : une seule fiche ; autre calcul : 409 ; deux sociétés en même temps : chacune la sienne', async () => {
  const m = await mondeSociete(), [a, b] = await Promise.all([clic(m), clic(m)]); assert.deepEqual([a, b].map((r) => [r.s, r.c.deja]), [[200, false], [200, true]]); const f = await fiche(m);
  const c = await clic(m, { maintenant: new Date('2032-02-08T10:00:00Z') }); assert.deepEqual([c.c.deja, c.c.valide_le], [true, '2032-02-06']); assert.deepEqual(c.c.papiers, f.papiers); assert.deepEqual(await fiche(m), f);
  await refuse(m, { calcul: 'd'.repeat(64) }, [409, 'deja-autre-calcul']);
  const n = await mondeSociete(), sienne = { ...f, jour: '2032-02-05', le: '2032-02-05T10:00:00.000Z' }, ins = n.st.inserer.bind(n.st); assert.equal(n.cle, m.cle); pendant(n, { avant: () => ins([[F, sienne]]) }); const d = await clic(n); assert.deepEqual([d.s, d.c.deja, d.c.valide_le], [200, true, '2032-02-05']); assert.deepEqual(await fiche(n), sienne);
  const x = await mondeSociete(), y = await mondeSociete(undefined, { entite: 'FCI' }); let libre = () => {}; const attente = new Promise((ok) => { libre = () => ok(null); });
  const lent = clic(x, { porte: () => attente }), vite = await clic(y); assert.deepEqual([vite.s, await fiche(x)], [200, null], 'une société n\'attend pas l\'autre'); libre(); assert.equal((await lent).s, 200);
});

test('VS3-7 : le robot range un autre journal pendant la fiche : le validé redevient l\'actif, relu ; remise ratée ou fin dans le futur : 503 ; même envoi refait : validée', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: MAINTENANT }); const autre = (/** @type {any} */ m, jour = '2032-02-05T23:29:00Z') => async () => { const v = copie(m.x.v); v.regle = 'autre'; m.autre = await m.pose('journal-chelsy', v, jour); }, actif = (/** @type {any} */ m) => m.faits.cleActive('journal-chelsy', AN);
  const m = await mondeSociete(); pendant(m, { apres: autre(m) }); let portes = 0; const r = await clic(m, { porte: async () => { portes++; } }); assert.deepEqual([r.s, r.c.deja, await actif(m), portes], [200, false, m.cle, 2]); assert.equal((await page(m)).c.etat, 'valide'); assert.ok((await m.st.lire([m.autre])).has(m.autre), 'rien d\'effacé');
  const n = await mondeSociete(); pendant(n, { apres: autre(n) }); let i = 0; const s = await clic(n, { porte: async () => { if (i++) throw new Error('fermée'); } }); assert.deepEqual([s.s, s.c.code, await actif(n)], [503, 'a-verifier', n.autre]); assert.equal((await page(n)).c.code, 'journal-valide-different'); const u = await clic(n); assert.deepEqual([u.s, u.c.deja, await actif(n)], [200, true, n.cle]);
  const f = await mondeSociete(), fin = cleFin('journal-chelsy', AN, new Date('2032-02-05T23:34:00Z')); pendant(f, { apres: async () => { await autre(f)(); await f.st.inserer([[fin.replace('23:34', '23:59'), { jeu: f.autre }]]); } }); const g = await clic(f); assert.deepEqual([g.s, g.c.code], [503, 'a-verifier']);
  const z = await mondeSociete(); let p = 0; assert.equal((await clic(z, { porte: async () => { p++; } })).s, 200); assert.equal(p, 1, 'sauvegarde contrôlée une fois sans remise');
});

test('VS3-8 : pannes : lecture, sauvegarde, fiche, relecture : jamais « validée » à tort ; réponse perdue mais fiche écrite : « validée »', async () => {
  const l = await mondeSociete(); l.faits = { ...l.faits, jeuActifDate: X }; const r = await clic(l); assert.deepEqual([r.s, r.c.code, await fiche(l)], [503, 'base', null]); assert.doesNotMatch(JSON.stringify([r.c, r.dit]), /secret/); assert.equal((await page(l)).s, 503);
  await refuse(await mondeSociete(), { porte: X }, [423, 'sauvegarde']);
  const m = await mondeSociete(); pendant(m, { sans: true, apres: X }); await refuse(m, {}, [503, 'ecriture-ratee']); assert.equal((await page(m)).c.etat, 'pret');
  const p = await mondeSociete(); pendant(p, { apres: X }); const q = await clic(p); assert.deepEqual([q.s, q.c.deja], [200, false]);
  const v = await mondeSociete(); pendant(v, { apres: () => { const lire = v.faits.lire; v.faits.lire = async () => { v.faits.lire = lire; throw new Error('x'); }; } }); const s = await clic(v); assert.deepEqual([s.s, s.c.code], [503, 'a-verifier']); assert.equal((await page(v)).c.etat, 'valide');
});

test('VS3-9 : fiche illisible, jeu validé absent ou modifié : 409 nommé à la page comme au clic, jamais « la base ne répond pas », fiche jamais remplacée', async () => {
  const f = await (async () => { const m = await mondeSociete(); await clic(m); return fiche(m); })(), illisible = async (/** @type {any} */ m, nom = '') => { const p = await page(m); assert.deepEqual([p.s, p.c.code], [409, 'journal-valide-illisible'], nom); await refuse(m, {}, [409, 'journal-valide-illisible'], nom); };
  for (const x of [{ version: 'x' }, null, 'x', { ...f, ecritures: 9999 }, { ...f, cle: `jeu:journal-chelsy:${AN}:${'d'.repeat(64)}` }]) { const m = await mondeSociete(); await m.st.inserer([[F, x]]); await illisible(m, JSON.stringify(x)); }
  // la fin vise le jeu validé, qui n'est plus là : la lecture du jeu actif lève, la fiche le dit
  const st = stockageMemoire(); await st.inserer([[F, f], [cleFin('journal-chelsy', AN, new Date('2026-01-05T10:00:00Z')), { jeu: f.cle }]]); await illisible({ e: 'chelsy', calcul: 'a'.repeat(64), st, faits: creerFaits(st) }, 'jeu absent');
  assert.equal((await etatGel(creerFaits(st), E, AN)).etat, 'erreur');
});

test('VS3-10 : la page d\'une société : prête, confirmation, une demande à son nom, « Validée » ; téléphone et ordinateur', { skip: chromium ? false : 'Chromium absent', timeout: 120000 }, async () => {
  /** @type {any} */ let m; const posts = /** @type {any[]} */ ([]), TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
  const serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ s, /** @type {any} */ x, t = 'application/json') => { res.writeHead(s, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    if (u.pathname === '/api/home') { let corps; if (req.method === 'POST') { let t = ''; for await (const c of req) t += c; corps = JSON.parse(t); posts.push(corps); } const r = await route(m, { method: req.method, corps, tetes: req.headers }); return rendre(r.s, r.c); }
    if (u.pathname.startsWith('/api/')) return rendre(200, { entites: [{ id: 'lmnp', nom: 'Location meublée', type: 'location' }, { id: 'chelsy', nom: 'Société inventée', type: 'societe' }] });
    const f = u.pathname === '/valider-annee' ? '/valider-annee.html' : u.pathname; try { return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]); } catch { return rendre(404, 'absent', 'text/plain'); }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null))); const nav = await chromium.launch();
  try {
    for (const largeur of [390, 1440]) {
      m = await mondeSociete(); posts.length = 0; const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), dits = /** @type {string[]} */ ([]), erreurs = /** @type {string[]} */ ([]); let accepter = false;
      p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message)); p.on('dialog', async (/** @type {any} */ d) => { dits.push(d.message()); await (accepter ? d.accept() : d.dismiss()); });
      const image = async (/** @type {string} */ n) => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${n}-${largeur}.png`, fullPage: true }); };
      await p.goto(`http://127.0.0.1:${/** @type {any} */ (serveur.address()).port}/valider-annee?e=chelsy&an=${AN}`); await p.waitForSelector('.resume'); const t = await p.textContent('main');
      assert.match(t, /Prêt à valider/); assert.match(t, /acte, décompte ou reçu du notaire/); assert.match(t, /Recalculé le 5 février 2032 à 6 h 40, avec les papiers déjà lus/); assert.match(t, /Aucun emprunt dans le journal\./); assert.doesNotMatch(t, /sans facture tranchée|pas encore possible/); await image('valider-societe-prete');
      await p.click('.bas button'); assert.deepEqual([dits.length, posts.length], [1, 0], 'confirmation refusée : rien d\'envoyé'); accepter = true; const debut = performance.now(); await p.click('.bas button'); await p.waitForSelector('.page.valide'); assert.ok(performance.now() - debut < 5000);
      assert.deepEqual(posts, [{ e: 'chelsy', an: AN, calcul: m.calcul }]); const w = await p.textContent('main'); assert.match(w, /Validée/); assert.match(w, /le 6 février 2032/); assert.match(w, /Papier attendu au jour de la validation/); assert.ok(await fiche(m)); await image('valider-societe-validee');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)); assert.deepEqual(erreurs, []); await ctx.close();
    }
  } finally { await nav.close(); serveur.closeAllConnections(); serveur.close(); }
});
