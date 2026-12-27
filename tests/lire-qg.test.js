// 22/12/2026 (panne du 22/12, passage 44) : « Sauvegarde de la base » s'est arrêtée à « Export complet lisible » sur une seule
// réponse qui n'était pas du JSON (« jq: parse error … line 1, column 9 »). scripts/lire-qg.sh redemande, ne rend qu'une
// réponse entière, et dit la cause (code HTTP) s'il échoue pour de bon.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const OIDC = 'ACTIONS_ID_TOKEN_REQUEST_'; // variables données par GitHub Actions
const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/** Lance scripts/lire-qg.sh contre un faux GitHub (/jeton) et un faux Mon QG (/qg). La dernière réponse de chaque liste est répétée ;
 * « coupe » = réponse interrompue en route. @param {{ options?: string[], entree?: string, pause?: string, site?: string, jeton?: [number, string][], qg?: [number, string, string?][] }} o */
async function lancer({ options = [], entree = '', pause = '0', site = '', jeton = [[200, '{"value":"jeton-valable"}']], qg = [[200, '{"lignes":[1],"fin":true}']] }) {
  const vus = { jeton: /** @type {any[]} */ ([]), qg: /** @type {any[]} */ ([]) };
  const srv = http.createServer((q, r) => {
    const quoi = String(q.url).startsWith('/jeton') ? 'jeton' : 'qg', liste = /** @type {any[]} */ (quoi === 'jeton' ? jeton : qg);
    const [c, t, coupe] = liste[Math.min(vus[quoi].length, liste.length - 1)];
    const vu = { url: q.url, auth: q.headers.authorization, methode: q.method, corps: '' };
    q.on('data', (d) => { vu.corps += d; }); vus[quoi].push(vu);
    if (coupe === 'muet') return; // ne répond jamais
    if (coupe) { r.writeHead(c, { 'Content-Length': String(t.length + 50) }); r.write(t, () => setTimeout(() => r.destroy(), 30)); return; }
    r.writeHead(c); r.end(t);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  const base = `http://127.0.0.1:${/** @type {any} */ (srv.address()).port}`;
  const p = spawn('bash', [new URL('../scripts/lire-qg.sh', import.meta.url).pathname, ...options, '--data-urlencode', 'quoi=export', '--data-urlencode', 'apres=a b&c'], {
    env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', QG_URL: base + '/qg', [OIDC + 'URL']: base + '/jeton?v=1', [OIDC + 'TOKEN']: 'demande', LIRE_PAUSE: pause, QG_SITE: site || base } });
  p.stdin.end(entree);
  let sortie = '', erreur = '';
  p.stdout.on('data', (d) => { sortie += d; }); p.stderr.on('data', (d) => { erreur += d; });
  const code = await new Promise((ok) => p.on('close', ok));
  srv.closeAllConnections(); srv.close();
  return { code, sortie, erreur, vus };
}
const REPONSE = '{"lignes":[1],"fin":true}';

test('une liste JSON est une réponse valable (textes des fonctions), un simple texte JSON non', async () => {
  assert.equal((await lancer({ qg: [[200, '"texte"'], [200, '[{"nom":"f"}]']] })).sortie, '[{"nom":"f"}]');
});

test('premier essai bon : un jeton pour mon-qg, une lecture, réponse rendue telle quelle', async () => {
  const r = await lancer({});
  assert.deepEqual([r.code, r.sortie, r.erreur, r.vus.jeton.length, r.vus.qg.length], [0, REPONSE, '', 1, 1]);
  assert.deepEqual([r.vus.jeton[0].url, r.vus.jeton[0].auth], ['/jeton?v=1&audience=mon-qg', 'bearer demande']);
  assert.deepEqual([new URL(r.vus.qg[0].url, 'http://x').searchParams.get('apres'), r.vus.qg[0].auth], ['a b&c', 'Bearer jeton-valable']);
});

test('panne du 22/12 : jeton illisible (500, texte en 200, sans valeur), puis bon : redemandé, le robot continue', async () => {
  const r = await lancer({ jeton: [[500, 'Internal Server Error'], [200, 'upstream connect error'], [200, '{"message":"rien"}'], [200, '{"value":"jeton-valable"}']] });
  assert.deepEqual([r.code, r.sortie, r.vus.jeton.length, r.vus.qg.length], [0, REPONSE, 4, 1]);
  assert.match(r.erreur, /jeton GitHub.*HTTP 500/);
});

test('réponse de Mon QG en erreur, pas en JSON ou coupée en route : redemandée, jamais collée à la suivante', async () => {
  const r = await lancer({ qg: [[500, '{"ok":false}'], [200, 'Internal Server Error'], [200, '{"lignes":[', 'coupe'], [200, REPONSE, 'coupe'], [200, REPONSE]] });
  assert.deepEqual([r.code, r.sortie, r.vus.qg.length], [0, REPONSE, 5]);
  assert.match(r.erreur, /coupé/);
});

test('vraie panne : échec après 6 essais, code HTTP dit, rien sur la sortie, texte de la réponse jamais recopié', async () => {
  const r = await lancer({ qg: [[503, 'texte-prive']] });
  assert.deepEqual([r.code, r.sortie, r.vus.qg.length], [1, '', 6]);
  assert.match(r.erreur, /quoi=export.*Mon QG.*HTTP 503/, 'quelle lecture, quel code');
  assert.ok(!r.erreur.includes('a b&c'), 'clé lue jamais au journal');
  assert.ok(!r.erreur.includes('texte-prive') && !r.erreur.includes('jeton-valable'));
});

// ---- lot reprise-1 : trois façons de redemander, un test par cas
const OK = '{"ok":true}';
test('écriture sans effet double : 503 et coupure redemandés ; délai dépassé jamais (le serveur travaille peut-être encore)', async () => {
  const a = await lancer({ options: ['--ecrit'], qg: [[503, 'x'], [200, '{"ok"', 'coupe'], [200, OK]] });
  assert.deepEqual([a.code, a.sortie, a.vus.qg.length], [0, OK, 3]);
  assert.match(a.erreur, /::warning::.*réussi après un essai raté/, 'dit : la réponse du premier essai est perdue');
  const b = await lancer({ options: ['--ecrit', '--delai', '1'], qg: [[200, '', 'muet'], [200, OK]] });
  assert.deepEqual([b.code, b.sortie, b.vus.qg.length], [28, '', 1]);
  const c = await lancer({ options: ['--delai', '1'], qg: [[200, '', 'muet'], [200, OK]] });
  assert.deepEqual([c.code, c.sortie, c.vus.qg.length], [0, OK, 2], 'lecture : redemandée');
});

test('effet double possible : parti puis raté = plus jamais redemandé ; jeton raté = redemandé, appel jamais fait sans jeton', async () => {
  for (const q of /** @type {any[]} */ ([[503, 'x'], [200, 'illisible'], [200, OK, 'coupe']])) {
    const r = await lancer({ options: ['--une-fois'], qg: [q, [200, OK]] });
    assert.deepEqual([r.code, r.sortie, r.vus.qg.length], [1, '', 1], JSON.stringify(q));
  }
  const j = await lancer({ options: ['--une-fois'], jeton: [[200, ''], [200, '{"value":"jeton-valable"}']], qg: [[200, OK]] });
  assert.deepEqual([j.code, j.vus.jeton.length, j.vus.qg.length], [0, 2, 1]);
});

test('connexion refusée : l’appel n’est jamais parti, redemandé même « une fois »', async () => {
  const r = await lancer({ options: ['--une-fois', '--sans-jeton', '--essais', '3', '--chemin', '/x'], site: 'http://127.0.0.1:9' });
  assert.equal(r.code, 1); assert.match(r.erreur, /essai 3 sur 3/);
});

test('401 (autre branche, clé GitHub illisible un instant) : jeton neuf, 3 essais au plus ; 403, 404 : arrêt au premier', async () => {
  const r = await lancer({ options: ['--une-fois'], qg: [[401, '{"error":"refusé"}'], [200, OK]] });
  assert.deepEqual([r.code, r.vus.jeton.length, r.vus.qg.length], [0, 2, 2]);
  assert.equal((await lancer({ qg: [[401, '{}']] })).vus.qg.length, 3);
  for (const c of [403, 404]) assert.equal((await lancer({ qg: [[c, '{}']] })).vus.qg.length, 1, String(c));
});

test('« ok: false » lisible : rendu tel quel, jamais redemandé ; « indisponible » : redemandé, puis rendu tel quel', async () => {
  const non = '{"ok":false,"rates":["écran"]}', ind = '{"ok":false,"message":"connexion OneDrive indisponible"}';
  let r = await lancer({ qg: [[200, non], [200, OK]] }); assert.deepEqual([r.code, r.sortie, r.vus.qg.length], [0, non, 1]);
  r = await lancer({ options: ['--ecrit'], qg: [[200, ind], [200, OK]] }); assert.deepEqual([r.sortie, r.vus.qg.length], [OK, 2]);
  r = await lancer({ options: ['--essais', '2'], qg: [[200, ind]] }); assert.deepEqual([r.code, r.sortie, r.vus.qg.length], [0, ind, 2]);
  r = await lancer({ options: ['--une-fois'], qg: [[200, ind], [200, OK]] }); assert.deepEqual([r.sortie, r.vus.qg.length], [ind, 1]);
  r = await lancer({ options: ['--exiger-ok'], qg: [[200, non]] }); assert.equal(r.code, 1, 'alerte écrite nulle part = échec');
});

test('POST : même corps au second essai, jamais dans l’adresse ; autre chemin ; route sans jeton', async () => {
  const corps = '{"titre":"a\\nb","resume":"é & ="}'.replace('="', '=');
  const r = await lancer({ options: ['--une-fois', '--poste', '-', '--chemin', '/qg?op=maint'], entree: corps, qg: [[401, ''], [200, OK]] });
  assert.deepEqual([r.code, r.vus.qg.length], [0, 2]);
  for (const v of r.vus.qg) { assert.deepEqual([v.methode, v.url], ['POST', '/qg?op=maint']); assert.ok(v.corps.startsWith(corps)); }
  const j = await lancer({ options: ['--une-fois', '--poste', '-', '--chemin', '/qg?op=maint'], entree: corps, jeton: [[200, 'x'], [200, '{"value":"jeton-valable"}']], qg: [[200, OK]] });
  assert.deepEqual([j.code, j.vus.qg.length], [0, 1]); assert.ok(j.vus.qg[0].corps.startsWith(corps), 'jeton illisible : corps gardé');
  assert.equal((await lancer({ options: ['--une-fois', '--poste', '-', '--chemin', '/qg?op=maint'], entree: corps, qg: [[503, ''], [200, OK]] })).vus.qg.length, 1, 'parti : pas de second dépôt');
  const s = await lancer({ options: ['--sans-jeton', '--chemin', '/qg?passage=robot'], qg: [[200, OK]] });
  assert.deepEqual([s.code, s.vus.jeton.length, s.vus.qg[0].auth], [0, 0, undefined]);
});

test('--raison : code et phrase fixe, jamais le message du serveur (journaux publics, 22/12) ni le jeton', async () => {
  const r = await lancer({ options: ['--raison', '--essais', '1'], qg: [[500, JSON.stringify({ ok: false, message: 'papiers trop lents ' + 'x'.repeat(400) })]] });
  const d = JSON.parse(r.sortie);
  assert.equal(r.code, 1); assert.equal(d.ok, false); assert.match(d.erreur, /HTTP 500\) : trop lent$/); assert.doesNotMatch(r.sortie + r.erreur, /papiers|xxx/);
  assert.ok(!(r.sortie + r.erreur).includes('jeton-valable'));
});

test('temps total borné : aucun nouvel essai s’il ne tient plus', async () => {
  const r = await lancer({ options: ['--budget', '20', '--delai', '10'], pause: '1', qg: [[503, 'x']] });
  assert.equal(r.code, 1); assert.equal(r.vus.qg.length, 1);
  const t = Date.now(), m = await lancer({ options: ['--budget', '2', '--delai', '70'], qg: [[200, '', 'muet']] });
  assert.equal(m.code, 28); assert.ok(Date.now() - t < 5000);
});

test('sauvegarde.yml : chaque appel passe par scripts/lire-qg.sh ou, pour les lectures, par $LIRE (relais Supabase, lot sauvegarde-directe) ; les deux signalements (écriture) une seule fois', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.deepEqual([...y.matchAll(/(?:lire-qg\.sh|\$LIRE) .*?quoi=([\w-]+)/g)].map((m) => m[1]).sort(), ['compte', 'compte', 'definitions', 'export', 'sauvegarde', 'sauvegarde-faite', 'schema', 'signaler', 'signaler']);
  const l = y.split('\n').filter((x) => x.includes('quoi=signaler'));
  assert.equal(l.length, 2);
  for (const x of l) assert.match(x, /--une-fois .*\| jq -ce .*\|\| echo "::warning::/);
});

/** Lance le vrai texte de l'étape « Noter la sauvegarde réussie » contre un faux GitHub et deux fausses applis. Réponse null = ne répond jamais.
 * @param {{ vercel: [number, string] | null, secours: [number, string] | null, budget?: string }} o */
async function noter({ vercel, secours, budget }) {
  const vus = { vercel: 0, secours: 0 }, jetons = /** @type {string[]} */ ([]);
  const srv = http.createServer((q, r) => {
    const u = new URL(String(q.url), 'http://x');
    if (u.pathname === '/jeton') return void r.end('{"value":"jeton-valable"}');
    const qui = u.pathname === '/vercel/api/home' ? 'vercel' : 'secours', rep = qui === 'vercel' ? vercel : secours;
    assert.deepEqual([u.pathname, u.searchParams.get('op'), u.searchParams.get('quoi')], [`/${qui}/api/home`, 'garde', 'sauvegarde-faite']);
    vus[qui]++; jetons.push(String(q.headers.authorization));
    if (rep) { r.writeHead(rep[0]); r.end(rep[1]); }
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  const base = `http://127.0.0.1:${/** @type {any} */ (srv.address()).port}`;
  const y = lire('.github/workflows/sauvegarde.yml'), i = y.indexOf('- name: Noter la sauvegarde réussie');
  let script = y.slice(i, y.indexOf('\n      - ', i)).split('run: |\n')[1].replaceAll('https://mon-qg.vercel.app', base + '/vercel').replaceAll('https://mon-qg-secours.onrender.com', base + '/secours');
  assert.ok(!script.includes('https://'), 'les deux adresses sont remplacées : aucun essai ne parle à la vraie appli');
  if (budget) script = script.replace(/--budget \d+/, budget);
  const p = spawn('bash', ['-e', '-c', script], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', [OIDC + 'URL']: base + '/jeton?v=1', [OIDC + 'TOKEN']: 'demande', LIRE_PAUSE: '0' } });
  let sortie = ''; p.stdout.on('data', (d) => { sortie += d; });
  const code = await new Promise((ok) => p.on('close', ok));
  srv.closeAllConnections(); srv.close();
  assert.ok(jetons.every((j) => j === 'Bearer jeton-valable')); assert.ok(!sortie.includes('jeton-valable'));
  return { code, sortie, vus };
}
const NOTEE = /** @type {[number, string]} */ ([200, '{"ok":true,"quand":"2026-12-27T01:51:00Z"}']), COUPE = /** @type {[number, string]} */ ([402, 'Payment required']);

test('sauvegarde notée par Vercel : le secours n’est pas appelé ; Vercel coupé (402) : notée une seule fois par le secours', async () => {
  const a = await noter({ vercel: NOTEE, secours: NOTEE });
  assert.deepEqual([a.code, a.vus], [0, { vercel: 1, secours: 0 }]); assert.match(a.sortie, /"quand":"2026-12-27T01:51:00Z"/); assert.match(a.sortie, /notée par https?:.*\/vercel/); assert.doesNotMatch(a.sortie, /::warning/);
  const b = await noter({ vercel: COUPE, secours: NOTEE });
  assert.deepEqual([b.code, b.vus], [0, { vercel: 6, secours: 1 }]); assert.match(b.sortie, /notée par https?:.*\/secours/); assert.doesNotMatch(b.sortie, /::warning/);
});

test('sauvegarde : une réponse sans « ok: true » n’est pas une réussite ; les deux applis refusent (coupure, robot hors de main) : averti, jamais rouge', async () => {
  for (const faux of ['{"ok":false}', '{}', '{"ok":"true"}']) {
    const r = await noter({ vercel: [200, faux], secours: NOTEE });
    assert.deepEqual([r.code, r.vus.secours], [0, 1], faux); assert.match(r.sortie, /notée par https?:.*\/secours/);
  }
  for (const refus of [COUPE, /** @type {[number, string]} */ ([401, '{"error":"refusé"}'])]) {
    const r = await noter({ vercel: refus, secours: refus });
    assert.equal(r.code, 0); assert.match(r.sortie, /^::warning::sauvegarde bonne mais pas notée/m); assert.doesNotMatch(r.sortie, /notée par/);
  }
});

test('sauvegarde : les deux applis muettes : temps borné pour chacune, averti, la copie partira quand même', async () => {
  const t = Date.now(), r = await noter({ vercel: null, secours: null, budget: '--budget 2' });
  assert.deepEqual([r.code, r.vus], [0, { vercel: 1, secours: 1 }]); assert.match(r.sortie, /::warning::/); assert.ok(Date.now() - t < 9000);
  assert.match(lire('.github/workflows/sauvegarde.yml'), /--budget 300 .*quoi=sauvegarde-faite/);
});
