// Lot valider-clic-1 (étape 48, fiche docs/lancements/LOT-valider-clic-1.json) : POST op=valider-annee, par la vraie route, sur une base en
// mémoire que la vraie route dit « prête ». Aucune vraie année, aucune vraie donnée. Montants inventés, en centimes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { opValider } from '../api/_compta_valider.js';
import { CLES, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { copierEtat } from '../api/_reglages_copie.js';
import { etatGelLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { cleValidation } from '../compta/preuves/journal-fige.js';
import { AN, CALCUL, MAINTENANT, MAJ, PF, mondePret } from './aide-calcul/monde-valider.mjs';

const FICHE = cleValidation('LMNP', AN), CORPS = { e: 'lmnp', an: AN, calcul: CALCUL }, copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const TETES = { host: 'qg.test', origin: 'https://qg.test', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
/** vraie route ; corps : objet, texte brut, ou flux @param {any} m monde @param {any} [o] */
async function route(m, { method = 'GET', corps = undefined, flux = undefined, tetes = {}, connecte = true, ...o } = {}) {
  /** @type {any} */ const r = { dit: [] }, avant = [console.log, console.warn], headers = Object.fromEntries(Object.entries({ ...TETES, ...tetes }).filter(([, v]) => v !== undefined));
  console.log = console.warn = (...a) => { r.dit.push(a.join(' ')); };
  const req = flux === undefined ? {} : Readable.from([Buffer.from(flux)]);
  Object.assign(req, { url: `/api/home?op=valider-annee&e=lmnp&an=${AN}`, method, headers, ...(flux === undefined ? { body: corps } : {}) });
  try { await opValider(req, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r.s = s; r.c = copie(c); }, guard: () => true, isLoggedIn: () => { if (connecte === 'abîmé') throw new URIError('x'); return connecte; }, maintenant: MAINTENANT, depot: m.depot, faits: m.faits, stockage: m.st, porte: async () => {}, reglages: PF, ...o }); } finally { [console.log, console.warn] = avant; }
  return r;
}
const clic = (/** @type {any} */ m, o = {}) => route(m, { method: 'POST', corps: { ...CORPS }, ...o }), page = (/** @type {any} */ m) => route(m);
/** clés que la validation a écrites */
const ecrites = async (/** @type {any} */ m) => { const f = await m.st.lire([FICHE]), l = (await m.st.tranche('jeu:journal-lmnp:', 50)).map((/** @type {any} */ x) => x.cle); return { fiche: f.get(FICHE) ?? null, copies: l }; };
const rien = async (/** @type {any} */ m, nom = '') => assert.deepEqual(await ecrites(m), { fiche: null, copies: [] }, nom);
const refuse = async (/** @type {any} */ m, /** @type {any} */ o, /** @type {[number, string]} */ attendu, nom = '') => { const r = await clic(m, o); assert.deepEqual([r.s, r.c.ok, r.c.code], [attendu[0], false, attendu[1]], nom); assert.ok(r.c.message.length > 10, nom); await rien(m, nom); return r; };

test('VCL-1 : la vraie route dit « prêt » avec son calcul ; le clic valide ; la page dit « validée », jour de Paris ; mêmes écritures ; journal du serveur sans rien de privé', async () => {
  for (const attendus of [0, 3]) {
    const m = await mondePret(undefined, 2, attendus), p = await page(m); assert.deepEqual([p.s, p.c.etat, p.c.calcul], [200, 'pret', CALCUL], JSON.stringify(p.c.groupes || p.c));
    const r = await clic(m); assert.deepEqual([r.s, r.c.ok, r.c.deja, r.c.valide_le], [200, true, false, '2032-02-06'], JSON.stringify(r.c)); assert.deepEqual(r.dit, [`valider-annee valider ${AN} ok`]);
    const { fiche, copies } = await ecrites(m); assert.equal(copies.length, 1); assert.equal(fiche.cle, copies[0]); assert.deepEqual([fiche.jour, fiche.auteur], ['2032-02-06', 'utilisateur']);
    assert.deepEqual(fiche.papiers, p.c.papiers, 'papiers de la page, tels quels'); assert.deepEqual(r.c.papiers, p.c.papiers); if (attendus) assert.deepEqual([p.c.papiers.nombre, p.c.papiers.montant], [3, 2703]); else assert.deepEqual([fiche.papiers.mesure, fiche.papiers.nombre], ['non-mesure', null]); // inventé
    const a = await page(m); assert.deepEqual([a.s, a.c.etat, a.c.valide_le, a.c.lignes.total, 'calcul' in a.c], [200, 'valide', '2032-02-06', p.c.lignes.total, false]);
    assert.deepEqual((/** @type {any} */ (await etatGelLmnp(m.faits, AN))).valide.journal.ecritures, m.x.v.journal.ecritures);
  }
});

test('VCL-2 : des points bloquent, contrôle trop vieux ou non lu, année pas finie, journal absent ou à recalculer : 409, rien d\'écrit', async () => {
  const cas = /** @type {[string, (x: any) => void, string][]} */ ([['raison', (x) => { x.v.raisons.push({ code: 'liasse-perimee' }); }, 'pas-pret'], ['contrôle d\'avant-hier', (x) => { x.controle.le = '2032-02-03T05:40:00.000Z'; }, 'pas-pret'], ['contrôle absent', (x) => { x.controle = null; }, 'pas-pret'],
    ['solde faux', (x) => { x.v.journal.controles_banque.soldes[0].egal = false; }, 'pas-pret'], ['à recalculer', (x) => { x.v.sources.versions = ['x']; }, 'pas-pret'], ['journal absent', (x) => { x.v = null; }, 'pas-calcule'], ['journal en erreur', (x) => { x.v.erreur = 'lecture-ratee'; }, 'journal-en-erreur'], ['cases d\'un autre calcul', (x) => { x.cases.calcul = 'd'.repeat(64); }, 'a-recalculer'], ['comparaison absente', (x) => { x.comp = null; }, 'pas-pret']]);
  for (const [nom, f, code] of cas) await refuse(await mondePret(f), {}, [409, code], nom);
  await refuse(await mondePret((x) => { x.controle.le = '2031-12-30T05:40:00.000Z'; }), { maintenant: new Date('2031-12-30T12:00:00Z') }, [409, 'pas-pret'], 'année pas finie');
});

test('VCL-3 : autre calcul que celui affiché : 409, rien d\'écrit ; journal changé entre la copie et la fiche : 409, pas de fiche', async () => {
  await refuse(await mondePret(), { corps: { ...CORPS, calcul: 'd'.repeat(64) } }, [409, 'journal-change']);
  for (const [nom, change, code] of /** @type {[string, (m: any) => Promise<any>, string][]} */ ([['nouveau journal', async (m) => { const d = 'd'.repeat(64); await m.depot.etatEcrire(CLES(AN)[0], { ...m.x.v, calcul: d }); await m.depot.etatEcrire(CLES(AN)[1], { ...m.x.comp, calcul: d }); await m.depot.etatEcrire(CLES(AN)[2], { ...m.x.cases, calcul: d }); }, 'journal-change'], ['trace annulée', (m) => m.depot.etatEcrire(`base-journal-controle:${AN}`, { an: AN, calcul: null, le: MAJ }), 'pas-pret'], ['liasse changée', (m) => m.depot.etatEcrire(`base-liasse:${AN}`, { maj: '2032-01-09T00:00:00Z' }), 'pas-pret']])) {
    const m = await mondePret(), ajouter = m.faits.ajouter; m.faits.ajouter = async (p) => { const r = await ajouter(p); await change(m); return r; };
    const r = await clic(m); assert.deepEqual([r.s, r.c.code], [409, code], nom); assert.equal((await ecrites(m)).fiche, null, nom);
  }
});

test('VCL-4 : deux fois, en même temps ou l\'un après l\'autre, sur un ou deux serveurs : une seule fiche, « déjà validée » à la même date ; autre calcul : 409', async () => {
  const m = await mondePret(), [a, b] = await Promise.all([clic(m), clic(m)]); assert.deepEqual([a, b].map((r) => [r.s, r.c.deja, r.c.valide_le]), [[200, false, '2032-02-06'], [200, true, '2032-02-06']]);
  const f = (await ecrites(m)).fiche, c = await clic(m, { maintenant: new Date('2032-02-08T10:00:00Z') }); assert.deepEqual([c.c.deja, c.c.valide_le], [true, '2032-02-06']); assert.deepEqual((await ecrites(m)).fiche, f);
  const d = await clic(m, { corps: { ...CORPS, calcul: 'd'.repeat(64) } }); assert.deepEqual([d.s, d.c.code], [409, 'deja-autre-calcul']);
  // autre serveur : sa fiche arrive juste avant la nôtre
  const n = await mondePret(), autre = await mondePret(); await clic(autre, { maintenant: new Date('2032-02-05T10:00:00Z') }); const sienne = await ecrites(autre), inserer = n.st.inserer.bind(n.st);
  n.st.inserer = async (p) => { if (p.some(([k]) => k === FICHE)) await inserer([[sienne.copies[0], (await autre.st.lire(sienne.copies)).get(sienne.copies[0])], [FICHE, sienne.fiche]]); return inserer(p); };
  const e = await clic(n); assert.deepEqual([e.s, e.c.deja, e.c.valide_le], [200, true, '2032-02-05']); assert.deepEqual((await ecrites(n)).fiche, sienne.fiche);
});

test('VCL-5 : journal vivant remplacé pendant la fiche : remis depuis la copie, « validée » ; remise ratée : 503 « à vérifier », puis retentée au clic suivant', async () => {
  const faux = async (/** @type {any} */ m) => { const v = copie(m.x.v); v.journal.ecritures[0].lignes[0].debit += 1; await m.depot.etatEcrire(CLES(AN)[0], v); };
  const m = await mondePret(), ins = m.st.inserer.bind(m.st); m.st.inserer = async (p) => { const r = await ins(p); if (p.some(([k]) => k === FICHE)) await faux(m); return r; };
  const r = await clic(m); assert.deepEqual([r.s, r.c.deja], [200, false]); assert.deepEqual((await m.depot.etatLire(CLES(AN)[0])).journal.ecritures, m.x.v.journal.ecritures);
  const n = await mondePret(), ins2 = n.st.inserer.bind(n.st); let panne = true; n.st.inserer = async (p) => { const x = await ins2(p); if (p.some(([k]) => k === FICHE)) await faux(n); return x; };
  const ferme = { porte: (() => { let i = 0; return async () => { if (i++ && panne) throw new Error('fermée'); }; })() };
  const s = await clic(n, ferme); assert.deepEqual([s.s, s.c.code], [503, 'a-verifier']); panne = false; const t = await clic(n, ferme); assert.deepEqual([t.s, t.c.deja], [200, true]); assert.equal((await page(n)).c.etat, 'valide');
});

test('VCL-6 : pannes : lecture, porte, copie, fiche, relecture : jamais « validée » à tort ; réponse perdue mais fiche écrite : « validée »', async () => {
  const casse = async (/** @type {(m: any) => void} */ f) => { const m = await mondePret(); f(m); return m; }, X = async () => { throw new Error('secret'); };
  const l = await clic(await casse((m) => { m.depot.etatLire = X; if (m.depot.etatPlusieurs) m.depot.etatPlusieurs = X; })); assert.deepEqual([l.s, l.c.code], [503, 'base']); assert.doesNotMatch(JSON.stringify([l.c, l.dit]), /secret/);
  await refuse(await mondePret(), { porte: X }, [423, 'sauvegarde']);
  await refuse(await casse((m) => { m.faits.ajouter = X; }), {}, [503, 'ecriture-ratee'], 'copie');
  const seule = (/** @type {any} */ m, /** @type {(p: any, ins: any) => Promise<any>} */ g) => { const ins = m.st.inserer.bind(m.st); m.st.inserer = async (/** @type {any} */ p) => (p.some(([k]) => k === FICHE) ? g(p, ins) : ins(p)); };
  const m = await casse((x) => seule(x, X)), r = await clic(m); assert.deepEqual([r.s, r.c.code], [503, 'ecriture-ratee']); assert.deepEqual([(await ecrites(m)).fiche, (await page(m)).c.etat], [null, 'pret'], 'copie seule : ne veut rien dire');
  const p = await clic(await casse((x) => seule(x, async (q, ins) => { await ins(q); throw new Error('réponse perdue'); }))); assert.deepEqual([p.s, p.c.deja], [200, false]);
  const v = await casse((x) => seule(x, async (q, ins) => { const z = await ins(q), lire = x.faits.lire; x.faits.lire = async () => { x.faits.lire = lire; throw new Error('x'); }; return z; })), s = await clic(v); assert.deepEqual([s.s, s.c.code], [503, 'a-verifier']); assert.equal((await page(v)).c.etat, 'valide', 'la page dit la vérité');
});

test('VCL-7 : pas de session, clé de robot, cookie abîmé : 401 ; autre site : 403 ; corps faux : 400 ; aucune lecture, rien d\'écrit', async () => {
  const m = await mondePret(), muet = { depot: new Proxy({}, { get: () => () => { throw new Error('lu'); } }), faits: new Proxy({}, { get: () => () => { throw new Error('lu'); } }) }, R = (/** @type {any} */ o, /** @type {[number, string]} */ a, nom = '') => refuse(m, { ...muet, ...o }, a, nom);
  await R({ connecte: false }, [401, 'login']); await R({ connecte: 'abîmé' }, [401, 'login']); await R({ isLoggedIn: undefined }, [401, 'login']); await R({ connecte: false, tetes: { authorization: 'Bearer x' } }, [401, 'login']);
  for (const [nom, tetes] of Object.entries({ 'autre hôte': { origin: 'https://autre.test' }, 'origine absente': { origin: undefined }, 'origine nulle': { origin: 'null' }, 'même site, autre hôte': { 'sec-fetch-site': 'same-site' }, 'autre site': { 'sec-fetch-site': 'cross-site' }, 'hôte absent': { host: undefined } })) await R({ tetes }, [403, 'autre-site'], nom);
  for (const t of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonx']) await R({ tetes: { 'content-type': t } }, [400, 'demande-illisible'], String(t));
  for (const corps of [null, [], 'x', '{', {}, { ...CORPS, plus: 1 }, { e: 'lmnp', an: AN }, { ...CORPS, an: String(AN) }, { ...CORPS, an: 1999 }, { ...CORPS, calcul: 'abc' }, { ...CORPS, calcul: 'C'.repeat(64) }, { ...CORPS, e: 7 }]) await R({ corps }, [400, 'demande-illisible'], JSON.stringify(corps));
  await R({ flux: 'x'.repeat(1025) }, [400, 'demande-illisible'], 'trop grand'); await R({ tetes: { 'content-length': '5000' } }, [400, 'demande-illisible']); for (const e of ['fci', 'inconnue', '__proto__']) await R({ corps: { ...CORPS, e } }, [400, 'societe'], e);
  assert.equal((await route(m, { method: 'PUT' })).s, 405);
  const f = await clic(await mondePret(), { flux: JSON.stringify(CORPS), tetes: { 'content-type': 'application/json; charset=utf-8', 'sec-fetch-site': undefined } }); assert.equal(f.s, 200, 'corps en flux, navigateur sans Sec-Fetch-Site');
});

test('VCL-8 : sauvegarde : copie et fiche rendues à l\'identique, remises = « validée » ; libellé masqué par la sauvegarde : 409 nommé ; fiche sans copie : jamais « pas validée »', async () => {
  const m = await mondePret(); await clic(m); const { fiche, copies } = await ecrites(m), c = (await m.st.lire(copies)).get(copies[0]);
  const st = stockageMemoire(), n = await mondePret(); await st.inserer([[copies[0], c], [FICHE, fiche]].map(([cle, valeur]) => [cle, copierEtat({ cle, valeur }).valeur])); assert.equal((await page({ ...n, st, faits: { ...n.faits, lire: creerFaits(st).lire } })).c.etat, 'valide');
  await refuse(await mondePret((x) => { x.v.journal.ecritures[0].lib = 'VIR CODE 4821'; }), {}, [409, 'copie-masquee']); // inventé
  const s = stockageMemoire(); await s.inserer([[FICHE, fiche]]); const x = { ...n, st: s, faits: { ...n.faits, lire: creerFaits(s).lire } }; assert.deepEqual([(await page(x)).s, (await clic(x)).c.code], [409, 'journal-valide-illisible']);
  const i = stockageMemoire(); await i.inserer([[FICHE, { version: 'x' }]]); const y = { ...n, st: i, faits: { ...n.faits, lire: creerFaits(i).lire } }; assert.equal((await clic(y)).c.code, 'journal-valide-illisible'); assert.deepEqual((await i.lire([FICHE])).get(FICHE), { version: 'x' }, 'jamais remplacée');
});

test('VCL-9 : journal de la taille réelle (environ 2 Mo) : validé et relu', async () => {
  const m = await mondePret(undefined, 4300), t = performance.now(), r = await clic(m), ms = performance.now() - t; assert.equal(r.s, 200, JSON.stringify(r.c));
  const { copies } = await ecrites(m), taille = JSON.stringify((await m.st.lire(copies)).get(copies[0])).length; assert.ok(taille > 1.9e6, `${taille} octets`); assert.ok(ms < 5000, `${Math.round(ms)} ms`); assert.equal((await page(m)).c.etat, 'valide');
});

test('VCL-10 : après la validation, le rangement de nuit ne range jamais un autre journal par-dessus', async () => {
  const m = await mondePret(); await clic(m); const avant = await Promise.all(CLES(AN).map((c) => m.depot.etatLire(c)));
  const r = await rangerJournalLmnp(AN, { depot: m.depot, faits: m.faits, porte: async () => {}, banque: async () => { throw new Error('x'); }, maintenant: () => '2032-02-07T00:00:00.000Z' });
  assert.equal(r.ok, false); assert.deepEqual(await Promise.all(CLES(AN).map((c) => m.depot.etatLire(c))), avant);
});
