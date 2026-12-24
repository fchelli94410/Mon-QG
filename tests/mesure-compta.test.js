// Lot mesure-compta-1 (24/12/2026) : octets que les robots compta font passer par l'appli et sortir de la base. Vrai serveur, vraie
// fonction api/compta.js, vrai appli() dans un autre programme ; données inventées. Cas : docs/lancements/LOT-mesure-compta-1.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import handler from '../api/compta.js';
import { avecMesure, compteur, lire, lireEnTete } from '../api/_octets.js';
import { DEPOT } from '../api/_config.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url)), K = 1000;
const ecouter = (/** @type {any} */ s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const texte = async (/** @type {string} */ u, o = {}) => (await fetch(u, o)).text();

/** fausse base : lignes compressées ; ecrit = octets de corps vraiment envoyés */
const base = { envoye: 0, demandes: 0, n: 3000 };
const serveurBase = http.createServer((q, r) => {
  base.demandes++;
  if (String(q.url).includes('vide')) { r.statusCode = 201; return r.end(); }
  if (String(q.url).includes('conflit')) { r.statusCode = 409; return r.end('{}'); }
  const debut = Number(/offset=(\d+)/.exec(String(q.url))?.[1] || 0), z = gzipSync(JSON.stringify(Array.from({ length: Math.max(0, Math.min(1000, base.n - debut)) }, () => ({ releve: crypto.randomBytes(16).toString('hex') }))));
  base.envoye += z.length; r.setHeader('content-encoding', 'gzip'); r.end(z);
});
const portBase = await ecouter(serveurBase), URL_BASE = `http://127.0.0.1:${portBase}`;
process.env.SUPABASE_URL = URL_BASE; process.env.SUPABASE_SERVICE_KEY = 'inventee';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jeton() {
  const s = Math.floor(Date.now() / 1000), t = `${b64({ alg: 'RS256', kid: 'essai' })}.${b64({ iss: 'https://token.actions.githubusercontent.com', aud: 'mon-qg', repository: DEPOT, ref: 'refs/heads/main', exp: s + 600, nbf: s - 5, job_workflow_ref: `${DEPOT}/.github/workflows/compta-journal.yml@refs/heads/main` })}`;
  return `${t}.${crypto.sign('RSA-SHA256', Buffer.from(t), privateKey).toString('base64url')}`;
}
const vraiFetch = globalThis.fetch;
globalThis.fetch = /** @type {any} */ ((/** @type {any} */ u, /** @type {any} */ o) => String(u).endsWith('/.well-known/jwks')
  ? Promise.resolve(new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'essai' }] }))) : vraiFetch(u, o));

/** appli en https, comme en vrai ; mode : ancienne (sans en-tête), coupure, 504 */
const D = mkdtempSync(path.join(tmpdir(), 'mesure-'));
assert.equal(spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', path.join(D, 'c.pem'), '-out', path.join(D, 'a.pem')]).status, 0, 'openssl');
const appli = { mode: '', gros: 0, jetons: 0, lent: 0 };
const serveurAppli = https.createServer({ key: readFileSync(path.join(D, 'c.pem')), cert: readFileSync(path.join(D, 'a.pem')) }, async (q, r) => {
  if (String(q.url).startsWith('/jeton')) { appli.jetons++; return r.end(JSON.stringify({ value: jeton(), bourre: 'x'.repeat(400 * K) })); }
  if (appli.mode === 'coupure') { r.write('x'.repeat(500 * K)); return setTimeout(() => r.destroy(), 20); }
  if (appli.mode === 'muette') return r.destroy();
  if (appli.mode === '504') { r.statusCode = 504; return r.end('trop long'); }
  if (appli.mode === 'ancienne') { r.setHeader('x-qg-base-octets', '-4'); return r.end(JSON.stringify({ ok: true, ...(appli.gros ? { bourre: 'x'.repeat(appli.gros) } : {}) })); }
  if (appli.lent) await new Promise((ok) => setTimeout(ok, appli.lent));
  await handler(q, r);
});
const portAppli = await ecouter(serveurAppli);
test.after(() => { serveurBase.close(); serveurAppli.close(); serveurBase.closeAllConnections(); serveurAppli.closeAllConnections(); rmSync(D, { recursive: true }); });

/** le vrai robot, dans son programme. @param {string} code @param {string} [mode] */
function robot(code, mode = '') {
  appli.mode = mode; appli.jetons = 0; base.envoye = 0; base.demandes = 0;
  return /** @type {Promise<{ code: number, dit: string }>} */ (new Promise((ok) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', `import { appli } from './compta/preuves/charger.mjs';\n${code}`], { cwd: RACINE, env: { ...process.env, NODE_EXTRA_CA_CERTS: path.join(D, 'a.pem'), MONQG_URL: `https://localhost:${portAppli}`, ACTIONS_ID_TOKEN_REQUEST_URL: `https://127.0.0.1:${portAppli}/jeton?x=1`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x' } });
    let dit = ''; p.stdout.on('data', (x) => { dit += x; }); p.stderr.on('data', (x) => { dit += x; }); p.on('close', (c) => { appli.mode = ''; appli.lent = 0; appli.gros = 0; ok({ code: Number(c), dit }); });
  }));
}
const ligne = (/** @type {string} */ dit) => dit.split('\n').filter((l) => l.startsWith('transfert par l’appli'));
const demander = (/** @type {string} */ q, /** @type {any} */ entetes = { authorization: `Bearer ${jeton()}` }) => /** @type {Promise<{ statut: number, enTete: any, corps: any, h: any }>} */ (new Promise((ok, ko) => {
  const r = /** @type {any} */ ({ statusCode: 200, h: {}, setHeader(/** @type {string} */ k, /** @type {any} */ v) { this.h[k.toLowerCase()] = v; }, end(/** @type {any} */ t) { ok({ statut: r.statusCode, enTete: r.h['x-qg-base-octets'], corps: JSON.parse(t), h: r.h }); } });
  handler({ method: 'GET', url: `/api/compta?${q}`, headers: entetes }, r).catch(ko);
}));

test('robot réel, appli réelle, base compressée : la ligne dit les octets du réseau, un programme = une ligne', async () => {
  const x = await robot(`for (let i = 0; i < 12; i++) await appli('op=etat&fins=1');`);
  assert.equal(x.code, 0, x.dit); assert.equal(ligne(x.dit).length, 1);
  const attendu = ((base.envoye + base.demandes * K) / 1e6).toFixed(1);
  assert.ok(Number(attendu) > 0.5, 'essai assez gros pour se voir'); assert.ok(ligne(x.dit)[0].includes(`base au plus ${attendu} Mo, 12 appels, dont 0 sans mesure de la base, 0 sans lecture de la base vue, 0 interrompus`), `${attendu} : ${x.dit}`);
  assert.doesNotMatch(x.dit, /127\.0\.0\.1|localhost|inventee/);
});

test('en-tête : une seule lecture puis réponse aussitôt, 300 fois, serveur chaud ; juste à l’octet', async () => {
  base.n = 5;
  for (let i = 0; i < 300; i++) {
    base.envoye = 0; base.demandes = 0;
    const r = await demander(`op=journal&empreinte=${'a'.repeat(64)}`);
    assert.deepEqual(lireEnTete(r.enTete), { octets: base.envoye + base.demandes * K, requetes: base.demandes }); assert.equal(base.demandes, 2);
  }
  base.n = 3000;
});

test('demandes en même temps : jamais trop peu', async () => {
  base.envoye = 0; base.demandes = 0;
  const l = await Promise.all([1, 2, 3, 4].map(() => demander('op=etat')));
  assert.ok(l.reduce((s, r) => s + (lireEnTete(r.enTete)?.octets || 0), 0) >= base.envoye + base.demandes * K);
});

test('sans jeton : 401 sans en-tête ; refus et erreurs après le jeton : en-tête ; adresse de base absente : réponse sans en-tête', async () => {
  assert.deepEqual(await demander('op=etat', {}).then((r) => [r.statut, r.enTete]), [401, undefined]);
  assert.deepEqual(await demander('op=inconnue').then((r) => [r.statut, r.enTete]), [400, '0;0']);
  assert.deepEqual(await demander('op=cacherobot').then((r) => [r.statut, r.enTete]), [403, '0;0']);
  assert.deepEqual(await demander('op=journal&empreinte=x').then((r) => [r.statut, r.enTete]), [500, '0;0']);
  const { h } = await demander('op=inconnue'); assert.deepEqual([h['content-type'], h['cache-control']], ['application/json; charset=utf-8', 'no-store']);
  delete process.env.SUPABASE_URL;
  try { assert.deepEqual(await demander('op=inconnue').then((r) => [r.statut, r.enTete]), [400, undefined]); } finally { process.env.SUPABASE_URL = URL_BASE; }
});

test('enveloppe : exception = même erreur, rien d’envoyé ; en-tête impossible = la réponse part', async () => {
  let fini = 0; const r = () => ({ statusCode: 200, setHeader() { throw new Error('déjà parti'); }, end() { fini++; } });
  await assert.rejects(avecMesure(async () => { throw new Error('panne'); }, () => URL_BASE)({}, r()), /panne/); assert.equal(fini, 0);
  await avecMesure(async (_q, x) => { x.end('{}'); }, () => URL_BASE)({}, r()); assert.equal(fini, 1);
});

test('écriture dans la base : 201 vide et 409 = requêtes vues', async () => {
  const a = /** @type {any} */ (await lire(URL_BASE));
  await texte(`${URL_BASE}/vide`, { method: 'POST', body: '{}' }); await texte(`${URL_BASE}/conflit`, { method: 'POST', body: '{}' });
  const b = /** @type {any} */ (await lire(URL_BASE)); assert.deepEqual([b.octets - a.octets, b.requetes - a.requetes], [2 * K + 2, 2]);
});

test('coupure, 504, appli plus ancienne : le robot reçoit la même chose qu’avant, chaque appel est dit « sans mesure »', async () => {
  const c = await robot(`await appli('op=charger', { a: 1 }).then((x) => console.log('RÉPONSE ' + JSON.stringify(x)));`, 'coupure');
  assert.match(c.dit, /RÉPONSE \{"ok":false,"erreur":"réponse illisible \(200\)"\}/); assert.match(ligne(c.dit)[0], /hébergement 0\.5 Mo, .* 1 appels, dont 1 sans mesure/, 'octets arrivés avant la coupure comptés');
  const d = await robot(`console.log(JSON.stringify(await appli('op=etat')));`, '504');
  assert.match(d.dit, /réponse illisible \(504\)/); assert.match(ligne(d.dit)[0], /1 appels, dont 1 sans mesure de la base, 0 sans lecture/);
  const e = await robot(`console.log(JSON.stringify(await appli('op=etat')));`, 'ancienne');
  assert.match(e.dit, /\{"ok":true\}/); assert.match(ligne(e.dit)[0], /1 appels, dont 1 sans mesure/);
});

test('coupure avant toute réponse : trois essais d’appli(), trois appels « sans mesure », même erreur qu’avant', async () => {
  const x = await robot(`await appli('op=etat').catch((e) => console.log('ERREUR ' + e.message));`, 'muette');
  assert.match(x.dit, /ERREUR fetch failed/); assert.match(ligne(x.dit)[0], /3 appels, dont 3 sans mesure de la base, .* 0 interrompus/);
});

test('sorties du programme : dernier appel compté, erreur, process.exit avec quatre appels en vol, aucun appel = aucune ligne', async () => {
  const err = await robot(`await appli('op=etat'); throw new Error('panne inventée');`);
  assert.equal(err.code, 1); assert.match(ligne(err.dit)[0], /1 appels, dont 0 sans mesure.* 0 interrompus/);
  appli.lent = 3000;
  const vol = await robot(`for (let i = 0; i < 4; i++) appli('op=etat'); await new Promise((ok) => setTimeout(ok, 1000)); process.exit(3);`);
  assert.equal(vol.code, 3); assert.match(ligne(vol.dit)[0], /4 appels, .* 4 interrompus/);
  assert.equal(ligne((await robot('void appli;')).dit).length, 0);
});

test('hébergement : reçu et envoyé comptés, jeton GitHub (400 ko chacun, autre hôte) jamais', async () => {
  appli.gros = 300 * K;
  const x = await robot(`for (let i = 0; i < 4; i++) await appli('op=charger', { a: 'x'.repeat(200000) });`, 'ancienne');
  assert.equal(appli.jetons, 4); assert.match(ligne(x.dit)[0], /hébergement 2\.0 Mo, base au plus 0\.0 Mo, 4 appels/);
});

test('serveur qui répond lui-même (délai dépassé) avant la fonction : sa réponse part, 504 gardé, rien de doublé', async () => {
  const f = avecMesure(async (_q, x) => { await new Promise((ok) => setTimeout(ok, 60)); x.statusCode = 200; x.setHeader('A', 'b'); x.end('{}'); }, () => URL_BASE);
  /** @type {any} */ let rate = null;
  const s = http.createServer(async (q, r) => { setTimeout(() => { r.statusCode = 504; r.end('trop long'); }, 10); try { await f(q, r); } catch (e) { rate = e; } });
  const r = await fetch(`http://127.0.0.1:${await ecouter(s)}`); const recu = [r.status, await r.text()];
  await new Promise((ok) => setTimeout(ok, 100)); s.close(); s.closeAllConnections(); assert.deepEqual([...recu, rate], [504, 'trop long', null]);
});

test('demande de lien OneDrive (op=pdf&lien=1) comptée', async () => {
  const x = await robot(`await appli('op=pdf&compte=x&id=y').catch(() => {});`, 'ancienne');
  assert.match(ligne(x.dit)[0], /hébergement 0\.0 Mo, base au plus 0\.0 Mo, [1-9]\d* appels/); assert.ok(appli.jetons > 0);
});

test('compteur : aucune lecture de base vue = dit ; ligne partielle tous les 200 appels ; en-tête illisible', async () => {
  /** @type {string[]} */ const dits = []; const c = compteur({ adresse: 'https://exemple.invalid', dire: (m) => dits.push(m) });
  for (let i = 0; i < 200; i++) { c.depart('x'.repeat(10 * K)); await c.fini('0;0'); }
  assert.deepEqual(dits, ['transfert par l’appli : hébergement 2.0 Mo, base au plus 0.0 Mo, 200 appels, dont 0 sans mesure de la base, 200 sans lecture de la base vue, 0 interrompus (en cours)']);
  for (const t of [null, undefined, '', '12', '-1;2', '1;x', '1e3;2', 'a;b']) assert.equal(lireEnTete(t), null);
});

test('réponses compressée, brute et vide : octets du réseau, à l’octet', async () => {
  const z = gzipSync('abc'.repeat(50_000)), s = http.createServer((q, r) => { if (q.url === '/z') { r.setHeader('content-encoding', 'gzip'); return r.end(z); } r.end(q.url === '/b' ? 'é'.repeat(700) : ''); });
  const u = `http://127.0.0.1:${await ecouter(s)}`;
  let avant = 0;
  for (const [p, n] of /** @type {[string, number][]} */ ([['/z', z.length], ['/b', 1400], ['/v', 0]])) { await texte(u + p); const t = /** @type {any} */ (await lire(u)); assert.equal(t.octets - avant, n + K); avant = t.octets; }
  s.close(); s.closeAllConnections();
});
