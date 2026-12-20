// Lot 15a (20/12/2026, ordre de Franck relayé par le coordinateur) : la recette refuse tout lot de code sans
// docs/lots/LOT-<n>.json portant le verdict « pro » d'un relecteur indépendant et le SHA relu.
// Vrai dépôt git jetable dans /tmp : chaque cas rouge est construit, puis le cas vert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const charger = () => import('../scripts/controle-lot.mjs');

function depot() {
  const d = mkdtempSync(join(tmpdir(), 'lot-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); };
  const commit = (f, c, m = 'x') => { ecrire(f, c); g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  commit('api/a.js', 'export const a = 1;\n', 'départ');
  g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { d, g, ecrire, commit };
}
const sha = (t) => createHash('sha256').update(t).digest('hex');
function lot(r, relu, champs = {}) {
  const base = champs.base || r.g('rev-parse', 'origin/main');
  const rapport = champs.texte || `Verdict : pro\nRelecture indépendante de ${base}..${relu}, 0 GRAVE.\n${'Détail des contrôles faits sur le code et les tests. '.repeat(5)}\n`;
  r.ecrire('docs/lots/LOT-15-relecture.md', rapport);
  const fiche = { lot: '15', auteur: 'fil A', relecteur: 'agent relecteur', verdict: 'pro', graves: 0, base, relu, rapport: 'docs/lots/LOT-15-relecture.md', rapport_sha256: sha(rapport), ...champs };
  return r.commit('docs/lots/LOT-15.json', JSON.stringify(fiche), 'Lot 15 : fiche');
}

test('aucun changement de code : rien à contrôler', async () => {
  const { controlerLot } = await charger();
  const r = depot(); r.commit('docs/note.md', 'texte\n');
  assert.deepEqual(controlerLot({ cwd: r.d }).erreurs, []);
});

test('code sans LOT-n.json : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot(); r.commit('api/a.js', 'export const a = 2;\n');
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /LOT-<n>\.json/);
});

test('verdict « non », GRAVE restant, relecteur = auteur : rouge', async () => {
  const { controlerLot } = await charger();
  for (const champs of [{ verdict: 'non' }, { graves: 1 }, { relecteur: 'fil A' }]) {
    const r = depot(); const relu = r.commit('api/a.js', 'export const a = 2;\n');
    lot(r, relu, champs);
    assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0, JSON.stringify(champs));
  }
});

test('rapport du relecteur modifié après coup (empreinte fausse) : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot(); const relu = r.commit('api/a.js', 'export const a = 2;\n');
  lot(r, relu); r.commit('docs/lots/LOT-15-relecture.md', `Verdict : pro\nAutre texte ${r.g('rev-parse', 'origin/main')}..${relu}. ${'x '.repeat(120)}\n`);
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /empreinte/);
});

test('code changé après le SHA relu : rouge ; SHA relu inconnu : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot(); const relu = r.commit('api/a.js', 'export const a = 2;\n');
  lot(r, relu); r.commit('api/a.js', 'export const a = 3;\n');
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /après la relecture/);
  const r2 = depot(); r2.commit('api/a.js', 'export const a = 2;\n');
  lot(r2, 'f'.repeat(40));
  assert.ok(controlerLot({ cwd: r2.d }).erreurs.length > 0);
});

test('lot relu, fiche et rapport commités ensuite (docs seulement) : vert', async () => {
  const { controlerLot } = await charger();
  const r = depot(); r.commit('tests/a.test.js', 'x\n'); const relu = r.commit('api/a.js', 'export const a = 2;\n');
  lot(r, relu); r.commit('docs/PLAN.md', 'avancement\n');
  const res = controlerLot({ cwd: r.d });
  assert.deepEqual(res.erreurs, []);
  assert.equal(res.lots.length, 1);
});

test('fusion de main après la relecture : le code venu de main ne compte pas', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  const relu = r.commit('api/a.js', 'export const a = 2;\n'); lot(r, relu);
  r.g('checkout', '-q', '-b', 'autre', 'origin/main'); r.commit('api/b.js', 'export const b = 1;\n', 'autre fil');
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'main'); r.g('merge', '-q', '--no-edit', 'origin/main');
  assert.deepEqual(controlerLot({ cwd: r.d }).erreurs, []);
});

test('deux lots poussés ensemble : chaque commit de code couvert par un SHA relu', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  const relu = r.commit('api/a.js', 'export const a = 2;\n'); lot(r, relu);
  r.commit('api/c.js', 'export const c = 1;\n', 'Lot 16 : code');
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /après la relecture/);
});

test('fusion piégée (code ajouté dans une fusion) : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.g('checkout', '-q', '-b', 'autre'); r.commit('api/b.js', 'export const b = 1;\n'); r.g('checkout', '-q', 'main');
  r.commit('docs/x.md', 'x\n');
  r.g('merge', '-q', '--no-ff', '--no-commit', 'autre'); r.ecrire('api/piege.js', 'export const p = 1;\n'); r.g('add', '-A'); r.g('commit', '-q', '-m', 'fusion');
  assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0);
});

test('code d\'un autre fil sans fiche, fusionné avant la base d\'un lot relu : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.commit('api/a.js', 'export const a = 2;\n', 'fil A sans fiche');
  const relu = r.commit('api/c.js', 'export const c = 1;\n', 'fil B'); lot(r, relu, { base: r.g('rev-parse', `${relu}~1`) });
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /fil A/);
});

test('rapport vide ou hors docs/lots, fichier .sql sous docs/ sans fiche : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot(); const relu = r.commit('api/a.js', 'export const a = 2;\n');
  lot(r, relu, { rapport: 'api/a.js' });
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /rapport/);
  const r2 = depot(); r2.commit('docs/schema.sql', 'create table t();\n');
  assert.ok(controlerLot({ cwd: r2.d }).erreurs.length > 0);
});

test('fusion qui annule du code de main (-s ours) : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.g('checkout', '-q', '-b', 'fil', 'origin/main'); r.commit('docs/x.md', 'x\n');
  r.g('checkout', '-q', 'main'); r.commit('api/a.js', 'export const a = 9; // correctif\n', 'correctif main');
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '-s', 'ours', '--no-edit', 'origin/main');
  assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0);
});

test('rapport qui dit « Verdict : NON (pas pro) » : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot(); const relu = r.commit('api/a.js', 'export const a = 2;\n');
  const base = r.g('rev-parse', 'origin/main');
  lot(r, relu, { texte: `Verdict : pas pro\nRelecture ${base}..${relu}, 2 GRAVE ; verdict pro plus tard. ${'x '.repeat(120)}\n` });
  assert.match(controlerLot({ cwd: r.d }).erreurs.join('\n'), /rapport/);
});

test('fusion à 3 parents qui annule un correctif de main : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.g('checkout', '-q', '-b', 'docs1', 'origin/main'); r.commit('docs/y.md', 'y\n');
  r.g('checkout', '-q', '-b', 'fil', 'origin/main'); r.commit('docs/x.md', 'x\n');
  r.g('checkout', '-q', 'main'); r.commit('api/a.js', 'export const a = 9;\n', 'correctif main');
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '-s', 'ours', '--no-edit', 'docs1', 'origin/main');
  assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0);
});

test('conflit résolu dans un .md de docs seulement : pas de nouvelle relecture', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.g('checkout', '-q', '-b', 'fil', 'origin/main'); r.commit('docs/PLAN.md', 'version fil\n');
  r.g('checkout', '-q', 'main'); r.commit('docs/PLAN.md', 'version main\n');
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil');
  try { r.g('merge', '-q', '--no-edit', 'origin/main'); } catch { /* conflit attendu */ }
  r.ecrire('docs/PLAN.md', 'version fil + main\n'); r.g('add', '-A'); r.g('commit', '-q', '--no-edit');
  assert.deepEqual(controlerLot({ cwd: r.d }).erreurs, []);
});

test('nom de fichier .md accentué sous docs/ : pas du code', async () => {
  const { controlerLot } = await charger();
  const r = depot(); r.commit('docs/Étude-été.md', 'texte\n');
  assert.deepEqual(controlerLot({ cwd: r.d }).erreurs, []);
});

test('fusion qui renomme un fichier de code de main en .md (renommage caché) : rouge', async () => {
  const { controlerLot } = await charger();
  const r = depot();
  r.g('checkout', '-q', '-b', 'fil', 'origin/main'); r.commit('docs/x.md', 'x\n');
  r.g('checkout', '-q', 'main'); r.commit('api/a.js', 'export const a = 9;\n', 'correctif main');
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '--no-commit', 'origin/main');
  r.g('mv', 'api/a.js', 'docs/a.md'); r.g('commit', '-q', '--no-edit');
  assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0);
});

test('.md de docs/ lu par le code (cité dans api/) : compte comme du code', async () => {
  const { controlerLot } = await charger();
  const r = depot(); r.commit('api/suivi.js', "export const f = 'docs/SUIVI.md';\n");
  r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.commit('docs/SUIVI.md', 'texte servi par l’appli\n');
  assert.ok(controlerLot({ cwd: r.d }).erreurs.length > 0);
});
