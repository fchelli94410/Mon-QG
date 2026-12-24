// Lot secours-lecture-2 (24/12/2026) : l'appli de secours lit OneDrive et Outlook par une connexion à elle, en lecture seule, acceptée
// par un code. Microsoft, la base et Graph sont joués ici ; aucune vraie clé, aucun réseau, aucune donnée réelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { activerLecture, reglageLecture, repondreLecture, oublierLecture, estLecture } from '../api/_ms_lecture.js';
import { jetonServeur, oublierJetons, jetonMail, ecrireEtat } from '../api/_tri_boite.js';
import { opAutorisee, ACCES_COMPTA } from '../api/_compta_acces.js';
import { passage, MOTS, appelReel } from '../compta/garde/acces.mjs';
import route from '../api/compta.js';
import { DEPOT } from '../api/_config.js';
import { MOI, alias } from './aide-adresses.js';

const f = (/** @type {string} */ x) => x; // valeurs inventées
const APP = '11111111-1111-4111-8111-111111111111', ANNUAIRE = '22222222-2222-4222-8222-222222222222'; // inventé
const LECTURES = 'https://graph.microsoft.com/Files.Read.All https://graph.microsoft.com/Mail.Read';
const FICHIERS = 'Files.Read.All offline_access', ECRIT = 'Mail.ReadWrite Files.ReadWrite offline_access';
const REGLE = { MICROSOFT_LECTURE_CLIENT_ID: APP, MICROSOFT_LECTURE_TENANT_ID: ANNUAIRE, SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_KEY: f('cle-base-inventee'), APP_PASSWORD: f('mot-de-passe-invente') }; // inventé
const b64 = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const identite = (/** @type {any} */ o = {}) => `x.${b64({ aud: APP, tid: ANNUAIRE, preferred_username: MOI, ...o })}.y`;
const accepte = (/** @type {any} */ o = {}) => ({ access_token: f('acces-1'), refresh_token: f('durable-1'), expires_in: 3600, scope: `profile openid email ${LECTURES}`, id_token: identite(), ...o });
const rep = (/** @type {number} */ s, /** @type {any} */ c) => new Response(typeof c === 'string' ? c : JSON.stringify(c), { status: s });

/** Monde joué : base (lignes de qg_etat), Microsoft (réponses données dans l'ordre, la dernière se répète), Graph.
 * @param {(m: any) => Promise<void>} suite @param {{ env?: any, jetons?: any[], actif?: boolean, fichiers?: any, mails?: any }} [o] */
async function monde(suite, { env = {}, jetons = [], actif = true, fichiers = [200, { value: [] }], mails = [200, { value: [] }] } = {}) {
  const avant = { ...process.env }, vrai = globalThis.fetch, log = console.log, warn = console.warn, erreur = console.error;
  for (const k of Object.keys(process.env)) if (/^(MICROSOFT_|SUPABASE_|APP_PASSWORD|NOTION_)/.test(k)) delete process.env[k];
  for (const [k, v] of Object.entries({ ...REGLE, ...env })) if (v !== undefined) process.env[k] = /** @type {string} */ (v);
  /** @type {any} */ const m = { base: new Map(), microsoft: [], graph: [], autres: [], notion: null, jetons: [...jetons], console: [], ecritures: 0, panneBase: null, lent: 0, n: 0 };
  console.log = console.warn = console.error = (...a) => { m.console.push(a.join(' ')); };
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ url, /** @type {any} */ o = {}) => {
    const u = new URL(String(url)), methode = o.method || 'GET';
    if (u.host === 'base.test') {
      const retour = m.lent; if (retour) { const r = await joue(); await new Promise((ok) => setTimeout(ok, retour)); return r; } // écrit tout de suite, réponse en retard
      return joue();
    }
    async function joue() {
      const cle = (u.searchParams.get('cle') || '').replace(/^eq\./, ''), maj = (u.searchParams.get('maj') || '').replace(/^eq\./, '');
      if (m.panneBase && m.panneBase(methode, o.body ? JSON.parse(o.body) : null)) return rep(503, 'indisponible');
      if (methode === 'GET') { const l = m.base.get(cle); return rep(200, l ? [l] : []); }
      m.ecritures++;
      const heure = `2027-01-01T00:00:00.${String(++m.n).padStart(6, '0')}+00:00`; // une heure de base par écriture
      if (methode === 'POST') { for (const x of JSON.parse(o.body)) { if (!u.searchParams.get('on_conflict') && m.base.has(x.cle)) return rep(409, 'doublon'); m.base.set(x.cle, { ...x, maj: heure }); } return rep(201, ''); }
      const l = m.base.get(cle); if (!l || l.maj !== maj) return rep(200, []);
      m.base.set(cle, { ...l, ...JSON.parse(o.body), maj: heure }); return rep(200, [m.base.get(cle)]);
    }
    if (u.host === 'login.microsoftonline.com') {
      const champs = Object.fromEntries(new URLSearchParams(o.body)); m.microsoft.push({ chemin: u.pathname, champs });
      if (u.pathname.endsWith('/devicecode')) { const n = m.microsoft.filter((/** @type {any} */ x) => x.chemin.endsWith('/devicecode')).length; return rep(200, m.demande || { user_code: `CODE${n}`, device_code: `secret-demande-${n}`, verification_uri: 'https://login.microsoft.com/device', expires_in: 900, interval: 5 }); }
      const r = m.jetons.length > 1 ? m.jetons.shift() : m.jetons[0];
      if (r instanceof Error) throw r;
      return typeof r === 'function' ? r(m) : Array.isArray(r) ? rep(r[0], r[1]) : rep(200, r);
    }
    if (u.host === 'graph.microsoft.com') { m.graph.push({ chemin: u.pathname + u.search, methode, jeton: o.headers.Authorization }); return rep(...(/** @type {[number, any]} */ (u.pathname.includes('/drive/') ? fichiers : mails))); }
    if (u.host === 'api.notion.com' && m.notion) {
      if (methode === 'PATCH') { m.notion = JSON.parse(o.body); return rep(200, {}); }
      return rep(200, { results: u.pathname.endsWith('/query') ? [{ id: 'ligne', properties: {} }] : [{ id: 'bloc', type: 'code', ...m.notion }] });
    }
    m.autres.push(u.host); return rep(500, 'inattendu');
  });
  activerLecture(actif); oublierJetons(); oublierLecture();
  try { await suite(m); } finally {
    globalThis.fetch = vrai; console.log = log; console.warn = warn; console.error = erreur; activerLecture(false); oublierJetons(); oublierLecture();
    for (const k of Object.keys(process.env)) if (!(k in avant)) delete process.env[k]; Object.assign(process.env, avant);
  }
}
const vite = { pause: async () => {} };
const demander = () => repondreLecture({ mode: 'demander' }, vite), finir = (/** @type {string} */ id, o = vite) => repondreLecture({ mode: 'finir', id }, o), essayer = () => repondreLecture({ mode: 'essayer' }, vite);
const refus = (/** @type {string} */ error, extra = {}) => [400, { error, error_description: `AADSTS70000: texte avec ${MOI}`, ...extra }];
const connecte = async (/** @type {any} */ m, r = accepte()) => { m.jetons = [r]; const d = await demander(), f = await finir(d.id); assert.equal(f.etat, 'acces-accepte'); m.microsoft.length = 0; oublierLecture(); return d.id; };
const toutBase = (/** @type {any} */ m) => JSON.stringify([...m.base.values()]);

test('cas 1 : sans les deux réglages, ou hors du calcul à part, rien n’est branché et rien n’est écrit', async () => {
  for (const o of [{ env: { MICROSOFT_LECTURE_CLIENT_ID: undefined, MICROSOFT_LECTURE_TENANT_ID: undefined } }, { env: { MICROSOFT_LECTURE_CLIENT_ID: ' ', MICROSOFT_LECTURE_TENANT_ID: '' } }, { actif: false }]) await monde(async (m) => {
    assert.equal(reglageLecture().etat, 'aucune');
    for (const mode of ['demander', 'finir', 'essayer']) assert.deepEqual(await repondreLecture({ mode, id: 'x' }, vite), { ok: false, etat: 'pas-branche' });
    assert.deepEqual([m.microsoft.length, m.ecritures, m.graph.length], [0, 0, 0]);
  }, o);
});
test('cas 1 : sans réglage de lecture, la demande à Microsoft est celle d’avant, au caractère près, et le jeton gardé ressert', async () => {
  await monde(async (m) => {
    const L = 'ancien-durable'; m.notion = {}; await ecrireEtat({ rowId: 'ligne', blocId: 'bloc' }, { rt: L, rtLe: Date.now() }); // état du tri, comme l'appli l'écrit
    m.jetons = [{ access_token: f('ancien'), refresh_token: L }];
    assert.equal(await jetonServeur(ECRIT), 'ancien'); assert.equal(await jetonServeur(ECRIT, { lecture: true }), 'ancien');
    assert.equal(m.microsoft.length, 1);
    assert.equal(m.microsoft[0].chemin, `/${ANNUAIRE}/oauth2/v2.0/token`);
    assert.deepEqual(m.microsoft[0].champs, { client_id: APP, client_secret: f('ancien-secret'), refresh_token: L, grant_type: 'refresh_token', scope: ECRIT });
  }, { env: { MICROSOFT_LECTURE_CLIENT_ID: undefined, MICROSOFT_LECTURE_TENANT_ID: undefined, MICROSOFT_CLIENT_ID: APP, MICROSOFT_TENANT_ID: ANNUAIRE, MICROSOFT_CLIENT_SECRET: f('ancien-secret'), NOTION_TOKEN: 'x' }, actif: true }); // inventé
});
test('cas 2 : un seul réglage, ou mal écrit = fermé, aucun jeton, jamais l’ancienne connexion', async () => {
  for (const env of [{ MICROSOFT_LECTURE_TENANT_ID: undefined }, { MICROSOFT_LECTURE_CLIENT_ID: '' }, { MICROSOFT_LECTURE_CLIENT_ID: 'pas-un-numero' }, { MICROSOFT_LECTURE_TENANT_ID: 'common' }]) await monde(async (m) => {
    assert.equal(reglageLecture().etat, 'fermee');
    assert.deepEqual(await demander(), { ok: false, etat: 'reglage-illisible' });
    assert.equal(await jetonServeur(FICHIERS), null); assert.equal(await jetonServeur(ECRIT, { lecture: true }), null); assert.equal(await jetonMail('vieux'), null);
    assert.deepEqual([m.microsoft.length, m.autres.length], [0, 0]);
  }, { env: { ...env, MICROSOFT_CLIENT_ID: APP, MICROSOFT_CLIENT_SECRET: f('ancien-secret'), NOTION_TOKEN: 'x' } }); // inventé
});
test('cas 3 : réglé mais jamais connecté : aucun jeton, aucun appel à Microsoft ni à Notion', async () => {
  await monde(async (m) => {
    assert.equal(await jetonServeur(FICHIERS), null);
    assert.deepEqual(await essayer(), { ok: false, etat: 'jamais-connecte', fichiers: false, mails: false });
    assert.deepEqual([m.microsoft.length, m.autres.length, m.ecritures], [0, 0, 0]);
  });
});
test('cas 4 et 16 : connexion normale ; code effacé, partie secrète et connexion chiffrées, jeton neuf en lecture seule', async () => {
  await monde(async (m) => {
    m.jetons = [refus('authorization_pending'), accepte()];
    const d = await demander();
    assert.deepEqual(Object.keys(d).sort(), ['attendre', 'etat', 'id', 'ok']); assert.equal(d.etat, 'code-pret');
    assert.deepEqual(m.microsoft[0], { chemin: `/${ANNUAIRE}/oauth2/v2.0/devicecode`, champs: { client_id: APP, scope: 'openid profile offline_access Files.Read.All Mail.Read' } });
    const l = m.base.get('ms-lecture-code').valeur; assert.equal(l.code, 'CODE1'); assert.equal(l.adresse, 'https://login.microsoft.com/device');
    assert.doesNotMatch(toutBase(m), /secret-demande/);
    assert.equal((await finir(d.id)).etat, 'attente');
    assert.deepEqual(await finir(d.id), { ok: true, etat: 'acces-accepte' });
    assert.deepEqual(m.microsoft[1].champs, { client_id: APP, grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: 'secret-demande-1' });
    assert.doesNotMatch(toutBase(m), /CODE1|secret-demande|durable-1|acces-1/); assert.ok(!toutBase(m).includes(MOI));
    m.jetons = [accepte({ access_token: f('acces-2') })];
    assert.equal(await jetonServeur(FICHIERS), 'acces-2');
    assert.deepEqual(m.microsoft.at(-1).champs, { client_id: APP, grant_type: 'refresh_token', refresh_token: f('durable-1'), scope: 'openid profile offline_access Files.Read.All Mail.Read' });
  });
});
test('cas 5 : pas encore tapé, Microsoft demande de ralentir : attente, demande gardée', async () => {
  await monde(async (m) => {
    m.jetons = [refus('authorization_pending'), refus('slow_down'), accepte()];
    const { id } = await demander();
    assert.deepEqual(await finir(id), { ok: true, etat: 'attente' });
    assert.deepEqual(await finir(id), { ok: true, etat: 'attente', ralentir: true });
    assert.equal((await finir(id)).etat, 'acces-accepte');
  });
});
test('cas 6 : refusé, périmé, accord d’un administrateur : rien de rangé, code effacé, la connexion précédente reste', async () => {
  for (const [r, mot] of /** @type {[any, string][]} */ ([[refus('authorization_declined'), 'refuse'], [refus('access_denied'), 'refuse'], [refus('expired_token'), 'expire'], [refus('invalid_grant', { error_codes: [90094] }), 'accord-administrateur'], [refus('consent_required', { error_codes: [65001] }), 'accord-administrateur'], [refus('invalid_client', { error_codes: [7000218] }), 'reglage-refuse'], [refus('interaction_required', { error_codes: [53003] }), 'refuse']])) await monde(async (m) => {
    await connecte(m); const avant = JSON.stringify(m.base.get('ms-lecture'));
    m.jetons = [r]; const { id } = await demander();
    assert.deepEqual(await finir(id), { ok: false, etat: mot });
    assert.deepEqual(await finir(id), { ok: false, etat: mot }, 'réponse perdue : même réponse, sans rappeler Microsoft'); assert.equal(m.microsoft.length, 2);
    assert.equal(JSON.stringify(m.base.get('ms-lecture')), avant); assert.doesNotMatch(toutBase(m), /CODE2|"secret":null/); assert.equal(m.base.get('ms-lecture-code').valeur.code, undefined);
  });
  await monde(async (m) => { // quinze minutes passées : dit sans Microsoft
    const { id } = await demander(); const appels = m.microsoft.length;
    assert.deepEqual(await repondreLecture({ mode: 'finir', id }, { ...vite, maintenant: Date.now() + 16 * 60000 }), { ok: false, etat: 'expire' }); assert.equal(m.microsoft.length, appels);
  });
});
test('cas 7 et 20 : un autre compte, même du domaine, même un alias, ou un autre annuaire : refusé, rien de rangé', async () => {
  const domaine = MOI.split('@')[1];
  for (const id_token of [identite({ preferred_username: `collegue@${domaine}` }), identite({ preferred_username: alias('autre') }), identite({ preferred_username: `x${MOI}` }), identite({ preferred_username: undefined }), identite({ tid: APP }), identite({ aud: ANNUAIRE }), 'illisible', undefined]) await monde(async (m) => {
    m.jetons = [accepte({ id_token })]; const { id } = await demander();
    assert.deepEqual(await finir(id), { ok: false, etat: 'autre-compte' }); assert.equal(m.base.has('ms-lecture'), false); assert.doesNotMatch(toutBase(m), /durable|collegue/);
  });
  await monde(async (m) => { m.jetons = [accepte({ id_token: identite({ preferred_username: ` ${MOI.toUpperCase()}` }) })]; const { id } = await demander(); assert.equal((await finir(id)).etat, 'acces-accepte'); });
  const HEX = 'abcdefab-abcd-4bcd-8bcd-abcdefabcdef'; // inventé
  await monde(async (m) => { m.jetons = [accepte({ id_token: identite({ aud: HEX, tid: HEX }) })]; const { id } = await demander(); assert.equal((await finir(id)).etat, 'acces-accepte'); }, { env: { MICROSOFT_LECTURE_CLIENT_ID: HEX.toUpperCase(), MICROSOFT_LECTURE_TENANT_ID: HEX.toUpperCase() } });
});
test('cas 8 : droit d’écriture ou inconnu, lecture oubliée, pas de jeton durable : refusé, à la connexion et à chaque jeton neuf', async () => {
  const mauvais = /** @type {[any, string][]} */ ([[{ scope: `${LECTURES} Mail.ReadWrite` }, 'droits-en-trop'], [{ scope: `${LECTURES} https://graph.microsoft.com/Mail.Send` }, 'droits-en-trop'], [{ scope: `${LECTURES} Droit.Nouveau` }, 'droits-en-trop'], [{ scope: 'Files.Read.All' }, 'droits-manquants'], [{ scope: undefined }, 'droits-manquants']]);
  for (const [r, mot] of [...mauvais, /** @type {[any, string]} */ ([{ refresh_token: undefined }, 'sans-jeton-durable'])]) await monde(async (m) => {
    m.jetons = [accepte(r)]; const { id } = await demander();
    assert.deepEqual(await finir(id), { ok: false, etat: mot }); assert.equal(m.base.has('ms-lecture'), false);
  });
  for (const [r, mot] of mauvais) await monde(async (m) => {
    await connecte(m); const secret = m.base.get('ms-lecture').valeur.secret; m.jetons = [accepte(r)];
    assert.equal(await jetonServeur(FICHIERS), null); assert.equal(m.base.get('ms-lecture').valeur.secret, secret, 'connexion gardée');
    assert.equal((await essayer()).etat, mot); m.jetons = [accepte()]; assert.equal((await essayer()).etat, 'essai-reussi');
    assert.equal(m.base.get('ms-lecture').valeur.raison, undefined, 'la raison s’efface');
  });
  await monde(async (m) => { m.jetons = [accepte({ scope: `openid profile email offline_access User.Read ${LECTURES}` })]; const { id } = await demander(); assert.equal((await finir(id)).etat, 'acces-accepte'); });
});
test('cas 9 et 18 : écriture, agenda, ou droit pas dit : aucun jeton ni appel, même juste après une lecture ; lecture dite = jeton', async () => {
  await monde(async (m) => {
    await connecte(m); const base = m.ecritures;
    for (const s of [undefined, '', 'offline_access', ECRIT, 'Files.ReadWrite offline_access', 'Mail.ReadWrite offline_access', 'Calendars.ReadWrite offline_access', 'Files.Read.All Mail.Send', 'Mail.Read Droit.Nouveau']) assert.equal(await jetonServeur(s), null, String(s));
    assert.deepEqual([m.microsoft.length, m.ecritures], [0, base]);
    assert.equal(await jetonServeur(ECRIT, { lecture: true }), 'acces-1'); assert.equal(await jetonServeur(FICHIERS), 'acces-1');
    for (const s of [undefined, ECRIT, FICHIERS + ' Files.ReadWrite']) assert.equal(await jetonServeur(s), null, 'après une lecture : ' + s);
    assert.equal(m.microsoft.length, 1, 'un seul jeton pour les deux lectures');
  });
  assert.equal(estLecture('Files.Read.All offline_access'), true); assert.equal(estLecture('files.readwrite'), false);
});
test('cas 10 : la fouille des mails et ses pièces jointes disent « lecture seule » ; aucune autre demande d’écriture ne le dit', () => {
  const s = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.equal((s.match(/lecture: true/g) || []).length, 1);
  assert.match(s, /op === 'mailspieces'[\s\S]{0,700}jetonServeur\('Mail\.ReadWrite Files\.ReadWrite offline_access', \{ lecture: true \}\)/);
});
test('cas 11 : accès retiré : dit une fois, plus redemandé, un nouveau code répare ; une panne ne marque rien', async () => {
  await monde(async (m) => {
    await connecte(m); m.jetons = [refus('invalid_grant', { error_codes: [50173] })];
    assert.equal(await jetonServeur(FICHIERS), null); assert.equal(await jetonServeur(FICHIERS), null); assert.equal(m.microsoft.length, 1);
    const v = m.base.get('ms-lecture').valeur; assert.equal(v.etat, 'a-refaire'); assert.equal(v.numero, 50173); assert.ok(!toutBase(m).includes(MOI));
    assert.deepEqual(await essayer(), { ok: false, etat: 'a-refaire', fichiers: false, mails: false });
    await connecte(m); assert.equal(await jetonServeur(FICHIERS), 'acces-1');
  });
  for (const r of [[503, 'panne'], [429, { error: 'temporarily_unavailable' }], [400, 'page'], [200, '{"access_'], [200, {}], new Error('coupé'), refus('inconnu')]) await monde(async (m) => {
    await connecte(m); const avant = JSON.stringify(m.base.get('ms-lecture')); m.jetons = [r];
    assert.equal(await jetonServeur(FICHIERS), null); assert.equal(JSON.stringify(m.base.get('ms-lecture')), avant);
    assert.equal((await essayer()).etat, 'microsoft-muet'); m.jetons = [accepte()]; assert.equal(await jetonServeur(FICHIERS), 'acces-1');
  });
  await monde(async (m) => { // inscription retirée chez Microsoft : dit, connexion pas marquée
    await connecte(m); const avant = JSON.stringify(m.base.get('ms-lecture'));
    for (const e of ['invalid_client', 'unauthorized_client']) { m.jetons = [refus(e)]; assert.equal((await essayer()).etat, 'reglage-refuse'); } assert.equal(JSON.stringify(m.base.get('ms-lecture')), avant);
  });
  for (const e of ['interaction_required', 'consent_required']) await monde(async (m) => { await connecte(m); m.jetons = [refus(e)]; assert.equal(await jetonServeur(FICHIERS), null); assert.equal(m.base.get('ms-lecture').valeur.etat, 'a-refaire', e); });
  await monde(async (m) => { // refus de l'ancienne pendant qu'une connexion neuve arrive : la neuve reste
    await connecte(m); m.jetons = [(/** @type {any} */ x) => { const l = x.base.get('ms-lecture'); x.base.set('ms-lecture', { ...l, valeur: { ...l.valeur, id: 'neuve' }, maj: 'plus-recente' }); return rep(400, { error: 'invalid_grant' }); }];
    assert.equal(await jetonServeur(FICHIERS), null); assert.equal(m.base.get('ms-lecture').valeur.etat, undefined);
  });
});
test('cas 12 : nouveau jeton durable rangé au plus une fois par douze heures, jamais par-dessus une connexion plus récente', async () => {
  await monde(async (m) => {
    await connecte(m); const n = m.ecritures; m.jetons = [accepte({ refresh_token: f('durable-2') })];
    const [a, b] = await Promise.all([jetonServeur(FICHIERS), jetonServeur('Mail.Read offline_access')]); assert.deepEqual([a, b], ['acces-1', 'acces-1']); assert.equal(m.microsoft.length, 1); assert.equal(m.ecritures, n);
    const l = m.base.get('ms-lecture'); l.valeur.le = new Date(Date.now() - 13 * 3600e3).toISOString(); oublierLecture();
    await jetonServeur(FICHIERS); assert.equal(m.ecritures, n + 1); oublierLecture(); m.jetons = [accepte({ refresh_token: f('durable-3') })];
    await jetonServeur(FICHIERS); assert.equal(m.microsoft.at(-1).champs.refresh_token, 'durable-2'); assert.equal(m.ecritures, n + 1);
    m.base.get('ms-lecture').valeur.le = new Date(Date.now() - 13 * 3600e3).toISOString(); oublierLecture();
    m.jetons = [(/** @type {any} */ x) => { x.base.get('ms-lecture').maj = 'plus-recente'; return rep(200, accepte({ refresh_token: f('durable-4') })); }, accepte()];
    assert.equal(await jetonServeur(FICHIERS), 'acces-1'); oublierLecture(); await jetonServeur(FICHIERS); assert.equal(m.microsoft.at(-1).champs.refresh_token, 'durable-2');
  });
  await monde(async (m) => { // jeton court : redemandé avant sa fin
    await connecte(m); m.jetons = [accepte({ expires_in: 60 })]; await jetonServeur(FICHIERS); await jetonServeur(FICHIERS); assert.equal(m.microsoft.length, 2);
  });
});
test('cas 13 : deux demandes : seule la dernière vit, l’ancienne s’arrête « remplace » sans rien ranger, même acceptée entre-temps', async () => {
  await monde(async (m) => {
    const a = await demander(), b = await demander(), appels = m.microsoft.length; m.jetons = [accepte()];
    assert.deepEqual(await finir(a.id), { ok: false, etat: 'remplace' }); assert.equal(m.microsoft.length, appels); assert.equal(m.base.has('ms-lecture'), false);
    assert.equal((await finir(b.id)).etat, 'acces-accepte'); assert.equal((await finir('')).etat, 'remplace');
  });
  await monde(async (m) => { // remplacée pendant l'appel à Microsoft
    const a = await demander(); m.jetons = [async () => { await demander(); return rep(200, accepte()); }];
    assert.equal((await finir(a.id)).etat, 'remplace'); assert.equal(m.base.has('ms-lecture'), false); assert.equal(m.base.get('ms-lecture-code').valeur.code, 'CODE2');
  });
});
test('cas 13 : une fin, un effacement ou un refus n’écrase jamais une demande plus récente ; une nouvelle connexion remplace le jeton gardé', async () => {
  const neuve = (/** @type {any} */ m) => { m.base.set('ms-lecture-code', { cle: 'ms-lecture-code', valeur: { id: 'neuve', code: 'CODE-NEUF' }, maj: 'plus-recente' }); };
  await monde(async (m) => { const { id } = await demander(); m.jetons = [() => { neuve(m); return rep(400, { error: 'access_denied' }); }]; await finir(id); assert.equal(m.base.get('ms-lecture-code').valeur.code, 'CODE-NEUF'); });
  await monde(async (m) => { // demande neuve juste après l'écriture de la connexion
    const { id } = await demander(); m.jetons = [accepte()]; m.panneBase = (/** @type {string} */ me) => { if (me === 'PATCH') neuve(m); return false; };
    assert.equal((await finir(id)).etat, 'acces-accepte'); assert.equal(m.base.get('ms-lecture-code').valeur.code, 'CODE-NEUF');
  });
  await monde(async (m) => { // jeton d'avant gardé en mémoire
    await connecte(m); assert.equal(await jetonServeur(FICHIERS), 'acces-1'); m.jetons = [accepte({ access_token: f('neuf-1'), refresh_token: f('durable-9') })];
    const { id } = await demander(); await finir(id); m.jetons = [accepte({ access_token: f('neuf-2') })]; assert.equal(await jetonServeur(FICHIERS), 'neuf-2');
  });
  await monde(async (m) => { // une durée annoncée trop longue est ramenée à quinze minutes
    m.demande = { user_code: 'X', device_code: 'y', verification_uri: 'https://microsoft.com/devicelogin', expires_in: 86400 }; await demander();
    assert.ok(Date.parse(m.base.get('ms-lecture-code').valeur.fin) <= Date.now() + 900e3);
  });
});
test('cas 14 : clé de la base ou mot de passe changé : connexion illisible, « a-refaire », rien montré', async () => {
  for (const k of ['SUPABASE_SERVICE_KEY', 'APP_PASSWORD']) await monde(async (m) => {
    await connecte(m); process.env[k] = 'change'; // inventé
    assert.equal(await jetonServeur(FICHIERS), null); assert.deepEqual(await essayer(), { ok: false, etat: 'a-refaire', fichiers: false, mails: false }); assert.equal(m.microsoft.length, 0);
    await connecte(m); assert.equal(await jetonServeur(FICHIERS), 'acces-1');
  });
  await monde(async (m) => { const { id } = await demander(); process.env['APP_PASS' + 'WORD'] = 'change'; assert.equal((await finir(id)).etat, 'code-a-refaire'); assert.equal(m.microsoft.length, 1); }); // inventé
});
test('cas 21 et 22 : réponse perdue ou code consommé : la connexion rangée est relue avant de conclure', async () => {
  await monde(async (m) => { m.jetons = [accepte()]; const { id } = await demander(); await finir(id); const n = m.microsoft.length; for (const x of [1, 2]) assert.deepEqual(await finir(id), { ok: true, etat: 'acces-accepte' }, String(x)); assert.equal(m.microsoft.length, n);
    await demander(); assert.deepEqual(await finir(id), { ok: true, etat: 'acces-accepte' }, 'même après une demande plus récente'); });
  await monde(async (m) => { // l'autre attente range pendant que celle-ci apprend « code déjà utilisé »
    const { id } = await demander(); m.jetons = [refus('invalid_grant', { error_codes: [70000] })]; let tours = 0;
    const r = await finir(id, { pause: async () => { if (++tours === 3) m.base.set('ms-lecture', { cle: 'ms-lecture', valeur: { id }, maj: 'x' }); } });
    assert.deepEqual(r, { ok: true, etat: 'acces-accepte' });
  });
  await monde(async (m) => { const { id } = await demander(); let ms = 0; m.jetons = [[200, '{"access_token":"coupe'], refus('invalid_grant', { error_codes: [70000] })];
    assert.equal((await finir(id)).etat, 'attente'); assert.deepEqual(await finir(id, { pause: async (/** @type {number} */ x) => { ms += x; } }), { ok: false, etat: 'code-a-refaire' }); assert.equal(ms, 60000); });
});
test('pannes : Microsoft ou la base muets, adresse ou clé absente, base qui refuse d’écrire', async () => {
  await monde(async (m) => { const { id } = await demander(); for (const r of [[500, 'x'], [200, {}], [200, 'page'], new Error('coupé'), refus('inconnu')]) { m.jetons = [r]; assert.deepEqual(await finir(id), { ok: true, etat: 'attente' }); } m.jetons = [accepte()]; assert.equal((await finir(id)).etat, 'acces-accepte'); });
  await monde(async (m) => { m.demande = { user_code: 'X' }; assert.deepEqual(await demander(), { ok: false, etat: 'microsoft-muet' }); assert.equal(m.ecritures, 0); });
  await monde(async (m) => { m.demande = { user_code: 'X', device_code: 'y', verification_uri: 'https://microsoft.com.exemple.test/', expires_in: 900 }; assert.deepEqual(await demander(), { ok: false, etat: 'microsoft-muet' }); });
  await monde(async (m) => { assert.deepEqual(await demander(), { ok: false, etat: 'cle-absente' }); assert.equal(m.microsoft.length + m.ecritures, 0); }, { env: { APP_PASSWORD: undefined } });
  await monde(async (m) => { assert.deepEqual(await repondreLecture({ mode: 'demander' }, { ...vite, adresses: [] }), { ok: false, etat: 'compte-inconnu' }); assert.equal(m.microsoft.length + m.ecritures, 0); });
  await monde(async (m) => { m.panneBase = () => true; await assert.rejects(demander()); assert.equal(await jetonServeur(FICHIERS), null); });
  await monde(async (m) => { const { id } = await demander(); m.jetons = [accepte()]; m.panneBase = (/** @type {string} */ me, /** @type {any} */ c) => me === 'POST' && c[0].cle === 'ms-lecture'; assert.deepEqual(await finir(id), { ok: false, etat: 'base-refuse' }); });
  await monde(async (m) => { const { id } = await demander(); let n = 0; m.jetons = [accepte()]; m.panneBase = (/** @type {string} */ me, /** @type {any} */ c) => me === 'POST' && c[0].cle === 'ms-lecture' && ++n < 3; assert.equal((await finir(id)).etat, 'acces-accepte', 'courte panne passée'); });
  await monde(async () => { assert.deepEqual(await repondreLecture({ mode: 'autre' }), { ok: false, etat: 'demande-inconnue' }); assert.deepEqual(await repondreLecture(null), { ok: false, etat: 'demande-inconnue' }); });
});
test('pannes : Microsoft ou la base qui ne répondent jamais : quinze secondes, puis aucun accès ; base qui refuse toute écriture', async (t) => {
  await monde(async (m) => {
    const { id } = await demander(); m.jetons = [accepte()]; m.panneBase = (/** @type {string} */ me) => me !== 'GET'; assert.deepEqual(await finir(id), { ok: false, etat: 'base-refuse' }); m.panneBase = null;
    await connecte(m); const vrai = globalThis.fetch, muet = (/** @type {string} */ hote) => { globalThis.fetch = /** @type {any} */ ((/** @type {any} */ u, /** @type {any} */ o = {}) => (String(u).includes(hote) ? new Promise((_, non) => o.signal && o.signal.addEventListener('abort', () => non(new Error('délai')))) : vrai(u, o))); };
    /** @type {number[]} */ const delais = []; t.mock.method(AbortSignal, 'timeout', (/** @type {number} */ ms) => { delais.push(ms); const c = new AbortController(); setImmediate(() => c.abort()); return c.signal; });
    muet('login.microsoftonline.com'); assert.equal((await essayer()).etat, 'microsoft-muet'); assert.ok(delais.length && delais.every((x) => x === 15e3));
    globalThis.fetch = vrai; assert.equal((await essayer()).etat, 'essai-reussi'); muet('graph.microsoft.com'); delais.length = 0; assert.deepEqual(await essayer(), { ok: false, etat: 'lecture-refusee', fichiers: false, mails: false }); assert.deepEqual(delais, [15e3, 15e3]);
    oublierLecture(); muet('base.test'); t.mock.timers.enable({ apis: ['setTimeout'] });
    const r = jetonServeur(FICHIERS); for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); t.mock.timers.tick(15e3);
    assert.equal(await r, null); t.mock.timers.reset(); globalThis.fetch = vrai;
  });
});
test('api/_tri_boite.js, _tri_pieces.js et _mails_effacement.js se chargent seuls, dans un programme neuf', () => {
  for (const x of ['_tri_boite', '_tri_pieces', '_mails_effacement', '_ms_lecture']) { const r = spawnSync(process.execPath, ['-e', `import('./api/${x}.js').then(() => process.exit(0), () => process.exit(3))`], { cwd: new URL('..', import.meta.url), stdio: 'ignore' }); assert.equal(r.status, 0, x); }
});
test('cas 26 : copie pour une autre personne, sans la compta : la boîte mail et la connexion en lecture se chargent', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'ms-lecture-')), racine = new URL('..', import.meta.url).pathname;
  try {
    for (const x of ['api', 'config', 'package.json']) cpSync(racine + x, path.join(d, x), { recursive: true }); symlinkSync(racine + 'node_modules', path.join(d, 'node_modules'));
    for (const x of ['_tri_boite', '_ms_lecture']) assert.equal(spawnSync(process.execPath, ['-e', `import('./api/${x}.js').then(() => process.exit(0), () => process.exit(3))`], { cwd: d, stdio: 'ignore' }).status, 0, x);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('cas 27 : base lente : fin de connexion sous 90 s, attentes croisées jamais rouges à tort, demande de code tardive sans effet', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const vrai = () => new Promise((ok) => setImmediate(ok));
  /** avance l'heure jouée seconde par seconde @param {Promise<any>[]} l */
  const derouler = async (...l) => { let fini = 0, s = 0; const r = Promise.allSettled(l.map((p) => p.finally(() => { fini++; }))); for (; fini < l.length && s < 200; s++) { for (let i = 0; i < 15; i++) await vrai(); if (fini < l.length) t.mock.timers.tick(1000); } return { r: (await r).map((/** @type {any} */ x) => (x.status === 'fulfilled' ? x.value.etat : 'erreur')), s }; };
  const pause = { pause: (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms)) };
  try {
    for (const lent of [9000, 14000]) await monde(async (m) => { const { id } = await demander(); m.lent = lent; m.jetons = [accepte()]; const x = await derouler(finir(id, pause)); assert.deepEqual(x.r, ['acces-accepte']); assert.ok(x.s <= 78, String(x.s)); });
    await monde(async (m) => { const { id } = await demander(); m.lent = 20000; const x = await derouler(finir(id, pause)); assert.deepEqual(x.r, ['erreur']); assert.ok(x.s <= 17); });
    await monde(async (m) => { // la première attente a le jeton, la seconde apprend « déjà utilisé »
      const { id } = await demander(); m.lent = 9000; m.jetons = [accepte(), refus('invalid_grant', { error_codes: [70000] })];
      const x = await derouler(finir(id, pause), finir(id, pause)); assert.deepEqual(x.r, ['acces-accepte', 'acces-accepte']); assert.ok(x.s <= 78, String(x.s)); assert.equal(m.base.get('ms-lecture-code').valeur.code, undefined);
    });
    await monde(async (m) => { // la dernière écriture passe, sa réponse se perd
      const { id } = await demander(); m.jetons = [accepte()]; let n = 0;
      m.panneBase = (/** @type {string} */ me, /** @type {any} */ c) => { if (me === 'POST' && c[0].cle === 'ms-lecture' && ++n === 3) m.base.set('ms-lecture', { ...c[0], maj: 'x' }); return me === 'POST' && c[0].cle === 'ms-lecture'; };
      assert.deepEqual((await derouler(finir(id, pause))).r, ['acces-accepte']); assert.equal(n, 3); assert.equal(m.base.get('ms-lecture-code').valeur.code, undefined);
    });
  } finally { t.mock.timers.reset(); }
  await monde(async (m) => { // une demande plus récente arrive entre la lecture et l'écriture : la dernière demandée gagne ; elle ne cède pas à une écriture en retard
    await demander(); const maj = m.base.get('ms-lecture-code').maj; const b = await demander(); assert.notEqual(m.base.get('ms-lecture-code').maj, maj);
    let n = 0; m.panneBase = (/** @type {string} */ me) => { if (me === 'PATCH') { n++; m.base.set('ms-lecture-code', { cle: 'ms-lecture-code', valeur: { id: 'autre' }, maj: 'v' + n }); } return false; };
    assert.deepEqual(await demander(), { ok: false, etat: 'remplace' }); assert.equal(n, 2); assert.equal(m.base.get('ms-lecture-code').valeur.id, 'autre'); assert.ok(b.id);
  });
});
test('cas 28 : laissez-passer : neuf à chaque appel, seule opération appelée, absent = panne redemandée', async () => {
  const vrai = globalThis.fetch, urls = /** @type {string[]} */ ([]), avant = { ...process.env }; let n = 0, donne = true;
  Object.assign(process.env, { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://github.test/laissez?x=1', MONQG_URL: 'https://secours.test' }); process.env['ACTIONS_ID_TOKEN_REQUEST_' + 'TOKEN'] = 'x';
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ o = {}) => { urls.push(String(u)); if (String(u).includes('github.test')) return rep(200, donne ? { value: `passe-${++n}` } : {}); assert.equal(o.headers.Authorization, `Bearer passe-${n}`); return rep(200, { ok: true, etat: 'attente' }); });
  try {
    await appelReel({ mode: 'finir', id: 'n1' }); await appelReel({ mode: 'finir', id: 'n1' }); assert.equal(n, 2);
    assert.deepEqual([...new Set(urls)], ['https://github.test/laissez?x=1&audience=mon-qg', 'https://secours.test/api/compta?op=lecturecode']);
    donne = false; await assert.rejects(appelReel({ mode: 'essayer' })); assert.equal(urls.filter((x) => x.includes('secours.test')).length, 2);
  } finally { globalThis.fetch = vrai; for (const k of ['ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_' + 'TOKEN', 'MONQG_URL']) if (k in avant) process.env[k] = avant[k]; else delete process.env[k]; }
  const code = readFileSync(new URL('../compta/garde/acces.mjs', import.meta.url), 'utf8'); assert.deepEqual([...code.matchAll(/op=(\w+)/g)].map((x) => x[1]), ['lecturecode']);
  const long = await robot([ok({ ok: true, etat: 'code-pret', id: 'n1', attendre: 5 }), ok({ ok: true, etat: 'attente' })]); assert.ok(long.appels.length <= 181);
});
test('la vraie route : POST seulement, robot de main seulement, un incident de la base ne montre pas son message', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), s = Math.floor(Date.now() / 1000);
  const passe = (/** @type {string} */ wf) => { const t = `${b64({ alg: 'RS256', kid: 'essai-acces' })}.${b64({ iss: 'https://token.actions.githubusercontent.com', aud: 'mon-qg', repository: DEPOT, ref: 'refs/heads/main', exp: s + 600, nbf: s - 5, job_workflow_ref: `${DEPOT}/.github/workflows/${wf}@refs/heads/main` })}`; return `Bearer ${t}.${sign('RSA-SHA256', Buffer.from(t), privateKey).toString('base64url')}`; };
  await monde(async (m) => {
    const vrai = globalThis.fetch; globalThis.fetch = /** @type {any} */ ((/** @type {any} */ u, /** @type {any} */ o) => (String(u).includes('/.well-known/jwks') ? Promise.resolve(rep(200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'essai-acces' }] })) : vrai(u, o)));
    const appeler = async (/** @type {string} */ method, /** @type {string} */ wf, /** @type {any} */ body) => { const r = { statusCode: 0, t: '', setHeader() {}, end(/** @type {any} */ x) { r.t = String(x); } }; await route({ method, url: '/api/compta?op=lecturecode', headers: { authorization: passe(wf) }, body }, r); return { code: r.statusCode, corps: JSON.parse(r.t) }; };
    assert.equal((await appeler('POST', 'compta-classement.yml', { mode: 'demander' })).code, 403); assert.equal((await appeler('GET', 'compta-acces.yml', { mode: 'demander' })).code, 405); assert.equal(m.microsoft.length, 0);
    const r = await appeler('POST', 'compta-acces.yml', { mode: 'demander' }); assert.equal(r.code, 200); assert.equal(r.corps.etat, 'code-pret'); assert.doesNotMatch(JSON.stringify(r.corps), /CODE1|secret/);
    m.panneBase = () => true; assert.deepEqual(await appeler('POST', 'compta-acces.yml', { mode: 'demander' }), { code: 200, corps: { ok: false, etat: 'base-muette' } });
  });
});
test('cas 24 : l’essai lit un élément OneDrive et un mail, rend oui ou non seulement ; vide mais lisible = oui', async () => {
  await monde(async (m) => { await connecte(m); assert.deepEqual(await essayer(), { ok: true, etat: 'essai-reussi', fichiers: true, mails: true });
    assert.deepEqual(m.graph, [{ chemin: '/v1.0/me/drive/root/children?$top=1&$select=name', methode: 'GET', jeton: 'Bearer acces-1' }, { chemin: '/v1.0/me/messages?$top=1&$select=id', methode: 'GET', jeton: 'Bearer acces-1' }]); });
  const plein = [200, { value: [{ name: 'dossier-prive', id: 'numero-prive' }] }];
  for (const [f, ma, a, b] of /** @type {any[]} */ ([[plein, plein, true, true], [[403, {}], plein, false, true], [plein, [500, 'x'], true, false], [[200, 'page'], [200, {}], false, false]])) await monde(async (m) => {
    await connecte(m); const r = await essayer(); assert.deepEqual(r, { ok: a && b, etat: a && b ? 'essai-reussi' : 'lecture-refusee', fichiers: a, mails: b }); assert.doesNotMatch(JSON.stringify(r) + m.console.join(), /prive/);
  }, { fichiers: f, mails: ma });
});
test('cas 25 : l’ancien secret posé à côté : le calcul à part ne passe jamais par l’ancienne connexion', async () => {
  await monde(async (m) => { await connecte(m);
    assert.equal(await jetonServeur(ECRIT), null); assert.equal(await jetonMail('ancien-jeton', 'Mail.ReadWrite offline_access'), null); assert.equal(await jetonServeur(FICHIERS), 'acces-1');
    assert.ok(m.microsoft.every((/** @type {any} */ x) => !('client_secret' in x.champs))); assert.equal(m.autres.length, 0);
  }, { env: { MICROSOFT_CLIENT_ID: ANNUAIRE, MICROSOFT_CLIENT_SECRET: f('ancien-secret'), NOTION_TOKEN: 'x' } }); // inventé
});
test('cas 17 et 19 : opération du seul nouveau robot de main ; lecture ouverte par le seul calcul à part', async () => {
  const ref = (/** @type {string} */ f, b = 'main') => `x/y/.github/workflows/${f}@refs/heads/${b}`;
  assert.equal(opAutorisee('lecturecode', ref('compta-acces.yml')), true);
  for (const x of [ref('compta-acces.yml', 'autre'), ref('compta-classement.yml'), ref('compta-journal.yml'), ref('recette.yml'), '']) assert.equal(opAutorisee('lecturecode', x), false, x);
  for (const op of Object.keys(ACCES_COMPTA)) if (op !== 'lecturecode') assert.equal(opAutorisee(op, ref('compta-acces.yml')), false, op);
  const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(lire('scripts/calcul-a-part.mjs'), /if \(process\.send && process\.argv\[1\] === ICI\) \{[^\n]*activerLecture\(\)/);
  for (const f of ['scripts/serveur-secours.mjs', 'api/compta.js', 'api/home.js', 'api/mcp.js', 'api/_tri_boite.js']) assert.doesNotMatch(lire(f), /activerLecture/, f);
  const route = lire('api/compta.js'); assert.ok(route.indexOf("op === 'lecturecode'") > route.indexOf('opAutorisee(op, ')); assert.ok(route.indexOf("op === 'lecturecode'") < route.indexOf('jetonServeur('));
});

// ---------- le robot ----------
/** @param {any[]} reponses @param {any} [o] */
async function robot(reponses, o = {}) {
  const lignes = /** @type {string[]} */ ([]), appels = /** @type {any[]} */ ([]); let t = 0;
  const code = await passage(o.mode || 'connecter', { log: (l) => lignes.push(l), heure: () => t, pause: async (ms) => { t += ms; }, appel: async (c) => { appels.push(c); t += 1000; const r = reponses.length > 1 ? reponses.shift() : reponses[0]; if (r instanceof Error) throw r; return r; } });
  return { code, lignes, appels, t };
}
const ok = (/** @type {any} */ corps) => ({ statut: 200, corps });
test('cas 5, 15 et 23 : le robot attend, ralentit, redemande quand le secours dort, puis essaie la lecture ; mots fixes seulement', async () => {
  const r = await robot([{ statut: 502, corps: null }, new Error(`adresse ${MOI}`), ok({ ok: true, etat: 'code-pret', id: 'n1', attendre: 5, code: 'CODE-SECRET' }), ok({ ok: true, etat: 'attente' }), { statut: 200, corps: null }, { statut: 503, corps: null }, ok({ ok: true, etat: 'attente', ralentir: true }), ok({ ok: true, etat: 'acces-accepte' }), ok({ ok: true, etat: 'essai-reussi', fichiers: true, mails: true })]);
  assert.equal(r.code, 0); assert.deepEqual(r.appels.map((x) => x.mode), ['demander', 'demander', 'demander', 'finir', 'finir', 'finir', 'finir', 'finir', 'essayer']); assert.equal(r.appels[3].id, 'n1');
  assert.deepEqual(r.lignes, ['code pret, a lire dans la base', 'acces accepte', 'fichiers oui, mails oui']);
});
test('cas 5 et 23 : quinze minutes au plus ; version ancienne, refus ou réponse inconnue : rouge, sans détail', async () => {
  const pret = ok({ ok: true, etat: 'code-pret', id: 'n1', attendre: 5 });
  const long = await robot([pret, ok({ ok: true, etat: 'attente' })]); assert.equal(long.code, 1); assert.equal(long.lignes.at(-1), 'refus : temps-depasse'); assert.ok(long.t >= 14 * 60e3 && long.t <= 16 * 60e3, String(long.t));
  const dort = await robot([{ statut: 502, corps: null }]); assert.equal(dort.lignes.at(-1), 'refus : secours-muet'); assert.ok(dort.t <= 16 * 60e3);
  for (const [r, mot] of /** @type {any[]} */ ([[{ statut: 400, corps: { erreur: 'op inconnue' } }, 'secours-pas-a-jour'], [{ statut: 403, corps: {} }, 'robot-refuse'], [ok({ ok: false, etat: 'pas-branche' }), 'pas-branche'], [ok({ ok: false, etat: `texte ${MOI}` }), 'reponse-inconnue']])) { const x = await robot([r]); assert.equal(x.code, 1); assert.deepEqual(x.lignes, [`refus : ${mot}`]); assert.equal(x.appels.length, 1); }
  const relance = await robot([{ statut: 401, corps: {} }, { statut: 401, corps: {} }, pret, ok({ ok: true, etat: 'base-muette' }), ok({ ok: false, etat: 'base-muette' }), ok({ ok: true, etat: 'acces-accepte' }), ok({ ok: true, etat: 'essai-reussi', fichiers: true, mails: true })]); assert.equal(relance.code, 0);
  const jamais = await robot([{ statut: 401, corps: {} }]); assert.deepEqual([jamais.lignes, jamais.appels.length], [['refus : robot-refuse'], 6]);
  const lent = await robot([pret, ok({ ok: true, etat: 'attente', ralentir: true })]), normal = await robot([pret, ok({ ok: true, etat: 'attente' })]); assert.ok(lent.appels.length < normal.appels.length / 3, 'ralenti pour de vrai');
  for (const mot of ['refuse', 'expire', 'autre-compte', 'droits-en-trop', 'remplace', 'code-a-refaire', 'base-refuse']) { const x = await robot([pret, ok({ ok: false, etat: mot })]); assert.equal(x.code, 1); assert.equal(x.lignes.at(-1), `refus : ${mot}`); }
  const essai = await robot([ok({ ok: false, etat: 'lecture-refusee', fichiers: true, mails: false })], { mode: 'essayer' }); assert.equal(essai.code, 1); assert.deepEqual(essai.lignes, ['fichiers oui, mails non', 'refus : lecture-refusee']);
  assert.equal((await robot([pret], { mode: 'autre' })).code, 1);
});
test('cas 15 : tous les mots rendus par le serveur sont dans la liste fermée du robot', () => {
  const s = readFileSync(new URL('../api/_ms_lecture.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n');
  const mots = new Set([...s.matchAll(/(?:conclure|non)\('([a-z-]+)'/g), ...s.matchAll(/(?:raison|etat): '([a-z-]+)'/g)].map((x) => x[1])); assert.ok(mots.size >= 12, String(mots.size));
  for (const m of mots) if (!['aucune', 'active', 'fermee'].includes(m)) assert.ok(MOTS.includes(m), m);
  assert.doesNotMatch(s, /console\.|error_description/);
});
test('cas 13 et 15 : le robot GitHub : à la main, main seule, un seul passage vivant, entrée par liste, aucun secret', () => {
  const y = readFileSync(new URL('../.github/workflows/compta-acces.yml', import.meta.url), 'utf8');
  assert.match(y, /^on:\n {2}workflow_dispatch:/m); assert.doesNotMatch(y, /schedule|workflow_run|secrets\.|upload-artifact|pull_request/);
  assert.match(y, /cancel-in-progress: true/); assert.match(y, /if: github\.ref == 'refs\/heads\/main'/); assert.match(y, /type: choice\n\s+options: \[connecter, essayer\]/);
  assert.match(y, /MODE: \$\{\{ inputs\.mode \}\}/); assert.match(y, /--mode="\$MODE"/); assert.match(y, /MONQG_URL: https:\/\/mon-qg-secours\.onrender\.com/); assert.match(y, /timeout-minutes: 25/);
});
