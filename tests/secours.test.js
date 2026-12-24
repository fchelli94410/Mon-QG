// Lot secours-suit (24/12/2026) : l'appli de secours suit les publications, dans les minutes gratuites de Render ; contrôle jamais faux vert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creerServeur } from '../scripts/serveur-secours.mjs';
import { ATTENTE_MS, JOURS, LIMITE, PAGES, controler, effetSecours, essaisPages, suivre } from '../scripts/secours.mjs';

const RACINE = new URL('../', import.meta.url).pathname, lire = (/** @type {string} */ p) => readFileSync(join(RACINE, p), 'utf8');
const T0 = Date.parse('2032-03-10T12:00:00Z'), JOUR = 864e5;
const avancees = (/** @type {number} */ n, jours = 1) => Array.from({ length: n }, (_, i) => ({ timestamp: new Date(T0 - jours * JOUR + i * 1000).toISOString() }));

/** @param {any} [c] */
async function avancer(c = {}) {
  const dit = /** @type {string[]} */ ([]), pousses = /** @type {string[]} */ ([]);
  const r = await suivre({ main: () => 'm1', secours: () => 's1', contient: () => true, fichiers: () => ['api/home.js'], avancees: () => avancees(2),
    pousser: (/** @type {string} */ sha) => { pousses.push(sha); }, maintenant: () => T0, dormir: async () => {}, dire: (/** @type {string} */ t) => { dit.push(t); }, ...c });
  return { r, pousses, dit: dit.join('\n') };
}
const echec = () => { throw new Error('muet'); };

test('publication de code : la branche avance jusqu’à main ; absente : créée', async () => {
  assert.deepEqual((await avancer()).pousses, ['m1']);
  assert.deepEqual((await avancer({ secours: () => '', avancees: () => [], fichiers: echec, contient: echec })).pousses, ['m1']);
});
test('documents ou tests seulement, ou déjà à jour : aucune construction', async () => {
  assert.deepEqual((await avancer({ fichiers: () => ['docs/x.md', 'tests/a.test.js', '.github/workflows/recette.yml'] })).pousses, []);
  assert.deepEqual((await avancer({ secours: () => 'm1', fichiers: echec })).pousses, []);
});
test('la différence se mesure depuis la branche secours : un code en retard part avec des documents', async () => {
  const vus = /** @type {any[]} */ ([]); const j = await avancer({ fichiers: (/** @type {string} */ a, /** @type {string} */ b) => { vus.push([a, b]); return ['docs/x.md', 'public/jour.js']; } });
  assert.deepEqual([vus, j.pousses], [[['s1', 'm1']], ['m1']]);
});
test('le serveur de secours compte comme du code, pour le secours seulement', async () => {
  assert.equal(effetSecours('scripts/serveur-secours.mjs'), true); assert.equal(effetSecours('render.yaml'), true); assert.equal(effetSecours('scripts/reglages-prives.mjs'), true);
  assert.equal(effetSecours('scripts/cadence.mjs'), false);
  assert.deepEqual((await avancer({ fichiers: () => ['scripts/serveur-secours.mjs'] })).pousses, ['m1']);
  assert.equal((await import('../scripts/cadence.mjs')).sansEffet('scripts/serveur-secours.mjs'), true, 'Vercel ne construit pas pour lui');
});
test('limite gratuite : 30 avancées en 3 jours, 330 par mois au plus pour 500 minutes', async () => {
  assert.deepEqual([LIMITE, JOURS], [30, 3]); assert.ok(Math.ceil(31 / JOURS) * LIMITE <= 330);
  const j = await avancer({ avancees: () => avancees(30) }); assert.deepEqual(j.pousses, []); assert.match(j.dit, /::warning::.*30.*gratuit/);
  assert.deepEqual((await avancer({ avancees: () => avancees(29) })).pousses, ['m1']);
  assert.deepEqual((await avancer({ avancees: () => [...avancees(29), ...avancees(50, 3.5)] })).pousses, ['m1']);
  assert.deepEqual((await avancer({ avancees: () => [...avancees(29), { timestamp: new Date(T0 + JOUR).toISOString() }] })).pousses, [], 'date future : comptée');
});
test('liste des avancées vide, illisible, ou branche illisible : rien ne bouge', async () => {
  for (const c of [{ avancees: () => [] }, { avancees: echec }, { avancees: () => ({}) }, { avancees: () => [{ timestamp: 'x' }] }, { secours: echec }, { fichiers: echec }, { main: echec }]) {
    const j = await avancer(c); assert.deepEqual(j.pousses, []); assert.match(j.dit, /::warning::/);
  }
});
test('branche secours avec un commit absent de main : jamais écrasée', async () => {
  const j = await avancer({ contient: () => false }); assert.deepEqual(j.pousses, []); assert.match(j.dit, /::warning::.*absent de main/);
});
test('GitHub muet à l’envoi : 3 essais, puis avertissement, jamais une erreur', async () => {
  let n = 0; const j = await avancer({ pousser: () => { n++; throw new Error('muet'); } }); assert.equal(n, 3); assert.match(j.dit, /::warning::/);
  n = 0; const k = await avancer({ pousser: () => { if (++n < 3) throw new Error('muet'); } }); assert.equal(n, 3); assert.doesNotMatch(k.dit, /::warning::/);
});

/** @param {any} [c] */
async function verifier(c = {}) {
  let t = T0; const dit = /** @type {string[]} */ ([]), vus = /** @type {string[]} */ ([]);
  const r = await controler({ vercel: async () => 402, comparer: () => ({ status: 'identical', base_commit: { sha: 's1' }, files: [] }),
    page: async (/** @type {string} */ p) => { vus.push(p); return { code: p.startsWith('/api/') ? 401 : 200, version: 's1', texte: 'Mon QG' }; },
    maintenant: () => t, dormir: async (/** @type {number} */ ms) => { t += ms; }, dire: (/** @type {string} */ x) => { dit.push(x); }, ...c });
  return { ...r, vus, dit: dit.join('\n'), min: (t - T0) / 60e3 };
}
const page = (/** @type {any} */ o) => async (/** @type {string} */ p) => ({ code: p.startsWith('/api/') ? 401 : 200, version: 's1', texte: 'Mon QG', ...o });

test('Vercel répond, ou est muet : contrôle ordinaire, secours pas regardé', async () => {
  for (const vercel of [async () => 200, async () => 500, async () => 403, async () => { throw new Error('muet'); }]) { const j = await verifier({ vercel, comparer: echec, page: echec }); assert.deepEqual([j.coupe, j.ok], [false, false]); }
});
test('Vercel coupé, secours à jour : vert, et le journal dit la portée', async () => {
  const j = await verifier(); assert.deepEqual([j.coupe, j.ok], [true, true]); assert.match(j.dit, /secours.*pages seulement.*ni la base ni les calculs/);
  for (const [p] of PAGES) assert.ok(j.vus.includes(p), p);
});
test('ancienne version : attendue 10 minutes au plus, puis rouge avec les deux versions', async () => {
  const j = await verifier({ page: page({ version: 'vieux' }) }); assert.deepEqual([j.coupe, j.ok], [true, false]); assert.ok(j.min >= 9 && j.min <= 11, String(j.min));
  assert.match(j.dit, /::error::.*s1.*vieux/); assert.match(j.dit, /minutes gratuites/);
  let n = 0; assert.equal((await verifier({ page: async (/** @type {string} */ p) => page({ version: ++n < 5 ? 'vieux' : 's1' })(p) })).ok, true);
});
test('version absente : rouge, version inconnue', async () => { const j = await verifier({ page: page({ version: '' }) }); assert.equal(j.ok, false); assert.match(j.dit, /inconnue/); });
test('branche en retard de code sur main : rouge tout de suite ; de documents : vert', async () => {
  const cmp = (/** @type {any[]} */ files, status = 'ahead') => () => ({ status, base_commit: { sha: 's1' }, files });
  const j = await verifier({ comparer: cmp([{ filename: 'api/home.js' }]) }); assert.deepEqual([j.ok, j.vus, j.min], [false, [], 0]); assert.match(j.dit, /retard/);
  assert.equal((await verifier({ comparer: cmp([{ filename: 'docs/a.md' }]) })).ok, true);
  assert.equal((await verifier({ comparer: cmp([{ filename: 'docs/a.js', previous_filename: 'api/a.js' }]) })).ok, false, 'fichier déplacé');
  assert.equal((await verifier({ comparer: cmp([{ filename: 'scripts/serveur-secours.mjs' }]) })).ok, false);
  assert.equal((await verifier({ comparer: cmp(Array.from({ length: 300 }, () => ({ filename: 'docs/a.md' }))) })).ok, false, 'liste tronquée');
  for (const s of ['diverged', 'behind']) assert.equal((await verifier({ comparer: cmp([], s) })).ok, false, s);
});
test('comparaison illisible ou branche absente : rouge', async () => {
  for (const comparer of [echec, () => null, () => ({}), () => ({ status: 'ahead', base_commit: { sha: 's1' } }), () => ({ status: 'identical', files: [] })]) assert.deepEqual(await verifier({ comparer }).then((j) => [j.coupe, j.ok]), [true, false]);
});
test('secours endormi ou muet d’abord : attendu, puis vert ; muet jusqu’au bout : rouge', async () => {
  let n = 0; assert.equal((await verifier({ page: async (/** @type {string} */ p) => { if (++n < 4) throw new Error('réveil'); return page({})(p); } })).ok, true);
  assert.equal((await verifier({ page: echec })).ok, false);
});
test('une page ou une route qui répond mal à la bonne version : rouge, elle est nommée', async () => {
  for (const [p] of PAGES) { const j = await verifier({ page: async (/** @type {string} */ x) => ({ ...(await page({})(x)), ...(x === p ? { code: 500 } : {}) }) }); assert.equal(j.ok, false, p); assert.ok(j.dit.includes(p), p); }
  assert.equal((await verifier({ page: page({ texte: 'autre site' }) })).ok, false);
});

test('en-tête de version : celle de Render, sinon rien', async () => {
  for (const [version, attendu] of [['a'.repeat(40), 'a'.repeat(40)], ['', null], ['faux\r\n', null]]) {
    const s = creerServeur({ version: /** @type {string} */ (version) }); await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
    try { const r = await fetch(`http://127.0.0.1:${/** @type {any} */ (s.address()).port}/manifest.webmanifest`); assert.deepEqual([r.status, r.headers.get('x-version')], [200, attendu]); } finally { s.closeAllConnections(); s.close(); }
  }
  assert.match(lire('scripts/serveur-secours.mjs'), /version: process\.env\.RENDER_GIT_COMMIT/);
});

test('recette : le secours suit après la publication, sans jamais la faire échouer, même si le lot était déjà en ligne', () => {
  const r = lire('.github/workflows/recette.yml'), e = r.slice(r.indexOf('- name: Faire suivre'));
  assert.ok(r.indexOf('git push origin HEAD:main') > 0 && r.indexOf('git push origin HEAD:main') < r.indexOf('- name: Faire suivre'));
  assert.match(e, /continue-on-error: true/); assert.match(e, /timeout-minutes: \d/); assert.match(e, /run: node scripts\/secours\.mjs --suivre/); assert.doesNotMatch(e, /^\s+if:/m); assert.doesNotMatch(e, /secrets\./);
});
const etape = () => { const v = lire('.github/workflows/surveillance.yml'), j = v.slice(v.indexOf('  mise-en-ligne:')), d = j.indexOf('- name: Vercel coupé'); return { j, bloc: j.slice(d, j.indexOf('- name: Vérifier l\'appli en ligne')), suite: j.slice(j.indexOf('- name: Vérifier l\'appli en ligne')) }; };
test('surveillance : étape Vercel sautée seulement par la sortie écrite ; délai du travail suffisant', () => {
  const { j, bloc, suite } = etape();
  assert.match(bloc, /id: secours/); assert.match(suite, /^[^\n]*\n\s+if: \$\{\{ !cancelled\(\) && steps\.secours\.outputs\.coupe != '1' \}\}/);
  const pire = 90 /* réveil de la copie, étape d’avant */ + 10 + 20 + ATTENTE_MS / 1000 + 60 + PAGES.length * 60 * essaisPages + 30 * essaisPages, delai = Number(/timeout-minutes: (\d+)/.exec(j)?.[1]) * 60;
  assert.ok(delai >= pire + 60, `${delai} ≥ ${pire} + 60 s`);
});
test('surveillance : le vrai texte de l’étape, joué : programme absent ou planté hors coupure = suite ; coupé et mauvais = rouge', () => {
  const { bloc } = etape(), sh = bloc.slice(bloc.indexOf('run: |') + 7);
  const jouer = (/** @type {string | null} */ prog) => {
    const d = mkdtempSync(join(tmpdir(), 'secours-'));
    try { if (prog !== null) { spawnSync('mkdir', ['-p', join(d, 'scripts')]); writeFileSync(join(d, 'scripts/secours.mjs'), prog); }
      const s = join(d, 'sortie'); writeFileSync(s, ''); const r = spawnSync('bash', ['-e', '-c', sh], { cwd: d, env: { ...process.env, GITHUB_OUTPUT: s } }); return [r.status, readFileSync(s, 'utf8').trim()];
    } finally { rmSync(d, { recursive: true }); }
  };
  const ecrire = "import { appendFileSync } from 'node:fs'; appendFileSync(process.env.GITHUB_OUTPUT, 'coupe=1\\n');";
  assert.deepEqual(jouer(null), [0, '']); assert.deepEqual(jouer('process.exit(1)'), [0, '']); assert.deepEqual(jouer(''), [0, '']);
  assert.deepEqual(jouer(ecrire), [0, 'coupe=1']); assert.deepEqual(jouer(ecrire + 'process.exit(1)'), [1, 'coupe=1']); assert.deepEqual(jouer(ecrire + 'throw 1'), [1, 'coupe=1']);
});
