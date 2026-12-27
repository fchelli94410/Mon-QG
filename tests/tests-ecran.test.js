// Lot ecrans-recette (22/12/2026, audit É-E2) : les tests d'écran tournaient partout sauf là où ils bloquent. La recette les lance
// dans une tâche à part ; un test sauté, aucun test, ou un résultat coupé = rouge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ouvreNavigateur, fichiersEcran, juger, versionPlaywright, preparer, environnement, ensemble, lent } from '../scripts/tests-ecran.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const P = ['play', 'wright'].join(''); // ce fichier parle du navigateur sans l'ouvrir : le nom n'y est pas chargé
const FIN = (/** @type {Record<string, number>} */ o = {}) => Object.entries({ tests: 3, suites: 0, pass: 3, fail: 0, cancelled: 0, skipped: 0, todo: 0, ...o }).map(([k, v]) => `# ${k} ${v}`).join('\n');

test('un fichier qui charge le navigateur est reconnu, quelle que soit la façon', () => {
  for (const s of [`import { chromium } from '${P}';`, `createRequire(import.meta.url)('${P}').chromium`, `require("${P}")`, `await import('${P}-core')`, `createRequire(u).resolve('${P}')`, `import x from '@${P}/test'`, `import('${P}/test')`, `const req = createRequire(u); req('${P}')`]) assert.equal(ouvreNavigateur(s), true, s);
  for (const s of [`// parle de ${P} et de Chromium`, `assert.ok(!racine.dependencies?.${P})`, `assert.match(b, /pc\\\\node_modules\\\\${P}/)`, '']) assert.equal(ouvreNavigateur(s), false, s);
});

test('les fichiers d’écran du dépôt sont trouvés sans liste ; ni ce fichier, ni plan-tests', () => {
  const l = fichiersEcran();
  for (const f of ['navigateur', 'ecrans-compta-tel', 'papiers-a-valider', 'sans-justificatif-ecran', 'justificatifs-ecran', 'ecarts-constates-ecran', 't6-ecran']) assert.ok(l.includes(`tests/${f}.test.js`), f);
  for (const f of ['tests-ecran', 'plan-tests']) assert.ok(!l.includes(`tests/${f}.test.js`), f);
  // tout test qui se saute sans navigateur est dans la liste : un oubli ne se verrait pas ailleurs
  for (const f of readdirSync(new URL('.', import.meta.url)).filter((x) => x.endsWith('.test.js') && x !== 'tests-ecran.test.js')) if (/chromium\.launch\(|(?:Chromium|Playwright) absent'/.test(lire(`tests/${f}`))) assert.ok(l.includes(`tests/${f}`), f);
});

test('résultat : tout réussi = vert ; sauté, échec, annulé, à faire, zéro test ou résultat coupé = rouge, avec les noms', () => {
  assert.deepEqual(juger(FIN(), 0), []);
  const saute = juger(`ok 1 - navigateur : accueil # SKIP Chromium absent\n    ok 2 - sous-test # SKIP\n${FIN({ pass: 1, skipped: 2 })}`, 0).join('\n');
  assert.match(saute, /2 .*saut/); assert.match(saute, /navigateur : accueil/); assert.match(saute, /sous-test/);
  assert.match(juger(`not ok 1 - parcours\n${FIN({ fail: 1, pass: 2 })}`, 1).join('\n'), /parcours/);
  for (const o of [{ cancelled: 1 }, { todo: 1 }, { tests: 0, pass: 0 }]) assert.ok(juger(FIN(o), 0).length, JSON.stringify(o));
  for (const s of ['', 'TAP version 13\nok 1 - a\n', FIN().replace('# skipped 0', '')]) assert.match(juger(s, 0).join('\n'), /illisible|coupé/, JSON.stringify(s));
  assert.match(juger(`ok 1 - tests/vide.test.js\n${FIN()}`, 0).join('\n'), /vide\.test\.js/, 'fichier sans aucun test : node le compte réussi');
  assert.ok(juger(FIN(), 1).length, 'code de sortie en erreur malgré un résumé vert');
  assert.ok(juger(FIN(), null).length, 'arrêté par la limite de temps');
});

test('essais coupés : la limite de temps dite seulement quand c’est elle, essais rouges déjà lus nommés, jamais vert', () => {
  const debut = 'TAP version 13\nok 1 - a\nnot ok 2 - parcours\n';
  assert.match(juger(debut, null, 'ETIMEDOUT')[0], /limite de 9 minutes/); assert.match(juger(debut, null, 'ETIMEDOUT').join('\n'), /parcours/);
  for (const e of ['', 'ENOBUFS']) { const r = juger(debut, null, e).join('\n'); assert.match(r, /arrêtés avant la fin/); assert.doesNotMatch(r, /limite/); assert.match(r, /parcours/); }
  assert.match(juger(FIN(), null, 'ETIMEDOUT').join('\n'), /limite de 9 minutes/, 'limite atteinte après un résumé vert'); assert.match(juger(FIN(), null).join('\n'), /arrêtés avant la fin/);
});

test('deux fichiers d’écran à la fois ; un nombre entier choisi est suivi, tout le reste = deux ; durée proche de la limite dite', () => {
  assert.deepEqual([undefined, '', '0', '-1', '1.5', 'x', '1', '3'].map(ensemble), [2, 2, 2, 2, 2, 2, 1, 3]);
  assert.equal(lent(7 * 60e3 - 1), ''); assert.match(lent(7 * 60e3), /^::warning::.*420 s.*9 minutes/);
  const s = lire('scripts/tests-ecran.mjs'); assert.match(s, /--test-concurrency=\$\{ensemble\(process\.env\.QG_ECRANS_PARALLELE\)\}/); assert.match(s, /juger\(r\.stdout \|\| '', r\.status, \/\*\* @type \{any\} \*\/ \(r\.error\)\?\.code\)/); assert.match(s, /timeout: LIMITE \* MINUTE/); assert.match(s, /lent\(Date\.now\(\) - t\)/);
});

test('installation : rien si le navigateur démarre déjà ; sinon 3 essais, puis refus avec la raison', async () => {
  const jouer = async (/** @type {number} */ marcheApres, bon = true) => {
    let n = 0; const dit = /** @type {string[]} */ ([]);
    const r = await preparer({ demarre: () => n >= marcheApres ? '' : 'Executable absent', installer: () => { n++; return bon; }, pause: async () => {}, dire: (x) => dit.push(x) });
    return { r, n, dit: dit.join('\n') };
  };
  assert.deepEqual(await jouer(0), { r: true, n: 0, dit: '' });
  const deux = await jouer(2);
  assert.deepEqual([deux.r, deux.n], [true, 2]);
  const non = await jouer(9, false);
  assert.deepEqual([non.r, non.n], [false, 3]); assert.match(non.dit, /Executable absent/);
});

test('version du navigateur = celle du PC, lue ; package.json de l’appli jamais changé ; aucune clé donnée aux écrans', () => {
  assert.equal(versionPlaywright(), JSON.parse(lire('pc/package-lock.json')).packages[`node_modules/${P}`].version);
  const s = lire('scripts/tests-ecran.mjs').replace(/^#!.*/, '');
  assert.match(s, /'--no-save'/); assert.doesNotMatch(s, /'--no-package-lock'/, 'sans le verrou, les autres bibliothèques changeraient de version');
  assert.doesNotMatch(s, /sudo|--with-deps|\/opt\/|\/usr\//);
  assert.equal(environnement({ QG_CLE_DONNEES_TEST: 'x', GH_TOKEN: 'y', PATH: 'p' }).QG_CLE_DONNEES_TEST, undefined);
  assert.equal(environnement({ GH_TOKEN: 'y' }).GH_TOKEN, undefined);
  assert.equal(environnement({ PATH: 'p' }).TZ, 'Europe/Paris');
});

test('recette : le travail « tests » a 25 minutes au moins (coupé à 15 le 24/12/2026 : plus rien ne partait en ligne), 35 au plus', () => {
  const r = lire('.github/workflows/recette.yml'), t = r.slice(r.indexOf('\n  tests:'), r.indexOf('\n  ecrans:'));
  assert.match(t, /- run: npm test\n/); assert.doesNotMatch(t, /continue-on-error/);
  const l = [...t.matchAll(/timeout-minutes: (\d+)/g)].map((x) => Number(x[1]));
  assert.equal(l.length, 1); assert.ok(l[0] >= 25 && l[0] <= 35, String(l[0]));
});

test('npm test : trois fichiers d’essais à la fois, tous les fichiers, un seul total ; un essai rouge ou un arrêt en erreur = échec', () => {
  const t = JSON.parse(lire('package.json')).scripts.test;
  assert.match(t, /&& TZ=Europe\/Paris node --test --test-concurrency=3 tests\/\*\.test\.js &&/); assert.doesNotMatch(t, /\|\||;/);
  const d = mkdtempSync(join(tmpdir(), 'ensemble-')), env = { PATH: process.env.PATH };
  const lancer = (/** @type {Record<string, string>} */ x) => {
    for (const [f, c] of Object.entries({ 'a.test.js': VERT, 'b.test.js': VERT, 'c.test.js': VERT, ...x })) writeFileSync(join(d, f), c);
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-concurrency=3', 'a.test.js', 'b.test.js', 'c.test.js'], { cwd: d, env, encoding: 'utf8', timeout: 60e3 });
    return { code: r.status, joues: Number(/^# tests (\d+)$/m.exec(r.stdout)?.[1]) };
  };
  const VERT = "require('node:test')('un', () => {}); require('node:test')('deux', () => {});\n";
  try {
    assert.deepEqual(lancer({}), { code: 0, joues: 6 });
    for (const [nom, c] of [['rouge', "require('node:test')('un', () => { throw new Error('x'); });"], ['arrêt en erreur', 'process.exit(1);'], ['tué', "process.kill(process.pid, 'SIGKILL');"], ['ne se charge pas', 'const = ;']]) assert.equal(lancer({ 'b.test.js': c }).code, 1, nom);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('recette : écrans dans une tâche à part, sans clé ; exigés avant la mise en ligne et relancés sur tout mélange', () => {
  const r = lire('.github/workflows/recette.yml'), i = r.indexOf('\n  ecrans:'), j = r.indexOf('\n  mise-en-ligne:');
  assert.ok(i > 0 && j > i);
  const e = r.slice(i, j), m = r.slice(j);
  assert.match(e, /run: node scripts\/tests-ecran\.mjs/); assert.match(e, /contents: read/); assert.match(e, /persist-credentials: false/); assert.doesNotMatch(e, /secrets\.|continue-on-error|needs:/);
  assert.match(m, /needs: \[tests, ecrans\]/);
  const f = m.indexOf('git merge --no-edit origin/main'), t = m.indexOf('npm test', f), x = m.indexOf('node scripts/tests-ecran.mjs', t);
  assert.ok(f > 0 && t > f && x > t && m.indexOf('git push origin HEAD:main') > x, 'fusion, tests, écrans, puis mise en ligne');
  const c = lire('scripts/cadence.mjs'), k = c.indexOf('npm test;');
  assert.ok(k > 0 && c.indexOf('node scripts/tests-ecran.mjs', k) > k, 'lot pris pendant l’attente : écrans relancés aussi');
});
