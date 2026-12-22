// Lot alertes-2 (22/12/2026) : la base refuse d'écrire = dit tout de suite (api/_ecriture_base.js) ; place libre du disque (api/_taille_base.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeRefus, testerEcriture } from '../api/_ecriture_base.js';
import { opRobot, OPS_ROBOTS } from '../api/_home_ops.js';
import { compteursEtPlace } from '../api/_mesures.js';
import { disquesBase, lectureSeule, tailleBase } from '../api/_taille_base.js';

const refuse = (/** @type {string} */ m) => testerEcriture({ ecrire: async () => { throw new Error(m); } });

test('écriture acceptée = ok ; 25006 et 53100 = refus avec leur nom ; jamais le message brut', async () => {
  assert.deepEqual(await testerEcriture({ ecrire: async () => null }), { ok: true });
  assert.deepEqual(await refuse('mémoire 405 {"code":"25006","details":null,"hint":null,"message":"cannot execute INSERT in a read-only transaction"}'), { ok: false, refus: '25006', message: "la base refuse d'écrire : LECTURE SEULE (25006)" });
  assert.equal((await refuse('mémoire 405 {"code":"25006","message":"autre texte"}')).refus, '25006');
  assert.equal((await refuse('cannot execute INSERT in a read-only transaction')).refus, '25006');
  assert.equal((await refuse('mémoire 503 {"code":"53100","message":"could not extend file"}')).refus, '53100');
});

test('autre refus, base lente ou coupée = « indisponible » avec le code, jamais « lecture seule », même si 25006 traîne dans le texte', async () => {
  for (const [m, code] of [['mémoire 403 {"code":"42501","message":"permission denied for Jean Exemple"}', '42501'], ['mémoire 503 upstream', '503'], ['fetch failed', 'pas de réponse'], ['The operation was aborted due to timeout', 'délai dépassé'], ['mémoire 400 {"code":"22P02","message":"valeur 25006"}', '22P02']]) {
    const r = await refuse(m);
    assert.deepEqual(r, { ok: false, message: `écriture dans la base indisponible (${code})` }, m);
  }
  assert.equal(codeRefus(undefined), 'pas de réponse');
});

test('op=base-ecriture : jeton GitHub obligatoire, aucun accès OneDrive demandé', async () => {
  assert.ok(OPS_ROBOTS.includes('base-ecriture'));
  /** @type {any[]} */ const vus = [];
  const send = (/** @type {any} */ _r, /** @type {number} */ c, /** @type {any} */ x) => { vus.push([c, x]); };
  const jetonServeur = async () => { throw new Error('OneDrive déconnecté'); };
  let ecrits = 0; const testerEcritureFaux = async () => { ecrits++; return { ok: true }; };
  const o = { send, jetonServeur, testerEcriture: testerEcritureFaux };
  await opRobot('base-ecriture', { url: '/api/home?op=base-ecriture' }, {}, { ...o, vientDeGithub: async () => false });
  assert.equal(vus[0][0], 401); assert.equal(ecrits, 0);
  await opRobot('base-ecriture', { url: '/api/home?op=base-ecriture' }, {}, { ...o, vientDeGithub: async () => true });
  assert.deepEqual(vus[1], [200, { ok: true }]); assert.equal(ecrits, 1);
});

const G = 1024 ** 3;
const METRIQUES = `# TYPE node_filesystem_avail_bytes gauge
node_filesystem_avail_bytes{device="/dev/a",fstype="ext4",mountpoint="/"} ${5 * G}
node_filesystem_avail_bytes{mountpoint="/data",device="/dev/b",fstype="ext4"} 0
node_filesystem_avail_bytes{device="tmpfs",fstype="tmpfs",mountpoint="/run"} 1000
node_filesystem_avail_bytes{device="/dev/c",fstype="ext4",mountpoint="/vide"} 0
node_filesystem_size_bytes{device="/dev/a",fstype="ext4",mountpoint="/"} 1.073741824e+10
node_filesystem_size_bytes{device="/dev/b",fstype="ext4",mountpoint="/data"} ${2 * G}
node_filesystem_size_bytes{device="tmpfs",fstype="tmpfs",mountpoint="/run"} 2000
node_filesystem_size_bytes{device="/dev/c",fstype="ext4",mountpoint="/vide"} 0
`;

test('disques : libre et total par point de montage ; plein = 0 dit ; mémoire vive et total zéro écartés ; absent = null', () => {
  assert.deepEqual(disquesBase(METRIQUES), [{ point: '/', libre_mo: 5120, total_mo: 10240 }, { point: '/data', libre_mo: 0, total_mo: 2048 }]);
  for (const t of ['', '<html>', 'node_filesystem_size_bytes{mountpoint="/"} 5', 'node_filesystem_avail_bytes{mountpoint="/"} NaN\nnode_filesystem_size_bytes{mountpoint="/"} 5']) assert.equal(disquesBase(t), null, t);
});

test('réglage lecture seule : oui, non, ou inconnu s’il n’est pas dans les métriques', () => {
  assert.equal(lectureSeule('pg_settings_default_transaction_read_only{server="x"} 1\n'), true);
  assert.equal(lectureSeule('pg_settings_default_transaction_read_only 0'), false);
  assert.equal(lectureSeule('pg_settings_default_transaction_read_only_autre 1'), null); assert.equal(lectureSeule(''), null);
});

test('mesures : le disque est rendu avec la taille, et même quand la taille manque', async () => {
  const o = { pause: 0, reglages: { limite_mo: 500, alerte_pct: 80 }, alerter: async () => {}, retablir: async () => {} };
  const bon = await tailleBase({ ...o, lire: async () => METRIQUES + 'pg_database_size_bytes 1048576\npg_settings_default_transaction_read_only 1\n' });
  assert.deepEqual([bon.ok, bon.mo, bon.disque?.length, bon.lecture_seule], [true, 1, 2, true]);
  const sans = await tailleBase({ ...o, lire: async () => METRIQUES });
  assert.deepEqual([sans.ok, sans.mo, sans.disque?.[1].libre_mo], [false, null, 0]);
});

test('passage du soir, base fermée : la place est rendue quand même, la panne dite par son code, jamais le message brut', async () => {
  const ferme = async () => { throw new Error('base 405 {"code":"25006","message":"cannot execute INSERT in a read-only transaction, Jean Exemple"}'); };
  const place = { ok: true, mo: 631, disque: [{ point: '/data', libre_mo: 0, total_mo: 2048 }] };
  assert.deepEqual(await compteursEtPlace({ mesures: ferme, tirage: ferme, taille: async () => place }), { ok: false, place, erreur: 'compteurs pas gardés (25006)' });
  const jour = { jour: '2026-12-22', effaces: [], compteurs: { T1: { ok: false } } };
  assert.deepEqual(await compteursEtPlace({ mesures: async () => jour, tirage: ferme, taille: ferme }), { ok: true, place: { ok: false, erreur: '25006' }, jour: '2026-12-22', effaces: 0, ratés: ['T1'], tirage: '25006' });
});

test('mesures : alerte impossible à écrire = dite, le disque est rendu quand même', async () => {
  for (const rate of [async () => { throw new Error('base 405 secret'); }, async () => ({ ok: false })]) {
    const r = await tailleBase({ pause: 0, reglages: { limite_mo: 500, alerte_pct: 80 }, lire: async () => METRIQUES + 'pg_database_size_mb 631\n', alerter: rate, retablir: rate });
    assert.deepEqual([r.ok, r.erreur, r.mo, r.disque?.length], [false, 'alerte pas écrite', 631, 2]);
  }
});

test('écriture par l’accès normal de l’appli : une seule ligne, toujours la même clé ; base muette = arrêt au délai', async () => {
  const vrai = globalThis.fetch, env = { ...process.env }; /** @type {any[]} */ const vus = [];
  process.env.SUPABASE_URL = 'https://x.invalid'; process.env.SUPABASE_SERVICE_KEY = 'k';
  let rep = () => new Response('', { status: 201 });
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ o) => { vus.push([String(u), o.method, JSON.parse(o.body), o.headers.Prefer]); return rep(); });
  try {
    assert.deepEqual(await testerEcriture(), { ok: true });
    assert.match(vus[0][0], /\/rest\/v1\/qg_etat\?on_conflict=cle$/); assert.equal(vus[0][1], 'POST'); assert.deepEqual(vus[0][2].map((/** @type {any} */ l) => l.cle), ['garde:ecriture']); assert.match(vus[0][3], /merge-duplicates/);
    rep = () => new Response('{"code":"25006","message":"cannot execute INSERT in a read-only transaction"}', { status: 405 });
    assert.equal((await testerEcriture()).refus, '25006');
  } finally { globalThis.fetch = vrai; process.env = env; }
  assert.deepEqual(await testerEcriture({ ecrire: () => new Promise(() => {}), delai: 20 }), { ok: false, message: 'écriture dans la base indisponible (délai dépassé)' });
});
