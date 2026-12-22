// Feuille de route, action 67 : config/inventaire.json contient chaque fichier de code, écran, robot et outil du connecteur, avec
// un statut et une raison ; « abandonnée » = vraiment retiré ou arrêté, sinon écrit dans retraitEnAttente avec sa condition.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { existant, fautes, partSeul, compter, charges } from '../scripts/inventaire.mjs';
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
  assert.deepEqual(charges('api/d/a.js', "import '../b.js';\nexport { c } from './c.js';\nconst x = await import('./tard.js');\nimport fs from 'node:fs';\n"), ['api/b.js', 'api/d/c.js']);
  assert.deepEqual(charges('public/a.html', '<link href="/a.css?v=2"><script type="module" src="b.js"></script>'), ['public/a.css', 'public/b.js']);
});
