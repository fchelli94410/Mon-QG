// 22/12/2026 (lot vercel-cadence) : une construction Vercel par heure au plus (deux heures la nuit), aucune pour les documents et les tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { LUS_EN_LIGNE, aConstruire, attendre, sansEffet } from '../scripts/cadence.mjs';

const RACINE = new URL('../', import.meta.url).pathname;
const lire = (/** @type {string} */ p) => readFileSync(join(RACINE, p), 'utf8');
const MIN = 60e3, SOIR = Date.parse('2026-12-22T20:00:00Z');

/**
 * Recette jouée avec une horloge fausse. Les versions sont rangées dans l'ordre ; « x-doc » = sans effet.
 * @param {{ debut?: string, il_y_a?: number, tete?: string, main?: string, recette?: (min: number) => string, messages?: Record<string, string>,
 *   envois?: () => any, statut?: (sha: string, min: number) => any, tests?: Record<string, boolean>, duree?: number, contient?: (a: string, b: string) => boolean,
 *   reponse?: (min: number) => number }} c
 */
async function jouer(c) {
  const T0 = c.debut ? Date.parse(c.debut) : SOIR;
  let t = T0; const dit = /** @type {string[]} */ ([]), essais = /** @type {string[]} */ ([]); let tete = c.tete || 'a1';
  const ordre = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'];
  const min = () => (t - T0) / MIN;
  const r = await attendre({
    tete: () => tete, main: () => c.main || 'a0', recette: () => (c.recette ? c.recette(min()) : tete),
    contient: c.contient || ((a, b) => ordre.indexOf(a.slice(0, 2)) <= ordre.indexOf(b.slice(0, 2))),
    effet: (_a, b) => !b.endsWith('-doc'), messages: (_a, b) => c.messages?.[b] || 'Lot ordinaire',
    envois: c.envois || (() => [{ before: 'z', after: 'a0', timestamp: new Date(T0 - (c.il_y_a ?? 20) * MIN).toISOString() }]),
    dateMain: () => T0 - 30 * MIN, statut: (sha) => (c.statut ? c.statut(sha, min()) : { state: 'success', description: '' }),
    reponse: async () => (c.reponse ? c.reponse(min()) : 200),
    essayer: (sha) => { essais.push(sha); t += (c.duree ?? 10) * MIN; const bon = c.tests?.[sha] !== false; if (bon) tete = sha; return bon; },
    maintenant: () => t, dormir: async (ms) => { t += ms; }, dire: (x) => { dit.push(x); }
  });
  return { r, min: min(), tete, essais, dit: dit.join('\n') };
}

test('plus d’une heure après la dernière construction : part aussitôt', async () => {
  const j = await jouer({ il_y_a: 61 });
  assert.deepEqual([j.r, j.min, j.dit], ['publier', 0, '']);
});

test('20 min après : attend 40 min, le journal donne l’heure de départ', async () => {
  const j = await jouer({ il_y_a: 20 });
  assert.deepEqual([j.r, j.min, j.tete], ['publier', 40, 'a1']);
  assert.match(j.dit, /part vers 21:40/); assert.match(j.dit, /Urgence: raison/, 'rappel de la ligne à écrire');
});

test('lots arrivés pendant l’attente : le plus récent est pris 13 min avant, une seule fois, tout part ensemble à l’heure', async () => {
  const j = await jouer({ il_y_a: 20, recette: (m) => (m < 5 ? 'a1' : m < 12 ? 'a2' : m < 30 ? 'a4' : 'a5') });
  assert.deepEqual([j.r, j.min, j.tete, j.essais], ['publier', 40, 'a4', ['a4']]);
});

test('lot plus récent en échec : le passage publie le sien à l’heure dite', async () => {
  const j = await jouer({ il_y_a: 20, recette: () => 'a2', tests: { a2: false } });
  assert.deepEqual([j.r, j.min, j.tete, j.essais], ['publier', 40, 'a1', ['a2']]);
  assert.match(j.dit, /::warning::a2/);
});

test('des lots toutes les 5 min : jamais repoussé sans fin', async () => {
  const j = await jouer({ il_y_a: 0, recette: (m) => `a${Math.min(9, 1 + Math.floor(m / 5))}` });
  assert.ok(j.min <= 70, `${j.min} min`); assert.equal(j.essais.length, 1);
});

test('urgence : sans attendre, aussi quand elle arrive pendant l’attente d’un autre ; une urgence rouge n’est pas publiée', async () => {
  const u = 'Correctif\n\nUrgence: écran de compta en panne';
  assert.deepEqual([(await jouer({ messages: { a1: u } })).min], [0]);
  const j = await jouer({ il_y_a: 0, recette: (m) => (m < 7 ? 'a1' : 'a2'), messages: { a2: u } });
  assert.deepEqual([j.r, j.min, j.tete], ['publier', 17, 'a2']); assert.match(j.dit, /écran de compta en panne/);
  const k = await jouer({ il_y_a: 0, recette: (m) => (m < 7 ? 'a1' : 'a2'), messages: { a2: u }, tests: { a2: false } });
  assert.deepEqual([k.min, k.tete, k.essais], [60, 'a1', ['a2']]);
  assert.equal((await jouer({ messages: { a1: 'Urgence:' } })).min, 40, 'sans raison : attend');
  assert.equal((await jouer({ messages: { a1: 'x\n\nUrgence:\n\nCo-Authored-By: Claude <x@x>' } })).min, 40, 'la ligne suivante n’est pas une raison');
  assert.equal((await jouer({ messages: { a1: 'Revert "Lot x"' } })).min, 40, 'retour arrière sans la ligne : attend');
});

test('refus de Vercel : sans attendre, même écrit plus tard ; pas deux fois de suite, pas pour une limite', async () => {
  const non = { state: 'failure', description: 'Deployment failed.' };
  assert.equal((await jouer({ statut: (s) => (s === 'a0' ? non : null) })).min, 0);
  assert.equal((await jouer({ statut: (s, m) => (s === 'a0' && m >= 3 ? non : null) })).min, 3);
  assert.equal((await jouer({ statut: () => non })).min, 40, 'deux refus de suite');
  assert.equal((await jouer({ statut: () => ({ state: 'failure', description: 'Deployment rate limit exceeded' }) })).min, 40);
  assert.equal((await jouer({ statut: () => { throw new Error('muet'); } })).min, 40);
});

test('documents seulement : sans attendre, et ils ne remettent pas l’heure à zéro ; lot déjà publié : fini aussitôt', async () => {
  assert.equal((await jouer({ tete: 'a1-doc' })).min, 0);
  const non = { state: 'failure', description: 'x' };
  assert.equal((await jouer({ tete: 'a1-doc', statut: () => non })).min, 40, 'Vercel en échec : il construirait, donc un lot comme les autres');
  const e = (/** @type {string} */ after, /** @type {number} */ m) => ({ before: 'z', after, timestamp: new Date(SOIR - m * MIN).toISOString() });
  assert.equal((await jouer({ envois: () => [e('a0-doc', 2), e('a0', 45)] })).min, 15);
  assert.deepEqual([(await jouer({ tete: 'a1', main: 'a2' })).r, (await jouer({ tete: 'a1', main: 'a2' })).min], ['deja', 0]);
});

test('nuit : une toutes les deux heures de 23 h à 7 h (Paris), jamais moins d’une heure, jamais au-delà de 7 h sauf cette heure', async () => {
  // [dernière construction, lot prêt, départ], heures de Paris ; été = UTC+2, hiver = UTC+1
  const cas = [['23:30', '00:00', '01:30'], ['21:20', '21:40', '22:20'], ['22:30', '22:40', '00:30'], ['05:30', '05:40', '07:00'], ['06:30', '06:35', '07:30'],
    ['20:00', '02:00', '02:00'], ['21:59', '22:00', '22:59'], ['22:00', '22:10', '00:00'], ['05:00', '05:10', '07:00'], ['21:00', '23:00', '23:00'], ['04:59', '05:00', '06:59']];
  const mn = (/** @type {string} */ h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), ecart = (/** @type {string} */ a, /** @type {string} */ b) => (mn(b) - mn(a) + 1440) % 1440;
  for (const [jour, zone] of [['2026-12-22', '+01:00'], ['2026-07-14', '+02:00']]) for (const [derniere, pret, depart] of cas) {
    const j = await jouer({ debut: `${jour}T${pret}:00${zone}`, il_y_a: ecart(derniere, pret) });
    assert.deepEqual([j.r, j.min], ['publier', ecart(pret, depart)], `${jour} : ${derniere}, ${pret} → ${depart}`);
    if (j.min) { assert.ok(j.dit.includes(`part vers ${depart}`), j.dit); assert.match(j.dit, /toutes les deux heures de 23 h à 7 h/); assert.match(j.dit, /Urgence: raison/); }
  }
});

test('nuit : urgence et refus sans attendre, lots regroupés, dates fausses et liste illisible bornées à deux heures', async () => {
  const debut = '2026-12-23T01:00:00+01:00', u = 'x\n\nUrgence: écran de compta en panne';
  assert.equal((await jouer({ debut, il_y_a: 0, messages: { a1: u } })).min, 0);
  assert.equal((await jouer({ debut, il_y_a: 0, recette: (m) => (m < 70 ? 'a1' : 'a2'), messages: { a2: u } })).min, 80);
  assert.equal((await jouer({ debut, il_y_a: 0, statut: (s, m) => (s === 'a0' && m >= 90 ? { state: 'failure', description: 'x' } : null) })).min, 90);
  const j = await jouer({ debut, il_y_a: 0, recette: (m) => (m < 100 ? 'a2' : 'a3') }); assert.deepEqual([j.min, j.tete, j.essais], [120, 'a3', ['a3']]);
  assert.equal((await jouer({ debut, il_y_a: -500 })).min, 120);
  assert.equal((await jouer({ debut, envois: () => [] })).min, 90);
});

test('pannes : envois illisibles ou vides, GitHub muet, recette réécrite, date dans le futur : 60 min au plus, son propre lot', async () => {
  for (const envois of [() => { throw new Error('x'); }, () => [], () => ({ message: 'erreur' }), () => [{ after: 'a0' }]]) {
    const j = await jouer({ envois }); assert.equal(j.min, 30); assert.match(j.dit, /::warning::Heure du dernier envoi illisible/);
  }
  assert.equal((await jouer({ il_y_a: -500 })).min, 60);
  const j = await jouer({ recette: () => { throw new Error('muet'); } }); assert.deepEqual([j.min, j.tete], [40, 'a1']);
  const k = await jouer({ recette: () => 'a5', contient: (a) => a !== 'a1' }); assert.deepEqual([k.min, k.tete, k.essais], [40, 'a1', []]);
});

test('Vercel coupé (402) : 30 min au plus, jour et nuit ; journal clair', async () => {
  const reponse = () => 402, nuit = '2026-12-23T23:45:00+01:00';
  const j = await jouer({ il_y_a: 20, reponse });
  assert.deepEqual([j.r, j.min], ['publier', 10]);
  assert.match(j.dit, /Vercel est coupé/); assert.match(j.dit, /demi-heure/); assert.match(j.dit, /part vers 21:10/); assert.match(j.dit, /Urgence: raison/);
  const n = await jouer({ debut: nuit, il_y_a: 15, reponse }); assert.equal(n.min, 15); assert.match(n.dit, /part vers 00:00/);
  assert.equal((await jouer({ il_y_a: 31, reponse })).min, 0);
  assert.equal((await jouer({ il_y_a: -500, reponse })).min, 30, 'date dans le futur');
  assert.equal((await jouer({ il_y_a: 0, reponse, envois: () => { throw new Error('x'); } })).min, 0, 'liste illisible : dernier commit de main, il y a 30 min');
  const e = (/** @type {string} */ after, /** @type {number} */ m) => ({ before: 'z', after, timestamp: new Date(SOIR - m * MIN).toISOString() });
  assert.equal((await jouer({ reponse, envois: () => [e('a0-doc', 5), e('a0', 25)] })).min, 5, 'un envoi de documents ne compte pas');
});

test('Vercel en ligne, muet ou en panne : rythme d’avant ; seule la réponse 402 vaut coupure', async () => {
  const debut = '2026-12-23T01:00:00+01:00';
  for (const code of [200, 403, 404, 429, 500, 503, 0]) {
    assert.equal((await jouer({ il_y_a: 20, reponse: () => code })).min, 40, `${code}, jour`);
    assert.equal((await jouer({ debut, il_y_a: 20, reponse: () => code })).min, 100, `${code}, nuit`);
  }
  const j = await jouer({ il_y_a: 20, reponse: () => { throw new Error('muet'); } }); assert.equal(j.min, 40); assert.doesNotMatch(j.dit, /coupé/);
});

test('Vercel coupé : aucun départ anticipé sur refus ; urgence, documents et lots groupés comme avant ; l’heure ne change pas en route', async () => {
  const reponse = () => 402, non = { state: 'failure', description: 'Deployment failed.' };
  const refus = (/** @type {string} */ s) => (s === 'a0' ? non : null);
  assert.equal((await jouer({ il_y_a: 0, reponse, statut: refus })).min, 30, 'un refus');
  assert.equal((await jouer({ il_y_a: 0, reponse, statut: () => non })).min, 30, 'deux refus');
  assert.equal((await jouer({ il_y_a: 0, reponse, tete: 'a1-doc' })).min, 0);
  assert.equal((await jouer({ il_y_a: 0, reponse, tete: 'a1-doc', statut: refus })).min, 30, 'documents après un refus : lot ordinaire');
  assert.equal((await jouer({ il_y_a: 0, reponse, messages: { a1: 'x\n\nUrgence: écran de compta en panne' } })).min, 0);
  const g = await jouer({ il_y_a: 0, reponse, recette: (m) => (m < 10 ? 'a2' : 'a3') }); assert.deepEqual([g.min, g.tete, g.essais], [30, 'a3', ['a3']]);
  const k = await jouer({ il_y_a: 0, reponse, recette: () => 'a2', tests: { a2: false } }); assert.deepEqual([k.min, k.tete, k.essais], [30, 'a1', ['a2']]);
  assert.equal((await jouer({ il_y_a: 0, reponse: (m) => (m < 5 ? 402 : 200) })).min, 30, 'Vercel revient');
  assert.equal((await jouer({ il_y_a: 0, reponse: (m) => (m < 5 ? 200 : 402), statut: (s, m) => (m >= 6 ? refus(s) : null) })).min, 60, 'Vercel se coupe : l’heure reste');
});

/** Vrai dépôt git jetable. */
function depot() {
  const d = mkdtempSync(join(tmpdir(), 'cadence-')), g = (/** @type {string[]} */ ...a) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], { cwd: d, encoding: 'utf8' }).trim();
  const ecrire = (/** @type {string} */ f, t = String(Math.random())) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  const commit = (/** @type {string[]} */ ...f) => { f.forEach((x) => ecrire(x)); g('add', '-A'); g('commit', '-q', '--allow-empty', '-m', 'x'); return g('rev-parse', 'HEAD'); };
  g('init', '-q'); g('config', 'uploadpack.allowAnySHA1InWant', 'true');
  return { d, g, commit };
}
const vercel = (/** @type {string} */ cwd, /** @type {string} */ avant) => spawnSync('node', [join(RACINE, 'scripts/cadence.mjs'), '--vercel'], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, VERCEL_GIT_PREVIOUS_SHA: avant } }).status;

test('Vercel : documents et tests = 0 (ignoré) ; code, document lu en ligne, renommage, relance, doute = 1 (construit)', () => {
  const { d, g, commit } = depot();
  const un = commit('api/x.js', 'docs/a.md');
  assert.equal(vercel(d, un), 1, 'relance à la main du même commit');
  commit(); assert.equal(vercel(d, un), 1, 'commit vide');
  const deux = commit('docs/a.md', 'tests/b.test.js', '.github/workflows/c.yml', 'docs/lots/é è.json');
  assert.equal(vercel(d, un), 0);
  const trois = commit(LUS_EN_LIGNE[0]); assert.equal(vercel(d, deux), 1);
  assert.equal(vercel(d, un), 1, 'part de la dernière version réussie, pas du commit d’avant');
  renameSync(join(d, 'api/x.js'), join(d, 'docs/x.js')); g('add', '-A'); commit(); assert.equal(vercel(d, trois), 1, 'fichier parti de l’appli');
  for (const s of ['', 'abc', '0'.repeat(40)]) assert.equal(vercel(d, s), 1, `précédent « ${s} »`);
});

test('Vercel : copie courte (10 commits) : la dernière version réussie est récupérée ; sinon construit', () => {
  const { d, commit } = depot();
  const un = commit('api/x.js'); for (let i = 0; i < 12; i++) commit('docs/a.md');
  const c = join(mkdtempSync(join(tmpdir(), 'copie-')), 'c'); execFileSync('git', ['clone', '-q', '--depth=10', `file://${d}`, c]);
  assert.equal(vercel(c, un), 0);
  const e = join(mkdtempSync(join(tmpdir(), 'copie-')), 'c'); execFileSync('git', ['clone', '-q', '--depth=10', `file://${d}`, e]);
  execFileSync('git', ['remote', 'remove', 'origin'], { cwd: e });
  assert.equal(aConstruire({ VERCEL_GIT_PREVIOUS_SHA: un }, (a) => { if (a[0] === 'fetch') throw new Error('refusé'); return execFileSync('git', a, { cwd: e, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }), true);
});

test('la liste « sans effet » ne contient rien de ce que l’appli lit ou importe', () => {
  for (const f of ['api/home.js', 'compta/x.js', 'config/x.json', 'public/index.html', 'pc/seance.mjs', 'robots/x.mjs', 'outils/x', 'vercel.json', 'package.json', 'package-lock.json', 'CLAUDE.md.js', 'xdocs/a.md', ...LUS_EN_LIGNE]) assert.equal(sansEffet(f), false, f);
  for (const f of ['docs/lots/LOT-1.json', 'tests/a.test.js', 'scripts/cadence.mjs', '.github/workflows/recette.yml', '.claude/x', 'CLAUDE.md']) assert.equal(sansEffet(f), true, f);
  // tout api/, compta/ et config/, plus ce qu'ils importent ailleurs (robots/, pc/) ; un robot GitHub que l'appli n'importe pas n'est pas en ligne
  const lus = new Set(), file = /** @type {string[]} */ ([]), faits = new Set();
  const ranger = (/** @type {string} */ d) => { for (const e of readdirSync(join(RACINE, d), { withFileTypes: true })) { if (e.name === 'node_modules') continue; if (e.isDirectory()) ranger(`${d}/${e.name}`); else if (/\.m?js$/.test(e.name)) file.push(`${d}/${e.name}`); } };
  for (const d of ['api', 'compta', 'config']) ranger(d);
  for (let f = file.pop(); f; f = file.pop()) {
    if (faits.has(f)) continue; faits.add(f);
    const texte = lire(f);
    for (const m of texte.matchAll(/(?:from |import |import\(|require\(|URL\(|join\([^)\n]*?|readFileSync\()\s*['"`](?:\.{1,2}\/)*((?:docs|tests|scripts|\.github|\.claude)\/[^'"`]+)['"`]/g)) lus.add(`${f} : ${m[1]}`);
    for (const m of texte.matchAll(/(?:from |import )\s*['"](\.{1,2}\/[^'"]+\.m?js)['"]|import\(\s*['"](\.{1,2}\/[^'"]+\.m?js)['"]/g)) { const cible = join(dirname(f), m[1] || m[2]); if (existsSync(join(RACINE, cible))) file.push(cible); }
  }
  assert.ok([...faits].some((f) => f.startsWith('robots/')) && [...faits].some((f) => f.startsWith('pc/')), 'les imports hors de api/ sont suivis');
  const vus = [...lus].map((x) => x.split(' : ')[1]);
  assert.deepEqual([...lus].filter((x) => sansEffet(x.split(' : ')[1])), [], 'lu en ligne : à mettre dans LUS_EN_LIGNE');
  assert.ok(LUS_EN_LIGNE.every((f) => vus.includes(f)), 'la recherche voit bien les documents lus');
  for (const f of Object.values(JSON.parse(lire('vercel.json')).functions)) for (const m of String(f.includeFiles || '').matchAll(/docs\/\{([^}]*)\}\.md/g)) for (const n of m[1].split(',')) assert.ok(LUS_EN_LIGNE.includes(`docs/${n}.md`), n);
});

test('réglages : main seule construit ; l’attente est avant la mise en ligne, dans la limite de temps du robot', () => {
  const v = JSON.parse(lire('vercel.json'));
  assert.deepEqual(v.git.deploymentEnabled, { '**': false, main: true });
  assert.equal(v.ignoreCommand, undefined, 'dans vercel.json elle rallumerait le projet doublon : réglage du projet seulement');
  const r = lire('.github/workflows/recette.yml'), ml = r.slice(r.indexOf('mise-en-ligne:'));
  const i = ml.indexOf('node scripts/cadence.mjs --recette');
  assert.ok(i > 0 && i < ml.indexOf('git push origin HEAD:main'));
  assert.match(ml, /if: steps\.attente\.outputs\.deja != '1'/);
  assert.ok(Number(/timeout-minutes: (\d+)/.exec(ml)?.[1]) >= 120 + 25 + 25, 'attente + tests du lot pris + étape de mise en ligne');
  for (const p of ['contents: write', 'statuses: read']) assert.ok(r.includes(p), p);
});
