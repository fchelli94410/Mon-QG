// Lot arret-compta-2 (24/12/2026) : un robot compta s'arrête avant de dépasser la place de son passage. Vrai appli() dans un autre
// programme, vraie fonction api/compta.js, faux GitHub ; tailles et dates inventées, plafonds de config/transfert.json.
// Cas : docs/lancements/LOT-arret-compta-2.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import handler from '../api/compta.js';
import { DEPOT } from '../api/_config.js';
import { coutBase, lireAccord, plafond } from '../compta/preuves/plafond.js';
import { deciderCompta, enCoursCompta, passagesCompta, passagesDe, reglages, reglagesCompta, JOUR_UNIQUE_MAX } from '../scripts/garde-fou.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url)), MO = 1e6;
const lire = (/** @type {string} */ f) => readFileSync(path.join(RACINE, f), 'utf8');
const config = JSON.parse(lire('config/transfert.json')), r = reglagesCompta(config);
const T = (/** @type {string} */ s) => Date.parse(s);
const ROBOTS = ['classement', 'journal', 'intermediaires', 'archive'];
const flux = (/** @type {string} */ w) => lire(`.github/workflows/compta-${w}.yml`);

// ---------- La décision au départ ----------
let n = 0;
/** @param {number} mo */ const p = (mo, nuit = false, le = '2027-01-13T05:00:00Z') => ({ octets: mo * MO, nuit, le: T(le), passage: ++n });
/** @param {string} quand @param {any} [o] */
const juger = (quand, o = {}) => deciderCompta({ maintenant: T(quand), nuit: false, passages: [], enCours: 0, r, ...o });
const place = (/** @type {any} */ d) => (d.ok ? d.accorde / MO : 0);
const APREM = '2027-01-13T15:00:00Z', MATIN = '2027-01-13T05:20:00Z';

test('plafonds : ils tiennent dans les offres gratuites, avec la sauvegarde ; absent, en texte ou dans le désordre = erreur', () => {
  const s = reglages(config);
  assert.ok(31 * r.jour_mo + s.cycle_mo <= config.supabase.limite_mo); assert.ok(31 * r.jour_mo <= 5000, 'Render : 5 Go par mois ; Vercel : 10');
  assert.ok(r.jour_mo + s.nuit_mo <= 160, 'un jour de semaine plein');
  assert.ok((31 * r.jour_mo + 26 * s.nuit_mo + 5 * s.complete_mo) / 31 <= 160, 'la moyenne du cycle, dimanches compris');
  for (const faux of [null, {}, { compta: { ...config.compta, passe_mo: '25' } }, { compta: { ...config.compta, appel_mo: undefined } }, { compta: { ...config.compta, appel_mo: 26 } }, { compta: { ...config.compta, jour_mo: 20 } }]) assert.throws(() => reglagesCompta(faux), /transfert\.json/);
  assert.equal(ROBOTS.filter((w) => /cron: '\d+ \d+ \* \* \*'/.test(flux(w))).length, r.robots_de_nuit);
});

// lot plafond-jour-unique-1 (27/12/2026) : un seul jour UTC relevé, jamais par oubli un second
test('plafond d’un seul jour : 100 le 27/12/2026 UTC, 60 avant et après, 25 par passage toujours ; mal écrit = refusé tous les jours', () => {
  const mois = reglages(config), avant = JSON.stringify(config), le = (/** @type {string} */ quand) => reglagesCompta(config, T(quand));
  for (const quand of ['2026-12-27T00:00:00Z', '2026-12-27T14:00:00Z', '2026-12-27T23:59:59Z']) assert.equal(le(quand).jour_mo, 100, quand);
  for (const quand of ['2026-12-26T23:59:59Z', '2026-12-28T00:00:00Z', '2027-12-27T14:00:00Z']) assert.equal(le(quand).jour_mo, 60, quand);
  assert.equal(r.jour_mo, 60, 'sans date : plafond ordinaire, même ce jour-là'); assert.equal(JSON.stringify(config), avant, 'réglage lu, jamais modifié');
  assert.deepEqual({ ...le('2026-12-27T14:00:00Z'), jour_mo: 60 }, r, 'rien d’autre ne change');
  assert.ok(31 * r.jour_mo + (JOUR_UNIQUE_MAX - r.jour_mo) + mois.cycle_mo <= config.supabase.limite_mo, 'le mois, ce jour compris');
  const jour = '2026-12-27T14:00:00Z', pris = (/** @type {number} */ mo) => p(mo, false, '2026-12-27T09:00:00Z');
  const place27 = (/** @type {number} */ mo, enCours = 0) => place(deciderCompta({ maintenant: T(jour), nuit: false, passages: [pris(mo)], enCours, r: le(jour) }));
  assert.deepEqual([place27(54.2), Math.round(place27(54.2, 1) * 10) / 10, place27(54.2, 2), place27(80), place27(96)], [25, 20.8, 0, 20, 0]);
  const { jour_unique, ...ordinaire } = config.compta; assert.equal(reglagesCompta({ compta: ordinaire }, T(jour)).jour_mo, 60);
  for (const u of [null, {}, 100, '2026-12-27', { jour: '2026-12-27' }, { jour_mo: 100 }, ...['2026-02-30', '27/12/2026', '2026-12-27T00:00', '', null, 20261227].map((x) => ({ jour: x, jour_mo: 100 })),
    ...['100', null, NaN, Infinity, 0, -1, 60, 40, 100.1, 1000].map((x) => ({ jour: '2026-12-27', jour_mo: x }))]) for (const quand of [undefined, T(jour), T('2027-03-01T10:00:00Z')]) {
    assert.throws(() => reglagesCompta({ compta: { ...ordinaire, jour_unique: u } }, quand), /transfert\.json/, JSON.stringify(u));
  }
});

test('jour : 25 par passage, puis ce qui reste, puis refus ; le lendemain UTC repart', () => {
  assert.equal(place(juger(APREM)), 25);
  assert.equal(place(juger(APREM, { passages: [p(25), p(20)] })), 15);
  const non = juger(APREM, { passages: [p(25), p(25), p(6)] }); assert.deepEqual([non.ok, non.accorde, non.raison], [false, 0, 'plafond du jour']);
  assert.equal(place(juger(APREM, { passages: [p(25), p(25), p(5)] })), 5, 'une seule place : accordée');
  assert.equal(place(juger('2027-01-14T00:01:00Z', { nuit: true, passages: [p(60)] })), 25);
});

test('trois robots de nuit ensemble : jamais plus de 60 ; deux départs à la même seconde : 25 chacun', () => {
  const nuit = { nuit: true };
  assert.deepEqual([place(juger(MATIN, nuit)), place(juger(MATIN, { ...nuit, enCours: 1 })), place(juger(MATIN, { ...nuit, enCours: 2 }))], [25, 25, 10]);
  assert.equal(juger(MATIN, { ...nuit, enCours: 3 }).ok, false);
});

test('35 lancements à la main avant la nuit : 25 restent ; place rendue quand les trois robots de nuit sont passés, ou à midi', () => {
  const faits = []; for (let i = 0; i < 35; i++) { const d = juger('2027-01-13T04:00:00Z', { passages: faits }); if (d.ok) faits.push(p(Math.min(2, place(d)), false, '2027-01-13T04:00:00Z')); }
  assert.ok(faits.reduce((s, x) => s + x.octets, 0) <= 35 * MO); assert.equal(place(juger(MATIN, { nuit: true, passages: faits })), 25);
  const nuits = [p(5, true), p(5, true)];
  assert.equal(place(juger('2027-01-13T09:00:00Z', { passages: [...nuits, p(6)] })), 19);
  assert.equal(place(juger('2027-01-13T09:00:00Z', { passages: [...nuits, { ...nuits[1], octets: 6 * MO }] })), 19, 'un passage de nuit relancé ne compte pas pour deux robots');
  assert.equal(place(juger('2027-01-13T09:00:00Z', { passages: [...nuits, p(0, true)] })), 25);
  assert.equal(place(juger('2027-01-13T12:00:00Z', { passages: [...nuits, p(20)] })), 25);
});

const LIEU = { head_branch: 'main', repository_id: 1, head_repository_id: 1, id: 7 };
const piece = (/** @type {number} */ id, /** @type {string} */ name, lieu = {}, le = '2027-01-13T05:00:00Z') => ({ id, name, created_at: le, workflow_run: { ...LIEU, ...lieu } });
test('noms : main de ce dépôt seulement ; la sauvegarde et la compta s’ignorent ; passages en cours des quatre robots, sans soi-même', () => {
  const l = [piece(1, 'transfert-compta-3000000-main-1'), piece(1, 'transfert-compta-3000000-main-1'), piece(2, 'transfert-compta-0-nuit-2'), piece(3, 'transfert-compta-9-main-1', { head_repository_id: 2 }), piece(4, 'transfert-compta-9-main-1', { head_branch: 'x' }), piece(5, 'transfert-supabase-9-main-1'), piece(6, 'transfert-compta--9-main-1'), piece(8, 'transfert-compta-9-main-1', {}, '')];
  assert.deepEqual(passagesCompta(l).map((x) => [x.octets, x.nuit]), [[3000000, false], [0, true]]); assert.equal(passagesDe(l).length, 1);
  const run = (/** @type {number} */ id, /** @type {string} */ w, b = 'main') => ({ id, path: `.github/workflows/${w}.yml`, head_branch: b });
  assert.equal(enCoursCompta([run(1, 'compta-journal'), run(2, 'compta-archive'), run(3, 'compta-classement'), run(4, 'compta-garde'), run(5, 'recette'), run(6, 'compta-journal', 'claude/x')], '3'), 2);
});

test('coût d’un appel : mesuré, 0 si rien n’est parti ou refusé avant l’appli, sinon une place entière', () => {
  const c = (/** @type {any} */ o) => coutBase({ mesure: null, appel: 5, ...o });
  assert.deepEqual([c({ mesure: 0, statut: 500 }), c({ mesure: 7, statut: 200 }), c({ statut: 402 }), c({ statut: 401 }), c({ erreur: { cause: { code: 'ECONNREFUSED' } } }), c({ erreur: { cause: { code: 'ENOTFOUND' } } })], [0, 7, 0, 0, 0, 0]);
  assert.deepEqual([c({ statut: 504 }), c({ statut: 200 }), c({ erreur: { cause: { code: 'UND_ERR_SOCKET' } } }), c({ erreur: new Error('délai') })], [5, 5, 5, 5]);
});

// ---------- Le vrai robot, la vraie fonction de l'appli, un faux GitHub ----------
const D = mkdtempSync(path.join(tmpdir(), 'arret-'));
const ecouter = (/** @type {any} */ s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jeton() {
  const s = Math.floor(Date.now() / 1000), t = `${b64({ alg: 'RS256', kid: 'essai' })}.${b64({ iss: 'https://token.actions.githubusercontent.com', aud: 'mon-qg', repository: DEPOT, ref: 'refs/heads/main', exp: s + 600, nbf: s - 5, job_workflow_ref: `${DEPOT}/.github/workflows/compta-journal.yml@refs/heads/main` })}`;
  return `${t}.${crypto.sign('RSA-SHA256', Buffer.from(t), privateKey).toString('base64url')}`;
}
const vraiFetch = globalThis.fetch;
globalThis.fetch = /** @type {any} */ ((/** @type {any} */ u, /** @type {any} */ o) => String(u).endsWith('/.well-known/jwks')
  ? Promise.resolve(new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'essai' }] }))) : vraiFetch(u, o));

/** fausse base : corps de `poids` octets, non compressé */
const base = { poids: 0, envoye: 0 };
const sBase = http.createServer((_q, res) => { const t = JSON.stringify([{ releve: 'x'.repeat(base.poids) }]); base.envoye += t.length; res.end(t); });
process.env.SUPABASE_URL = `http://127.0.0.1:${await ecouter(sBase)}`; process.env.SUPABASE_SERVICE_KEY = 'inventee';

/** appli : mo = base annoncée par appel (null = pas d'en-tête) ; vraie = la vraie fonction */
const appli = { appels: 0, enCours: 0, max: 0, mo: /** @type {number | null} */ (0), statut: 200, corps: 0, vraie: false, lent: 5, coupe: false, version: '' };
const sAppli = await (async () => {
  assert.equal(spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', path.join(D, 'c.pem'), '-out', path.join(D, 'a.pem')]).status, 0, 'openssl');
  return https.createServer({ key: readFileSync(path.join(D, 'c.pem')), cert: readFileSync(path.join(D, 'a.pem')) }, async (q, res) => {
    if (String(q.url).startsWith('/jeton')) return res.end(JSON.stringify({ value: jeton() }));
    appli.appels++; appli.max = Math.max(appli.max, ++appli.enCours);
    if (appli.vraie) return handler(q, res);
    await new Promise((ok) => setTimeout(ok, appli.lent));
    appli.enCours--; // avant la réponse : après, le robot peut déjà avoir envoyé l'appel suivant
    if (appli.coupe) return res.destroy();
    if (appli.version) res.setHeader('X-Version', appli.version);
    res.statusCode = appli.statut; if (appli.mo !== null) res.setHeader('x-qg-base-octets', `${Math.round(appli.mo * MO)};1`);
    res.end(JSON.stringify({ ok: true, bourre: 'x'.repeat(appli.corps) }));
  });
})();
const portAppli = await ecouter(sAppli);
/** @type {{ pieces: any[], runs: any[], muet: string }} */ const gh = { pieces: [], runs: [], muet: '' };
const sGithub = http.createServer((q, res) => {
  const u = new URL(q.url || '', 'http://x'), quoi = u.pathname.split('/').pop() || '', page = Number(u.searchParams.get('page'));
  if (gh.muet === quoi) { res.statusCode = 502; return res.end('panne'); }
  if (quoi === 'runs') assert.equal(u.searchParams.get('status'), 'in_progress');
  const l = quoi === 'runs' ? gh.runs : gh.pieces; res.end(JSON.stringify({ total_count: l.length, [quoi === 'runs' ? 'workflow_runs' : 'artifacts']: l.slice((page - 1) * 100, page * 100) }));
});
const portGithub = await ecouter(sGithub);
test.after(() => { for (const s of [sBase, sAppli, sGithub]) { s.close(); s.closeAllConnections(); } rmSync(D, { recursive: true }); });

let accord = '', sortie = '';
test.beforeEach(() => { Object.assign(appli, { appels: 0, enCours: 0, max: 0, mo: 0, statut: 200, corps: 0, vraie: false, lent: 5, coupe: false, version: '' }); Object.assign(gh, { pieces: [], runs: [], muet: '' }); Object.assign(base, { poids: 0, envoye: 0 }); const d = mkdtempSync(path.join(D, 'p-')); accord = path.join(d, 'garde-compta.json'); sortie = path.join(d, 'sortie'); });
/** @param {string[]} commande @param {Record<string, string | undefined>} [plus] @returns {Promise<{ code: number, dit: string }>} */
const lancer = (commande, plus = {}) => new Promise((ok) => {
  const env = { PATH: process.env.PATH, NODE_EXTRA_CA_CERTS: path.join(D, 'a.pem'), MONQG_URL: `https://localhost:${portAppli}`, ACTIONS_ID_TOKEN_REQUEST_URL: `https://127.0.0.1:${portAppli}/jeton?x=1`, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', GARDE_COMPTA: accord, GITHUB_OUTPUT: sortie, GITHUB_API_URL: `http://127.0.0.1:${portGithub}`, GITHUB_REPOSITORY: 'x/y', GITHUB_RUN_ID: '50', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'workflow_dispatch', GH_TOKEN: 't', LIRE_PAUSE: '0', MAINTENANT: String(T(APREM) / 1000), ...plus };
  const x = spawn(process.execPath, commande, { cwd: RACINE, env }); let dit = ''; x.stdout.on('data', (t) => { dit += t; }); x.stderr.on('data', (t) => { dit += t; }); x.on('close', (c) => ok({ code: Number(c), dit }));
});
const debut = (plus = {}) => lancer(['scripts/garde-fou.mjs', 'debut-compta'], plus), fin = (plus = {}) => lancer(['scripts/garde-fou.mjs', 'fin-compta'], plus);
const robot = (/** @type {string} */ code, plus = {}) => lancer(['--input-type=module', '-e', `import { appli, garderAussiALArret } from './compta/preuves/charger.mjs';\n${code}`], plus);
const nom = () => (existsSync(sortie) ? /nom=(\S+)/.exec(readFileSync(sortie, 'utf8'))?.[1] || '' : '');
const ARRET = /::error::arrêt avant la limite gratuite : (\d+\.\d) Mo pris sur 25\.0 accordés à ce passage, dont (\d+) réponse/;
const BOUCLE = `for (let i = 0; i < 40; i++) await appli('op=etat').catch(() => ({ ok: false })); console.log('FINI');`;

test('vrai robot : limite dite et place accordée le 26, le 27 et le 28/12/2026, 54,2 Mo déjà pris', async () => {
  const s = (/** @type {string} */ x) => String(T(x) / 1000), attendus = [['2026-12-26T14:00:00Z', '2026-12-26T09:00:00Z', 60, '5.8'], ['2026-12-27T14:00:00Z', '2026-12-27T09:00:00Z', 100, '25.0'], ['2026-12-27T23:59:59Z', '2026-12-27T09:00:00Z', 100, '25.0'], ['2026-12-28T14:00:00Z', '2026-12-28T09:00:00Z', 60, '5.8'], ['2026-12-28T14:00:00Z', '2026-12-27T09:00:00Z', 60, '25.0']];
  for (const [quand, prisLe, limite, accordee] of attendus) {
    gh.pieces = [piece(1, 'transfert-compta-54200000-main-1', {}, String(prisLe))];
    const d = await debut({ MAINTENANT: s(String(quand)) }); assert.equal(d.code, 0, d.dit);
    assert.match(d.dit, new RegExp(`pris ce jour sur ${limite}, .* : ${String(accordee).replace('.', '\\.')} Mo`), String(quand));
  }
});

test('LA PREUVE DE L’ARRÊT : un robot qui boucle s’arrête avant 25 Mo, l’appli ne voit plus aucun appel, l’étape suivante non plus', async () => {
  assert.equal((await debut()).code, 0); appli.mo = 4;
  const x = await robot(BOUCLE);
  assert.equal(x.code, 1, x.dit); assert.equal(ARRET.exec(x.dit)?.[1], '24.0'); assert.doesNotMatch(x.dit, /FINI/);
  assert.equal(appli.appels, 6, 'le septième n’est jamais parti'); assert.match(x.dit, /transfert par l’appli : .*base au plus 24\.0 Mo, 6 appels/);
  const y = await robot(BOUCLE); assert.equal(y.code, 1); assert.equal(appli.appels, 6, 'étape always() : même compte, aucun appel');
  const f = await fin(); assert.equal(f.code, 0, f.dit); assert.equal(nom(), 'transfert-compta-24000000-main-1');
  assert.doesNotMatch(x.dit + y.dit + f.dit, /127\.0\.0\.1|localhost|inventee/);
});

test('vraie fonction de l’appli, base qui grossit : ce que la base a vraiment envoyé reste sous l’accordé', async () => {
  await debut(); appli.vraie = true; base.poids = 1.5 * MO;
  const x = await robot(BOUCLE);
  assert.equal(x.code, 1, x.dit); assert.match(x.dit, ARRET); assert.ok(base.envoye > 15 * MO && base.envoye <= 25 * MO, String(base.envoye)); const avant = appli.appels;
  await robot(BOUCLE); assert.equal(appli.appels, avant);
});

test('secours mis à jour en plein passage : arrêt rouge après cette réponse, comptée ; mémoire gardée, aucune relance ; page sans version : erreur ordinaire', async () => {
  const v = 'a'.repeat(40), autre = 'b'.repeat(40), compter = `let n = 0; for (let i = 0; i < 5; i++) { await appli('op=etat').catch(() => null); n++; } console.log('FAITS', n);`;
  await debut(); appli.version = v; appli.mo = 1;
  assert.match((await robot(compter, { SECOURS_VERSION: v })).dit, /FAITS 5/);
  appli.version = autre; appli.appels = 0;
  const memoire = `garderAussiALArret({ enregistrer: () => { console.log('GARDÉE'); return true; } });\n`;
  const x = await robot(memoire + compter, { SECOURS_VERSION: v });
  assert.equal(x.code, 1, x.dit); assert.match(x.dit, /GARDÉE[\s\S]*::error::l’appli de secours a changé de version/); assert.doesNotMatch(x.dit, /FAITS|bbbb/); assert.equal(appli.appels, 1);
  // étape always() suivante du même passage : aucun appel, même à la version contrôlée
  const suite = await robot(compter, { SECOURS_VERSION: v }); assert.equal(suite.code, 1); assert.equal(appli.appels, 1); assert.match(suite.dit, /::error::passage déjà arrêté/);
  assert.equal((await fin()).code, 0); assert.equal(nom(), 'transfert-compta-6000000-main-1'); rmSync(accord); rmSync(sortie); await debut();
  // même arrêt pour une demande de lien OneDrive, qui relance elle-même ses coupures
  appli.appels = 0; const y = await robot(`await appli('op=pdf&compte=x&id=y'); console.log('FAITS');`, { SECOURS_VERSION: v });
  assert.equal(y.code, 1, y.dit); assert.equal(appli.appels, 1); assert.doesNotMatch(y.dit, /FAITS/);
  rmSync(accord); await debut(); appli.version = ''; appli.statut = 502;
  assert.match((await robot(`const r = await appli('op=releves&an=2026'); console.log('RENDU', r.ok, r.erreur);`, { SECOURS_VERSION: v })).dit, /RENDU true HTTP 502/);
  appli.statut = 200; appli.version = autre; assert.match((await robot(compter)).dit, /FAITS 5/, 'sans le choix : comme avant');
});

test('passages normaux du 24/12 : Classement depuis la base (4 appels, 3,7 Mo), Journal (trois programmes, même compte)', async () => {
  await debut(); appli.mo = 0.925;
  assert.equal((await robot(`for (let i = 0; i < 4; i++) await appli('op=etat');`)).code, 0);
  assert.equal((await fin()).code, 0); assert.equal(nom(), 'transfert-compta-3700000-main-1');
  rmSync(accord); rmSync(sortie); await debut(); appli.mo = 2;
  for (let i = 0; i < 3; i++) assert.equal((await robot(`for (let i = 0; i < 2; i++) await appli('op=etat');`)).code, 0);
  assert.equal((await fin({ GITHUB_RUN_ATTEMPT: '2' })).code, 0); assert.equal(nom(), 'transfert-compta-12000000-main-2');
});

const PAR_QUATRE = (/** @type {number} */ total) => `let i = 0; const f = async () => { while (i++ < ${total}) await appli('op=archive&an=2025', { mode: 'etat' }); }; await Promise.all([f(), f(), f(), f()]); console.log('FINI');`;
test('Archive, quatre demandes ensemble, 6 Mo déjà pris : elles attendent leur tour, aucun faux arrêt', async () => {
  await debut(); appli.mo = 6; assert.equal((await robot(`await appli('op=etat');`)).code, 0);
  Object.assign(appli, { appels: 0, max: 0, mo: 0.02, lent: 15 });
  const x = await robot(PAR_QUATRE(60)); assert.equal(x.code, 0, x.dit); assert.match(x.dit, /FINI/); assert.equal(appli.appels, 60); assert.equal(appli.max, 3, '6 + 3 places de 5');
  writeFileSync(accord, JSON.stringify({ accorde: 10 * MO, appel: 5 * MO, hebergement: 0, base: 1 * MO, enVol: 0, nuit: false })); Object.assign(appli, { appels: 0, max: 0 });
  const y = await robot(PAR_QUATRE(20)); assert.equal(y.code, 0, y.dit); assert.equal(appli.max, 1, 'une à la fois');
});

test('quatre ensemble près du plafond : jamais plus que l’accordé, puis arrêt quand plus aucune n’est en vol ; chaque réponse reçue est traitée', async () => {
  await debut(); appli.mo = 3; const x = await robot(PAR_QUATRE(60).replace("{ mode: 'etat' })", "{ mode: 'etat' }).then(() => console.log('TRAITEE'))"));
  assert.equal(x.dit.split('TRAITEE').length - 1, appli.appels);
  assert.equal(x.code, 1); assert.match(x.dit, ARRET); assert.ok(appli.appels * 3 <= 25 && appli.appels * 3 > 20, String(appli.appels)); assert.doesNotMatch(x.dit, /FINI/);
});

test('appli coupée (402) ou injoignable : rien de compté, aucun faux arrêt', async () => {
  await debut(); Object.assign(appli, { mo: null, statut: 402 });
  const x = await robot(BOUCLE); assert.equal(x.code, 0, x.dit); assert.equal(appli.appels, 40);
  const s = http.createServer(), ferme = await ecouter(s); await new Promise((ok) => s.close(ok));
  const y = await robot(`for (let i = 0; i < 12; i++) await appli('op=charger', {}).catch(() => {}); console.log('FINI');`, { MONQG_URL: `https://localhost:${ferme}` });
  assert.equal(y.code, 0, y.dit); await fin(); assert.ok(Number(/compta-(\d+)-/.exec(nom())?.[1]) < 0.1 * MO, nom());
});

test('504, réponse sans en-tête ou coupée : une place entière à chaque fois ; l’arrêt n’est ni rattrapé ni relancé', async () => {
  for (const cas of [{ statut: 504 }, { statut: 200 }, { coupe: true }]) {
    rmSync(accord, { force: true }); await debut(); Object.assign(appli, { appels: 0, mo: null, coupe: false, ...cas });
    const x = await robot(BOUCLE); assert.equal(x.code, 1, x.dit); assert.equal(ARRET.exec(x.dit)?.[2], '5', x.dit); assert.equal(appli.appels, 5);
  }
});

test('octets de l’hébergement (fichiers servis par l’appli) : même plafond', async () => {
  await debut(); appli.corps = 6 * MO; assert.equal((await robot(`await appli('op=etat'); await appli('op=etat');`)).code, 0);
  const s = await robot(BOUCLE); assert.equal(s.code, 1); assert.equal(appli.appels, 4, 'un autre programme du passage repart de 12 : deux appels, 24'); await fin(); assert.match(nom(), /^transfert-compta-24\d{6}-main-1$/);
  rmSync(accord); await debut(); appli.appels = 0; appli.corps = 3 * MO;
  const x = await robot(BOUCLE); assert.equal(x.code, 1, x.dit); assert.equal(appli.appels, 7, '7 × 3 = 21, plus de place pour un appel'); assert.match(x.dit, /hébergement 21\.0 Mo, base au plus 0\.0 Mo/);
});

test('programme tué, deux appels en vol : comptés 5 chacun par la fin et par le programme suivant, qui ne les attend pas', async () => {
  await debut(); appli.lent = 3000;
  await robot(`appli('op=charger', {}); appli('op=charger', {}); setTimeout(() => process.kill(process.pid, 'SIGKILL'), 700);`);
  assert.equal(JSON.parse(readFileSync(accord, 'utf8')).enVol, 2); await fin(); assert.equal(nom(), 'transfert-compta-10000000-main-1');
  Object.assign(appli, { lent: 5, mo: 5, appels: 0 }); const x = await robot(BOUCLE); assert.equal(x.code, 1); assert.equal(appli.appels, 3); assert.equal(ARRET.exec(x.dit)?.[1], '25.0');
});

test('pas d’accord, accord abîmé : aucun appel, code 1 ; sans GARDE_COMPTA (PC, essais) : rien ne change', async () => {
  let x = await robot(BOUCLE); assert.equal(x.code, 1); assert.match(x.dit, /::error::garde-fou : aucune place accordée/); assert.equal((await fin()).code, 0); assert.equal(nom(), '');
  for (const abime of ['', '{', '{}', 'null', '{"accorde":25,"appel":5,"hebergement":0,"base":-3,"enVol":0}', '{"accorde":25,"appel":5,"base":0,"enVol":0}']) {
    writeFileSync(accord, abime); assert.throws(() => lireAccord(abime)); x = await robot(BOUCLE); assert.equal(x.code, 1, abime);
    const f = await fin(); assert.equal(f.code, 1); assert.match(f.dit, /compte du passage illisible/); assert.equal(nom(), 'transfert-compta-25000000-main-1');
  }
  assert.equal(appli.appels, 0); appli.mo = 4;
  x = await robot(BOUCLE, { GARDE_COMPTA: undefined }); assert.equal(x.code, 0); assert.equal(appli.appels, 40);
});

test('un seul appel de 30 Mo : compté, plus aucun autre, fin rouge', async () => {
  await debut(); appli.mo = 30; const x = await robot(BOUCLE); assert.equal(x.code, 1); assert.equal(appli.appels, 1);
  const f = await fin(); assert.equal(f.code, 1); assert.match(f.dit, /a pris plus que sa place/); assert.equal(nom(), 'transfert-compta-30000000-main-1');
});

test('à l’arrêt, la mémoire sur place est gardée et dite à l’étape qui la range ; en panne, l’arrêt passe quand même', async () => {
  await debut(); appli.mo = 4;
  let x = await robot(`garderAussiALArret({ enregistrer: () => { console.log('GARDEE'); return true; } }); garderAussiALArret(null);\n${BOUCLE}`);
  assert.equal(x.code, 1); assert.equal(x.dit.split('GARDEE').length, 2); assert.equal(readFileSync(sortie, 'utf8'), 'memoire=oui\n');
  x = await robot(`garderAussiALArret({ enregistrer: () => { throw new Error('disque'); } });\n${BOUCLE}`); assert.equal(x.code, 1); assert.match(x.dit, ARRET);
});

test('une demande de lien dont le délai passe pendant l’attente ne part pas et ne compte pas', async () => {
  writeFileSync(accord, JSON.stringify({ accorde: 5, appel: 5, hebergement: 0, base: 0, enVol: 0, nuit: false }));
  const g = plafond({ chemin: accord, dire: () => {}, sortir: () => { throw new Error('sorti'); } }), c = new AbortController();
  await g.place(); const deux = g.place(c.signal); c.abort(); g.rendre({ mesure: 0, hebergement: 0 });
  await assert.rejects(deux, { name: 'AbortError' }); assert.equal(JSON.parse(readFileSync(accord, 'utf8')).enVol, 0); await g.place();
});

test('le vrai départ : jour plein = rouge et aucun appel ensuite ; 2e page lue ; listes muettes = refus, de nuit aussi', async () => {
  gh.pieces = [...Array.from({ length: 150 }, (_, i) => piece(1000 + i, 'causes-x')), piece(1, 'transfert-compta-58000000-main-1')];
  const d = await debut(); assert.equal(d.code, 1); assert.match(d.dit, /::error::garde-fou : passage refusé avant tout appel à l’appli \(plafond du jour/); assert.match(d.dit, /58\.0 Mo pris ce jour sur 60/);
  assert.equal((await robot(BOUCLE)).code, 1); assert.equal(appli.appels, 0); await fin(); assert.equal(nom(), '');
  gh.pieces = []; gh.runs = [{ id: 50, path: '.github/workflows/compta-journal.yml', head_branch: 'main' }, { id: 51, path: '.github/workflows/compta-archive.yml', head_branch: 'main' }, { id: 52, path: '.github/workflows/compta-classement.yml', head_branch: 'main' }];
  const e = await debut(); assert.equal(e.code, 0); assert.match(e.dit, /2 autre\(s\) passage\(s\) en cours ; place accordée à celui-ci : 10\.0 Mo/); rmSync(accord);
  for (const muet of ['runs', 'artifacts']) { gh.muet = muet; const x = await debut({ GITHUB_EVENT_NAME: 'schedule' }); assert.equal(x.code, 1); assert.match(x.dit, /total déjà pris illisible/); assert.ok(!existsSync(accord)); }
});

test('étape « Compter ce passage », son vrai script : contenu chiffré, nom au bon compte, code rouge gardé ; sans accord, rien', async () => {
  const script = /run: \|\n([\s\S]*?)\n {4}- name: Envoyer/.exec(lire('.github/actions/compte-compta/action.yml'))?.[1] || '', compter = async () => { const T2 = mkdtempSync(path.join(D, 'r-')); const x = await new Promise((ok) => { const c = spawn('bash', ['-eo', 'pipefail', '-c', script], { cwd: RACINE, env: { PATH: process.env.PATH, RUNNER_TEMP: T2, GARDE_COMPTA: accord, GITHUB_OUTPUT: sortie, GITHUB_EVENT_NAME: 'schedule' } }); c.on('close', ok); }); return { code: x, fichiers: existsSync(path.join(T2, 'compte')) ? readdirSync(path.join(T2, 'compte')).sort() : [] }; };
  assert.deepEqual(await compter(), { code: 0, fichiers: [] }); assert.equal(nom(), '');
  await debut(); appli.mo = 30; await robot(BOUCLE);
  assert.deepEqual(await compter(), { code: 1, fichiers: ['LISEZ-MOI.txt', 'compte.cle.enc', 'compte.tgz.enc'] }); assert.equal(nom(), 'transfert-compta-30000000-main-1');
});

test('passage de nuit sans rien prendre : compté quand même, sa place est rendue aux lancements à la main', async () => {
  await debut({ GITHUB_EVENT_NAME: 'schedule' }); assert.equal((await fin()).code, 0); assert.equal(nom(), 'transfert-compta-0-nuit-1');
  rmSync(accord); rmSync(sortie); await debut(); await fin(); assert.equal(nom(), '');
  await debut({ GITHUB_EVENT_NAME: 'schedule', GITHUB_WORKFLOW_REF: 'x/y/.github/workflows/compta-archive.yml@refs/heads/main' }); appli.mo = 1; await robot(`await appli('op=etat');`); await fin(); assert.equal(nom(), 'transfert-compta-1000000-main-1', 'l’Archive du mois ne rend pas la place des trois robots de chaque nuit');
});

test('les vrais programmes des quatre robots, place déjà prise : chacun s’arrête à son premier appel, code 1, l’appli ne voit rien', async () => {
  const PROGRAMMES = [['classement.mjs', '--an=2025'], ['classement-base.mjs', '--an=2025'], ['charger.mjs', '--an=2025'], ['societe-base.mjs', '--an=2025', '--entite=CHELSY'], ['pieces-entite.mjs', '--an=2025', '--entite=CHELSY'], ['avis.mjs', '--an=2025'], ['intermediaires.mjs', '--an=2025'], ['../archive/archive.mjs', '--an=2025'], ['fec-seul.mjs', '--entite=CHELSY', '--annees=2023']];
  for (const [f, ...args] of PROGRAMMES) {
    writeFileSync(accord, JSON.stringify({ accorde: 25 * MO, appel: 5 * MO, hebergement: 0, base: 21 * MO, enVol: 0, nuit: false }));
    const x = await lancer([`compta/preuves/${f}`, ...args]); assert.equal(x.code, 1, f + x.dit); assert.match(x.dit, ARRET, f); assert.equal(appli.appels, 0, f);
  }
  const lances = new Set(ROBOTS.flatMap((w) => [...flux(w).matchAll(/run: node compta\/(?:preuves\/)?(\S+)/g)].map((m) => path.basename(m[1])))); lances.delete('annees.mjs');
  assert.deepEqual([...lances].sort(), PROGRAMMES.map(([f]) => path.basename(f)).sort(), 'tous les programmes lancés par les quatre robots');
});

test('les quatre robots : garde-fou avant l’année et avant tout appel, compte gardé même rouge ; surveillés, donc alerte ; aucun autre appel à l’appli', () => {
  const alerte = lire('.github/workflows/surveillance.yml');
  for (const w of ROBOTS) {
    const y = flux(w), d = y.indexOf('garde-fou.mjs debut-compta'), premier = y.search(/run: node compta\//);
    assert.ok(d > 0 && premier > d, w); assert.match(y, / {4}env:\n(?: {6}.*\n)* {6}GARDE_COMPTA: /, w); assert.match(y, /\n {2}actions: read/);
assert.match(y, /\n {8}if: always\(\)\n {8}uses: \.\/\.github\/actions\/compte-compta\n$/, w); assert.ok(y.indexOf('actions/checkout@') < d);
    assert.ok(alerte.includes(`'${/^name: (.+)$/m.exec(y)?.[1]}'`), w);
  }
  const a = lire('.github/actions/compte-compta/action.yml');
  assert.match(a, /if: always\(\) && steps\.compte\.outputs\.nom != ''\n {6}uses: actions\/upload-artifact@v4/); assert.doesNotMatch(a, /path: .*GARDE_COMPTA/);
  for (const d of ['compta/preuves', 'compta/archive']) for (const f of readdirSync(path.join(RACINE, d)).filter((x) => /\.m?js$/.test(x) && x !== 'charger.mjs')) assert.doesNotMatch(lire(`${d}/${f}`), /\/api\/compta\?|_adresse\.js/, f);
  assert.match(lire('compta/preuves/classement.mjs'), /garderAussiALArret\(surPlace\)/); assert.match(lire('compta/preuves/charger.mjs'), /garderAussiALArret\(memoire\)/);
});
