// Lot session-ecran-1 (23/12/2026, étape 49, É-E8) : le robot d'écran échange le jeton signé de GitHub contre une session de
// 30 minutes, lecture seule, liste fermée (api/_session_ecran.js). Aucun réseau : clé et jetons inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const REGLAGES = ['NOTION_TOKEN', 'APP_PASSWORD'], SECRETS = ['inventé-un', 'inventé-deux'];
REGLAGES.forEach((n, i) => { process.env[n] = SECRETS[i]; });
process.env.ROBOT_LECTURE = 'x'.repeat(40);
const { DEPOT, IDS_SOCIETES } = await import('../api/_config.js');
const { guard, isLoggedIn, lectureSeule } = await import('../api/_lib.js');
const { cookieEcran, sessionEcran, lecturePermise, COOKIE_ECRAN, DUREE_S } = await import('../api/_session_ecran.js');
const { default: login } = await import('../api/login.js');
const { vientDeGithub } = await import('../api/_direct.js');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const autre = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (/** @type {any} */ x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const ECRAN = `${DEPOT}/.github/workflows/ecran.yml@refs/heads/main`;
function jeton(/** @type {any} */ change = {}, cle = privateKey, kid = 'k1') {
  const t = Math.floor(Date.now() / 1000);
  const p = { iss: 'https://token.actions.githubusercontent.com', aud: 'mon-qg', repository: DEPOT, ref: 'refs/heads/main', exp: t + 300, nbf: t - 5, workflow_ref: ECRAN, job_workflow_ref: ECRAN, ...change };
  const corps = b64({ alg: 'RS256', kid }) + '.' + b64(p);
  return corps + '.' + crypto.sign('RSA-SHA256', Buffer.from(corps), cle).toString('base64url');
}
let cles = /** @type {any} */ ({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
const appels = /** @type {string[]} */ ([]);
globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => { appels.push(String(u)); if (!String(u).includes('.well-known/jwks')) throw new Error('réseau interdit'); if (!cles) throw new Error('GitHub injoignable'); return { json: async () => cles }; });
const rep = () => { const r = /** @type {any} */ ({ statusCode: 0, entetes: {}, setHeader(/** @type {string} */ k, /** @type {any} */ v) { this.entetes[k] = v; }, end(/** @type {any} */ b) { this.corps = b; } }); return r; };
const entrer = async (/** @type {string} */ t, corps = { ecran: true }) => { const r = rep(); await login({ method: 'POST', url: '/api/login', headers: t ? { authorization: 'Bearer ' + t } : {}, body: corps }, r); return r; };
const cookie = (maintenant = Date.now(), s = SECRETS) => cookieEcran(s, maintenant).split(';')[0];
/** @returns {{ passe: boolean, code: number }} */
const garder = (/** @type {string} */ url, { c = cookie(), method = 'GET', query = /** @type {any} */ (undefined) } = {}) => { const r = rep(); return { passe: guard({ method, url, headers: { cookie: c }, ...(query ? { query } : {}) }, r), code: r.statusCode }; };

test('une réponse d’erreur de GitHub à la place des clés n’est pas gardée : l’appel suivant relit', async () => {
  const bonnes = cles; cles = null; // injoignable
  assert.equal((await entrer(jeton())).statusCode, 401);
  cles = { message: 'erreur' };
  assert.equal(await vientDeGithub({ headers: { authorization: 'Bearer ' + jeton() } }), false);
  cles = bonnes;
  assert.equal(await vientDeGithub({ headers: { authorization: 'Bearer ' + jeton() } }), true);
});

test('le robot d’écran sur main entre : cookie de 30 minutes, protégé, puis lecture permise', async () => {
  const r = await entrer(jeton());
  assert.equal(r.statusCode, 200);
  const c = r.entetes['Set-Cookie'];
  assert.match(c, new RegExp(`^${COOKIE_ECRAN}=\\d+\\.[0-9a-f]{64}; Path=/; Max-Age=1800; HttpOnly; Secure; SameSite=Strict$`));
  assert.equal(DUREE_S, 1800);
  assert.equal(garder('/api/home?op=coeur&vue=huit', { c: c.split(';')[0] }).passe, true);
  assert.equal((await entrer(jeton({ workflow_ref: undefined }))).statusCode, 200, 'un seul des deux chemins suffit');
});

test('refusés, sans cookie : autre robot, branche, dépôt, jeton périmé, mal signé, coupé, absent', async () => {
  const t = Math.floor(Date.now() / 1000), tri = ECRAN.replace('ecran.yml', 'tri-mails.yml');
  for (const [nom, j] of /** @type {[string, string][]} */ ([
    ['autre robot', jeton({ workflow_ref: tri, job_workflow_ref: tri })], ['chemins différents', jeton({ job_workflow_ref: tri })], ['chemins différents (2)', jeton({ workflow_ref: tri })],
    ['aucun chemin', jeton({ workflow_ref: undefined, job_workflow_ref: undefined })], ['fichier au nom voisin', jeton({ workflow_ref: ECRAN.replace('ecran.yml', 'x-ecran.yml') })],
    ['autre branche', jeton({ ref: 'refs/heads/x' })], ['chemin d’une autre branche', jeton({ workflow_ref: ECRAN.replace('main', 'x') })], ['autre dépôt', jeton({ repository: 'x/y' })],
    ['périmé', jeton({ exp: t - 1 })], ['autre clé', jeton({}, autre.privateKey)], ['coupé', jeton().slice(0, -20)], ['illisible', '%%%'], ['absent', '']])) {
    const r = await entrer(j);
    assert.equal(r.statusCode, 401, nom); assert.equal(r.entetes['Set-Cookie'], undefined, nom);
  }
});

test('l’entrée du robot ne touche pas au compteur d’essais (adresse bloquée comprise), et « ecran » doit être exactement vrai', async () => {
  appels.length = 0;
  assert.equal((await entrer(jeton())).statusCode, 200); assert.equal((await entrer('')).statusCode, 401);
  assert.deepEqual(appels.filter((u) => !u.includes('jwks')), [], 'aucune lecture ni écriture de la base');
  const s = fs.readFileSync(new URL('../api/login.js', import.meta.url), 'utf8');
  assert.ok(s.indexOf('body.ecran === true') > 0 && s.indexOf('body.ecran === true') < s.indexOf('await lireEssais('), 'avant le compteur');
});

test('sans mot de passe ou sans second secret : ni cookie ni session', async () => {
  for (const nom of REGLAGES) {
    const avant = process.env[nom], c = cookie(); process.env[nom] = '';
    try { const r = await entrer(jeton()); assert.ok(r.statusCode >= 400, nom); assert.equal(r.entetes['Set-Cookie'], undefined); assert.equal(garder('/api/home?op=a-toi', { c }).passe, false); } finally { process.env[nom] = avant; }
  }
  const v = cookie(Date.now(), ['', '']).split('=')[1];
  assert.equal(sessionEcran(v, ['', '']), false, 'bien signé, mais sans secret'); assert.equal(sessionEcran(v, []), false);
});

test('cookie périmé, prolongé, modifié, signé avec un autre secret, mal formé : 401, jamais une exception', () => {
  const v = cookie().split('=')[1], [fin, sig] = v.split('.');
  for (const [nom, c] of [['périmé', cookie(Date.now() - 1801e3)], ['prolongé', `${COOKIE_ECRAN}=${Number(fin) + 60}.${sig}`], ['modifié', `${COOKIE_ECRAN}=${fin}.${sig.slice(0, -1)}${sig.endsWith('0') ? 1 : 0}`],
    ['autre mot de passe', cookie(Date.now(), [SECRETS[0], 'z'])], ['autre jeton', cookie(Date.now(), ['z', SECRETS[1]])],
    ['%', `${COOKIE_ECRAN}=%`], ['vide', `${COOKIE_ECRAN}=`], ['sans point', `${COOKIE_ECRAN}=${sig}`], ['trop loin', cookie(Date.now() + 3600e3)], ['espace', `${COOKIE_ECRAN}=${fin}.${sig}.x`]]) {
    assert.deepEqual(garder('/api/home?op=a-toi', { c }), { passe: false, code: 401 }, nom);
  }
});

test('lectures permises : exactement celles des écrans gardés, adresse réécrite par Vercel comprise', () => {
  for (const url of ['/api/home?op=coeur&vue=huit', '/api/home?op=coeur&vue=fiche8&id=abc', '/api/home?op=a-toi', '/api/home?op=papiers-a-valider&an=2025&domaine=lmnp', '/api/home?op=pieces-recherche&q=a',
    '/api/home?op=compta-etat&s=liste', '/api/compta-etat?s=liste', '/api/compta-etat?op=compta-etat&s=liste', '/api/compta-etat?s=lmnp&vue=fraicheur', '/api/compta-etat?s=lmnp&vue=photo&an=2025&copie=1', '/api/compta-etat?s=perso&copie=1', `/api/compta-etat?s=${IDS_SOCIETES[0]}&an=2025`]) assert.equal(garder(url).passe, true, url);
  assert.equal(garder('/api/compta-etat?s=liste', { query: { op: 'compta-etat', s: 'liste' } }).passe, true, 'adresse d’origine, op ajoutée par Vercel');
  const v = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(v.rewrites.some((/** @type {any} */ r) => r.source === '/api/compta-etat' && r.destination === '/api/home?op=compta-etat'));
});

test('tout le reste : 403', () => {
  for (const url of ['/api/home?op=sites', '/api/home?op=siri-cle', '/api/home?op=papier-image&an=2025', '/api/home?op=sans-justificatif&an=2025', '/api/home?op=ecarts-constates', '/api/home?op=papiers-manquants', '/api/home?op=fec-causes&an=2025', '/api/home?op=grand-livre-lmnp&an=2025', '/api/home?op=push&quoi=cle', '/api/home?op=push&quoi=resume', '/api/home?op=memoire', '/api/home?op=lmnp', '/api/home?op=lmnp-coffre', '/api/home?op=nouvelle-op', '/api/home', '/api/home?op=',
    '/api/home?op=coeur', '/api/home?op=coeur&vue=', '/api/home?op=coeur&vue=jour', '/api/home?op=coeur&vue=huit&vue=jour', '/api/home?op=coeur&vue=huit&vue=huit', '/api/home?op=coeur&vue=HUIT', '/api/home?op=COEUR&vue=huit', '/api/home?op=coeur%20&vue=huit',
    '/api/home?op=a-toi&op=sites', '/api/home?op=sites&op=a-toi', '/api/home?op=a-toi&op=a-toi', '/api/compta-etat?op=sites', '/api/compta-etat?op=a-toi', '/api/compta-etat?s=reglages&r=comptes', '/api/compta-etat?s=reglages&r=collecte', '/api/compta-etat?s=lmnp&s=reglages', '/api/compta-etat', '/api/compta-etat?s=nouveau', '/api/compta-etat?s=lmnp&vue=piece', '/api/compta-etat?s=lmnp&vue=preuves', '/api/compta-etat?s=lmnp&vue=comptable', '/api/compta-etat?s=lmnp&vue=nouvelle', '//[', '/api/lmnp?op=a-toi', '/api/journal?op=a-toi', '/api/journal?op=coeur&vue=huit&id=x', '/api/auth/login?op=coeur&vue=huit', '/api/home/?op=a-toi', '//api/home?op=a-toi', '/api/home/../journal?op=a-toi']) assert.deepEqual(garder(url), { passe: false, code: 403 }, url);
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'get']) assert.equal(garder('/api/home?op=a-toi', { method }).code, 403, method);
  // ce que home.js servirait (req.query.op d'abord) doit être ce que l'adresse demande
  for (const query of [{ op: 'sites' }, { op: ['a-toi', 'sites'] }, { op: ['a-toi'] }]) assert.equal(garder('/api/home?op=a-toi', { query }).code, 403, JSON.stringify(query));
  assert.equal(garder('/api/home', { query: { op: 'a-toi' } }).code, 403, 'op absente de l’adresse directe : doute');
  assert.equal(garder('/api/home?op=coeur&vue=huit', { query: { op: 'coeur', vue: 'jour' } }).code, 403);
  assert.equal(garder('/api/compta-etat?s=lmnp', { query: { op: 'compta-etat', s: 'reglages' } }).code, 403);
  assert.equal(lecturePermise({ method: 'GET' }), false);
});

test('les autres sessions ne changent pas : utilisateur, robot « lecture seule », personne', () => {
  const session = 'qg_session=' + crypto.createHmac('sha256', SECRETS[1]).update('mon-qg-session-v1').digest('hex');
  assert.equal(garder('/api/home?op=sites', { c: session + '; ' + cookie() }).passe, true, 'utilisateur connecté, même avec le cookie du robot');
  assert.equal(garder('/api/home?op=coeur', { c: session, method: 'POST' }).passe, true);
  const lecture = 'qg_lecture=' + crypto.createHmac('sha256', 'x'.repeat(40)).update('mon-qg-lecture-v1').digest('hex');
  assert.equal(garder('/api/home?op=lmnp&an=2025', { c: lecture }).passe, true);
  assert.equal(garder('/api/home?op=a-toi', { c: '' }).code, 401);
  assert.equal(isLoggedIn({ headers: { cookie: cookie() } }), false); assert.equal(lectureSeule({ headers: { cookie: cookie() } }), false);
});
