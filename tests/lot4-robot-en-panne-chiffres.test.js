// D470 (lot 4 de l'audit « outil pro », écart B2) : un robot dont les données entrent dans les chiffres (fiches, factures des sites,
// contrôles de nuit, pointage : config/fraicheur.json › chiffres) en échec au dernier passage, ou d'état illisible, rend les chiffres
// préparés « incomplets » (pas revérifiés), jamais « sûrs ». Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerRobotsDesChiffres, appliquerRobots, preparer } from '../api/_chiffres_prets.js';
import { etatRuns } from '../api/_orga_robots.js';
import { REGLES_FRAICHEUR } from '../api/_compta_fraicheur.js';
const run = (conclusion, event = 'schedule') => ({ status: 'completed', conclusion, event, updated_at: '2031-03-10T05:00:00Z', html_url: 'x' });
const R = { robots: [{ workflow: 'a.yml', nom: 'A', chiffres: true }, { workflow: 'b.yml', nom: 'B', chiffres: true, seulPlanifie: true }, { workflow: 'c.yml', nom: 'C' }] };

test('BLOQUANT D470 : robot des chiffres rouge = en panne ; illisible = inconnu ; robot hors chiffres ignoré', () => {
  assert.deepEqual(jugerRobotsDesChiffres(R, { 'a.yml': [run('failure')], 'b.yml': [run('success')], 'c.yml': [run('failure')] }, etatRuns), { enPanne: ['A'], inconnus: [] });
  assert.deepEqual(jugerRobotsDesChiffres(R, { 'a.yml': null, 'b.yml': [run('failure', 'workflow_dispatch'), run('success')] }, etatRuns), { enPanne: [], inconnus: ['A'] });
  assert.deepEqual(jugerRobotsDesChiffres({ robots: [], illisible: 'x' }, {}, etatRuns).inconnus, ['réglages des robots illisibles']);
});

test('BLOQUANT D470 : « sûr » devient « incomplet » avec la raison ; « panne » reste panne ; rien à dire = inchangé', () => {
  const sur = { etat: 'sûr', etats: { tresorerie: 'sûr' }, raisons: [] };
  const o = appliquerRobots(sur, { enPanne: ['A'], inconnus: [] });
  assert.equal(o.etat, 'incomplet');
  assert.match(o.raisons[0], /robot « A » en échec au dernier passage/);
  assert.equal(appliquerRobots({ etat: 'panne', etats: { tout: 'panne' }, raisons: ['x'] }, { enPanne: ['A'], inconnus: [] }).etat, 'panne');
  assert.equal(appliquerRobots(sur, { enPanne: [], inconnus: [] }), sur);
});

test('BLOQUANT D470 : preparer applique l’état des robots (panne, lecture en échec) ; sans robots fournis, état inchangé', async () => {
  const base = { photo: async () => ({ type: 'perso', close: true }), lire: async () => null, ecrire: async () => {}, maintenant: '2031-03-10T06:00:00Z' };
  const sans = await preparer({ s: 'perso', an: 2030 }, base);
  assert.equal(sans.etats.robots, undefined);
  const pan = await preparer({ s: 'perso', an: 2030 }, { ...base, robots: async () => ({ enPanne: ['A'], inconnus: [] }) });
  assert.equal(pan.etats.robots, 'incomplet');
  assert.match(pan.raisons[0], /robot « A » en échec/);
  const err = await preparer({ s: 'perso', an: 2030 }, { ...base, robots: async () => { throw new Error('réseau'); } });
  assert.equal(err.etats.robots, 'incomplet');
  assert.match(err.raisons[0], /^état des robots illisible \(GitHub injoignable\)/);
});

test('BLOQUANT D470 : branché dans la préparation de nuit (preparerServeur)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../api/_chiffres_prets.js', import.meta.url), 'utf8');
  assert.match(src, /preparer\(x, \{ robots: robotsDesChiffres \}\)/);
});

test('BLOQUANT D470 : les vrais réglages marquent pointage, fiches, factures et contrôles comme robots des chiffres', () => {
  const n = REGLES_FRAICHEUR.robots.filter((r) => r.chiffres).map((r) => r.workflow).sort();
  assert.deepEqual(n, ['controles-nuit.yml', 'lmnp-pointage.yml', 'pieces.yml', 'robots-sites.yml']);
});
