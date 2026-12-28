// Lot e48-ouverture-1 (étape 48, critère « chaque case de chaque liasse s'ouvre sur sa preuve en moins de 5 s (test d'écran) ») :
// dans un vrai navigateur, taille d'un téléphone, carte « Liasse · cases prouvées » d'une société. Vrai écran (public/), vraie route
// des cases (api/_compta_etat.js), vraie recherche du lien de la pièce (api/_compta_piece_doc.js) et vraie lecture PostgREST (api/_faits.js) ;
// faux : la base, OneDrive, la session et le renvoi vers la pièce (la branche piece-doc de la route est redite ici, sans la connexion).
//  1. base au temps de réponse DELAI_BASE_MS par appel et jeux de la taille des plus gros vus en ligne : du clic aux écritures, puis à la pièce, moins de 5 s ;
//  2. base en panne : la phrase d'erreur ;
//  3. toutes les cases, une par une, base sans attente : ses écritures (banque et pièce, ou sa raison), sa raison seule sans écriture, ou « à 0 ».
// Données inventées. Ce test ne mesure ni le réseau, ni Supabase, ni OneDrive : le temps en ligne se regarde après la mise en ligne.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { creerFaits, stockageMemoire, stockageQgEtat, cleJeu, cleFin, cleDoc } from '../api/_faits.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { SOCIETES_TENUES } from '../api/_config.js';

let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* pas de navigateur ici */ }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const LIMITE_MS = 5000; // critère de l'étape 48
const DELAI_BASE_MS = 200, DELAI_ONEDRIVE_MS = 500; // hypothèses par appel, non vérifiées en ligne ; les appels qui se suivent s'ajoutent
const OCTETS = { liasse: 700000, journal: 360000 }; // tailles des plus gros jeux de société en base le 28/12/2026, arrondies
const N_DOCS = 40, CHARGEE = 7, N_CHARGEE = 60; // CHARGEE : rang de la case qui regroupe 61 écritures, chronométrée au temps de réponse de la base
const BASE = 'https://base.exemple.test', AN = new Date().getFullYear() - 1;
const IDS = LIASSE_CASES.cases.map((c) => idCase(c.formulaire, c.case));
const compteDe = (/** @type {number} */ i) => String(600000 + i);
const SANS_BANQUE = 1, SANS_PIECE = 2, VIDE = 3; // rang de la case modulo 7 : écriture d'inventaire, pièce absente de la base, aucune écriture (une sur deux à 0)

const DOCS = Array.from({ length: N_DOCS }, (_, i) => cleDoc(String(i).padStart(64, 'a'), 'facture-x-v1')), AVEC = IDS.map((_, i) => i).filter((i) => i % 7 !== VIDE);
const rangs = Array.from({ length: AVEC.length + N_CHARGEE }, (_, n) => (n < AVEC.length ? AVEC[n] : CHARGEE)); // case de chaque écriture
const dateDe = (/** @type {number} */ n) => `${AN}-${String(1 + n % 12).padStart(2, '0')}-14`;
/** documents attendus dans une case, dans l'ordre des écritures du journal */
const docsDe = (/** @type {number} */ i) => rangs.flatMap((x, n) => (x === i ? [DOCS[n % N_DOCS]] : []));

/** Base inventée : une liasse où chaque case a son compte, un journal, les fiches des documents. */
async function remplir(/** @type {string} */ e) {
  const st = stockageMemoire();
  const absent = cleDoc('f'.repeat(64), 'facture-x-v1');
  const rempli = (/** @type {number} */ total, /** @type {any} */ o, /** @type {number} */ n) => 'x'.repeat(Math.max(0, Math.floor((total - JSON.stringify(o).length) / n) - 12));
  const ecr = rangs.map((i, n) => {
    const doc = i % 7 === SANS_PIECE ? absent : DOCS[n % N_DOCS], date = dateDe(n);
    return i % 7 === SANS_BANQUE ? { origine: 'od', source: `courus-${n}`, date, lib: `ECRITURE ${compteDe(i)} n${n}`, lignes: [{ compte: compteDe(i), debit: 1000 + n, credit: 0, statut: 'prouve', preuve: doc }, { compte: '408100', debit: 0, credit: 1000 + n, statut: 'prouve', preuve: doc }] }
      : { origine: 'banque', source: `l${n}`, date, lib: `ECRITURE ${compteDe(i)} n${n}`, lignes: [{ compte: '512000', debit: 0, credit: 1000 + n, statut: 'prouve' }, { compte: compteDe(i), debit: 1000 + n, credit: 0, statut: 'reliee', preuve: `fait:x ${doc}` }] };
  });
  const pj = rempli(OCTETS.journal, ecr, ecr.length);
  const journal = { version_code: 'essai', preuves_lignes: true, ecritures: ecr.map((x) => ({ ...x, note: pj })) };
  const kj = cleJeu(`journal-${e}`, AN, journal);
  const cases = Object.fromEntries(IDS.map((id, i) => [id, { statut: 'juste', appli: i % 7 !== VIDE ? 10 : i % 14 === VIDE ? 0 : 12, imprime: 10, raison: null, comptes: i % 7 === VIDE ? [] : [compteDe(i)] }]));
  const pl = rempli(OCTETS.liasse, cases, IDS.length);
  const liasse = { version_code: VERSION_LIASSE_ENTITE, entite: e.toUpperCase(), sources: { journal: kj, liasse: null, liasse_n1: null, jur: null }, cases: Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, { ...v, note: pl }])), compteur: { justes: IDS.length, par_statut: {} }, causes_globales: [], controles: [], impot: null };
  const kl = cleJeu(`liasse-appli-${e}`, AN, liasse), quand = new Date();
  await creerFaits(st).ajouter([...DOCS.map((d, i) => /** @type {[string, any]} */ ([d, { nom: `Facture ${i}.pdf`, origine: 'texte', sources: [`01ABC${i}`] }])), [kj, journal], [cleFin(`journal-${e}`, AN, quand), { jeu: kj }], [kl, liasse], [cleFin(`liasse-appli-${e}`, AN, quand), { jeu: kl }]]);
  return st;
}

/** fausse base PostgREST : seulement les deux lectures de stockageQgEtat ; toute autre demande est refusée */
function fauxReseau(/** @type {any} */ st, /** @type {{ ms: number, panne: boolean }} */ reglage) {
  return async (/** @type {any} */ url) => {
    const u = new URL(String(url));
    if (u.origin === 'https://graph.microsoft.com') await new Promise((ok) => setTimeout(ok, DELAI_ONEDRIVE_MS));
    if (u.origin === 'https://graph.microsoft.com') return new Response(JSON.stringify({ webUrl: `https://onedrive.exemple.test/${u.pathname.split('/').pop()}`, name: 'Facture.pdf', parentReference: { path: '/drive/root:/Comptes' } }));
    if (u.origin !== BASE) throw new Error('fetch failed : hors de la base inventée');
    await new Promise((ok) => setTimeout(ok, reglage.ms));
    if (reglage.panne) return new Response('panne', { status: 503 });
    const c = u.searchParams.getAll('cle'), un = c.find((x) => x.startsWith('in.(')), debut = c.find((x) => x.startsWith('like.')), apres = c.find((x) => x.startsWith('gt.'));
    const l = un ? [...await st.lire([...un.matchAll(/"([^"]+)"/g)].map((m) => m[1]))].map(([cle, valeur]) => ({ cle, valeur }))
      : debut ? (await st.tranche(debut.slice(5).replace(/\*$/, ''), 5000)).filter((/** @type {any} */ x) => !apres || x.cle > apres.slice(3)) : null;
    return l ? new Response(JSON.stringify(l)) : new Response('refus', { status: 400 });
  };
}

test('étape 48 : chaque case s’ouvre sur sa preuve, du clic aux écritures et à la pièce en moins de 5 s', { skip: !chromium && 'Chromium absent', timeout: 300000 }, async () => {
  const soc = SOCIETES_TENUES.find((/** @type {any} */ x) => x.typeCompta === 'societeIS');
  assert.ok(soc, 'aucune société à l’IS dans les réglages d’essai');
  const st = await remplir(soc.id.toLowerCase()), reglage = { ms: DELAI_BASE_MS, panne: false };
  const avant = { fetch: globalThis.fetch, warn: console.warn, url: process.env.SUPABASE_URL, cle: process.env.SUPABASE_SERVICE_KEY };
  /** @type {any} */ let b = null; /** @type {any} */ let s = null;
  try {
  const faux = fauxReseau(st, reglage);
  globalThis.fetch = /** @type {any} */ (faux); console.warn = () => {};
  process.env.SUPABASE_URL = BASE; process.env.SUPABASE_SERVICE_KEY = 'essai';
  const { opComptaEtat } = await import('../api/_compta_etat.js');
  const { lienPieceDoc } = await import('../api/_compta_piece_doc.js');
  s = http.createServer(async (req, res) => {
    const u = new URL(req.url || '/', 'http://x');
    try {
      if (u.pathname === '/api/compta-etat' && u.searchParams.get('vue') === 'piece-doc') { // session et jeton Microsoft à part : la recherche du lien est la vraie
        const b = stockageQgEtat(), r = /** @type {any} */ (await lienPieceDoc({ s: String(u.searchParams.get('s')), an: Number(u.searchParams.get('an')), doc: String(u.searchParams.get('doc')) }, { faits: creerFaits(b), lireCles: (c) => b.lire(c), estSociete: (x) => x === soc.id, jeton: async () => 'essai' }));
        if (r.url) { res.writeHead(302, { Location: r.url.replace('https://onedrive.exemple.test/', '/onedrive/') }); return res.end(); }
        res.writeHead(r.statut); return res.end(r.phrase);
      }
      // état des lieux et chiffres de l'année (OneDrive) : vides ici, la carte est lue à part
      if (u.pathname === '/api/compta-etat' && u.searchParams.get('s') !== 'liste' && [null, 'photo', 'fraicheur'].includes(u.searchParams.get('vue'))) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ an: AN, annee: AN })); }
      if (u.pathname === '/api/compta-etat') return await opComptaEtat({ url: req.url, method: 'GET', headers: {} }, res, { send: (/** @type {any} */ _r, /** @type {number} */ c, /** @type {any} */ o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, guard: () => true });
      if (u.pathname.startsWith('/onedrive/')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<title>piece</title><p>pièce ouverte</p>'); }
      if (u.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
      const f = u.pathname === '/compta' ? '/compta.html' : u.pathname, data = await readFile(new URL('../public' + f, import.meta.url));
      res.writeHead(200, { 'Content-Type': TYPES[/** @type {keyof typeof TYPES} */ (f.slice(f.lastIndexOf('.')))] || 'application/octet-stream' }); res.end(data);
    } catch (e) { if (!res.headersSent) { res.writeHead(500); res.end(String(e && /** @type {any} */ (e).message)); } }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
    p.on('pageerror', (/** @type {any} */ e) => erreurs.push(e.message));
    await p.goto(`http://127.0.0.1:${/** @type {any} */ (s.address()).port}/compta?e=${soc.id}&an=${AN}&o=0`);
    await p.waitForSelector('.cp-x', { timeout: 30000 });
    assert.match(await p.textContent('.cp'), new RegExp(`Liasse ${AN} · cases prouvées.*sur ${IDS.length}`));
    await p.evaluate(() => document.querySelectorAll('details.cp-plus').forEach((d) => { d.open = true; }));
    const sel = (/** @type {string} */ id) => `details[data-cp-case="${id}"]`;
    /** ce que montre une case ouverte : texte, nombre d'écritures, documents des liens de pièce */
    const lu = async (/** @type {string} */ id) => ({ texte: await p.textContent(`${sel(id)} .cp-es`), n: await p.locator(`${sel(id)} .cp-e`).count(), docs: await p.$$eval(`${sel(id)} a.cp-p`, (/** @type {any[]} */ L) => L.map((a) => new URL(a.href).searchParams.get('doc'))) });
    /** clic, puis attente des écritures : durée et texte de la case */
    const ouvrir = async (/** @type {string} */ id) => {
      const t = performance.now();
      await p.click(`${sel(id)} > summary`);
      await p.waitForFunction((/** @type {string} */ q) => { const d = document.querySelector(q); return !!d && (d.querySelector('.cp-e') || d.querySelector('.cp-err')); }, sel(id), { timeout: 20000 });
      return { ms: performance.now() - t, ...await lu(id) };
    };
    // 1. au temps de réponse de la base : une case par sorte
    const temoins = [0, SANS_BANQUE, SANS_PIECE].map((r) => IDS[r + CHARGEE]);
    for (const id of temoins) {
      const { ms, texte, n } = await ouvrir(id);
      assert.ok(ms < LIMITE_MS, `${id} ouverte en ${Math.round(ms)} ms`); assert.doesNotMatch(texte, /n’ont pas pu|illisible/);
      if (id === temoins[0]) assert.equal(n, 1 + N_CHARGEE);
      if (id !== temoins[0]) continue; // un seul dépliant ouvert à la fois dans un bloc : la pièce est ouverte tout de suite
      const t = performance.now(), [piece] = await Promise.all([ctx.waitForEvent('page'), p.click(`${sel(id)} a.cp-p`)]);
      await piece.waitForSelector('text=pièce ouverte', { timeout: 20000 });
      assert.ok(performance.now() - t < LIMITE_MS, 'pièce ouverte trop lentement'); assert.ok(piece.url().endsWith(`/onedrive/01ABC${Number(docsDe(CHARGEE)[0].match(/a(\d+):/)?.[1])}`), piece.url()); await piece.close();
    }
    // 2. base en panne : la phrase d'erreur, jamais des écritures ; case refermée puis rouverte = relue
    reglage.ms = 0; reglage.panne = true;
    const panne = await ouvrir(IDS[14]);
    assert.match(panne.texte, /La base répond trop lentement/); assert.equal(await p.locator(`${sel(IDS[14])} .cp-e`).count(), 0);
    reglage.panne = false; await p.click(`${sel(IDS[14])} > summary`);
    // 3. toutes les cases, base sans attente ; une écriture d'inventaire cite sa pièce une fois par ligne : comptée une fois ici
    const fautes = /** @type {string[]} */ ([]);
    for (const [i, id] of IDS.entries()) {
      if (i % 7 === VIDE) continue;
      const x = temoins.includes(id) ? { ms: 0, ...await lu(id) } : await ouvrir(id), attendues = i === CHARGEE ? 1 + N_CHARGEE : 1;
      if (x.n !== attendues || x.texte.split(`ECRITURE ${compteDe(i)} n`).length - 1 !== attendues) fautes.push(`${id} : ${x.n} écritures montrées, ${attendues} attendues, toutes de son compte`);
      if ((i % 7 === SANS_BANQUE ? [...new Set(x.docs)] : x.docs).join() !== (i % 7 === SANS_PIECE ? '' : docsDe(i).join())) fautes.push(`${id} : liens de pièce ${x.docs.join()}`);
      if (x.ms >= LIMITE_MS) fautes.push(`${id} : ouverte en ${Math.round(x.ms)} ms`);
      const ok = i % 7 === SANS_BANQUE ? /Sans banque par nature/.test(x.texte) && /Facture \d+\.pdf/.test(x.texte) : /Banque : ligne du 14\/\d\d/.test(x.texte) && (i % 7 === SANS_PIECE ? /À prouver : /.test(x.texte) : /Pièce : Facture \d+\.pdf/.test(x.texte));
      if (!ok) fautes.push(`${id} : ${x.texte.slice(0, 160)}`);
    }
    const vides = await p.$$eval('.cp-r', (/** @type {any[]} */ L) => L.filter((x) => x.tagName !== 'DETAILS').map((x) => x.textContent));
    const zeros = IDS.filter((_, k) => k % 14 === VIDE).length, sansLigne = IDS.filter((_, k) => k % 7 === VIDE).length - zeros;
    assert.equal(vides.length, sansLigne); assert.deepEqual(vides.filter((/** @type {string} */ x) => !/aucune écriture du journal/.test(x)), [], 'montant sans écriture : sa raison dite');
    const legende = await p.textContent('.cp-leg'); assert.match(legende, new RegExp(`${zeros} à 0 sans écriture`));
    assert.equal([...legende.matchAll(/(\d+) [^\d]+/g)].reduce((t, m) => t + Number(m[1]), 0), IDS.length, `légende : ${legende}`);
    assert.deepEqual(fautes, []); assert.deepEqual(erreurs, []);
  } finally {
    globalThis.fetch = avant.fetch; console.warn = avant.warn;
    for (const [k, v] of [['SUPABASE_URL', avant.url], ['SUPABASE_SERVICE_KEY', avant.cle]]) if (v === undefined) delete process.env[/** @type {string} */ (k)]; else process.env[/** @type {string} */ (k)] = v;
    if (s) { s.closeAllConnections(); s.close(); }
    if (b) await b.close();
  }
});
