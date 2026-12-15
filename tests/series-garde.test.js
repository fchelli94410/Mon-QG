// C148 (TAC3) : les listes refaites chaque nuit par le robot garde (papiers à demander, points à trancher) = une seule tâche
// ouverte par liste et par année, à jour. Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { tacheGarde, finirTacheGarde, textePapiers, texteATrancher } from '../api/_garde.js';
import { serieDe } from '../api/_coeur/series.js';

const monde = (depart = {}) => {
  const copies = [];
  const c = coeur({ base: baseMemoire(depart), aujourdhui: () => '2026-12-15', qui: 'garde' });
  const o = { actif: () => true, coeur: c, copier: async (t, quoi) => { copies.push([t && t.id, quoi]); return null; } };
  return { c, o, copies, ouvertes: async () => c.base.lire('qg_taches', { statut: 'ouverte' }) };
};

test('trois nuits de suite : une seule tâche, au compte de la dernière nuit, à la date d’origine', async () => {
  const m = monde();
  for (const [jour, l] of [['2026-12-13', ['a', 'b', 'c']], ['2026-12-14', ['a', 'b']], ['2026-12-15', ['a', 'b', 'd', 'e']]]) {
    const r = await tacheGarde(texteATrancher(l, jour, 2026), jour, m.o);
    assert.ok(!r.erreur, r.erreur);
  }
  const t = await m.ouvertes();
  assert.equal(t.length, 1);
  assert.match(t[0].titre, /^2026 : 4 points à trancher/);
  assert.match(t[0].detail, /^a ; b ; d ; e\./);
  assert.equal(t[0].date, '2026-12-13');
});

test('anciens doublons : la plus ancienne gardée (dossier, date choisie), les autres retirées sans être effacées ni comptées faites', async () => {
  const vieille = (id, jour, plus = {}) => ({ id, version: 1, statut: 'ouverte', source: 'garde', titre: `2026 : ${id} points à trancher`, cle: 'k' + id, date: jour, source_id: `trancher:2026:${jour}`, ...plus });
  const m = monde({ qg_taches: [vieille('t2', '2026-12-10'), vieille('t1', '2026-12-07', { date: '2026-12-20', dossier_id: 'D1' }), vieille('t3', '2026-12-14'),
    vieille('autre', '2026-12-09', { source_id: 'trancher:2025:2026-12-09' }), vieille('papier', '2026-12-09', { source_id: 'papiers:2026:2026-12-09' }), vieille('main', '2026-12-09', { source: 'ecran', source_id: null })] });
  await tacheGarde(texteATrancher(['x'], '2026-12-15', 2026), '2026-12-15', m.o);
  assert.deepEqual((await m.ouvertes()).map((t) => t.id).sort(), ['autre', 'main', 'papier', 't1'], 'autre année, autre liste et tâche à la main intactes');
  const t1 = await m.c.base.un('qg_taches', 'id', 't1');
  assert.deepEqual([t1.date, t1.dossier_id], ['2026-12-20', 'D1']);
  assert.match(t1.titre, /^2026 : 1 point à trancher/);
  for (const id of ['t2', 't3']) { const t = await m.c.base.un('qg_taches', 'id', id); assert.equal(t.statut, 'supprimee'); assert.ok(!t.fait_le); }
  assert.deepEqual(m.copies, [['t1', 'renommee'], ['t2', 'supprimee'], ['t3', 'supprimee']]);
});

test('liste vide : sa tâche est faite, les autres listes restent ; cochée par l’utilisateur et encore due : recréée la nuit suivante', async () => {
  const m = monde();
  await tacheGarde(textePapiers(['p'], '2026-12-13', 2026), '2026-12-13', m.o);
  await tacheGarde(texteATrancher(['q'], '2026-12-13', 2026), '2026-12-13', m.o);
  assert.deepEqual(await finirTacheGarde('papiers:2026:', m.o), { action: 'faite' });
  const [seule, ...rien] = await m.ouvertes();
  assert.equal(rien.length, 0);
  assert.match(seule.source_id, /^trancher:2026:/);
  await m.c.terminerTache(seule.id);
  await tacheGarde(texteATrancher(['q'], '2026-12-14', 2026), '2026-12-14', m.o);
  assert.equal((await m.ouvertes()).length, 1);
  assert.deepEqual(await finirTacheGarde('papiers:2026:', m.o), { action: 'rien' });
  assert.match((await finirTacheGarde('papiers:2026:', { ...m.o, coeur: { base: { lire: async () => { throw new Error('base 503'); } } } })).erreur, /non refermée : base 503/);
});

test('seules les listes refaites chaque nuit sont suivies', () => {
  assert.equal(serieDe('trancher:2026:2026-12-15'), 'trancher:2026:');
  assert.equal(serieDe('papiers:2026-12-05'), 'papiers:');
  for (const s of ['alerte:x:2026-12-15', 'rib:hostinger', 'mail:abc', null, 'papiers:2026:']) assert.equal(serieDe(s), null);
});
