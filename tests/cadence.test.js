// Cadence des mises en ligne : une par jour au plus, la nuit (lot cadence-jour-3, 28/12/2026) ; aucune construction pour les documents et les tests (lot vercel-cadence).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { LUS_EN_LIGNE, aConstruire, decider, sansEffet } from '../scripts/cadence.mjs';

const RACINE = new URL('../', import.meta.url).pathname;
const lire = (/** @type {string} */ p) => readFileSync(join(RACINE, p), 'utf8');

const JOUR = '2026-12-22T15:00:00+01:00', NUIT = '2026-12-23T00:17:00+01:00', HIER = '2026-12-21T00:30:00+01:00';
const envoi = (/** @type {string} */ after, /** @type {string} */ quand, before = 'z') => ({ before, after, timestamp: new Date(quand).toISOString() });

/**
 * Décision de la recette. Les versions sont rangées dans l'ordre (a0, a1…) ; « x-doc » = envoi sans effet sur l'appli.
 * @param {{ quand?: string, prevu?: string, tete?: string, main?: string, messages?: Record<string, string>, envois?: () => any, attente?: () => any, statut?: (sha: string) => any }} c
 */
function juger(c) {
  const dit = /** @type {string[]} */ ([]), ordre = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5'];
  const r = decider({
    tete: () => c.tete || 'a1', main: () => c.main || 'a0', prevu: c.prevu || '',
    contient: (a, b) => ordre.indexOf(a.slice(0, 2)) >= 0 && ordre.indexOf(a.slice(0, 2)) <= ordre.indexOf(b.slice(0, 2)),
    effet: (_a, b) => !b.endsWith('-doc'), messages: (_a, b) => c.messages?.[b] || 'Lot ordinaire',
    envois: (branche) => (branche === 'main' ? (c.envois || (() => [envoi('a0', HIER)])) : (c.attente || (() => [envoi('a1', c.quand || JOUR)])))(),
    statut: (sha) => (c.statut ? c.statut(sha) : { state: 'success', description: '' }),
    maintenant: () => Date.parse(c.quand || JOUR), dire: (x) => { dit.push(x); }
  });
  return { r, dit: dit.join('\n') };
}
const muet = () => { throw new Error('muet'); };

test('le jour : un lot de code attend la nuit, le journal le dit et rappelle la ligne d’urgence', () => {
  const j = juger({});
  assert.equal(j.r, 'attendre'); assert.match(j.dit, /départ cette nuit/); assert.match(j.dit, /Urgence: raison/);
  assert.equal(juger({ envois: () => [envoi('a0', '2026-12-19T00:30:00+01:00')] }).r, 'attendre', 'trois jours sans lot, puis un envoi à 15 h');
});

test('la nuit : le passage programmé publie une fois par jour de Paris, même en retard ; le second ne republie pas', () => {
  assert.equal(juger({ quand: NUIT, prevu: 'premier' }).r, 'publier');
  assert.equal(juger({ quand: '2026-12-23T02:47:00+01:00', prevu: 'second' }).r, 'publier', 'le premier a été sauté');
  assert.equal(juger({ quand: '2026-12-23T06:30:00+01:00', prevu: 'premier' }).r, 'publier', 'en retard');
  const parti = () => [envoi('a0', '2026-12-23T00:40:00+01:00')];
  for (const prevu of ['premier', 'second', '']) { const j = juger({ quand: '2026-12-23T02:47:00+01:00', prevu, envois: parti }); assert.equal(j.r, 'attendre', prevu); assert.match(j.dit, /déjà une mise en ligne aujourd’hui : départ la nuit prochaine/); }
});

test('jour de Paris, pas UTC : construction à 23 h 50 puis passage de la nuit, hiver et été', () => {
  assert.equal(juger({ quand: NUIT, prevu: 'premier', envois: () => [envoi('a0', '2026-12-22T23:50:00+01:00')] }).r, 'publier');
  assert.equal(juger({ quand: '2026-07-15T01:17:00+02:00', prevu: 'premier', envois: () => [envoi('a0', '2026-07-14T23:50:00+02:00')] }).r, 'publier');
  assert.equal(juger({ quand: '2026-07-15T01:47:00+02:00', prevu: 'second', envois: () => [envoi('a0', '2026-07-15T00:10:00+02:00')] }).r, 'attendre', 'même jour à Paris, veille en UTC');
});

test('envoi ordinaire entre 0 h et 5 h : publie si rien n’est parti ce jour (passage programmé remplacé dans la file) ; l’heure est celle de la décision', () => {
  for (const [h, attendu] of [['00:00', 'publier'], ['00:30', 'publier'], ['04:59', 'publier'], ['05:00', 'attendre'], ['05:10', 'attendre'], ['23:59', 'attendre']]) {
    assert.equal(juger({ quand: `2026-12-23T${h}:00+01:00` }).r, attendu, h);
    assert.equal(juger({ quand: `2026-07-15T${h}:00+02:00`, envois: () => [envoi('a0', '2026-07-13T01:20:00+02:00')] }).r, attendu, `${h}, été`);
  }
});

test('urgence : tout de suite, même après la mise en ligne du jour ; sans raison sur la ligne, lot ordinaire', () => {
  const envois = () => [envoi('a0', '2026-12-22T00:40:00+01:00')], u = (/** @type {string} */ m) => juger({ envois, messages: { a1: m } });
  const j = u('Correctif\n\nUrgence: écran de compta en panne'); assert.equal(j.r, 'publier'); assert.match(j.dit, /écran de compta en panne/);
  for (const m of ['Urgence:', 'x\n\nUrgence:\n\nCo-Authored-By: Claude <x@x>', 'Revert "Lot x"']) assert.equal(u(m).r, 'attendre', m);
});

test('documents seulement : tout de suite, sans compter comme la mise en ligne du jour ; sur du code en attente : tout part la nuit', () => {
  assert.equal(juger({ tete: 'a1-doc' }).r, 'publier');
  assert.equal(juger({ tete: 'a2', attente: () => [envoi('a2-doc', JOUR), envoi('a1', JOUR)] }).r, 'attendre', 'la tête contient encore du code');
  assert.equal(juger({ quand: NUIT, prevu: 'premier', envois: () => [envoi('a0-doc', '2026-12-23T00:05:00+01:00'), envoi('a0', HIER)] }).r, 'publier');
  assert.equal(juger({ tete: 'a1-doc', statut: () => ({ state: 'failure', description: 'x' }) }).r, 'attendre', 'deux refus de suite : Vercel construirait, lot ordinaire');
});

test('refus de Vercel : le correctif part sans attendre ; pas deux fois de suite, pas pour une limite, pas si GitHub est muet', () => {
  const non = { state: 'failure', description: 'Deployment failed.' };
  assert.equal(juger({ statut: (s) => (s === 'a0' ? non : null) }).r, 'publier');
  assert.equal(juger({ statut: () => non }).r, 'attendre', 'deux refus de suite');
  assert.equal(juger({ statut: (s) => (s === 'a0' ? { state: 'failure', description: 'Deployment rate limit exceeded' } : null) }).r, 'attendre');
  assert.equal(juger({ statut: muet }).r, 'attendre');
});

test('nuits manquées : du code attend dans recette depuis plus de 24 h, un envoi en journée publie avec un avertissement', () => {
  const vieux = envoi('a1', '2026-12-21T14:00:00+01:00'), neuf = envoi('a2', JOUR);
  const j = juger({ tete: 'a2', attente: () => [neuf, vieux] }); assert.equal(j.r, 'publier'); assert.match(j.dit, /::warning::Du code attend dans recette depuis plus de 24 h/); assert.doesNotMatch(j.dit, /manqué/);
  assert.equal(juger({ tete: 'a2', attente: () => [neuf, vieux], envois: () => [envoi('a0', '2026-12-22T00:40:00+01:00')] }).r, 'attendre', 'déjà une ce jour');
  assert.equal(juger({ tete: 'a2', attente: () => [neuf, envoi('a1', '2026-12-21T16:00:00+01:00')] }).r, 'attendre', '23 h');
  assert.equal(juger({ tete: 'a2', main: 'a1', attente: () => [neuf, vieux] }).r, 'attendre', 'le vieux lot est déjà en ligne');
  assert.equal(juger({ tete: 'a2', attente: () => [neuf, envoi('a1-doc', '2026-12-21T14:00:00+01:00')] }).r, 'attendre', 'de vieux documents ne comptent pas');
  assert.equal(juger({ tete: 'a2', attente: () => [neuf, envoi('inconnu', '2026-12-21T14:00:00+01:00')] }).r, 'attendre', 'envoi retiré de recette');
  for (const attente of [muet, () => ({ message: 'x' }), () => [{ after: 'a1' }]]) assert.equal(juger({ tete: 'a2', attente }).r, 'attendre', 'liste illisible');
});

test('pannes : envois sur main illisibles ou datés du futur : seul le premier passage de la nuit publie ; aucun envoi avec effet = rien parti ce jour', () => {
  for (const envois of [muet, () => [], () => ({ message: 'erreur' }), () => [{ after: 'a0' }], () => [envoi('a0', '2027-02-01T00:00:00Z')]]) {
    const p = juger({ quand: NUIT, prevu: 'premier', envois }); assert.equal(p.r, 'publier'); assert.match(p.dit, /::warning::/);
    // aussi quand la dernière construction est refusée : on ne sait pas si c'est la deuxième de suite
    for (const statut of [undefined, () => ({ state: 'failure', description: 'x' })]) for (const c of [{ quand: NUIT, prevu: 'second' }, { quand: NUIT }, {}]) assert.equal(juger({ ...c, envois, statut }).r, 'attendre');
  }
  assert.equal(juger({ quand: NUIT, prevu: 'second', envois: () => [envoi('a0-doc', HIER)] }).r, 'publier');
});

test('lot déjà en ligne : rien à publier ; appli coupée par Vercel : même règle, plus de rythme à part', () => {
  assert.equal(juger({ tete: 'a1', main: 'a2' }).r, 'deja');
  assert.doesNotMatch(lire('scripts/cadence.mjs').split('\n').filter((l) => !l.startsWith('//')).join('\n'), /402|COUPURE|vercel\.app/);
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

/** Joue le bloc « run » d'une étape avec de faux programmes. @param {string} f @param {string} etape @param {Record<string, string>} faux @param {Record<string, string>} [env] */
function jouer(f, etape, faux, env = {}) {
  const l = lire(`.github/workflows/${f}`).split('\n'), i = l.indexOf('        run: |', l.findIndex((x) => x.includes(`- name: ${etape}`))), fin = l.findIndex((x, n) => n > i && x.trim() && !x.startsWith(' '.repeat(10)));
  const d = mkdtempSync(join(tmpdir(), 'etape-')), bloc = l.slice(i + 1, fin < 0 ? undefined : fin).map((x) => x.slice(10)).join('\n');
  for (const [n, corps] of Object.entries({ sleep: '', ...faux })) writeFileSync(join(d, n), `#!/bin/bash\necho "${n} $*" >> ${d}/appels\n${corps}\n`, { mode: 0o755 });
  writeFileSync(join(d, 'sortie'), ''); writeFileSync(join(d, 'appels'), '');
  const r = spawnSync('bash', ['-e', '-c', bloc], { cwd: d, encoding: 'utf8', env: { PATH: `${d}:${process.env.PATH}`, GITHUB_OUTPUT: join(d, 'sortie'), DEPOT: 'x/y', ...env } });
  return { code: r.status, dit: r.stdout, sortie: readFileSync(join(d, 'sortie'), 'utf8').trim(), appels: readFileSync(join(d, 'appels'), 'utf8').split('\n') };
}

test('réglages : main seule construit ; la décision est avant la mise en ligne, qui exige la réponse écrite « publier »', () => {
  const v = JSON.parse(lire('vercel.json'));
  assert.deepEqual(v.git.deploymentEnabled, { '**': false, main: true });
  assert.equal(v.ignoreCommand, undefined, 'dans vercel.json elle rallumerait le projet doublon : réglage du projet seulement');
  const r = lire('.github/workflows/recette.yml'), ml = r.slice(r.indexOf('\n  mise-en-ligne:'));
  const i = ml.indexOf('node scripts/cadence.mjs --recette');
  assert.ok(i > 0 && i < ml.indexOf('git push origin HEAD:main'));
  // programme planté ou muet = rien publié
  assert.match(ml, /if: steps\.decision\.outputs\.publier == '1'\n[^-]*[\s\S]*?git push origin HEAD:main/);
  assert.ok(Number(/timeout-minutes: (\d+)/.exec(ml)?.[1]) >= 90, 'tests et écrans relancés jusqu’à trois fois');
  for (const p of ['contents: write', 'statuses: read']) assert.ok(r.includes(p), p);
});

const RECETTE = lire('.github/workflows/recette.yml'), CRONS = [...RECETTE.matchAll(/- cron: '([^']+)'/g)].map((m) => m[1]);
/** Valeur que GitHub donne à « passage » : son expression, jouée ('' y est faux, comme ici). */
const passage = (/** @type {string} */ event_name, schedule = '', actor = 'personne') => runInNewContext(/PASSAGE: \$\{\{ (.+?) \}\}/.exec(RECETTE)?.[1] || '', { github: { event_name, actor, event: { schedule } } });

test('recette jouée en vrai : un envoi ou un lancement en journée attend, l’horaire publie, le robot de maintenance jamais', () => {
  assert.deepEqual(CRONS, ['17 23 * * *', '47 1 * * *']);
  const valeurs = [passage('push'), passage('workflow_dispatch'), passage('push', '', 'github-actions[bot]'), passage('schedule', CRONS[0]), passage('schedule', CRONS[1]), passage('workflow_dispatch', '', 'github-actions[bot]')];
  assert.deepEqual(valeurs, ['', '', '', 'premier', 'second', 'robot']);
  // vrai dépôt : main en ligne depuis la veille, un lot de code au-dessus ; faux gh ; l'heure du programme est fixée
  const { d, g, commit } = depot(), main = commit('api/x.js'); g('branch', 'main-en-ligne');
  const lot = commit('api/x.js'); g('remote', 'add', 'origin', d); g('branch', '-f', 'main', main); g('checkout', '-q', '--detach', lot);
  const b = mkdtempSync(join(tmpdir(), 'gh-'));
  writeFileSync(join(b, 'gh'), `#!/bin/bash\ncase "$2" in *heads/main*) echo '[{"before":"${main}","after":"${main}","timestamp":"2026-12-21T00:30:00+01:00"}]';; *activity*) echo '[{"before":"${main}","after":"${lot}","timestamp":"2026-12-22T14:30:00+01:00"}]';; *) echo '[]';; esac\n`, { mode: 0o755 });
  const lancer = (/** @type {string} */ PASSAGE, quand = JOUR) => {
    const s = join(b, 's'), date = join(b, 'date.mjs'); writeFileSync(s, ''); writeFileSync(date, `Date.now = () => Date.parse('${quand}');`);
    const p = spawnSync('node', ['--import', date, join(RACINE, 'scripts/cadence.mjs'), '--recette'], { cwd: d, encoding: 'utf8', env: { PATH: `${b}:${process.env.PATH}`, GITHUB_REPOSITORY: 'x/y', GITHUB_OUTPUT: s, PASSAGE } });
    assert.equal(p.status, 0, p.stderr); return readFileSync(s, 'utf8').trim();
  };
  assert.deepEqual([...valeurs, 'autre'].map((v) => lancer(v)), ['publier=0', 'publier=0', 'publier=0', 'publier=1', 'publier=1', 'publier=0', 'publier=0']);
  assert.deepEqual(['', 'robot'].map((v) => lancer(v, '2026-12-23T02:30:00+01:00')), ['publier=1', 'publier=0'], 'la nuit');
});

test('robot de maintenance : jamais de code publié, même après un refus de Vercel ou 24 h d’attente ; documents seuls : oui', () => {
  const vieux = () => [envoi('a1', '2026-12-21T01:00:00+01:00')];
  for (const c of [{ quand: NUIT }, { statut: () => ({ state: 'failure', description: 'x' }) }, { attente: vieux }, { envois: muet, quand: NUIT }]) assert.equal(juger({ ...c, prevu: 'robot' }).r, 'attendre');
  assert.equal(juger({ prevu: 'robot', tete: 'a1-doc' }).r, 'publier');
});

test('recette : les trois travaux portent sur le même commit, lu une fois ; rien de neuf = travaux sautés', () => {
  const travaux = ['tests', 'ecrans', 'mise-en-ligne'].map((n) => RECETTE.slice(RECETTE.indexOf(`\n  ${n}:`)).split(/\n {2}[a-z-]+:\n/)[1]);
  for (const t of travaux.slice(0, 2)) { assert.match(t, /^ {4}needs: version\n {4}if: needs\.version\.outputs\.rien != '1'\n/); assert.match(t, /ref: \$\{\{ needs\.version\.outputs\.sha \}\}/); }
  assert.match(travaux[0], /outputs:\n {6}sha: \$\{\{ needs\.version\.outputs\.sha \}\}/); assert.match(travaux[2], /ref: \$\{\{ needs\.tests\.outputs\.sha \}\}/);
  for (const t of travaux) assert.equal(t.match(/uses: actions\/checkout@v4/g)?.length, 1);
});

test('recette : le premier travail lit la tête de recette la nuit, garde le commit de l’envoi sinon ; GitHub muet = trois essais puis rouge', () => {
  const S = 'd'.repeat(40), C = 'c'.repeat(40), gh = (/** @type {string} */ etat) => `case "$*" in *compare*) echo ${etat};; *) echo ${S};; esac`;
  const v = (/** @type {string} */ evenement, /** @type {string} */ g) => { const r = jouer('recette.yml', 'Choisir la version', { gh: g }, { GITHUB_EVENT_NAME: evenement, GITHUB_SHA: C }); return [r.code, r.sortie]; };
  for (const e of ['push', 'workflow_dispatch']) assert.deepEqual(v(e, 'exit 1'), [0, `sha=${C}`]);
  for (const e of ['ahead', 'diverged']) assert.deepEqual(v('schedule', gh(e)), [0, `sha=${S}`]);
  for (const e of ['identical', 'behind']) assert.deepEqual(v('schedule', gh(e)), [0, `sha=${S}\nrien=1`]);
  for (const g of ['exit 1', 'echo null', gh('null')]) assert.deepEqual(v('schedule', g), [1, '']);
});

test('surveillance : contrôle en ligne seulement si le passage a mis en ligne ; illisible = contrôle fait ; l’horaire de la recette est suivi', () => {
  const s = lire('.github/workflows/surveillance.yml'), etape = 'Mettre en ligne seulement si la recette contient tout ce qui est déjà en ligne (sinon fusion + tests relancés)';
  assert.ok(RECETTE.includes(`- name: ${etape}`), 'nom lu par la surveillance');
  const dossier = mkdtempSync(join(tmpdir(), 'jobs-')), f = join(dossier, 'j.json');
  // faux gh : le vrai filtre jq de l'étape sur une réponse de GitHub
  const p = (/** @type {any} */ jobs) => { writeFileSync(f, JSON.stringify(jobs)); return jouer('surveillance.yml', 'La recette a-t-elle mis en ligne', { gh: `jq -r "$4" ${f}`, timeout: 'shift; "$@"' }, { PASSAGE: 'x' }); };
  const ml = (/** @type {any} */ steps) => ({ jobs: [{ name: 'tests', steps: [{ name: 'x', conclusion: 'success' }] }, { name: 'mise-en-ligne', steps }] });
  assert.equal(p(ml([{ name: 'a', conclusion: 'success' }, { name: etape, conclusion: 'success' }])).sortie, '');
  assert.equal(p(ml([{ name: etape, conclusion: 'skipped' }])).sortie, 'attend=1', 'lot qui attend la nuit');
  assert.equal(p(ml([])).sortie, 'attend=1', 'nuit sans rien de neuf : travail entier sauté');
  for (const mauvais of [{ message: 'erreur' }, { jobs: [] }]) { const r = p(mauvais); assert.deepEqual([r.code, r.sortie], [0, '']); assert.match(r.dit, /::warning::/); }
  assert.match(s, /\n {2}mise-en-ligne:\n {4}needs: publiee\n(?: {4}#.*\n)* {4}if: \$\{\{ !cancelled\(\) && needs\.publiee\.outputs\.attend != '1' && /);
  assert.ok(JSON.parse(lire('config/organisation.json')).departs['recette.yml'].depuis);
});

test('maintenance de nuit : jamais « publiée » ; envoi échoué, le Journal le dit sans supposer la raison ; recette pas lancée = correction bien envoyée', () => {
  const m = lire('.github/workflows/maintenance.yml');
  const bloc = (/( *if git push origin HEAD:recette; then\n[\s\S]*?\n {12}fi)\n/.exec(m)?.[1] || '');
  const etat = (/** @type {number} */ git, /** @type {number} */ gh) => {
    const d = mkdtempSync(join(tmpdir(), 'maint-')); for (const [n, code] of [['git', git], ['gh', gh]]) writeFileSync(join(d, String(n)), `#!/bin/bash\nexit ${code}\n`, { mode: 0o755 });
    assert.equal(spawnSync('bash', ['-e', '-c', bloc], { env: { PATH: `${d}:${process.env.PATH}`, GITHUB_OUTPUT: join(d, 'o') } }).status, 0);
    return readFileSync(join(d, 'o'), 'utf8').trim();
  };
  assert.deepEqual([etat(0, 0), etat(0, 1), etat(1, 0)], ['etat=envoye', 'etat=envoye', 'etat=echec']);
  assert.match(m, /envoye\) T="correction envoyée à la recette" ;;/); assert.match(m, /echec\) T="correction NON envoyée \(envoi à la recette échoué\)" ;;/);
  assert.doesNotMatch(m, /T="correction publiée"/);
});
