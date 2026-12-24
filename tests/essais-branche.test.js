// Lot essais-branche (24/12/2026) : le robot qui joue toute la suite sur une branche de fil, sans clé, ne donne jamais un vert trompeur
// et nomme chaque essai pas joué. Les sorties viennent du vrai « node --test », sur de petits fichiers inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bilan } from '../scripts/essais-branche.mjs';

const RACINE = new URL('../', import.meta.url).pathname, D = mkdtempSync(join(tmpdir(), 'eb-'));
test.after(() => rmSync(D, { recursive: true, force: true }));
const env = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
let n = 0;
/** Vraie sortie de node --test sur des fichiers inventés. @param {...string} fichiers */
const tap = (...fichiers) => {
  const d = join(D, String(++n)); mkdirSync(d);
  const noms = fichiers.map((t, i) => { writeFileSync(join(d, `f${i}.test.js`), `const { test, describe } = require('node:test');\n${t}`); return `f${i}.test.js`; });
  const r = spawnSync(process.execPath, ['--test', ...noms], { cwd: d, env: env(), encoding: 'utf8' });
  return { sortie: r.stdout, code: Number(r.status) };
};
const juger = (/** @type {{ sortie: string, code: number }} */ x) => bilan(x.sortie, x.code);
const BON = "test('bon', () => {});";

test('tout réussi : vert ; sans clé ou sans navigateur : vert, nommé avec sa raison, sous-essai et groupe compris', () => {
  assert.deepEqual(juger(tap(BON)).refus, []);
  const b = juger(tap(`${BON} test('un', { skip: 'clé absente' }, () => {}); test('père', async (t) => { await t.test('fils # 2', { skip: 'clé absente' }, () => {}); });
    describe('groupe', { skip: 'navigateur absent' }, () => { test('dedans', () => {}); });`));
  assert.deepEqual(b.refus, []);
  const l = b.lignes.join('\n');
  assert.match(l, /^Pas joués ici, clé absente : 2\n {2}- un\n {2}- fils # 2$/m);
  assert.match(l, /^Pas joués ici, navigateur absent : 1\n {2}- groupe \(groupe entier\)$/m);
  assert.doesNotMatch(l, /::warning::/);
});

test('sauté sans raison ou « à faire » : nommé, avertissement, pas un échec', () => {
  const x = tap("test('muet', { skip: true }, () => {}); test('plus tard', { todo: true }, () => { throw new Error('x'); });"), b = juger(x);
  assert.equal(x.code, 0); assert.deepEqual(b.refus, []);
  const l = b.lignes.join('\n');
  assert.match(l, /sans raison écrite : 1\n {2}- muet/); assert.match(l, /Marqués « à faire » : 1\n {2}- plus tard/); assert.match(l, /^::warning::/m);
  assert.doesNotMatch(l, /En échec/);
});

test('échec, annulé, fichier sans essai, aucun essai : rouge avec le nom', () => {
  const e = juger(tap(BON, "test('cassé', () => { throw new Error('ok 9 - faux # SKIP rien'); });"));
  assert.deepEqual(e.refus, ['1 essai(s) en échec']); assert.match(e.lignes.join('\n'), /En échec : 1\n {2}- cassé/); assert.doesNotMatch(e.lignes.join('\n'), /faux/);
  const a = juger(tap("test('long', { timeout: 50 }, () => new Promise((ok) => setTimeout(ok, 2000)));"));
  assert.deepEqual(a.refus, ['1 essai(s) annulé(s)']); assert.match(a.lignes.join('\n'), /- long/);
  for (const vide of ['', 'process.exit(0);']) {
    const v = juger(tap(BON, vide)); assert.deepEqual(v.refus, ['1 fichier(s) sans aucun essai joué']); assert.match(v.lignes.join('\n'), /- f1\.test\.js/);
  }
  assert.ok(juger(tap(BON, "test('coupé', () => { process.exit(0); });")).refus.length, 'arrêt au milieu d’un fichier');
});

test('sortie coupée, liste incomplète ou programme en échec après les essais : rouge', () => {
  const x = tap(`${BON} test('un', { skip: 'clé absente' }, () => {});`);
  assert.match(bilan(x.sortie.slice(0, x.sortie.indexOf('# tests')), 0).refus[0], /illisible ou coupé/);
  assert.match(bilan('', 1).refus[0], /pas joués ou coupés/);
  assert.match(bilan(x.sortie.replace('# skipped 1', '# skipped 2'), 0).refus[0], /incomplète : 2 annoncés, 1 nommés/);
  assert.match(bilan(x.sortie, 1).refus[0], /programme joué après/);
  assert.deepEqual(bilan(x.sortie.replace('# tests 2', '# tests 0'), 0).refus, ['aucun essai joué']);
});

test('contrôle réduit sans SKIP : remarque d’un essai réussi et programme joué après, recopiés ; rien d’autre', () => {
  const x = tap("test('réduit', (t) => { t.diagnostic('recherche sautée : clé absente sur ce poste'); t.diagnostic('champs inconnus : aucun'); });");
  const l = bilan(`${x.sortie}tests/lmnp.mjs : sautés, vrais montants absents sur ce poste\n12 contrôles réussis\n`, 0).lignes.join('\n');
  assert.match(l, /Contrôles réduits dans un essai réussi ou un programme : 2\n {2}- recherche sautée : clé absente sur ce poste\n {2}- tests\/lmnp\.mjs : sautés/);
  assert.doesNotMatch(l, /champs inconnus|12 contrôles/);
  // les remarques écrites aujourd'hui dans les essais sont bien reconnues
  for (const [f, motif] of [['tests/independance.test.js', /diagnostic\('(recherche des noms[^']+)'/], ['tests/config-sans-montant.test.js', /diagnostic\('(noms connus[^']+)'/], ['tests/reglages-prives.test.js', /diagnostic\('(72e-4[^']+)'/], ['tests/lmnp.mjs', /log\('(tests\/lmnp[^']+)'/], ['tests/perso.mjs', /log\('(Sauté[^']+)'/], ['tests/compta-lotA51d.test.js', /'(comparaison non faite[^']+)'/]]) {
    const m = /** @type {RegExp} */ (motif).exec(readFileSync(join(RACINE, String(f)), 'utf8')); assert.ok(m, `${f} : remarque introuvable`);
    assert.ok(bilan(`${x.sortie}${m[1]}\n`, 0).lignes.includes(`  - ${m[1]}`), `${f} : pas reconnue`);
  }
});

test('un nom d’essai ne devient jamais une commande du journal', () => {
  const l = juger(tap("test('::error::piège', { skip: '##[error]x' }, () => {});")).lignes;
  assert.ok(l.includes('  - ::error::piège')); assert.ok(!l.join('\n').includes('##['));
});

test('robot : branche jouée sans clé, départ par un envoi sur claude/ seulement, même commande que la recette, code d’erreur gardé', () => {
  const y = readFileSync(join(RACINE, '.github/workflows/essais-branche.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.equal(y.slice(y.indexOf('\non:'), y.indexOf('\njobs:')).trim(), "on:\n  push:\n    branches: ['claude/**']\npermissions:\n  contents: read\nconcurrency:\n  group: essais-${{ github.ref }}\n  cancel-in-progress: true");
  assert.doesNotMatch(y, /secrets|id-token|continue-on-error|GITHUB_TOKEN|github\.token|\|\| true/);
  assert.deepEqual(y.match(/uses: .*/g), ['uses: actions/checkout@v4', 'uses: actions/setup-node@v4']);
  assert.match(y, /checkout@v4\n {8}with:\n {10}fetch-depth: 0\n {10}persist-credentials: false/);
  assert.match(y, /npm ci --ignore-scripts /);
  assert.deepEqual(y.match(/\benv:\n(?: {10}.*\n)+/g), ["env:\n          QG_SANS_DONNEES_REELLES: '1' # sans la clé : essais aux vraies données sautés avec leur raison, au lieu d'une erreur (D120)\n"]);
  assert.match(readFileSync(join(RACINE, '.github/workflows/recette.yml'), 'utf8'), /- run: npm test\n/, 'la recette joue la même commande');
  // le script du robot, joué avec un faux npm
  const robot = y.slice(y.lastIndexOf('run: |') + 6).replace(/^ {10}/gm, ''), faux = join(D, 'bin'); mkdirSync(faux);
  writeFileSync(join(faux, 'npm'), '#!/bin/bash\ncat "$SORTIE"\nexit "$CODE"\n'); chmodSync(join(faux, 'npm'), 0o755);
  const joue = (/** @type {string} */ sortie, /** @type {number} */ code) => {
    writeFileSync(join(D, 'faux.txt'), sortie);
    const r = spawnSync('bash', ['-e', '-c', robot], { cwd: RACINE, env: { ...env(), PATH: `${faux}:${process.env.PATH}`, SORTIE: join(D, 'faux.txt'), CODE: String(code), RUNNER_TEMP: D }, encoding: 'utf8' });
    assert.match(r.stdout, /===== Bilan des essais de la branche =====/, 'bilan toujours écrit'); return r.status;
  };
  const bon = tap(BON);
  assert.equal(joue(bon.sortie, 0), 0);
  assert.equal(joue(bon.sortie, 1), 1, 'échec de npm gardé');
  assert.equal(joue('', 0), 1, 'sortie vide'); assert.equal(joue('syntaxe', 1), 1);
});
