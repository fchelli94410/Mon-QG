// SEC4 (cahier agenda, DC09 ; décision C96 du 09/12/2026) : « il faut tout repenser pour rester sous la barre du gratuit »
// (Franck, 09/12). GitHub Pro comprend 3 000 minutes de robots par mois (18 $ à 0,006 $/min ; « 2 000 » était l'offre GitHub
// Free) ; cible : 2 400 (80 %). Ce test lit les fichiers des robots de l'organisation : aucun réseau, aucun secret.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const wf = (f) => lire('.github/workflows/' + f);

test('SEC4 : la mémoire et le tri ne sont plus programmés sur GitHub (crons Vercel gratuits) ; secours à la main seulement', () => {
  for (const f of ['memoire.yml', 'tri-mails.yml']) {
    assert.doesNotMatch(wf(f).replace(/^\s*- cron: '7 21 \* \* \*'.*$/m, ''), /^\s*- cron:/m, f + ' : seule la ligne T6 de memoire.yml reste (MES2)');
    assert.match(wf(f), /workflow_dispatch:/, f + ' : lancement à la main possible');
  }
  const v = JSON.parse(lire('vercel.json'));
  assert.equal(v.crons.filter((c) => c.path.startsWith('/api/home?op=memoire&h=')).length, 8);
  assert.equal(v.crons.filter((c) => c.path.startsWith('/api/tri?passage=robot&h=')).length, 7);
  // aucune fonction de plus (12 au plus sur Vercel Hobby, déjà atteintes) : les crons appellent des routes existantes
  for (const c of v.crons) assert.match(c.path, /^\/api\/(home|tri)(\?|$)/, c.path);
});

test('SEC4 : un passage de la mémoire à la main dure 2 min au plus de travail réel (3 rappels au plus, plus 25)', () => {
  const y = wf('memoire.yml');
  const tours = Number(y.match(/for i in \$\(seq 1 (\d+)\); do/)[1]);
  assert.ok(tours <= 3, `${tours} rappels`);
  assert.ok(Number(y.match(/timeout-minutes: (\d+)/)[1]) <= 8);
  // le serveur travaille 38 s par appel (api/home.js) : 3 × 38 s < 2 min ; le lot de scans avance par morceaux (tests/scans.test.js)
  assert.match(lire('api/home.js'), /synchroniser\(\{ budgetMs: 38000 \}\)/);
});

test('SEC4 : la surveillance ne se lance plus à la fin de chaque robot ; un seul job court après une mise en ligne en production', () => {
  const y = wf('surveillance.yml');
  assert.doesNotMatch(y, /workflow_run/);
  assert.match(y, /^on:\n {2}deployment_status:\n/m);
  assert.deepEqual(y.match(/^ {2}[a-z-]+:$/gm), ['  mise-en-ligne:']);
  assert.match(y, /if: github\.event\.deployment_status\.state == 'success' && github\.event\.deployment\.environment == 'Production'/);
  assert.doesNotMatch(y, /sleep 180/);
});

test('SEC4 : règle « une seule recette groupée par jour au plus, sauf urgence » écrite dans CLAUDE.md et au registre des décisions', () => {
  for (const f of ['CLAUDE.md', 'docs/DECISIONS-AGENDA.md']) assert.match(lire(f), /une seule recette groupée par jour au plus, sauf urgence/, f);
  // la recette reste sur GitHub (tests avant mise en ligne)
  assert.match(wf('recette.yml'), /branches: \[recette\]/);
});

test('SEC4 : plus aucun « 2 000 minutes » périmé dans les robots et la spec technique (l’offre est de 3 000 min/mois)', () => {
  for (const f of ['.github/workflows/memoire.yml', '.github/workflows/tri-mails.yml', '.github/workflows/surveillance.yml', '.github/workflows/tests.yml', 'docs/SPECIFICATIONS-TECHNIQUES-AGENDA.md']) {
    assert.doesNotMatch(lire(f).replace(/« 2 000 » était l'offre GitHub Free/g, ''), /2 ?000 min(utes)? (gratuites|\/mois)|sur 2 000 gratuites/, f);
  }
});
