// Lot sauvegarde-directe (22/12/2026) : sauvegarde de nuit lue par le relais Supabase, sans Vercel. Tout est inventé ici : clés tirées
// au hasard, fausse base, faux GitHub. Le relais testé est le fichier déposé chez Supabase (supabase/functions/sauvegarde/relais.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { relais, demande, TABLES, EMETTEUR } from '../supabase/functions/sauvegarde/relais.js';
import { pageSauvegarde, pageExport, compteTable, cleDe, TABLES_SAUVEGARDE, TABLES_EXPORT, PAGE } from '../api/_garde.js';
import { comparer } from '../scripts/comparer-voies.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const reglages = JSON.parse(lire('supabase/functions/sauvegarde/reglages.json'));
const DEPOT = JSON.parse(lire('config/profil.json')).depot;
const T = 1_800_000_000_000, S = T / 1000;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const autre = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
const b64 = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const bonnes = { iss: EMETTEUR, aud: 'mon-qg-sauvegarde', exp: S + 300, nbf: S - 10, repository: DEPOT, repository_id: reglages.depot_id, ref: 'refs/heads/main', job_workflow_ref: `${DEPOT}/.github/workflows/sauvegarde.yml@refs/heads/main`, event_name: 'schedule' };
const jeton = (/** @type {any} */ c = {}, { tete = {}, cle = privateKey } = {}) => {
  const p = { ...bonnes, ...c }, t = `${b64({ alg: 'RS256', kid: 'k1', ...tete })}.${b64(p)}`;
  return `${t}.${sign('RSA-SHA256', Buffer.from(t), cle).toString('base64url')}`;
};
const ENV = /** @type {Record<string, string>} */ ({ SUPABASE_URL: 'https://base.test', SUPABASE_SECRET_KEYS: '{"default":"cle-inventee"}' });

/** Fausse base : tables triées, « > », limite et total comme PostgREST. */
function base(/** @type {Record<string, any[]>} */ tables, { jwks = /** @type {any} */ ({ keys: [jwk] }), avant = (/** @type {string} */ _u) => /** @type {Response | null} */ (null) } = {}) {
  const vus = /** @type {{ url: string, init: any }[]} */ ([]);
  const f = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init = {}) => {
    if (url.startsWith(EMETTEUR)) { if (jwks instanceof Error) throw jwks; return Response.json(jwks); }
    vus.push({ url, init });
    const x = avant(url); if (x) return x;
    const u = new URL(url), table = u.pathname.split('/').pop() || '';
    if (u.pathname.endsWith('/rpc/qg_definitions')) return Response.json({ qg_x: 'texte' });
    if (!table) return Response.json({ definitions: { qg_taches: { properties: { id: {} } } }, paths: {} });
    const cle = cleDe(table), q = u.searchParams, tout = tables[table] || [];
    const min = (q.get(cle) || '').replace(/^gt\./, '');
    const l = tout.filter((r) => !min || String(r[cle]) > min).slice(0, Number(q.get('limit')));
    return new Response(JSON.stringify(l), { headers: init.headers.Prefer ? { 'content-range': `0-${l.length}/${tout.length}` } : {} });
  });
  return { f, vus };
}
const appel = (/** @type {any} */ f, /** @type {string} */ q, { j = jeton(), method = 'GET', env = ENV } = {}) => relais({ reglages, env: (n) => env[n], fetch: f, maintenant: () => T })(new Request('https://x.test/functions/v1/sauvegarde?' + q, { method, headers: { authorization: 'Bearer ' + j } }));
const id = (/** @type {number} */ n) => 'i' + String(n).padStart(5, '0');

test('réglages : ce dépôt, ce robot, sa branche ; tables, colonnes et pages égales à celles de l’appli', () => {
  assert.match(reglages.depot_id, /^\d{6,}$/);
  assert.ok(existsSync(new URL('../' + reglages.robot, import.meta.url)));
  assert.notEqual(reglages.destinataire, 'mon-qg', 'un jeton fait pour l’appli n’ouvre jamais la base');
  assert.deepEqual(Object.keys(TABLES).sort(), [...TABLES_SAUVEGARDE, ...Object.keys(TABLES_EXPORT)].sort());
  for (const [t, x] of Object.entries(TABLES)) assert.deepEqual(x, { cle: cleDe(t), ...(TABLES_EXPORT[t] || { select: '*', page: PAGE }) }, t);
  assert.match(lire('supabase/functions/sauvegarde/index.ts'), /relais\(\{ reglages, env/);
});

test('jeton : le bon passe ; chaque variante fausse est refusée en 401 sans détail, base jamais lue', async () => {
  const { f, vus } = base({ qg_taches: [{ id: 'a' }] });
  for (const c of [{}, { event_name: 'workflow_dispatch' }, { nbf: S + 60 }]) assert.equal((await appel(f, 'quoi=page&table=qg_taches', { j: jeton(c) })).status, 200);
  const bons = vus.length;
  const tr = jeton().split('.');
  const faux = {
    vide: '', illisible: 'a.b.c', 'autre clé': jeton({}, { cle: autre.privateKey }), 'clé inconnue': jeton({}, { tete: { kid: 'k2' } }), 'sans clé': jeton({}, { tete: { kid: undefined } }),
    HS256: jeton({}, { tete: { alg: 'HS256' } }), none: `${b64({ alg: 'none', kid: 'k1' })}.${tr[1]}.${tr[2]}`, 'contenu changé': `${tr[0]}.${b64({ ...bonnes, exp: S + 9999 })}.${tr[2]}`,
    émetteur: jeton({ iss: EMETTEUR + '/x' }), 'destinataire de l’appli': jeton({ aud: 'mon-qg' }), 'liste de destinataires': jeton({ aud: ['mon-qg-sauvegarde'] }),
    expiré: jeton({ exp: S }), 'sans fin': jeton({ exp: undefined }), 'fin en texte': jeton({ exp: String(S + 300) }), 'pas encore': jeton({ nbf: S + 61 }), 'sans début': jeton({ nbf: undefined }),
    dépôt: jeton({ repository: 'x/Mon-QG' }), 'n° de dépôt': jeton({ repository_id: '1' }), 'sans n°': jeton({ repository_id: undefined }), 'autre dépôt entier': jeton({ repository: 'x/y', repository_id: '2', job_workflow_ref: 'x/y/.github/workflows/sauvegarde.yml@refs/heads/main' }), 'sans dépôt': jeton({ repository: undefined, job_workflow_ref: 'undefined/.github/workflows/sauvegarde.yml@refs/heads/main' }), branche: jeton({ ref: 'refs/heads/recette' }),
    robot: jeton({ job_workflow_ref: `${DEPOT}/.github/workflows/recette.yml@refs/heads/main` }), 'robot d’une branche': jeton({ job_workflow_ref: bonnes.job_workflow_ref.replace('main', 'autre') }),
    déclencheur: jeton({ event_name: 'pull_request_target' }), 'sans déclencheur': jeton({ event_name: undefined })
  };
  for (const [nom, j] of Object.entries(faux)) {
    const r = await appel(f, 'quoi=page&table=qg_taches', { j });
    assert.equal(r.status, 401, nom); assert.deepEqual(await r.json(), { erreur: 'refusé' }, nom);
  }
  assert.equal(vus.length, bons, 'aucune lecture de la base');
});

test('clés de GitHub muettes ou illisibles : 503, jamais accepté ; clé inconnue : relue au plus une fois par minute', async () => {
  for (const jwks of [new Error('coupé'), {}, { keys: [] }]) {
    const { f, vus } = base({}, { jwks });
    assert.equal((await appel(f, 'quoi=page&table=qg_taches')).status, 503); assert.equal(vus.length, 0);
  }
  let n = 0, t = T;
  const { f } = base({ qg_taches: [{ id: 'a' }] });
  const r = relais({ reglages, env: (x) => ENV[x], maintenant: () => t, fetch: /** @type {any} */ ((/** @type {string} */ u, /** @type {any} */ i) => { if (u.startsWith(EMETTEUR)) n++; return f(u, i); }) });
  const va = (/** @type {string} */ j) => r(new Request('https://x.test/?quoi=page&table=qg_taches', { headers: { authorization: 'Bearer ' + j } })).then((x) => x.status);
  assert.deepEqual([await va(jeton()), await va(jeton()), n], [200, 200, 1]);
  assert.deepEqual([await va(jeton({}, { tete: { kid: 'z' } })), await va(jeton({}, { tete: { kid: 'y' } })), n], [401, 401, 1]);
  t += 61_000; await va(jeton({}, { tete: { kid: 'z' } })); assert.equal(n, 2);
});

test('demande : seulement quoi, table et apres, une fois chacun ; écriture refusée ; base jamais lue', async () => {
  const { f, vus } = base({});
  for (const q of ['', 'quoi=page', 'quoi=page&table=autre', 'quoi=page&table=constructor', 'quoi=toString', 'quoi=page&table=qg_taches&select=id', 'quoi=page&table=qg_taches&table=qg_etat', 'quoi=page&table=qg_taches&apres=a&apres=b',
    'quoi=page&table=qg_taches&limit=5', 'quoi=compte&table=qg_taches&apres=a', 'quoi=schema&table=qg_taches', 'quoi=definitions&x=1', 'quoi=sauvegarde-faite', `quoi=page&table=qg_taches&apres=${'a'.repeat(2001)}`])
    assert.equal((await appel(f, q)).status, 400, q);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) assert.equal((await appel(f, 'quoi=page&table=qg_taches', { method })).status, 405, method);
  assert.equal(vus.length, 0);
  assert.deepEqual(demande(new URLSearchParams('quoi=page&table=qg_etat')), { quoi: 'page', table: 'qg_etat', apres: '' });
});

test('base : une seule condition même avec & , accents ( ) = ; lecture seule ; total à la première page ; clé jamais en Bearer', async () => {
  const { f, vus } = base({ qg_etat: [{ cle: 'a' }, { cle: 'z' }] });
  const apres = 'é&id=eq.1,(b)=c&limit=9+ %';
  assert.equal((await appel(f, 'quoi=page&table=qg_etat')).status, 200);
  const r = await appel(f, new URLSearchParams({ quoi: 'page', table: 'qg_etat', apres }).toString());
  assert.equal((await r.json()).total, null);
  const u = new URL(vus[1].url);
  assert.deepEqual([...u.searchParams], [['select', '*'], ['order', 'cle.asc'], ['cle', 'gt.' + apres], ['limit', '1000']]);
  assert.equal(vus[0].init.headers.Prefer, 'count=exact'); assert.equal(vus[1].init.headers.Prefer, undefined);
  for (const v of vus) { assert.ok(!v.init.method); assert.equal(v.init.headers.apikey, 'cle-inventee'); assert.equal(v.init.headers.Authorization, undefined); }
  await appel(f, 'quoi=definitions');
  assert.deepEqual([vus[2].init.method, vus[2].init.body, new URL(vus[2].url).pathname], ['POST', '{}', '/rest/v1/rpc/qg_definitions'], 'seul POST : fonction de lecture, corps fixe');
  await appel(f, 'quoi=compte&table=qg_etat', { env: { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'vieille' } });
  assert.equal(vus[3].init.headers.Authorization, 'Bearer vieille', 'ancienne clé : les deux entêtes');
});

test('donnée absente ou base en panne : erreur, jamais une liste vide, jamais un texte de la base', async () => {
  const q = 'quoi=page&table=qg_taches';
  assert.equal((await appel(base({}).f, q, { env: {} })).status, 500);
  assert.equal((await appel(base({}).f, q, { env: { SUPABASE_URL: 'https://b.test', SUPABASE_SECRET_KEYS: 'illisible' } })).status, 500);
  for (const x of [new Response('secret inventé', { status: 404 }), new Response('secret inventé', { status: 500 }), new Response('[]')]) {
    const r = await appel(base({}, { avant: () => x }).f, q);
    assert.equal(r.status, 502); assert.doesNotMatch(await r.text(), /secret inventé/);
  }
  const mort = await appel(base({}, { avant: () => { throw new Error('secret inventé'); } }).f, q);
  assert.equal(mort.status, 502); assert.doesNotMatch(await mort.text(), /secret inventé/);
});

// ---------- Le robot (scripts/lire-base.mjs), pour de vrai : faux GitHub + relais + fausse base derrière un vrai serveur ----------
const D = {
  qg_taches: Array.from({ length: 2300 }, (_, i) => ({ id: id(i), titre: i === 7 ? 'mot de passe : Hunter2xyz' : 'Tâche é ' + i, meta: { n: i / 4 } })),
  qg_etat: [{ cle: 'a&b,é', valeur: 1 }, { cle: 'graph:jeton', valeur: 'x' }, { cle: 'zz', valeur: { a: [] } }],
  compta_releves: Array.from({ length: 1500 }, (_, i) => ({ empreinte: 'e' + String(i - (i === 1000 ? 1 : 0)).padStart(5, '0'), version_lecteur: String(i) })),
  qg_memoire: Array.from({ length: 450 }, (_, i) => ({ id: id(i), texte: 'x'.repeat(i < 3 ? 1_400_000 : 10) })),
  qg_dossiers: [], qg_questions: []
};
/** @type {any} */ let serveur; let port = 0;
/** @type {{ jetons: string[], relais: number, forcer: ((q: string, res: any) => boolean) | null }} */
const vu = { jetons: [], relais: 0, forcer: null };
before(async () => {
  const { f } = base(D), r = relais({ reglages, env: (n) => ENV[n], fetch: f, maintenant: () => T });
  serveur = createServer(async (req, res) => {
    const u = new URL(req.url || '', 'http://x');
    if (u.pathname === '/jeton') { vu.jetons.push(String(u.searchParams.get('audience'))); return res.end(JSON.stringify({ value: jeton({ jti: String(vu.jetons.length) }) })); }
    vu.relais++;
    if (vu.forcer && vu.forcer(u.search, res)) return;
    const x = await r(new Request('http://x' + req.url, { method: req.method, headers: { authorization: String(req.headers.authorization) } }));
    const corps = gzipSync(Buffer.from(await x.arrayBuffer()));
    res.writeHead(x.status, { 'content-type': 'application/json', 'content-encoding': 'gzip' }); res.end(corps);
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  port = serveur.address().port;
});
after(() => serveur.close());
/** @param {Record<string, string>} q @param {Record<string, string>} [plus] @returns {Promise<{ code: number, sortie: string, erreurs: string, j: any }>} */
const robot = (q, plus = {}) => new Promise((ok) => execFile(process.execPath, ['scripts/lire-base.mjs', ...Object.entries({ op: 'garde', ...q }).flatMap(([k, v]) => ['--data-urlencode', `${k}=${v}`])],
  { maxBuffer: 1 << 28, env: { PATH: process.env.PATH, QG_RELAIS: `http://127.0.0.1:${port}/`, ACTIONS_ID_TOKEN_REQUEST_URL: `http://127.0.0.1:${port}/jeton?v=1`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 't', LIRE_PAUSE: '0', ...plus } },
  (e, sortie, erreurs) => { let j = null; try { j = JSON.parse(sortie); } catch { /* échec attendu */ } ok({ code: e ? Number(e.code) : 0, sortie, erreurs, j }); }));
/** Ancienne voie : mêmes fonctions de l'appli, lecture faite par l'appli elle-même. */
async function parAppli(/** @type {() => Promise<any>} */ f) {
  const avant = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  globalThis.fetch = base(D).f; process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'x';
  try { return JSON.parse(JSON.stringify(await f())); } finally { globalThis.fetch = avant; for (const [n, v] of [['SUPABASE_URL', env.u], ['SUPABASE_SERVICE_KEY', env.k]]) if (v === undefined) delete process.env[/** @type {string} */ (n)]; else process.env[/** @type {string} */ (n)] = v; }
}

test('mêmes pages que l’ancienne voie, jusqu’à la fin : tables longues, empreinte à cheval, page coupée à 3 Mo, clé avec & , é', async () => {
  for (const [table, quoi, fonction] of /** @type {[string, string, any][]} */ ([['qg_taches', 'sauvegarde', pageSauvegarde], ['qg_etat', 'sauvegarde', pageSauvegarde], ['compta_releves', 'sauvegarde', pageSauvegarde], ['qg_dossiers', 'sauvegarde', pageSauvegarde], ['qg_memoire', 'export', pageExport]])) {
    let apres = '', lues = 0;
    for (let p = 0; ; p++) {
      assert.ok(p < 20, table);
      const n = await robot({ quoi, table, apres }), v = await parAppli(() => (quoi === 'export' ? fonction(table, apres) : fonction(table, apres, undefined, null)));
      assert.equal(n.code, 0, n.erreurs); assert.deepEqual(n.j, v, `${table} page ${p}`);
      lues += n.j.lues; if (n.j.fin) break; apres = String(n.j.dernier);
    }
    assert.equal(lues, /** @type {any} */ (D)[table].length, table);
  }
  assert.deepEqual((await robot({ quoi: 'compte', table: 'qg_taches' })).j, await parAppli(() => compteTable('qg_taches')));
  assert.deepEqual((await robot({ quoi: 'schema' })).j, { tables: { qg_taches: ['id'] }, fonctions: {} });
  assert.deepEqual((await robot({ quoi: 'definitions' })).j, { qg_x: 'texte' });
  assert.ok(new Set(vu.jetons).size === 1 && vu.jetons[0] === 'mon-qg-sauvegarde', 'jeton demandé pour le relais seulement');
  assert.equal(vu.jetons.length, vu.relais, 'un jeton neuf par appel');
});

test('secret : masqué dans la sortie, absent du journal ; sa place va dans le fichier CASES ; octets reçus notés', async () => {
  const d = mkdtempSync(tmpdir() + '/sd-'), r = await robot({ quoi: 'sauvegarde', table: 'qg_taches', apres: '' }, { CASES: d + '/cases.jsonl', OCTETS: d + '/octets.txt' });
  assert.equal(r.j.masquees, 1); assert.doesNotMatch(r.sortie + r.erreurs, /Hunter2xyz/);
  const c = JSON.parse(readFileSync(d + '/cases.jsonl', 'utf8'));
  assert.deepEqual([c.table, c.id, c.champ], ['qg_taches', id(7), 'titre']); assert.doesNotMatch(JSON.stringify(c), /Hunter/);
  const n = Number(/^page qg_taches (\d+)\n(?:page qg_etat \d+\n)?$/.exec(readFileSync(d + '/octets.txt', 'utf8'))?.[1]); // 2e ligne : la liste des textes relus, demandée une fois
  assert.ok(n > 0 && n < 100_000, 'octets compressés : ' + n);
});

test('pannes : saturé, coupé, illisible = redemandé puis réussi ; toujours en panne = échec, jamais le contenu au journal', async () => {
  const q = { quoi: 'sauvegarde', table: 'qg_etat', apres: '' };
  const suite = (/** @type {((res: any) => void)[]} */ l) => { let i = 0; vu.forcer = (_q, res) => { const f = l[i++]; if (!f) return false; f(res); return true; }; };
  const code = (/** @type {number} */ c) => (/** @type {any} */ res) => { res.writeHead(c, { 'retry-after': '0' }); res.end('SECRET-INVENTE'); };
  try {
    suite([code(429), code(546), (res) => res.end('{"total":3,"lignes":[{"cle":"SECRET-INVENTE"'), (res) => { res.writeHead(200, { 'content-length': '99' }); res.write('SECRET-INVENTE'); setTimeout(() => res.destroy(), 20); }, code(503)]);
    const r = await robot(q);
    assert.equal(r.code, 0, r.erreurs); assert.equal(r.j.lues, 3);
    assert.match(r.erreurs, /HTTP 429[\s\S]*HTTP 546[\s\S]*illisible[\s\S]*coupée[\s\S]*HTTP 503/); assert.doesNotMatch(r.erreurs, /SECRET/);
    for (const [c, essais] of [[503, 6], [401, 3], [400, 1], [404, 1]]) {
      const avant = vu.relais; vu.forcer = (_q, res) => { code(c)(res); return true; };
      const x = await robot(q);
      assert.deepEqual([x.code, x.sortie, vu.relais - avant], [1, '', essais], 'HTTP ' + c); assert.doesNotMatch(x.erreurs, /SECRET/);
    }
    vu.forcer = (_q, res) => { res.end('{"total":null,"lignes":[]}'); return true; };
    assert.match((await robot(q)).erreurs, /total non compté/);
    vu.forcer = (_q, res) => { res.end('{"total":3}'); return true; };
    assert.match((await robot(q)).erreurs, /page sans lignes/);
  } finally { vu.forcer = null; }
  assert.match((await robot({ quoi: 'sauvegarde', table: 'qg_questions' })).erreurs, /0 ligne dans la base, pas prévu/);
  const sans = await robot(q, { ACTIONS_ID_TOKEN_REQUEST_URL: '' });
  assert.equal(sans.code, 1); assert.match(sans.erreurs, /hors du robot/);
  assert.equal((await robot({ quoi: 'sauvegarde', table: 'autre' })).code, 1);
});

test('comparaison des deux voies : même contenu dans un autre ordre = identique ; ligne changée, en moins ou en double = écart', () => {
  const a = [{ id: 1, t: 'é' }, { id: 2 }];
  assert.equal(comparer(a, [a[1], a[0]]).pareil, true);
  assert.deepEqual(comparer(a, [{ id: 1, t: 'e' }, { id: 2 }]).ecarts, [1, 1]);
  assert.equal(comparer(a, [a[0]]).pareil, false); assert.equal(comparer(a, [...a, a[0]]).pareil, false);
});

test('dimanche, « sans_export » : copie ordinaire à la main ; sans la case, vide ou autre valeur : export gardé ; un autre jour : aucun effet', () => {
  const y = lire('.github/workflows/sauvegarde.yml'), i = y.indexOf('- name: Jour de l'), etape = y.slice(i, y.indexOf('\n      - ', i));
  const jour = (/** @type {string} */ quand, /** @type {Record<string, string>} */ env = {}) => {
    const f = mkdtempSync(tmpdir() + '/j-') + '/o', p = spawnSync('bash', ['-e', '-c', etape.split('run: |\n')[1]], { encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_OUTPUT: f, MAINTENANT: String(Date.parse(quand) / 1000), ...env } });
    assert.equal(p.status, 0); return [readFileSync(f, 'utf8').trim(), /export du dimanche sauté à la demande/.test(p.stdout)];
  };
  const DIM = '2026-12-27T08:00:00Z', LUN = '2026-12-28T08:00:00Z';
  assert.deepEqual(jour(DIM, { SANS_EXPORT: 'true' }), ['dimanche=0', true]);
  for (const v of ['', 'false', 'oui', 'TRUE']) assert.deepEqual(jour(DIM, { SANS_EXPORT: v }), ['dimanche=1', false], v);
  assert.deepEqual(jour(DIM), ['dimanche=1', false], 'nuit prévue ou relancée : aucune case');
  assert.deepEqual([jour(LUN, { SANS_EXPORT: 'true' }), jour(LUN)], [['dimanche=0', false], ['dimanche=0', false]]);
  assert.match(etape, /env:\n\s+SANS_EXPORT: \$\{\{ inputs\.sans_export \}\}/);
  assert.match(y, /\n {6}sans_export:\n {8}description: .*\n {8}type: boolean\n {8}default: false\n/);
});

test('robot : lectures par le relais, ancienne voie au choix ; appli en pause = avertissement ; export le dimanche de Paris', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.match(y, /LIRE: \$\{\{ inputs\.voie == 'mon-qg' && 'bash scripts\/lire-qg\.sh' \|\| 'node scripts\/lire-base\.mjs' \}\}/);
  assert.deepEqual([...y.matchAll(/\$LIRE .*?quoi=([\w-]+)/g)].map((m) => m[1]).sort(), ['compte', 'compte', 'definitions', 'export', 'sauvegarde', 'schema']);
  const etape = (/** @type {string} */ nom) => { const i = y.indexOf('- name: ' + nom); assert.ok(i > 0, nom); return y.slice(i, y.indexOf('\n      - ', i)); };
  assert.match(etape('Export complet'), /if: always\(\) && steps\.copie\.outcome == 'success' && \(steps\.jour\.outputs\.dimanche == '1' \|\| inputs\.export \|\| inputs\.allegement\)/);
  const script = (/** @type {string} */ nom) => etape(nom).split('run: |\n')[1];
  const jour = (/** @type {string} */ quand) => { const f = mkdtempSync(tmpdir() + '/j-') + '/o'; assert.equal(spawnSync('bash', ['-e', '-c', script('Jour de l')], { env: { PATH: process.env.PATH, GITHUB_OUTPUT: f, MAINTENANT: String(Date.parse(quand) / 1000) } }).status, 0); return readFileSync(f, 'utf8').trim(); };
  assert.deepEqual(['2026-12-26T23:30:00Z', '2026-12-27T01:41:00Z', '2026-12-27T23:30:00Z', '2027-07-03T22:30:00Z', '2026-12-26T22:30:00Z'].map(jour), ['dimanche=1', 'dimanche=1', 'dimanche=0', 'dimanche=1', 'dimanche=0']);
  // appli en pause, puis réponse « ok: false », puis bonne : jamais rouge ; averti dans les deux premiers cas
  const noter = (/** @type {string} */ faux) => spawnSync('bash', ['-e', '-c', script('Noter la sauvegarde').replace(/bash scripts\/lire-qg\.sh [^|]*/, faux + ' ')], { encoding: 'utf8' });
  for (const [faux, averti] of /** @type {[string, boolean][]} */ ([['false', true], [`echo '{"ok":false}'`, true], [`echo '{"ok":true,"quand":"x"}'`, false]])) { const r = noter(faux); assert.equal(r.status, 0, faux); assert.equal(r.stdout.includes('::warning::'), averti, faux); }
});
