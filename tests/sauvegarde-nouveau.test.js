// Lot sauvegarde-nouveau-1 (24/12/2026) : la nuit, qg_etat est refaite avec l'état de la veille et les seules lignes changées, et reste
// égale, octet pour octet, à une lecture entière. Tout est inventé : fausse base (dates, numéros d'écriture, tri, pages comme la vraie),
// vrai relais (supabase/functions/sauvegarde/relais.js), vrai masquage (api/_garde.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { copier, chiffrer, dechiffrer, empreinteRegles, telecharger } from '../scripts/copie-nouveau.mjs';
import { relais, EMETTEUR } from '../supabase/functions/sauvegarde/relais.js';
import { pageSauvegarde } from '../api/_garde.js';
import { preparerListe } from '../api/_secret_relu.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const reglages = JSON.parse(lire('supabase/functions/sauvegarde/reglages.json')), DEPOT = JSON.parse(lire('config/profil.json')).depot;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const NUIT1 = Date.parse('2027-01-12T01:41:00Z'), H = 3_600_000, J = 24 * H; // mardi
const iso = (/** @type {number} */ t) => new Date(t).toISOString().replace('Z', '+00:00');
const jeton = (/** @type {number} */ t) => {
  const b = (/** @type {any} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url'), s = Math.floor(t / 1000);
  const x = `${b({ alg: 'RS256', kid: 'k1' })}.${b({ iss: EMETTEUR, aud: reglages.destinataire, exp: s + 300, nbf: s - 10, repository: DEPOT, repository_id: reglages.depot_id, ref: reglages.branche, job_workflow_ref: `${DEPOT}/${reglages.robot}@${reglages.branche}`, event_name: 'schedule' })}`;
  return `${x}.${sign('RSA-SHA256', Buffer.from(x), privateKey).toString('base64url')}`;
};

/** Fausse base et son relais. */
function monde(n = 2300) {
  /** @type {Map<string, any>} */ const l = new Map();
  let ecriture = 100;
  const m = {
    l, t: NUIT1, cleBase: 'cle-inventee', sansXmin: false, ancien: false, /** @type {string | undefined} */ liste: undefined, /** @type {string[]} */ vus: [], /** @type {(q: URLSearchParams, page: number) => void} */ avant: () => {},
    ecrire: (/** @type {string} */ cle, /** @type {any} */ valeur, /** @type {number | null} */ maj = m.t - H) => { l.set(cle, { cle, valeur, maj: maj === null ? l.get(cle).maj : iso(maj), xmin: String(++ecriture) }); },
    effacer: (/** @type {string} */ cle) => { l.delete(cle); },
    dem: async (/** @type {any} */ q) => {
      if (m.ancien && !['page', 'compte'].includes(q.quoi)) throw new Error('HTTP 400');
      const r = await traiter(new Request('https://x.test/?' + new URLSearchParams(q), { headers: { authorization: 'Bearer ' + jeton(m.t) } }));
      if (r.status !== 200) throw new Error('HTTP ' + r.status);
      return r.json();
    }
  };
  const f = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init = {}) => {
    if (url.startsWith(EMETTEUR)) return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    const q = new URL(url).searchParams, cols = String(q.get('select')).split(','), sorte = (q.get('limit') === '1' ? 'compte' : q.get('cle') === 'gt.zz:textes-relus' ? 'relus' : q.has('maj') ? 'depuis' : cols.includes('*') ? 'tout' : 'cles');
    if (m.sansXmin && cols.includes('xmin')) return new Response('{}', { status: 400 });
    m.vus.push(sorte); m.avant(q, m.vus.length);
    const apres = (q.get('cle') || '').replace(/^gt\./, ''), depuis = Date.parse((q.get('maj') || '').replace(/^gte\./, '')) || 0;
    const tri = [...l.values()].filter((x) => Date.parse(x.maj) >= depuis).sort((a, b) => (a.cle < b.cle ? -1 : 1)), p = tri.filter((x) => x.cle > apres).slice(0, Number(q.get('limit')));
    const rend = p.map(({ xmin, ...x }) => (cols.includes('*') ? x : cols.includes('xmin') ? { cle: x.cle, maj: x.maj, xmin } : { cle: x.cle, maj: x.maj }));
    return new Response(JSON.stringify(rend), { headers: init.headers.Prefer ? { 'content-range': `0-0/${tri.length}` } : {} });
  });
  const traiter = (/** @type {Request} */ r) => relais({ reglages, env: (x) => /** @type {any} */ ({ SUPABASE_URL: 'https://b.test', SUPABASE_SECRET_KEYS: JSON.stringify({ default: m.cleBase }) })[x], fetch: f, maintenant: () => m.t })(r);
  for (let i = 0; i < n; i++) m.ecrire('fait:' + String(i).padStart(5, '0'), { n: i }, NUIT1 - 30 * J);
  return m;
}
/** Ce que la lecture entière d'aujourd'hui écrirait. @param {ReturnType<typeof monde>} m */
async function entiere(m) {
  const tri = [...m.l.values()].sort((a, b) => (a.cle < b.cle ? -1 : 1)).map(({ xmin, ...x }) => x), p = await pageSauvegarde('qg_etat', '', async () => tri, null);
  return { texte: p.lignes.map((/** @type {any} */ x) => JSON.stringify(x)).join('\n'), cases: p.cases };
}
const texte = (/** @type {any} */ r) => [...r.lignes.values()].filter((f) => f.ligne).map((f) => JSON.stringify(f.ligne)).join('\n');
/** Une nuit : rend le résultat, ce qui est lu, ce qui est dit et la pièce jointe chiffrée. @param {ReturnType<typeof monde>} m @param {Buffer | null} piece @param {any} [env] */
async function nuit(m, piece, env = {}) {
  m.vus.length = 0;
  /** @type {string[]} */ const dits = [], dire = console.error;
  console.error = (/** @type {any} */ x) => { dits.push(String(x)); };
  try {
    const r = await copier(env, { dem: /** @type {any} */ (m.dem), prendre: async () => piece, maintenant: m.t, ...(m.liste === undefined ? {} : { liste: m.liste }) });
    return { r, vus: [...m.vus], dit: dits.join('\n'), piece: r.cle ? chiffrer(r.etat, r.cle) : null, tout: m.vus.includes('tout') };
  } finally { console.error = dire; }
}
/** Deux nuits : la première dépose l'état, « jour » change la base, la seconde est rendue, comparée à une lecture entière.
 * @param {(m: ReturnType<typeof monde>) => void} jour @param {any} [env] */
async function deux(jour, env, m = monde()) {
  const un = await nuit(m, null);
  assert.ok(un.tout && un.piece); assert.equal(texte(un.r), (await entiere(m)).texte);
  m.t += J; jour(m);
  const x = await nuit(m, un.piece, env);
  assert.equal(texte(x.r), (await entiere(m)).texte, 'égale à une lecture entière, octet pour octet');
  return { ...x, m, un };
}

test('nuit ordinaire : lignes ajoutées, changées, effacées ; seules la liste et les différences sont lues, trois nuits de suite', async () => {
  const x = await deux((m) => { m.ecrire('fait:00007', { n: 'neuf' }); m.ecrire('jeu:a', [1]); m.ecrire('jeu:a', [2]); m.effacer('fait:00008'); });
  assert.deepEqual(x.vus, ['cles', 'cles', 'cles', 'depuis']); assert.match(x.dit, /^qg_etat : 2 lignes nouvelles ou changées relues, 2298 reprises/);
  assert.deepEqual([x.r.compte.lues, x.r.compte.total], [2300, 2300]); assert.ok(!texte(x.r).includes('fait:00008'));
  x.m.t += J; x.m.ecrire('fait:00009', { n: 'encore' });
  const y = await nuit(x.m, x.piece); assert.equal(y.tout, false); assert.equal(texte(y.r), (await entiere(x.m)).texte);
});
test('aucune ligne changée : page vide acceptée, copie entière', async () => { const x = await deux(() => {}); assert.equal(x.tout, false); assert.match(x.dit, /: 0 lignes/); });
test('première nuit, état trop ancien, règles changées, autre clé, pièce abîmée ou fabriquée : lecture entière, dite, état neuf', async () => {
  const { un, m } = await deux(() => {}), cle = String(un.r.cle), e = dechiffrer(/** @type {Buffer} */ (un.piece), cle);
  assert.match(un.dit, /::warning::qg_etat : lecture entière \(aucun état gardé\)/);
  const abime = Buffer.from(/** @type {Buffer} */ (un.piece)); abime[abime.length - 5] ^= 1;
  for (const [p, dit] of /** @type {[Buffer, RegExp][]} */ ([
    [chiffrer({ ...e, complet: m.t - 8 * J }, cle), /trop ancienne/], [chiffrer({ ...e, empreinte: 'x' }, cle), /règles de copie changées/], [chiffrer({ ...e, debut: m.t + H }, cle), /trop ancienne/],
    [chiffrer(e, 'ab'.repeat(32)), /état illisible/], [abime, /état illisible/], [Buffer.from('n’importe quoi'), /état illisible/]])) {
    const x = await nuit(m, p); assert.ok(x.tout && x.piece); assert.match(x.dit, dit); assert.equal(texte(x.r), (await entiere(m)).texte);
  }
  const cent = monde(5), a = await nuit(cent, null); cent.cleBase = 'autre'; const b = await nuit(cent, a.piece); assert.match(b.dit, /état illisible/);
  assert.equal(e.empreinte, empreinteRegles());
});
test('la date de la dernière lecture ENTIÈRE se transmet : une chaîne de nuits sans dimanche s’arrête à huit jours', async () => {
  const m = monde(50); let p = (await nuit(m, null)).piece; const tout = [];
  for (let i = 1; i <= 9; i++) { m.t += J; const x = await nuit(m, p); p = x.piece; tout.push(x.tout); }
  assert.deepEqual(tout, [false, false, false, false, false, false, false, true, false]);
});
test('date qui recule, date ancienne sur une ligne neuve : jamais l’ancienne valeur gardée', async () => {
  for (const f of [(/** @type {any} */ m) => m.ecrire('fait:00007', { n: 'remise' }, NUIT1 - 60 * J), (/** @type {any} */ m) => m.ecrire('fait:zz', { n: 1 }, NUIT1 - 60 * J)]) for (const sansXmin of [false, true]) { const x = await deux(f, {}, Object.assign(monde(), { sansXmin })); assert.ok(x.tout); assert.match(x.dit, /ligne changée sans date récente/); }
});
test('correction à la main sans changer la date : vue la nuit même par le numéro d’écriture ; sans lui, dite, et vue le dimanche', async () => {
  const main = (/** @type {any} */ m) => m.ecrire('fait:00007', { n: 'à la main' }, null);
  const x = await deux(main); assert.ok(x.tout);
  const m = monde(); m.sansXmin = true;
  const un = await nuit(m, null); m.t += J; main(m);
  const sans = await nuit(m, un.piece); assert.equal(sans.tout, false); assert.match(sans.dit, /numéro d’écriture refusé/);
  assert.notEqual(texte(sans.r), (await entiere(m)).texte, 'limite connue');
  const dim = await nuit(m, sans.piece, { COMPLET: 'true' });
  assert.equal(texte(dim.r), (await entiere(m)).texte); assert.match(dim.dit, /::warning::qg_etat : 2300 lignes de même date comparées à l’état gardé, changées sans date : fait 1$/m);
});
test('nuit relancée : le même état repris deux fois donne la même copie ; un réglage privé relu passe par l’état sans changer', async () => {
  const m = monde(1200), nom = 'boites.json', exact = JSON.stringify({ alea: 'a1', valeurs: { x: 'texte inventé' } });
  m.ecrire(`reglages:${nom}:${createHash('sha256').update(exact).digest('hex')}`, { texte: exact });
  const x = await deux((y) => y.ecrire('fait:00001', 1), {}, m), y = await nuit(m, x.un.piece);
  assert.equal(x.tout, false); assert.equal(y.tout, false); assert.equal(texte(y.r), texte(x.r));
  assert.ok(texte(y.r).includes(JSON.stringify(exact)));
});
test('liste des clés tronquée : jamais une copie courte ; lignes effacées pendant la liste : acceptées', async () => {
  const m = monde(), un = await nuit(m, null), vrai = m.dem; m.t += J;
  m.dem = async (/** @type {any} */ q) => { const j = await vrai(q); return q.quoi === 'cles' ? { ...j, lignes: j.lignes.slice(0, 500) } : j; };
  const x = await nuit(m, un.piece); assert.ok(x.tout); assert.match(x.dit, /liste des clés incomplète/); assert.equal(texte(x.r), (await entiere(m)).texte);
  // seconde liste tronquée, demandée parce qu'une ligne changée n'a pas de date récente
  m.ecrire('fait:02200', { n: 'main' }, null); let listes = 0;
  m.dem = async (/** @type {any} */ q) => { if (q.quoi === 'cles' && !q.apres) listes++; const j = await vrai(q); return q.quoi === 'cles' && listes === 2 ? { ...j, lignes: j.lignes.slice(0, 500) } : j; };
  const z = await nuit(m, un.piece); assert.ok(z.tout); assert.match(z.dit, /liste des clés incomplète/); assert.equal(texte(z.r), (await entiere(m)).texte);
  un.piece = z.piece; m.t += J;
  m.dem = vrai; m.avant = (q, p) => { if (p === 2) m.effacer('fait:02000'); };
  const y = await nuit(m, un.piece); m.avant = () => {}; assert.equal(y.tout, false); assert.deepEqual([y.r.compte.lues, y.r.compte.total], [2299, 2300]); assert.equal(texte(y.r), (await entiere(m)).texte);
});
test('base vide ou total à zéro : jamais une copie vide ou courte acceptée', async () => {
  const m = monde(20), un = await nuit(m, null), vrai = m.dem; m.t += J;
  m.dem = async (/** @type {any} */ q) => { const j = await vrai(q); return q.quoi === 'cles' ? { total: 0, lignes: j.lignes.slice(0, 1) } : j; };
  const x = await nuit(m, un.piece); assert.ok(x.tout); assert.match(x.dit, /liste des clés vide/); assert.equal(texte(x.r), (await entiere(m)).texte);
  m.dem = async (/** @type {any} */ q) => q.quoi === 'cle-etat' ? vrai(q) : { total: 0, lignes: [] };
  await assert.rejects(nuit(m, un.piece), /0 ligne dans la base/);
});
test('ligne écrite dans l’heure d’avant le passage, arrivée en base après : relue, sans lecture entière', async () => {
  const m = monde(), un = await nuit(m, null); m.ecrire('fait:00004', 'tard', m.t - H / 2); m.t += J;
  const x = await nuit(m, un.piece); assert.equal(x.tout, false); assert.equal(texte(x.r), (await entiere(m)).texte);
});
test('date qui recule entre la liste et les différences : lecture entière', async () => {
  const m = monde(), un = await nuit(m, null); m.t += J; m.ecrire('fait:00003', 1, m.t);
  m.avant = (q, p) => { if (p === 4) m.ecrire('fait:00003', 2, m.t - H); };
  const x = await nuit(m, un.piece); m.avant = () => {}; assert.ok(x.tout); assert.match(x.dit, /date qui recule/); assert.equal(texte(x.r), (await entiere(m)).texte);
});
test('date dans le futur : ne cache pas les lignes changées ensuite', async () => {
  const m = monde(); m.ecrire('fait:00001', { n: 'futur' }, NUIT1 + 300 * J);
  const x = await deux((y) => y.ecrire('fait:00002', { n: 'après' }), {}, m); assert.equal(x.tout, false);
});
test('écritures pendant la lecture : ancienne ou nouvelle valeur, jamais un trou', async () => {
  const m = monde(), un = await nuit(m, null); m.t += J; m.ecrire('fait:00003', { n: 'jour' });
  // entre la liste et les différences : une ligne changée, une ajoutée, une ancienne effacée, une neuve d'hier effacée
  m.ecrire('neuve:1', 1);
  m.avant = (q, p) => { if (p === 4) { m.ecrire('fait:00004', { n: 'pendant' }, m.t); m.ecrire('zz:1', 1, m.t); m.effacer('fait:00005'); m.effacer('neuve:1'); } };
  const x = await nuit(m, un.piece); m.avant = () => {};
  assert.equal(x.tout, false); const t = texte(x.r);
  assert.match(t, /pendant/); assert.match(t, /zz:1/); assert.match(t, /fait:00005/); assert.ok(!t.includes('neuve:1')); assert.equal(x.r.lignes.size, 2301);
  m.t += J; const y = await nuit(m, x.piece); assert.equal(texte(y.r), (await entiere(m)).texte); assert.equal(y.tout, false);
});
test('secrets : ligne écartée jamais gardée ; case comptée même sans être relue ; clé masquée retrouvée ; état sans texte brut', async () => {
  const m = monde(30), T = 'Hunter2xyz';
  m.ecrire('jeton-outlook:refresh_token', { v: T }); m.ecrire('note:1', { t: `Le mot de passe Free est ${T}` }); m.ecrire(`mot de passe : ${T}`, 1); m.ecrire('note:Code: 4821XY', 1);
  const x = await deux((y) => y.ecrire('fait:00003', 2), {}, m);
  assert.equal(x.tout, false); const p = await entiere(m);
  assert.ok(p.cases.length >= 1); assert.deepEqual([...x.r.lignes.values()].flatMap((f) => f.cases), p.cases);
  assert.ok(x.un.vus.filter((v) => v === 'relus').length <= 1, 'liste des textes relus : demandée une fois au plus');
  const clef = x.r.lignes.get('note:Code: 4821XY'); assert.ok(clef?.ligne && !JSON.stringify(clef).includes('4821XY'), 'clé masquée : reprise par sa clé brute, une seule ligne');
  assert.ok(!texte(x.r).includes(T)); assert.ok(!x.dit.includes(T));
  assert.ok(!JSON.stringify([...x.r.lignes.values()]).includes(T), 'aucune ligne brute dans l’état');
  assert.ok(!/** @type {Buffer} */ (x.piece).includes('fait:'), 'chiffré');
});
test('ligne relue (lot secrets-justes-1) : marquée la nuit complète, marque gardée la nuit d’après, hors du total ; le vrai secret reste compté', async () => {
  const m = monde(30), vue = 'Reçu : question sur les mots de passe du site : facture de la box du mois'; // inventé
  const l = preparerListe([{ sha: createHash('sha256').update(vue).digest('hex'), longueur: vue.length }]);
  m.liste = l.empreinte; m.ecrire(l.cle, { texte: l.texte }); m.ecrire('note:1', { t: vue }); m.ecrire('note:2', { t: 'Le mot de passe Free est Hunter2xyz' });
  const un = await nuit(m, null); assert.ok(un.tout); assert.deepEqual([un.r.compte.masquees, un.r.relues], [1, 1]); assert.equal(un.vus.filter((v) => v === 'relus').length, 1);
  m.t += J; m.ecrire('fait:00003', 2);
  const deuxieme = await nuit(m, un.piece); assert.equal(deuxieme.tout, false); assert.deepEqual([deuxieme.r.compte.masquees, deuxieme.r.relues], [1, 1]);
  assert.deepEqual(deuxieme.r.cases.filter((c) => c.relue).map((c) => c.id), ['note:1']); assert.ok(!texte(deuxieme.r).includes('facture de la box'), 'toujours masquée');
  m.liste = 'a'.repeat(64); const sans = await nuit(m, null); assert.deepEqual([sans.r.compte.masquees, sans.r.relues], [2, 0]); assert.match(sans.dit, /liste des textes relus illisible/);
});
test('dimanche, export : lecture entière comparée, sans avertissement ; ancien relais : lecture entière, pas d’état', async () => {
  const x = await deux((m) => m.ecrire('fait:00001', 1), { COMPLET: 'true' }); assert.ok(x.tout); assert.ok(!x.dit.includes('::warning::')); assert.match(x.dit, /2299 lignes de même date .* toutes égales/);
  const m = monde(20); m.ancien = true; const y = await nuit(m, null); assert.equal(y.piece, null); assert.match(y.dit, /relais sans clé/); assert.equal(texte(y.r), (await entiere(m)).texte);
});
test('base vide ou page illisible en lecture entière : échec, jamais une copie vide', async () => {
  await assert.rejects(nuit(monde(0), null));
  const m = monde(5); m.dem = async (q) => (q.quoi === 'page' ? {} : { cle: 'ab'.repeat(32), lignes: [], total: 0 }); await assert.rejects(nuit(m, null));
});
test('relais : demandes nouvelles bornées à qg_etat, date stricte ; sans jeton, refus ; clé stable, propre à la base', async () => {
  const m = monde(3);
  for (const q of [{ quoi: 'cles', table: 'qg_taches' }, { quoi: 'page', table: 'qg_taches', depuis: '2027-01-01T00:00:00.000Z' }, { quoi: 'cles', table: 'qg_etat', depuis: '2027-01-01T00:00:00.000Z' }, { quoi: 'cle-etat', table: 'qg_etat' },
    ...['', '2027-01-01', '2027-13-45T00:00:00.000Z', '2027-01-01T00:00:00.000Z&select=*', 'x'].map((depuis) => ({ quoi: 'page', table: 'qg_etat', depuis }))]) await assert.rejects(m.dem(q), /HTTP 400/, JSON.stringify(q));
  const r = await relais({ reglages, env: () => 'https://b.test', fetch: /** @type {any} */ (async () => { throw new Error('appelée'); }) })(new Request('https://x.test/?quoi=cle-etat')); assert.equal(r.status, 401);
  const a = (await m.dem({ quoi: 'cle-etat' })).cle; assert.match(a, /^[0-9a-f]{64}$/); assert.equal((await m.dem({ quoi: 'cle-etat' })).cle, a); m.cleBase = 'autre'; assert.notEqual((await m.dem({ quoi: 'cle-etat' })).cle, a);
});
test('pièce jointe : la plus récente de main de ce dépôt ; copie du dépôt, autre branche, expirée : ignorées ; GitHub muet : rien', async () => {
  const d = mkdtempSync(tmpdir() + '/en-'); writeFileSync(d + '/etat.bin', 'BON'); assert.equal(spawnSync('python3', ['-m', 'zipfile', '-c', d + '/z.zip', d + '/etat.bin']).status, 0);
  let muet = false; /** @type {any[]} */ let liste = [];
  const s = createServer((q, r) => { if (muet) { r.writeHead(502); return r.end('panne'); } if (String(q.url).startsWith('/zip/')) return r.end(q.url === '/zip/bon' ? readFileSync(d + '/z.zip') : 'x'); r.end(JSON.stringify({ artifacts: liste })); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  const u = `http://127.0.0.1:${/** @type {any} */ (s.address()).port}`, env = { GITHUB_API_URL: u, GITHUB_REPOSITORY: 'x/y', GH_TOKEN: 't', LIRE_PAUSE: '0' };
  const p = (/** @type {string} */ z, /** @type {string} */ le, w = {}, plus = {}) => ({ name: 'etat-nuit', created_at: le, archive_download_url: `${u}/zip/${z}`, workflow_run: { head_branch: 'main', repository_id: 1, head_repository_id: 1, ...w }, ...plus });
  try {
    liste = [p('vieux', '2027-01-01T00:00:00Z'), p('bon', '2027-01-02T00:00:00Z'), p('fork', '2027-01-03T00:00:00Z', { head_repository_id: 2 }), p('br', '2027-01-03T00:00:00Z', { head_branch: 'x' }), p('exp', '2027-01-03T00:00:00Z', {}, { expired: true })];
    assert.equal(String(await telecharger(env)), 'BON');
    liste = []; assert.equal(await telecharger(env), null); liste = [p('casse', '2027-01-02T00:00:00Z')]; assert.equal(await telecharger(env), null); muet = true; assert.equal(await telecharger(env), null);
  } finally { s.close(); }
});
test('robot : le programme lancé en vrai écrit la copie, les cases et l’état ; panne = code 1 sans détail ; étape et envoi en place', async () => {
  const m = monde(4), d = mkdtempSync(tmpdir() + '/en-'); m.t = Date.now(); m.ecrire('note:1', { t: 'Le mot de passe Free est Hunter2xyz' });
  let casse = false, listes = 0;
  const s = createServer(async (q, r) => { const u = new URL(String(q.url), 'http://x'); if (u.pathname === '/jeton') return r.end('{"value":"j"}'); if (u.pathname !== '/r') return r.end('{"artifacts":[]}');
    if (u.searchParams.get('apres') === 'zz:textes-relus') { listes++; r.writeHead(503); return r.end('PRIVE'); } // liste muette : un seul essai
    try { if (casse) throw new Error(); r.end(JSON.stringify(await m.dem(Object.fromEntries(u.searchParams)))); } catch { r.writeHead(400); r.end('PRIVE'); } });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  const u = `http://127.0.0.1:${/** @type {any} */ (s.address()).port}`, env = { PATH: process.env.PATH, QG_RELAIS: u + '/r', ACTIONS_ID_TOKEN_REQUEST_URL: u + '/jeton?v=1', GITHUB_API_URL: u, GITHUB_REPOSITORY: 'x/y', GH_TOKEN: 't', LIRE_PAUSE: '0', CASES: d + '/cases.jsonl', ETAT: d + '/etat', OCTETS: d + '/octets' };
  const lancer = () => new Promise((ok) => execFile(process.execPath, ['scripts/copie-nouveau.mjs', d + '/q.jsonl'], { env }, (e, a, b) => ok({ code: e ? e.code : 0, a, b })));
  try {
    const r = /** @type {any} */ (await lancer()); assert.equal(r.code, 0, r.b); assert.deepEqual(JSON.parse(r.a), { lues: 5, total: 5, masquees: 1 }); assert.equal(listes, 1); assert.match(r.b, /liste des textes relus illisible/);
    assert.equal(readFileSync(d + '/q.jsonl', 'utf8'), (await entiere(m)).texte + '\n'); assert.equal(JSON.parse(readFileSync(d + '/cases.jsonl', 'utf8')).table, 'qg_etat');
    assert.equal(dechiffrer(readFileSync(d + '/etat/etat.bin'), (await m.dem({ quoi: 'cle-etat' })).cle).lignes.size, 5); assert.match(readFileSync(d + '/octets', 'utf8'), /^cles qg_etat \d+$/m);
    casse = true; const k = /** @type {any} */ (await lancer()); assert.equal(k.code, 1); assert.equal(k.a, ''); assert.ok(!k.b.includes('PRIVE') && !k.b.includes('fait:'));
  } finally { s.close(); }
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.match(y, /ETAT: \$\{\{ inputs\.voie != 'mon-qg' && format\('\{0\}\/etat-nuit', runner\.temp\) \|\| '' \}\}/);
  assert.match(y, /if: always\(\) && steps\.restauration\.outcome == 'success' && steps\.complete\.outcome == 'success' && steps\.gardee\.outcome == 'success'\n\s+continue-on-error: true[^\n]*\n\s+with:\n\s+name: etat-nuit/);
});
test('robot : la boucle de copie prend qg_etat par le programme, les autres tables et la voie « mon-qg » comme avant', () => {
  const y = lire('.github/workflows/sauvegarde.yml'), i = y.indexOf("- name: Copier les tables"), sh = y.slice(y.indexOf('run: |\n', i) + 7, y.indexOf('done\n          if [ -n "$SECRETS" ]', i)) + 'done';
  for (const etat of ['oui', '']) {
    const d = mkdtempSync(tmpdir() + '/en-'); mkdirSync(d + '/scripts');
    writeFileSync(d + '/lire', 'echo "$*" >> lu\necho \'{"lignes":[{"id":1}],"lues":1,"total":1,"masquees":0,"fin":true,"dernier":"1"}\'\n');
    writeFileSync(d + '/scripts/copie-nouveau.mjs', "import{writeFileSync}from'node:fs';writeFileSync(process.argv[2],'{}\\n{}\\n');console.log('{\"lues\":2,\"total\":2,\"masquees\":1}')");
    const r = spawnSync('bash', ['-e', '-c', sh], { cwd: d, encoding: 'utf8', env: { PATH: process.env.PATH, LIRE: 'bash lire', ETAT: etat } });
    assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, etat ? /qg_etat : 2 lignes gardées \(2 lues, 2 comptées\)/ : /qg_etat : 1 lignes gardées/);
    assert.equal(/table=qg_etat/.test(readFileSync(d + '/lu', 'utf8')), !etat); assert.match(readFileSync(d + '/lu', 'utf8'), /table=qg_pieces/); assert.ok(existsSync(d + '/sauvegarde/compta_lignes.jsonl'));
  }
});
