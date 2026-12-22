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
 * « coupe » = réponse interrompue en route. @param {{ jeton?: [number, string][], qg?: [number, string, string?][] }} o */
async function lancer({ jeton = [[200, '{"value":"jeton-valable"}']], qg = [[200, '{"lignes":[1],"fin":true}']] }) {
  const vus = { jeton: /** @type {any[]} */ ([]), qg: /** @type {any[]} */ ([]) };
  const srv = http.createServer((q, r) => {
    const quoi = String(q.url).startsWith('/jeton') ? 'jeton' : 'qg', liste = /** @type {any[]} */ (quoi === 'jeton' ? jeton : qg);
    const [c, t, coupe] = liste[Math.min(vus[quoi].length, liste.length - 1)];
    vus[quoi].push({ url: q.url, auth: q.headers.authorization });
    if (coupe) { r.writeHead(c, { 'Content-Length': String(t.length + 50) }); r.write(t, () => setTimeout(() => r.destroy(), 30)); return; }
    r.writeHead(c); r.end(t);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  const base = `http://127.0.0.1:${/** @type {any} */ (srv.address()).port}`;
  const p = spawn('bash', [new URL('../scripts/lire-qg.sh', import.meta.url).pathname, '--data-urlencode', 'quoi=export', '--data-urlencode', 'apres=a b&c'], {
    env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', QG_URL: base + '/qg', [OIDC + 'URL']: base + '/jeton?v=1', [OIDC + 'TOKEN']: 'demande', LIRE_PAUSE: '0' } });
  let sortie = '', erreur = '';
  p.stdout.on('data', (d) => { sortie += d; }); p.stderr.on('data', (d) => { erreur += d; });
  const code = await new Promise((ok) => p.on('close', ok));
  srv.close();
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

test('sauvegarde.yml : chaque lecture passe par scripts/lire-qg.sh ; seuls les deux signalements (écriture, jamais répétée) restent directs', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.deepEqual([...y.matchAll(/lire-qg\.sh .*?quoi=([\w-]+)/g)].map((m) => m[1]).sort(), ['compte', 'compte', 'definitions', 'export', 'sauvegarde', 'sauvegarde-faite', 'schema']);
  const directs = y.split('\n').filter((l) => /\bcurl\b.*mon-qg\.vercel\.app/.test(l));
  assert.equal(directs.length, 2);
  for (const l of directs) assert.match(l, /quoi=signaler .*\|\| echo "::warning::/);
});
