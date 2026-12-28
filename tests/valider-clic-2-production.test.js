// Lot valider-clic-2 : la validation par le vrai handler de api/home.js, avec les branchements de production (dépôt, faits, stockage, porte,
// session) : rien n'est injecté ; seul fetch rend une base imitée. Seul réglage changé : les intermédiaires du juge, comme monde-valider.mjs.
import { after, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { cleFin, cleJeu } from '../api/_faits.js';
import { cleValidation } from '../compta/preuves/journal-fige.js';
import { REGLAGES } from '../compta/preuves/journal-validable.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { CLES, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { AN, CALCUL, MAINTENANT, MAJ, PF, mondePret } from './aide-calcul/monde-valider.mjs';

const req = createRequire(import.meta.url), base = new Map(), ecrits = /** @type {any[]} */ ([]), FICHE = cleValidation('LMNP', AN), MDP = 'essai-invente', garde = { fetch: globalThis.fetch, env: { ...process.env }, log: console.log, warn: console.warn, inter: REGLAGES.journaux.lmnp.intermediaires }; // inventé
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
/** base PostgREST imitée : lecture par clé(s) ou préfixe, ajout avec la règle demandée par « Prefer » */
async function fauxFetch(/** @type {any} */ url, /** @type {any} */ init = {}) {
  const u = new URL(String(url)); assert.equal(u.host, 'base.test', 'aucun autre service'); assert.equal(u.pathname, '/rest/v1/qg_etat'); const rendre = (/** @type {any} */ x) => new Response(JSON.stringify(x), { status: 200 });
  if ((init.method || 'GET') === 'POST') {
    const lignes = JSON.parse(init.body), p = String(init.headers.Prefer || ''), faites = []; ecrits.push({ cles: lignes.map((/** @type {any} */ l) => l.cle), p });
    for (const l of lignes) if (!base.has(l.cle) || p.includes('merge-duplicates')) { base.set(l.cle, l); faites.push(l); }
    return rendre(p.includes('representation') ? faites : []);
  }
  assert.equal(init.method || 'GET', 'GET'); const f = u.searchParams.getAll('cle'); let l = [...base.values()].sort((a, b) => (a.cle < b.cle ? -1 : 1));
  for (const c of f) { const i = c.indexOf('.'), op = c.slice(0, i), v = c.slice(i + 1); if (op === 'eq') l = l.filter((x) => x.cle === v); else if (op === 'in') { const s = new Set(JSON.parse(`[${v.slice(1, -1)}]`)); l = l.filter((x) => s.has(x.cle)); } else if (op === 'like') l = l.filter((x) => x.cle.startsWith(v.slice(0, -1))); else if (op === 'gt') l = l.filter((x) => x.cle > v); else throw new Error(`filtre ${op}`); }
  return rendre(l.slice(Number(u.searchParams.get('offset') || 0)).slice(0, Number(u.searchParams.get('limit') || 1000)));
}
/** @type {any} */ let home;
before(async () => {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_KEY: 'x', APP_PASSWORD: MDP, NOTION_TOKEN: 'x' }); globalThis.fetch = /** @type {any} */ (fauxFetch); REGLAGES.journaux.lmnp.intermediaires = PF.journaux.lmnp.intermediaires; // même objet que config/journal-entites.json : l'empreinte des réglages le suit, plus bas
  const jeux = /** @type {[string, any][]} */ ([['classement', { lignes: [] }], ['releves', {}]]).map(([mot, v]) => [mot, cleJeu(mot, AN, v), v]);
  const m = await mondePret((x) => { x.v.sources = JSON.parse(JSON.stringify(x.v.sources).replaceAll('"k1"', JSON.stringify(jeux[0][1])).replaceAll('"k2"', JSON.stringify(jeux[1][1])));
    x.v.sources.reglages_sha = sourcesComparees({ cl: null, verdicts: {}, choix: null, libelles: {}, cfgClassement: req('../config/classement.json'), cfg: REGLAGES.journaux.lmnp, biensConnus: BIENS_LMNP }).reglages_sha; });
  const poser = (/** @type {string} */ cle, /** @type {any} */ valeur) => base.set(cle, { cle, valeur: copie(valeur), maj: MAJ });
  for (const c of [...CLES(AN), `base-journal-controle:${AN}`, `base-liasse:${AN}`, `base-banque:${AN}`, `base-verdicts:${AN}`, `base-liens:${AN}`]) { const v = await m.depot.etatLire(c); if (v) poser(c, v); }
  for (const [mot, cle, v] of jeux) { poser(cle, v); poser(cleFin(mot, AN, new Date(MAJ)), { jeu: cle, version_code: 'x' }); }
  poser('sauvegarde', { quand: new Date(MAINTENANT.getTime() - 3600000).toISOString() });
  home = (await import('../api/home.js')).default;
});
after(() => { mock.timers.reset(); globalThis.fetch = garde.fetch; REGLAGES.journaux.lmnp.intermediaires = garde.inter; for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'APP_PASSWORD', 'NOTION_TOKEN']) if (garde.env[k] === undefined) delete process.env[k]; else process.env[k] = garde.env[k]; });
const SESSION = `qg_session=${crypto.createHmac('sha256', MDP).update('mon-qg-session-v1').digest('hex')}`;
async function appel(/** @type {string} */ method, { cookie = SESSION, body = /** @type {any} */ (undefined) } = {}) {
  const r = /** @type {any} */ ({ tete: {} }), res = { statusCode: 200, headersSent: false, setHeader: (/** @type {string} */ k, /** @type {any} */ v) => { r.tete[k] = v; }, getHeader: () => undefined, status(/** @type {number} */ s) { this.statusCode = s; return this; }, json(/** @type {any} */ x) { r.c = copie(x); r.s = this.statusCode; }, end(/** @type {any} */ x) { if (r.s === undefined) { r.s = this.statusCode; r.c = x ? JSON.parse(String(x)) : null; } }, on() {}, once() {}, writeHead(/** @type {number} */ s) { this.statusCode = s; } };
  console.log = console.warn = () => {};
  try { await home({ url: `/api/home?op=valider-annee&e=lmnp&an=${AN}`, method, query: { op: 'valider-annee', e: 'lmnp', an: String(AN) }, headers: { host: 'qg.test', origin: 'https://qg.test', 'content-type': 'application/json', cookie }, body, on() {} }, res); } finally { console.log = garde.log; console.warn = garde.warn; }
  return r;
}
test('VC2-4 : api/home.js, branchements de production : « prêt », sans session 401, sauvegarde vieille 423, validation 200, « valide » ; ajout sans écrasement', async () => {
  const corps = { e: 'lmnp', an: AN, calcul: CALCUL }, p = await appel('GET'); assert.deepEqual([p.s, p.c.etat, p.c.calcul], [200, 'pret', CALCUL], JSON.stringify(p.c).slice(0, 600));
  const n = await appel('POST', { cookie: '', body: corps }); assert.deepEqual([n.s, n.c.code, ecrits.length], [401, 'login', 0]);
  const s = base.get('sauvegarde'); base.set('sauvegarde', { ...s, valeur: { quand: '2032-01-01T00:00:00.000Z' } }); const v = await appel('POST', { body: corps }); assert.deepEqual([v.s, v.c.code, ecrits.length], [423, 'sauvegarde', 0]); base.set('sauvegarde', s);
  const r = await appel('POST', { body: corps }); assert.deepEqual([r.s, r.c.deja, r.c.valide_le], [200, false, '2032-02-06'], JSON.stringify(r.c)); assert.deepEqual(ecrits.map((x) => [x.cles.length, /^(jeu:journal-lmnp:|journal-valide:lmnp:)/i.test(x.cles[0]), x.p.includes('ignore-duplicates')]), [[1, true, true], [1, true, true]]); assert.equal(ecrits[1].cles[0], FICHE);
  const a = await appel('GET'); assert.deepEqual([a.s, a.c.etat, a.c.valide_le], [200, 'valide', '2032-02-06']); assert.equal(ecrits.length, 2, 'lire n’écrit rien');
});
