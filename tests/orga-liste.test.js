// Refonte « organisation » — la liste du jour (TAC7, TAC8 ; spec É2 et § 4.1). Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maJournee, ordreListe } from '../api/_coeur/regles.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherBase, journee } from '../api/_coeur/claude.js';
import { toutVoir } from '../public/jour.js';

const JOUR = '2026-12-08';
const DEMAIN = '2026-12-09';
const tache = (id, champs) => ({ id, statut: 'ouverte', titre: `Tâche ${id}`, cree_le: `2026-12-01T0${id.length}:00:00Z`, ...champs });

test('TAC7 : tâches du jour, retards, échéance de la veille et relance due dans UNE seule liste rendue', () => {
  const taches = [tache('jour', { date: JOUR }), tache('retard', { date: '2026-12-01' }), tache('demain', { date: DEMAIN }), tache('unjour', { date: null })];
  const relances = [
    { id: 'rel', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', prochaine: JOUR },
    { id: 'rel-plus-tard', statut: 'ouverte', genre: 'attente', objet: 'Pas encore', prochaine: '2026-12-20' },
    { id: 'ech', statut: 'ouverte', genre: 'echeance', objet: 'Payer la taxe inventée', prochaine: DEMAIN }
  ];
  const j = maJournee({ taches, relances }, JOUR);
  assert.deepEqual(new Set(j.lignes.map((l) => l.id)), new Set(['jour', 'retard', 'rel', 'ech']), 'ni demain, ni Un jour, ni relance pas encore due');
  const html = toutVoir({ lignes: j.lignes });
  assert.equal((html.match(/<ul class="liste"/g) || []).length, 1, 'une seule liste à l’écran');
  for (const id of ['jour', 'retard', 'rel', 'ech']) assert.ok(html.includes(`data-id="${id}"`), `${id} est dans la liste`);
});

test('TAC8 cas 1 : ce que Franck a placé à la main passe d’abord, dans son ordre, même devant un retard', () => {
  const j = maJournee({ taches: [tache('a', { date: '2026-11-20' }), tache('b', { date: JOUR, ordre: 2 }), tache('c', { date: JOUR, ordre: 1 })] }, JOUR);
  assert.deepEqual(j.lignes.map((l) => l.id), ['c', 'b', 'a']);
});

test('TAC8 cas 2 : puis les retards, du plus ancien au plus récent, avant les dates limites', () => {
  const j = maJournee({
    taches: [tache('recent', { date: '2026-12-06' }), tache('ancien', { date: '2026-11-25' })],
    relances: [{ id: 'ech', statut: 'ouverte', genre: 'echeance', objet: 'Échéance', prochaine: JOUR }]
  }, JOUR);
  assert.deepEqual(j.lignes.map((l) => l.id), ['ancien', 'recent', 'ech']);
});

test('TAC8 cas 3 : puis les dates limites, de la plus proche à la plus lointaine, puis le reste dans l’ordre de création', () => {
  const j = maJournee({
    taches: [tache('cree2', { date: JOUR, cree_le: '2026-12-05T10:00:00Z' }), tache('cree1', { date: JOUR, cree_le: '2026-12-02T10:00:00Z' })],
    relances: [
      { id: 'demain', statut: 'ouverte', genre: 'echeance', objet: 'B', prochaine: DEMAIN },
      { id: 'auj', statut: 'ouverte', genre: 'echeance', objet: 'A', prochaine: JOUR }
    ]
  }, JOUR);
  assert.deepEqual(j.lignes.map((l) => l.id), ['auj', 'demain', 'cree1', 'cree2']);
});

test('TAC8 : une seule règle, la même pour l’écran (vue jour) et pour Claude (journee)', async () => {
  const base = baseMemoire({
    qg_taches: [tache('x', { date: JOUR }), tache('y', { date: '2026-12-02' }), tache('z', { date: JOUR, ordre: 1 }), tache('w', { date: '2026-11-30' })],
    qg_relances: [{ id: 'r', statut: 'ouverte', genre: 'attente', objet: 'O', prochaine: '2026-12-03' }]
  });
  brancherBase(base);
  try {
    const ecran = maJournee({ taches: base.tables.qg_taches, relances: base.tables.qg_relances }, JOUR).lignes.map((l) => l.id);
    assert.deepEqual(ecran, ['z', 'w', 'y', 'r', 'x']);
    const c = await journee(JOUR);
    const rang = (id) => ecran.indexOf(id);
    for (const groupe of [c.du_jour, c.en_retard, c.a_relancer]) {
      const ids = groupe.map((t) => t.id);
      assert.deepEqual(ids, [...ids].sort((a, b) => rang(a) - rang(b)), 'Claude voit le même ordre que l’écran');
    }
    assert.deepEqual(c.en_retard.map((t) => t.id), ['w', 'y']);
  } finally { brancherBase(null); }
  // une seule fonction d'ordre : maJournee l'emploie, l'écran et Claude passent par maJournee
  const regles = fs.readFileSync(new URL('../api/_coeur/regles.js', import.meta.url), 'utf8');
  assert.equal((regles.match(/export function ordreListe/g) || []).length, 1);
  assert.match(regles, /lignes\.sort\(ordreListe\)/);
  assert.match(fs.readFileSync(new URL('../api/_coeur/claude.js', import.meta.url), 'utf8'), /maJournee\(\{ taches, relances \}, day\)/);
  assert.match(fs.readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8'), /const j = maJournee\(/);
  assert.equal(typeof ordreListe, 'function');
});
