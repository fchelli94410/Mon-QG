// Tableau « travail pro » (demande de Franck du 21/12/2026) : une métrique rouge sans raison écrite bloque la recette ;
// la feuille de route du dépôt : chaque action a un état et un « fini quand » ; une action ✅ ne change plus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metriques, tableau, RAISONS, CONFIG, actions, rouvertes, doublons, sansEtat, decisionsCompta, questionsUtilisateur } from '../scripts/tableau-pro.mjs';
import { masquerMontants, structure, resteMontant } from '../scripts/feuille-de-route.mjs';

test('tableau pro : 16 métriques, chaque rouge a sa raison écrite', () => {
  const ms = metriques(), r = RAISONS();
  assert.equal(ms.length, 16);
  for (const m of ms) {
    if (!m.vert) assert.ok(typeof r[m.id] === 'string' && r[m.id].trim().length >= 20, `métrique ${m.id} rouge sans raison`);
    else assert.equal(r[m.id], undefined, `métrique ${m.id} verte : sa raison de rouge doit être retirée de config/tableau-pro.json`);
  }
  assert.doesNotMatch(tableau(ms, r), /SANS RAISON/);
  // docs/TABLEAU-PRO.md publié = mesure (état vert/rouge de chaque métrique)
  const publie = new Map([...require_('docs/TABLEAU-PRO.md').matchAll(/^\| (\d+) \| [^|]+ \| (vert|rouge) \|/gm)].map((x) => [x[1], x[2]]));
  for (const m of ms) assert.equal(publie.get(m.id), m.vert ? 'vert' : 'rouge', `docs/TABLEAU-PRO.md périmé pour la métrique ${m.id} : lancer node scripts/tableau-pro.mjs`);
});

test('feuille de route du dépôt : chaque action a un état, un « fini quand » non vide et un numéro unique', () => {
  const as = actions(require_('docs/FEUILLE-DE-ROUTE.md'));
  assert.ok(as.length >= 50, 'feuille de route absente ou tronquée');
  const exemptes = CONFIG().finiesSansFiniQuand || [];
  for (const n of exemptes) assert.equal(as.find((a) => a.n === n)?.etat, '✅', `exemption de « fini quand » réservée aux actions ✅ (action ${n})`);
  assert.deepEqual(as.filter((a) => !a.fini && !exemptes.includes(a.n)).map((a) => a.n), [], 'actions sans « fini quand » hors liste fermée');
  assert.deepEqual(doublons(as), [], 'numéros d’action en double');
  assert.deepEqual(sansEtat(require_('docs/FEUILLE-DE-ROUTE.md')), [], 'action sans état');
  assert.deepEqual(sansEtat('1. ⬜ a\n2. ❌ b\n3. c'), ['2. ❌ b', '3. c']);
  assert.equal(actions('1. ⬜ x\n   - Fini quand :   ')[0].fini, false, '« Fini quand » vide refusé');
  assert.equal(actions('1. ⬜ x. Fini quand (tables) : Prévu : 22/12 (estimation)')[0].fini, false, '« Prévu » seul après « Fini quand » : pas un critère');
  assert.equal(actions('1. ⬜ x. Fini quand (tables) : Prévu : 22/12\n   - critère')[0].fini, true);
  assert.equal(structure('## A\n1. ⬜ x. Fini quand : Prévu : 22/12\n   - critère'), '## A\n1. ⬜ x. Fini quand : Prévu : 22/12\n   - critère');
  assert.equal(actions('1. ⬜ x (prévu le 22/12)\n   - Fini quand : y')[0].date, true);
  assert.equal(actions('1. ⬜ x lot du 22/12\n   - Fini quand : y')[0].date, false, 'une date quelconque n’est pas une date prévue');
});

test('feuille de route : une action ✅ n’est jamais rouverte (historique git)', () => {
  const rv = rouvertes();
  if (process.env.CI) assert.notEqual(rv, null, 'historique git de la feuille illisible en recette (fetch-depth 0 attendu)');
  if (rv !== null) assert.deepEqual(rv, [], `actions ✅ modifiées après coche : ${rv.join(', ')}`);
});

test('feuille de route : copie sans montants (exemples inventés)', () => {
  assert.equal(masquerMontants('écart 12,34 et 5 678,90 et 250 € et 20 240 / 20 000'), 'écart [montant] et [montant] et [montant] et [montant] / [montant]'); // inventé
  assert.equal(masquerMontants('300 euros, 40 EUR, 98765, en 2026, lot 76'), '[montant], [montant], [montant], en 2026, lot 76'); // inventé
  assert.equal(masquerMontants('compte FR76 3000 1000 1234 5678 9012 345'), 'compte [numéro]'); // inventé
  assert.equal(resteMontant('[montant] en 2026'), false);
  assert.equal(resteMontant('reste 7,5'), true);
  assert.equal(structure('# T\nrègle\n## A\n1. ⬜ x\n   - Fait : détail\n   - Fini quand : y'), '# T\nrègle\n## A\n1. ⬜ x\n   - Fini quand : y');
  const g = (/** @type {string[]} */ a) => (a[0] === 'log' ? 'a\nb\n' : a[1].startsWith('a') ? '1. ✅ x\n   - Fini quand : y\n' : '1. ✅ x\n   - Fini quand : z\n');
  assert.deepEqual(rouvertes(g), [1], 'action cochée puis modifiée : vue');
  const m = (/** @type {string[]} */ a) => (a[0] === 'log' ? 'a\nb\n' : a[1].startsWith('a') ? '1. ✅ run 98765\n' : '1. ✅ run [montant]\n'); // inventé
  assert.deepEqual(rouvertes(m), [], 'changement du seul masquage : pas rouverte');
  assert.equal(structure('## A\n1. ⬜ x. Fini quand :\n   - critère\n   - Fait : détail privé\n   - autre'), '## A\n1. ⬜ x. Fini quand :\n   - critère');
  // lot 38, relecture 1 (GRAVE) : « Fini quand : … texte … : » garde aussi la liste qui suit (action 78 coupée avant)
  assert.equal(structure('## A\n78. ⬜ x\n   - Fini quand : points (c) à (f), avec un choix :\n   - (a) comptes\n   - (b) règle'), '## A\n78. ⬜ x\n   - Fini quand : points (c) à (f), avec un choix :\n   - (a) comptes\n   - (b) règle');
  const ill = (/** @type {string[]} */ a) => { if (a[0] === 'log') return 'a\n'; throw new Error('illisible'); };
  assert.equal(rouvertes(ill), null, 'version illisible : non mesuré');
});

import fs from 'node:fs';
function require_(/** @type {string} */ f) { return fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); }

test('métriques 15 et 16 : choix comptable sans source ou sans verdict, question comptable à l’utilisateur (exemples inventés)', () => {
  const lire = (/** @type {string} */ r) => (r === 'r.md' ? 'Verdict : pro\nChoix a : pro (expert-comptable, r1)\nChoix c : pro (expert-comptable, r1)\nChoix d : pro (expert-comptable, r1)\nChoix e : pro (expert-comptable, r1)\n' : r === 'non.md' ? 'Verdict : non\nChoix a : pro (expert-comptable, r1)\n' : '');
  const ok = { auteur: 'a1', relecteur: 'r1', verdict: 'pro', rapport: 'r.md' };
  const d = decisionsCompta({ choix: [{ ...ok, id: 'a', source: 'CGI art. 1' }, { ...ok, id: 'a', source: 'idée' }, { ...ok, id: 'a', source: 'PCG' },
    { ...ok, id: 'c', source: 'PCG art. 1', relecteur: '' }, { ...ok, id: 'd', source: 'PCG art. 1', auteur: '' }, { ...ok, id: 'e', source: 'PCG art. 1', auteur: 'r1' },
    { ...ok, id: 'a', source: 'PCG art. 1', rapport: 'non.md' }, { ...ok, id: 'cite-seulement', source: 'PCG art. 1' }, { ...ok, id: 'a', source: 'PCG art. 1', relecteur: 'r2' }] }, lire);
  assert.deepEqual(d.sansSource, ['a', 'a'], 'source sans numéro d’article refusée');
  assert.deepEqual(d.sansVerdict, ['c', 'd', 'e', 'a', 'cite-seulement', 'a'], 'sans auteur, relecteur = auteur, rapport « non », choix seulement cité, autre relecteur : refusé');
  assert.deepEqual(questionsUtilisateur({ depuis: '2026-12-21', questions: [{ sujet: 'x', comptable: true }] }).comptables.length, 1, 'question sans date : comptée');
  assert.deepEqual(questionsUtilisateur({ questions: [] }).comptables, ['journal illisible'], 'date « depuis » absente : jamais vert');
  assert.deepEqual(questionsUtilisateur({ depuis: '2026-12-21' }).comptables, ['journal illisible'], 'liste absente : jamais vert');
  const ids = decisionsCompta().choix.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de choix uniques');
  assert.deepEqual(questionsUtilisateur({ depuis: '2026-12-21', questions: [{ date: '2026-12-20', sujet: 'x', comptable: true }, { date: '2026-12-22', sujet: 'y', comptable: true }, { date: '2026-12-22', sujet: 'z', comptable: false }] }).comptables, ['2026-12-22 y']);
  for (const c of decisionsCompta().choix) assert.ok(c.id && c.choix && 'source' in c && 'verdict' in c && 'relecteur' in c && 'rapport' in c && String(c.auteur || '').trim(), `choix ${c.id} incomplet`);
});
