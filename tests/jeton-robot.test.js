// 22/12/2026 (panne du 22/12, passage 44) : « Sauvegarde de la base » s'est arrêtée à « Export complet lisible » sur une seule
// demande de jeton à GitHub, dont la réponse n'était pas du JSON (« jq: parse error … line 1, column 9 »). scripts/jeton.sh
// redemande, puis dit la cause (code HTTP) s'il échoue pour de bon.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/** Lance scripts/jeton.sh contre un faux service GitHub. @param {[number, string][]} reponses la dernière est répétée */
async function lancer(reponses) {
  const vus = [];
  const srv = http.createServer((q, r) => { const [c, t] = reponses[Math.min(vus.length, reponses.length - 1)]; vus.push({ url: q.url, auth: q.headers.authorization }); r.writeHead(c); r.end(t); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  const port = /** @type {any} */ (srv.address()).port;
  const p = spawn('bash', [new URL('../scripts/jeton.sh', import.meta.url).pathname], { env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', ACTIONS_ID_TOKEN_REQUEST_URL: `http://127.0.0.1:${port}/jeton?v=1`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'demande', JETON_PAUSE: '0' } });
  let sortie = '', erreur = '';
  p.stdout.on('data', (d) => { sortie += d; }); p.stderr.on('data', (d) => { erreur += d; });
  const code = await new Promise((ok) => p.on('close', ok));
  srv.close();
  return { code, sortie: sortie.trim(), erreur, vus };
}
const BON = /** @type {[number, string]} */ ([200, '{"count":1,"value":"aaa.bbb.ccc"}']);

test('jeton obtenu du premier coup : une seule demande, pour mon-qg', async () => {
  const r = await lancer([BON]);
  assert.deepEqual([r.code, r.sortie, r.vus.length], [0, 'aaa.bbb.ccc', 1]);
  assert.equal(r.vus[0].url, '/jeton?v=1&audience=mon-qg');
  assert.equal(r.vus[0].auth, 'bearer demande');
});

test('panne du 22/12 : réponses qui ne sont pas du JSON (500, puis 200), puis jeton : redemandé, robot pas arrêté', async () => {
  const r = await lancer([[500, 'Internal Server Error'], [200, 'upstream connect error'], [200, '{"message":"sans jeton"}'], BON]);
  assert.deepEqual([r.code, r.sortie, r.vus.length], [0, 'aaa.bbb.ccc', 4]);
  assert.match(r.erreur, /500/);
});

test('service vraiment en panne : échec après 6 demandes, code HTTP dit, rien sur la sortie, réponse jamais recopiée', async () => {
  const r = await lancer([[503, 'texte-prive']]);
  assert.deepEqual([r.code, r.sortie, r.vus.length], [1, '', 6]);
  assert.match(r.erreur, /jeton GitHub.*503/);
  assert.ok(!r.erreur.includes('texte-prive'));
});

test('sauvegarde.yml : chaque jeton passe par scripts/jeton.sh, aucun appel direct ; chaque page lue est redemandée si elle échoue', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.ok(!y.includes('ACTIONS_ID_TOKEN_REQUEST_URL'), 'appel direct sans nouvelle tentative');
  assert.equal((y.match(/JWT=\$\(bash scripts\/jeton\.sh\)/g) || []).length, 9);
  for (const l of y.split('\n').filter((x) => /quoi=(sauvegarde|export|compte|schema|definitions)\b/.test(x) && x.includes('curl'))) assert.match(l, /--fail --retry 3 --retry-delay 20 --retry-all-errors/, l.trim().slice(0, 90));
});
