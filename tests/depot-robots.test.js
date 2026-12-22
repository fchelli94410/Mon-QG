// D479 : dossier propre des robots du PC (mise à jour, retour en arrière, alerte). Dépôts git de test, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installer, mettreAJour, revenir, reprendre, noterService, controlerVersion, installerPaquets, lireEtat, git } from '../pc/depot-robots.mjs';
import { verdict, robotsPcServeur, ROBOT } from '../api/_robots_pc.js';

const BATS = { 'pc/lancer-ranger.bat': 'rem', 'pc/veilleur.bat': 'rem', 'pc/factures.mjs': "import { a } from './outil.mjs';\nconsole.log(a);\n", 'pc/ranger.mjs': '', 'pc/outil.mjs': 'export const a = 1;\n', '.gitignore': 'node_modules/\n' };
const ecrire = (dir, fichiers) => { for (const [n, t] of Object.entries(fichiers)) { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); } };
function monter(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'robots-')); t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const source = path.join(base, 'source'); fs.mkdirSync(source);
  git(source, 'init', '-q', '-b', 'main'); git(source, 'config', 'user.name', 'test'); git(source, 'config', 'user.email', 'test@example.invalid');
  const publier = (fichiers) => { ecrire(source, fichiers); git(source, 'add', '-A'); git(source, 'commit', '-q', '-m', 'v'); return git(source, 'rev-parse', 'HEAD'); };
  const v1 = publier(BATS);
  const o = { source, dossier: path.join(base, 'robots'), bilan: path.join(base, 'bilan.json'), verrou: path.join(base, 'verrou.txt'), paquets: () => {}, taches: () => [], maintenant: new Date('2026-12-22T02:00:00Z') };
  return { base, source, publier, v1, o, bilan: () => JSON.parse(fs.readFileSync(o.bilan, 'utf8')) };
}

test('D479 : installé à la version en ligne, puis mis à jour ; bilan écrit pour Mon QG', (t) => {
  const { o, v1, publier, bilan } = monter(t);
  const e = installer(o);
  assert.equal(e.version, v1); assert.equal(e.enLigne, v1); assert.equal(e.retardDepuis, null); assert.equal(e.enService, false);
  assert.throws(() => installer(o), /existe déjà/);
  const v2 = publier({ 'pc/outil.mjs': 'export const a = 2;\n' });
  const m = mettreAJour(o);
  assert.equal(m.version, v2); assert.equal(m.precedente, v1); assert.equal(m.erreur, '');
  assert.match(fs.readFileSync(path.join(o.dossier, 'pc/outil.mjs'), 'utf8'), /a = 2/);
  assert.deepEqual(bilan(), m);
});

test('D479 : version cassée refusée (syntaxe, fichier manquant), l’ancienne reste ; le retard garde sa 1re date', (t) => {
  const { o, v1, publier } = monter(t); installer(o);
  publier({ 'pc/outil.mjs': 'export const = ;\n' });
  const m = mettreAJour(o);
  assert.equal(m.version, v1); assert.match(m.erreur, /syntaxe/); assert.equal(m.retardDepuis, '2026-12-22T02:00:00.000Z');
  publier({ 'pc/outil.mjs': 'export const a = 1;\n', 'pc/ranger.mjs': "import {\n  x\n} from '../api/_absent.js';\n" });
  const n = mettreAJour({ ...o, maintenant: new Date('2026-12-23T02:00:00Z') });
  assert.equal(n.version, v1); assert.match(n.erreur, /manquant.*_absent/); assert.equal(n.retardDepuis, '2026-12-22T02:00:00.000Z');
  const v4 = publier({ 'pc/ranger.mjs': '' });
  const p = mettreAJour(o); assert.equal(p.version, v4); assert.equal(p.retardDepuis, null);
});

test('D479 : paquets pas installés, fichier modifié à la main, tour en cours, source injoignable : rien ne bouge, c’est dit', (t) => {
  const { o, v1, publier, source } = monter(t); installer(o); const v2 = publier({ 'pc/outil.mjs': 'export const a = 3;\n' });
  let n = 0;
  const a = mettreAJour({ ...o, paquets: () => { if (!n++) throw new Error('paquets npm pas installés'); } });
  assert.equal(a.version, v1); assert.match(a.erreur, /paquets npm/); assert.equal(n, 2, 'paquets de l’ancienne version remis');
  fs.writeFileSync(o.verrou, 'x'); const maintenant = new Date();
  assert.match(mettreAJour({ ...o, maintenant }).erreur, /tour des robots est en cours/);
  fs.utimesSync(o.verrou, new Date(Date.now() - 7 * 3600e3), new Date(Date.now() - 7 * 3600e3));
  fs.writeFileSync(path.join(o.dossier, 'pc/ranger.mjs'), '// à la main\n');
  const b = mettreAJour({ ...o, maintenant });
  assert.match(b.erreur, /modifié à la main/); assert.equal(fs.readFileSync(path.join(o.dossier, 'pc/ranger.mjs'), 'utf8'), '// à la main\n', 'jamais effacé');
  git(o.dossier, 'checkout', '-q', '--', 'pc/ranger.mjs');
  assert.equal(mettreAJour({ ...o, maintenant }).version, v2, 'verrou de plus de 6 h : tour coupé, ne bloque plus');
  fs.renameSync(source, source + '-parti');
  const c = mettreAJour(o); assert.equal(c.version, v2); assert.match(c.erreur, /git fetch/); assert.ok(c.retardDepuis);
});

test('D479 : retour à la version d’avant, gardée jusqu’à « reprendre »', (t) => {
  const { o, v1, publier } = monter(t); installer(o);
  assert.throws(() => revenir(o), /aucune version d’avant/);
  const v2 = publier({ 'pc/outil.mjs': 'export const a = 2;\n' }); mettreAJour(o);
  const r = revenir(o); assert.equal(r.version, v1); assert.equal(r.epingle, true); assert.ok(r.retardDepuis);
  assert.throws(() => revenir(o), /déjà revenu/);
  assert.equal(mettreAJour(o).version, v1, 'la nuit ne défait pas le retour');
  const s = reprendre(o); assert.equal(s.version, v2); assert.equal(s.epingle, false); assert.equal(s.retardDepuis, null);
});

test('D479 : mise en service refusée si le bilan ne peut pas être écrit (sinon l’alerte ne partirait jamais)', (t) => {
  const { o, bilan } = monter(t); installer(o);
  assert.throws(() => noterService(true, { ...o, bilan: null }), /bilan OneDrive pas écrit/);
  noterService(true, o); assert.equal(bilan().enService, true);
  assert.equal(mettreAJour(o).enService, true); noterService(false, o); assert.equal(lireEtat(o.dossier).enService, false);
});

test('D479 : paquets échangés d’un coup, seulement si la liste change ; échec = anciens paquets gardés', (t) => {
  const { o } = monter(t); installer(o); const d = o.dossier, liste = path.join(d, 'package-lock.json'); fs.writeFileSync(liste, 'A');
  fs.writeFileSync(path.join(d, 'package.json'), '{}');
  let n = 0; const npm = (nom) => (cwd) => { n++; fs.mkdirSync(path.join(cwd, 'node_modules', nom), { recursive: true }); };
  installerPaquets(d, npm('un')); installerPaquets(d, npm('un')); assert.equal(n, 1); assert.ok(fs.existsSync(path.join(d, 'node_modules/un')));
  fs.writeFileSync(liste, 'B');
  assert.throws(() => installerPaquets(d, () => { throw new Error('réseau'); }), /réseau/); assert.ok(fs.existsSync(path.join(d, 'node_modules/un')), 'anciens paquets gardés');
  installerPaquets(d, npm('deux')); assert.ok(fs.existsSync(path.join(d, 'node_modules/deux'))); assert.ok(!fs.existsSync(path.join(d, 'node_modules/un')));
  assert.deepEqual(fs.readdirSync(path.join(d, '.git')).filter((x) => x.startsWith('paquets-')), [], 'rien laissé');
});

// Relecture du 22/12 : chaque erreur trouvée est devenue un test.
test('D479 : coupure pendant une mise à jour : la version jamais contrôlée n’est pas dite « à jour », l’ancienne revient', (t) => {
  const { o, v1, publier } = monter(t); installer(o);
  const v2 = publier({ 'pc/outil.mjs': 'export const = ;\n' });
  git(o.dossier, 'fetch', '-q', 'origin'); git(o.dossier, 'checkout', '-q', '--detach', v2); // PC éteint juste après le changement de version
  const m = mettreAJour(o); assert.equal(m.version, v1); assert.match(m.erreur, /syntaxe/); assert.equal(m.tenue, v1);
  const v3 = publier({ 'pc/outil.mjs': 'export const a = 4;\n' }); git(o.dossier, 'fetch', '-q', 'origin'); git(o.dossier, 'checkout', '-q', '--detach', v3);
  const n = mettreAJour(o); assert.equal(n.version, v3); assert.equal(n.erreur, ''); assert.equal(n.precedente, v1, 'le retour en arrière reste juste');
});
test('D479 : installation refusée : l’erreur reste dite à chaque passage, mise en service refusée', (t) => {
  const { o, publier } = monter(t); publier({ 'pc/outil.mjs': 'export const = ;\n' });
  assert.match(installer(o).erreur, /syntaxe/); assert.match(mettreAJour(o).erreur, /syntaxe/); assert.match(mettreAJour(o).erreur, /syntaxe/);
  assert.throws(() => noterService(true, o), /pas mis en service.*syntaxe/); assert.equal(lireEtat(o.dossier).enService, false);
  publier({ 'pc/outil.mjs': 'export const a = 5;\n' }); assert.equal(mettreAJour(o).erreur, '');
});
test('D479 : mise en service longtemps après l’installation : bilan refait le jour même, pas de fausse alerte', (t) => {
  const { o, bilan } = monter(t); installer(o); const maintenant = new Date('2026-12-30T02:00:00Z');
  noterService(true, { ...o, maintenant }); assert.equal(verdict(bilan(), maintenant.getTime()).ok, true); assert.equal(bilan().quand, maintenant.toISOString());
});
test('D479 : une tâche Windows qui ne lance plus ce dossier = erreur dite, seulement une fois en service', (t) => {
  const { o } = monter(t); installer(o); const taches = () => ['MonQG veilleur'];
  assert.equal(mettreAJour({ ...o, taches }).erreur, ''); noterService(true, o);
  assert.match(mettreAJour({ ...o, taches }).erreur, /MonQG veilleur/); assert.equal(mettreAJour(o).erreur, '');
});
test('D479 : aucun tour ne démarre pendant une mise à jour ; verrou rendu même après une panne', (t) => {
  const { o, publier } = monter(t); installer(o); publier({ 'pc/outil.mjs': 'export const a = 6;\n' }); let vu = null;
  mettreAJour({ ...o, paquets: () => { vu = fs.existsSync(o.verrou); throw new Error('panne'); } }); assert.equal(vu, true); assert.equal(fs.existsSync(o.verrou), false);
  mettreAJour(o); fs.writeFileSync(o.verrou, 'x'); assert.throws(() => revenir({ ...o, maintenant: new Date() }), /tour des robots est en cours/); assert.ok(fs.existsSync(o.verrou), 'verrou d’un tour jamais enlevé');
});
test('D479 : panne au 2e lot de paquets = rien échangé ; retour en arrière sans Internet', (t) => {
  const { o } = monter(t); installer(o); const d = o.dossier;
  const liste = (x) => ['', 'pc'].forEach((s) => { fs.writeFileSync(path.join(d, s, 'package-lock.json'), x + s); fs.writeFileSync(path.join(d, s, 'package.json'), '{}'); });
  const npm = (nom) => (cwd) => fs.mkdirSync(path.join(cwd, 'node_modules', nom), { recursive: true }), a = (s, nom) => fs.existsSync(path.join(d, s, 'node_modules', nom));
  const coupe = () => { throw new Error('réseau'); };
  liste('A'); installerPaquets(d, npm('un')); liste('B'); let n = 0;
  assert.throws(() => installerPaquets(d, (c) => { if (n++) coupe(); npm('deux')(c); }), /réseau/); assert.ok(a('', 'un') && a('pc', 'un'), 'rien échangé');
  liste('A'); installerPaquets(d, coupe); liste('B'); installerPaquets(d, npm('deux')); assert.ok(a('', 'deux') && a('pc', 'deux'));
  liste('A'); installerPaquets(d, coupe); assert.ok(a('', 'un') && a('pc', 'un'), 'anciens paquets repris sans Internet');
});
test('D479 : import tardif « await import(…) » d’un fichier absent : version refusée', (t) => {
  const { o, publier } = monter(t); installer(o); publier({ 'pc/ranger.mjs': "const f = async () => (await import('./parti.mjs')).x;\nf;\n" });
  assert.match(mettreAJour(o).erreur, /manquant.*parti/);
});

test('D479 : la version de ce dépôt passe le contrôle des robots', () => { assert.deepEqual(controlerVersion(path.resolve(import.meta.dirname, '..')), []); });

const H = 3600e3, T = Date.parse('2026-12-24T04:00:00Z'), B = { enService: true, version: 'a', enLigne: 'a', erreur: '', retardDepuis: null, quand: new Date(T - H).toISOString() };
test('D479 : alerte si retard de plus de 20 h ou aucun passage depuis 3 jours ; rien tant que pas en service', () => {
  assert.equal(verdict({}, T).enService, false); assert.equal(verdict({ ...B, enService: false, erreur: 'x' }, T).ok, true);
  assert.equal(verdict(B, T).ok, true);
  assert.equal(verdict({ ...B, enLigne: 'b', retardDepuis: new Date(T - 2 * H).toISOString() }, T).ok, true);
  const r = verdict({ ...B, enLigne: 'b', retardDepuis: new Date(T - 26 * H).toISOString() }, T); assert.equal(r.ok, false); assert.match(r.detail, /en retard.*23\/12/);
  assert.equal(verdict({ ...B, erreur: 'git fetch', retardDepuis: new Date(T - 26 * H).toISOString() }, T).ok, false);
  assert.match(verdict({ ...B, quand: new Date(T - 80 * H).toISOString() }, T).detail, /pas passés depuis/);
  assert.equal(verdict({ ...B, quand: 'x' }, T).ok, false); assert.equal(verdict({ ...B, enLigne: 'b' }, T).ok, false, 'retard sans date : alerte');
});
test('D479 : Mon QG lève ou ferme l’alerte ; lecture impossible = erreur, jamais « à jour »', async () => {
  const vus = []; const deps = (b) => ({ lire: async () => b, maintenant: T, alerte: async (x) => vus.push(['alerte', x.robot]), retabli: async (x) => vus.push(['retabli', x.robot]) });
  await robotsPcServeur(deps(B)); await robotsPcServeur(deps({ ...B, enLigne: 'b' })); await robotsPcServeur(deps({}));
  assert.deepEqual(vus, [['retabli', ROBOT], ['alerte', ROBOT]], 'bilan absent : rien fermé');
  await robotsPcServeur(deps({ ...B, enService: false })); assert.deepEqual(vus.pop(), ['retabli', ROBOT], 'remis hors service : alerte fermée');
  await assert.rejects(robotsPcServeur({ lire: async () => { throw new Error('OneDrive ne répond pas'); } }));
  const y = fs.readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8'), h = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(y, /quoi=robots-pc/); assert.match(h, /'robots-pc' \? await/);
});
test('D479 : les tâches Windows ne changent que sur ordre ; mise à jour avant les robots', () => {
  const p = fs.readFileSync(new URL('../pc/taches-robots.ps1', import.meta.url), 'utf8');
  assert.ok(p.indexOf("if (-not $Appliquer)") > 0 && p.indexOf("if (-not $Appliquer)") < p.indexOf('Set-Reglages $nouveau'));
  assert.ok(p.indexOf('Out-File') < p.indexOf('Set-Reglages $nouveau'), 'ancien réglage gardé avant');
  assert.match(p, /--maj >> .*& .*lancer-ranger\.bat/); assert.doesNotMatch(p, /Unregister|Remove-Item/);
  assert.match(p, /--hors-service\r?\n  if \(\$LASTEXITCODE -ne 0\) \{ throw/, 'alerte pas arrêtée = dit, jamais passé sous silence');
});
