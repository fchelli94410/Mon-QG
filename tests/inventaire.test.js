// Feuille de route, action 67 : config/inventaire.json contient chaque fichier de code, écran, robot et outil du connecteur, avec
// un statut et une raison ; « abandonnée » = vraiment retiré ou arrêté, sinon écrit dans retraitEnAttente avec sa condition.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existant, fautes, partSeul, compter, charges, chargeInconnue, completer } from '../scripts/inventaire.mjs';
import { TOOLS, TOOLS_CONNECTEUR } from '../api/mcp.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const actions = new Set([...lire('docs/FEUILLE-DE-ROUTE.md').matchAll(/^(\d+[a-z]?(?: bis| ter| quater)?)\. /gm)].map((m) => m[1]));

test('action 67 : chaque fichier, écran, robot et outil existant a un statut et une raison', () => {
  const reel = existant(RACINE, TOOLS.map((t) => t.name));
  assert.ok(reel.fichiers.length > 500 && reel.ecrans.length > 20 && reel.robots.length > 20 && reel.outils.length > 30, 'garde contre un test vide');
  assert.ok(actions.size > 60, 'actions de la feuille de route lues');
  assert.deepEqual(fautes(JSON.parse(lire('config/inventaire.json')), reel, { actions, outilsOfferts: TOOLS_CONNECTEUR.map((t) => t.name), lire }), []);
});

const R = { ok: { statut: 'gardée', raison: 'en service tous les jours' }, re: { statut: 'refaite', action: '48', raison: 'repris par le nouvel écran' }, ab: { statut: 'abandonnée', raison: 'plus rien ne l’appelle' } };
const base = () => ({
  raisons: structuredClone(R), retraitEnAttente: /** @type {Record<string, string>} */ ({}),
  fichiers: /** @type {Record<string, string>} */ ({ 'api/a.js': 'ok', 'api/b.js': 're', 'api/vieux.js': 'ab' }), ecrans: { '/a': 'ok' },
  robots: /** @type {Record<string, string>} */ ({ 'r.yml': 'ok', 'pc:Tâche': 'ok' }), outils: /** @type {Record<string, string>} */ ({ lire: 'ok', ecrire: 'ab' })
});
const reelDe = () => ({ fichiers: ['api/a.js', 'api/b.js'], ecrans: ['/a'], robots: ['r.yml'], outils: ['lire', 'ecrire'] });
const juger = (/** @type {any} */ inv, reel = reelDe(), yml = 'on:\n  workflow_dispatch:\n', offerts = ['lire']) =>
  fautes(inv, reel, { actions: new Set(['48']), outilsOfferts: offerts, lire: () => yml });

test('un inventaire complet ne fait aucune faute', () => assert.deepEqual(juger(base()), []));

test('élément nouveau, disparu, sans statut connu : refusé', () => {
  for (const fam of /** @type {const} */ (['fichiers', 'ecrans', 'robots', 'outils'])) {
    const r = reelDe(); r[fam].push('neuf');
    assert.match(juger(base(), r).join(), /« neuf » absent de config\/inventaire\.json/, fam);
  }
  const r = reelDe(); r.fichiers = ['api/a.js'];
  assert.match(juger(base(), r).join(), /api\/b\.js » est « refaite » mais n'existe plus/);
  const i = base(); i.fichiers['api/a.js'] = 'rien';
  assert.match(juger(i).join(), /pas de statut/);
  const p = base(); p.fichiers['api/a.js'] = 'constructor';
  assert.match(juger(p).join(), /pas de statut/, 'un nom hérité n’est pas une raison');
});

test('raison vide, statut inventé, « refaite » sans action réelle, raison inutilisée : refusés', () => {
  const i = base();
  i.raisons.ok.raison = ' '; i.raisons.re.action = '999'; i.raisons.ab.statut = 'peut-être';
  /** @type {any} */ (i.raisons).seule = { statut: 'gardée', raison: 'personne ne la porte ici' };
  const f = juger(i).join('\n');
  for (const re of [/« ok » : raison absente/, /« re » : « refaite » sans action/, /« ab » : statut/, /« seule » : aucun élément/]) assert.match(f, re);
});

test('« abandonnée » : le programme vérifie le retrait, ou une attente écrite avec sa condition', () => {
  const reel = reelDe(); reel.fichiers.push('api/vieux.js');
  assert.match(juger(base(), reel).join(), /existe encore, sans retrait en attente/);
  const i = base(); i.retraitEnAttente['api/vieux.js'] = 'après les fils en cours';
  assert.deepEqual(juger(i, reel), []);
  assert.match(juger(i).join(), /enlever sa ligne de retraitEnAttente/, 'retiré : la ligne d’attente part');
  i.retraitEnAttente['api/vieux.js'] = '';
  assert.match(juger(i, reel).join(), /sans condition/);
  const g = base(); g.retraitEnAttente['api/a.js'] = 'x'; g.retraitEnAttente.fantome = 'x';
  assert.match(juger(g).join('\n'), /attend un retrait mais son statut est « gardée »[\s\S]*fantome » n'est dans aucune liste/);
  assert.match(juger(base(), reelDe(), undefined, ['lire', 'ecrire']).join(), /encore proposé par le connecteur/);
});

test('robot « abandonnée » en attente de retrait : il ne doit plus partir tout seul', () => {
  const i = base(); i.robots['r.yml'] = 'ab'; i.robots['pc:Tâche'] = 'ok'; i.retraitEnAttente['r.yml'] = 'plus tard';
  assert.deepEqual(juger(i), []);
  assert.match(juger(i, reelDe(), "on:\n  schedule:\n    - cron: '1 1 * * *'\n  workflow_dispatch:\n").join(), /part encore tout seul/);
});

test('partSeul : lancement à la main seul, ou autre déclencheur (toutes les écritures du dépôt)', () => {
  assert.equal(partSeul('name: x\non:\n  # note\n  workflow_dispatch:\n    inputs:\n      push:\n        required: false\njobs:\n  a:\n'), false);
  assert.equal(partSeul('on: workflow_dispatch\njobs:\n'), false);
  for (const y of ['on: push\n', 'on: [push, workflow_dispatch]\n', 'on:\n  push:\n    branches: [main]\n', 'on:\n  workflow_dispatch:\n  # x\n\n  workflow_run:\n    workflows: [A]\n', 'jobs:\n']) assert.equal(partSeul(y), true, y);
  for (const y of ['on:\n  workflow_dispatch:\n  "schedule":\n    - cron: x\n', 'on:\n  workflow_dispatch:\n  schedule :\n    - cron: x\n']) assert.equal(partSeul(y), true, y);
  assert.equal(partSeul(lire('.github/workflows/tri-mails.yml')), true);
  assert.equal(partSeul(lire('.github/workflows/tests.yml')), false);
});

test('compter : total par statut = nombre d’éléments', () => {
  assert.deepEqual(compter(base()).fichiers, { gardée: 1, refaite: 1, abandonnée: 1 });
});

test('relecture du 22/12 : dossier ou extension inconnus, outil gardé retiré du connecteur, page et fichier de raisons différentes', () => {
  assert.match(juger(base(), /** @type {any} */ ({ ...reelDe(), inconnus: ['lib'] })).join(), /« lib » : ni un dossier suivi/);
  assert.match(juger(base(), reelDe(), undefined, []).join(), /« lire » est « gardée » mais n'est plus proposé/);
  const i = base(); /** @type {any} */ (i.ecrans)['public/x.html'] = 're'; i.fichiers['public/x.html'] = 'ok';
  const r = reelDe(); r.ecrans.push('public/x.html'); r.fichiers.push('public/x.html');
  assert.match(juger(i, r).join(), /n'a pas la même raison que son fichier/);
});

test('un fichier gardé ne charge aucun fichier « refaite » ou « abandonnée » (il casserait à son retrait)', () => {
  const f = fautes(base(), reelDe(), { actions: new Set(['48']), outilsOfferts: ['lire'], lire: (x) => (x === 'api/a.js' ? "import {\n  z\n} from './b.js';\n" : '') });
  assert.match(f.join(), /« api\/b\.js » est « refaite » mais « api\/a\.js », gardé, le charge/);
  const js = "import '../b.js';\nexport { c } from './c.js';\nconst x = await import('./tard.js');\nimport fs from 'node:fs';\n";
  assert.deepEqual(charges('api/d/a.js', js), { direct: ['api/b.js', 'api/d/c.js'], demande: ['api/d/tard.js'] });
  assert.deepEqual(charges('public/a.html', '<link href="/a.css?v=2"><script type="module" src=\'b.js\'></script>').direct, ['public/a.css', 'public/b.js']);
});

test('plusieurs imports sur une ligne : tous lus (relecture 2 : _doublons.js, 2e import de la ligne, était dit « refaite »)', () => {
  assert.deepEqual(charges('api/x.js', "import { a } from './a.js'; import { d } from './_doublons.js'; // note\n").direct, ['api/a.js', 'api/_doublons.js']);
  assert.ok(charges('api/_lmnp.js', lire('api/_lmnp.js')).direct.includes('api/_doublons.js'));
  assert.ok(charges('api/_gestion.js', lire('api/_gestion.js')).direct.includes('api/_doublons.js'));
});

test('chargement à la demande d’un fichier promis au retrait : une ligne liensACouper, sinon refusé ; ligne en trop refusée', () => {
  const o = { actions: new Set(['48']), outilsOfferts: ['lire'], lire: (/** @type {string} */ x) => (x === 'api/a.js' ? "const b = await import('./b.js');\n" : '') };
  const i = /** @type {any} */ (base());
  assert.match(fautes(i, reelDe(), o).join(), /« api\/a\.js → api\/b\.js » : .* chargé à la demande/);
  i.liensACouper = { 'api/a.js → api/b.js': 'court' };
  assert.match(fautes(i, reelDe(), o).join(), /chargé à la demande/, 'raison trop courte');
  i.liensACouper = { 'api/a.js → api/b.js': 'à couper avec les anciens écrans' };
  assert.deepEqual(fautes(i, reelDe(), o), []);
  assert.match(fautes(i, reelDe(), { ...o, lire: () => '' }).join(), /n'existe plus : enlever sa ligne/);
  assert.match(fautes(i, reelDe(), { ...o, lire: (x) => (x === 'api/a.js' ? "import './b.js';\n" : '') }).join(), /gardé, le charge/, 'un lien direct ne s’excuse pas');
});

test('robot gardé qui lance un fichier promis au retrait : refusé (chemin entier, ou nom seul depuis son dossier)', () => {
  assert.deepEqual(charges('.github/workflows/r.yml', 'run: |\n  # node robots/non.mjs\n  node robots/a.mjs && bash scripts/b.sh\n').direct, ['robots/a.mjs', 'scripts/b.sh']);
  assert.ok(charges('.github/workflows/robot-ohm.yml', lire('.github/workflows/robot-ohm.yml')).direct.includes('robots/ohm.mjs'));
  const i = base(); i.robots['.github/r.yml'] = 'ok'; i.fichiers['robots/v.mjs'] = 're';
  const r = reelDe(); r.robots.push('.github/r.yml'); r.fichiers.push('robots/v.mjs');
  assert.match(fautes(i, r, { actions: new Set(['48']), outilsOfferts: ['lire'], lire: (x) => (x === '.github/r.yml' ? 'on: push\n  working-directory: robots\n  run: node v.mjs\n' : '') }).join(), /« robots\/v\.mjs » est « refaite » mais « \.github\/r\.yml », gardé, le charge/);
});

test('chemin d’import calculé : refusé, un chemin écrit en entier passe', () => {
  assert.equal(chargeInconnue('api/a.js', 'await import(`./${nom}.js`);'), true);
  assert.equal(chargeInconnue('api/a.js', 'await import(chemin);'), true);
  assert.equal(chargeInconnue('api/a.js', "// import(x)\nawait import('./b.js'); await import(`./c.js`); // import(y)"), false);
  assert.equal(chargeInconnue('scripts/a.mjs', 'await import(`${d}/x.js`);'), true);
  assert.deepEqual(charges('api/a.js', "createRequire(import.meta.url)('./b.js'); fork(new URL('../robots/c.mjs', import.meta.url));").direct, ['api/b.js', 'robots/c.mjs']);
});

test('liste lue par git : fichier neuf vu, fichier ignoré et reste local à la racine laissés de côté, entrée inconnue suivie refusée', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'inventaire-'));
  try {
    const git = (/** @type {string[]} */ ...a) => execFileSync('git', a, { cwd: d, stdio: 'ignore' });
    for (const x of ['api', 'public', 'lib', '.github/workflows']) mkdirSync(path.join(d, x), { recursive: true });
    const poser = (/** @type {string} */ f, t = '') => writeFileSync(path.join(d, f), t);
    git('init'); poser('.gitignore', 'api/ignore.js\n'); poser('vercel.json', JSON.stringify({ rewrites: [{ source: '/a', destination: '/a.html' }], schedules: { matin: {} } }));
    poser('api/é.js'); poser('api/ote.js'); poser('public/a.html'); poser('lib/x.js'); poser('.github/workflows/r.yml');
    git('add', '-A'); rmSync(path.join(d, 'api/ote.js'));
    poser('api/neuf.js'); poser('api/ignore.js'); poser('brouillon.txt');
    const r = existant(d, []);
    assert.deepEqual(r.fichiers, ['api/neuf.js', 'api/é.js', 'public/a.html']);
    assert.deepEqual(r.inconnus, ['lib']);
    assert.deepEqual(r.robots, ['.github/workflows/r.yml', 'vercel:matin']);
    assert.deepEqual(r.ecrans, ['/a', 'public/a.html']);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('relecture 3 : ancien calcul dit « gardée », et ce qu’un écran ou un robot gardé lit encore dans un fichier promis au retrait', () => {
  const inv = JSON.parse(lire('config/inventaire.json'));
  for (const f of ['api/_lmnp_pieces.js', 'scripts/mesure-rapprochement.mjs']) assert.equal(inv.raisons[inv.fichiers[f]].statut, 'refaite', f);
  for (const [b, mot] of [['_compta_etat.js', 'réglages'], ['_controle_controle.js', 'controles-nuit.yml'], ['_compta_points.js', 'compta-ui.js']]) assert.ok(inv.liensACouper[`api/home.js → api/${b}`].includes(mot), b);
});

test('statuts corrigés à la relecture 2 : gardés', () => {
  const inv = JSON.parse(lire('config/inventaire.json')), statut = (/** @type {string} */ c) => inv.raisons[c].statut;
  for (const f of ['api/_doublons.js', 'api/_collecte_audit.js', 'scripts/audit-collecte.mjs']) assert.equal(statut(inv.fichiers[f]), 'gardée', f);
  assert.equal(statut(inv.robots['.github/workflows/bilan-nuit.yml']), 'gardée');
});

test('« abandonnée » = vraiment retirée : plus rien en attente de retrait, et le retrait est vérifié', () => {
  const inv = JSON.parse(lire('config/inventaire.json')), reel = existant(RACINE, TOOLS.map((t) => t.name));
  assert.deepEqual(inv.retraitEnAttente, {});
  const finis = [...Object.entries(inv.fichiers), ...Object.entries(inv.robots)].filter(([, c]) => inv.raisons[/** @type {string} */ (c)].statut === 'abandonnée').map(([x]) => x);
  assert.ok(finis.length >= 5, 'garde contre un test vide');
  for (const x of finis) assert.ok(!reel.fichiers.includes(x) && !reel.robots.includes(x), `${x} : encore là`);
});

test('fichier neuf d’un dossier qui a sa raison : statut pris du dossier ; ligne à son nom d’abord ; ailleurs, toujours refusé', () => {
  const i = /** @type {any} */ (base()); i.dossiers = { 'compta/': 'ok' };
  const r = reelDe(); r.fichiers.push('compta/neuf.js');
  assert.deepEqual(juger(i, r), []);
  i.fichiers['compta/neuf.js'] = 're';
  assert.equal(completer(i, r.fichiers).fichiers['compta/neuf.js'], 're');
  r.fichiers.push('api/neuf.js');
  assert.match(juger(i, r).join(), /« api\/neuf\.js » absent/);
  i.dossiers = { 'compta/': 'inconnue' }; delete i.fichiers['compta/neuf.js'];
  assert.match(juger(i, r).join(), /raison « inconnue » inconnue/);
  assert.deepEqual(JSON.parse(lire('config/inventaire.json')).dossiers, { 'compta/': 'moteur' }, 'un dossier de plus se décide, il ne s’ajoute pas pour passer');
});
