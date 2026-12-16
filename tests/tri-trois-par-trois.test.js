// C170 (MAI4) : au tri, les tâches nées d'un mail sont vérifiées 3 à la fois dans Outlook, mais cochées une par une, dans l'ordre ;
// une lecture ratée ne coche rien. Fausse base en mémoire, faux Outlook : aucune vraie donnée, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import * as QG from '../api/_coeur/claude.js';
import { cocherTachesRepondues } from '../api/_mailtache.js';

test('C170 : 3 mails vérifiés à la fois ; seules les tâches réglées sont cochées, dans le même ordre', async () => {
  const base = baseMemoire(); QG.brancherBase(base);
  const avant = global.fetch; let ensemble = 0, max = 0;
  global.fetch = /** @type {any} */ (async (url) => {
    const id = /\/me\/messages\/(m\d)\?/.exec(String(url))?.[1];
    max = Math.max(max, ++ensemble); await new Promise((ok) => setTimeout(ok, 5)); ensemble--;
    if (id === 'm3') throw new Error('panne');
    return new Response(JSON.stringify({ flag: { flagStatus: ['m1', 'm4', 'm6'].includes(String(id)) ? 'complete' : 'flagged' } }), { status: 200 });
  });
  try {
    for (let i = 1; i <= 7; i++) await base.inserer('qg_taches', { titre: 'Tâche ' + i, statut: 'ouverte', source: 'mail', source_id: 'outlook:m' + i, cree_le: `2026-12-0${i}T08:00:00Z` });
    assert.deepEqual(await cocherTachesRepondues('AT'), ['Tâche 1', 'Tâche 4', 'Tâche 6']);
    assert.equal(max, 3);
    assert.deepEqual((await base.lire('qg_taches', { statut: 'ouverte' })).map((t) => t.titre).sort(), ['Tâche 2', 'Tâche 3', 'Tâche 5', 'Tâche 7']);
  } finally { global.fetch = avant; QG.brancherBase(null); }
});

test('C170 : les lignes « mails à valider » passent aussi 3 à la fois', () => {
  assert.match(readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8'), /await parTrois\(lignes, async \(l\) =>/);
});
