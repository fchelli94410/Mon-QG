// Refonte « organisation » — la liste du jour (TAC7, TAC8 ; spec É2 et § 4.1 ; GAR2). Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maJournee, ordreListe, trierListe, codeOrdre, placeMain } from '../api/_coeur/regles.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { brancherBase, journee } from '../api/_coeur/claude.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { toutVoir } from '../public/tout.js'; // lot 2 : Tout voir dans son propre fichier

const JOUR = '2026-12-08';
const DEMAIN = '2026-12-09';
const tache = (id, champs) => ({ id, statut: 'ouverte', titre: `Tâche ${id}`, cree_le: `2026-12-01T0${id.length}:00:00Z`, ...champs });
const ids = (j) => j.lignes.map((l) => l.id);

test('TAC7 : tâches du jour, retards, échéance de la veille et relance due dans UNE seule liste rendue', () => {
  const taches = [tache('jour', { date: JOUR }), tache('retard', { date: '2026-12-01' }), tache('demain', { date: DEMAIN }), tache('unjour', { date: null })];
  const relances = [
    { id: 'rel', statut: 'ouverte', genre: 'attente', objet: 'Devis inventé', contact: 'Société Exemple', prochaine: JOUR },
    { id: 'rel-plus-tard', statut: 'ouverte', genre: 'attente', objet: 'Pas encore', prochaine: '2026-12-20' },
    { id: 'ech', statut: 'ouverte', genre: 'echeance', objet: 'Payer la taxe inventée', prochaine: DEMAIN }
  ];
  const j = maJournee({ taches, relances }, JOUR);
  assert.deepEqual(new Set(ids(j)), new Set(['jour', 'retard', 'rel', 'ech']), 'ni demain, ni Un jour, ni relance pas encore due');
  const html = toutVoir({ lignes: j.lignes });
  // lot 2 (Q7) : En retard et Aujourd’hui sont deux listes de la même journée, dans l’ordre TAC8 (une seule règle d’ordre)
  assert.ok(html.indexOf('data-id="retard"') < html.indexOf('data-id="jour"'), 'le retard avant le jour');
  for (const id of ['jour', 'retard', 'rel', 'ech']) assert.ok(html.includes(`data-id="${id}"`), `${id} est dans la liste`);
});

test('TAC8 cas 1 : ce que Franck a placé à la main prend sa place (insertion), même devant un retard', () => {
  const j = maJournee({ taches: [tache('a', { date: '2026-11-20' }), tache('b', { date: '2026-11-25' }), tache('c', { date: JOUR, ordre: codeOrdre(JOUR, 0) })] }, JOUR);
  assert.deepEqual(ids(j), ['c', 'a', 'b'], 'placée en tête, les autres gardent l’ordre automatique');
  const k = maJournee({ taches: [tache('a', { date: '2026-11-20' }), tache('b', { date: '2026-11-25' }), tache('c', { date: JOUR, ordre: codeOrdre(JOUR, 1) })] }, JOUR);
  assert.deepEqual(ids(k), ['a', 'c', 'b'], 'placée au 2e rang : insérée là, rien d’autre ne bouge');
});

test('TAC8 cas 2 : puis les retards, du plus ancien au plus récent, avant les dates limites', () => {
  const j = maJournee({
    taches: [tache('recent', { date: '2026-12-06' }), tache('ancien', { date: '2026-11-25' })],
    relances: [{ id: 'ech', statut: 'ouverte', genre: 'echeance', objet: 'Échéance', prochaine: JOUR }]
  }, JOUR);
  assert.deepEqual(ids(j), ['ancien', 'recent', 'ech']);
});

test('TAC8 cas 3 : puis les dates limites, de la plus proche à la plus lointaine, puis le reste dans l’ordre de création', () => {
  const j = maJournee({
    taches: [tache('cree2', { date: JOUR, cree_le: '2026-12-05T10:00:00Z' }), tache('cree1', { date: JOUR, cree_le: '2026-12-02T10:00:00Z' })],
    relances: [
      { id: 'demain', statut: 'ouverte', genre: 'echeance', objet: 'B', prochaine: DEMAIN },
      { id: 'auj', statut: 'ouverte', genre: 'echeance', objet: 'A', prochaine: JOUR }
    ]
  }, JOUR);
  assert.deepEqual(ids(j), ['auj', 'demain', 'cree1', 'cree2']);
});

test('TAC8, TAC14 : l’ordre à la main ne vaut que le jour où il a été donné ; les anciens ordres (1, 2, 3…) sont ignorés', () => {
  const t = [tache('a', { date: '2026-11-20' }), tache('b', { date: '2026-12-01', ordre: codeOrdre('2026-12-07', 0) }), tache('c', { date: '2026-12-05', ordre: 1 })];
  assert.deepEqual(ids(maJournee({ taches: t }, JOUR)), ['a', 'b', 'c'], 'place d’hier et ancien ordre : ordre automatique');
  assert.equal(placeMain({ ordre: codeOrdre(JOUR, 2) }, JOUR), 2);
  assert.equal(placeMain({ ordre: codeOrdre(JOUR, 2) }, DEMAIN), null);
});

test('GAR2 + TAC8, TAC15 : une échéance « dernier délai aujourd’hui » ou dépassée n’est jamais sortie des 3 premières par un ordre à la main', () => {
  const relances = [{ id: 'ech', statut: 'ouverte', genre: 'echeance', objet: 'Taxe inventée', prochaine: JOUR }];
  const taches = ['m1', 'm2', 'm3'].map((id, i) => tache(id, { date: JOUR, ordre: codeOrdre(JOUR, i) })).concat([tache('x', { date: JOUR })]);
  const j = maJournee({ taches, relances }, JOUR);
  assert.ok(ids(j).indexOf('ech') < 3, `l’échéance reste dans les 3 premières (${ids(j).join(', ')})`);
  assert.deepEqual(ids(j).slice(0, 3).filter((x) => x !== 'ech'), ['m1', 'm2'], 'les places à la main suivent');
  // une échéance de demain n'est pas protégée
  const k = maJournee({ taches, relances: [{ ...relances[0], prochaine: DEMAIN }] }, JOUR);
  assert.deepEqual(ids(k).slice(0, 3), ['m1', 'm2', 'm3']);
  assert.equal(typeof trierListe, 'function');
});

test('TAC8, TAC14 : un glissement ne donne une place qu’à la tâche déplacée (action ordonner_liste)', async () => {
  const auj = jourParis();
  const base = baseMemoire({ qg_taches: [tache('a', { date: auj }), tache('b', { date: auj }), tache('c', { date: auj })], qg_relances: [{ id: 'r', statut: 'ouverte', genre: 'attente', objet: 'O', prochaine: auj }] });
  const api = await import('../api/_coeur/api.js');
  const c = coeur({ base, qui: 'ecran' });
  const r = await api.agir({ action: 'ordonner_liste', id: 'c', ids: ['a', 'c', 'r', 'b'] }, c);
  assert.equal(r.ok, true);
  const t = Object.fromEntries(base.tables.qg_taches.map((x) => [x.id, x.ordre ?? null]));
  assert.equal(t.c, codeOrdre(auj, 1), 'la tâche déplacée a sa place du jour');
  assert.equal(t.a, null); assert.equal(t.b, null);
  assert.equal(ids(maJournee({ taches: base.tables.qg_taches, relances: base.tables.qg_relances }, auj)).indexOf('c'), 1);
  assert.equal(ids(maJournee({ taches: base.tables.qg_taches }, ajouterJours(auj, 1))).indexOf('c'), 2, 'le lendemain : ordre automatique');
  const rel = await api.agir({ action: 'ordonner_liste', id: 'r', ids: ['r', 'a', 'b', 'c'] }, c);
  assert.equal(rel.ok, true, 'une relance glissée ne casse rien');
});

test('TAC8 : une seule règle, la même liste pour l’écran (vue jour) et pour Claude (journee.liste, lue en premier)', async () => {
  const base = baseMemoire({
    qg_taches: [tache('x', { date: JOUR }), tache('y', { date: '2026-12-02' }), tache('z', { date: JOUR, ordre: codeOrdre(JOUR, 0) }), tache('w', { date: '2026-11-30' })],
    qg_relances: [{ id: 'r', statut: 'ouverte', genre: 'attente', objet: 'O', prochaine: '2026-12-03' }, { id: 'e', statut: 'ouverte', genre: 'echeance', objet: 'Butoir demain', prochaine: DEMAIN }]
  });
  brancherBase(base);
  try {
    const ecran = ids(maJournee({ taches: base.tables.qg_taches, relances: base.tables.qg_relances }, JOUR));
    assert.deepEqual(ecran, ['z', 'w', 'y', 'r', 'e', 'x']);
    const c = await journee(JOUR);
    assert.deepEqual(c.liste.map((l) => l.id), ecran, 'Claude reçoit la liste entière, dans l’ordre de l’écran (échéance de demain comprise)');
    assert.equal(c.liste.find((l) => l.id === 'e').date_butoir, DEMAIN);
    const rang = (id) => ecran.indexOf(id);
    for (const groupe of [c.du_jour, c.en_retard, c.a_relancer]) {
      const g = groupe.map((t) => t.id);
      assert.deepEqual(g, [...g].sort((a, b) => rang(a) - rang(b)), 'les listes de détail suivent le même ordre');
    }
  } finally { brancherBase(null); }
  const regles = fs.readFileSync(new URL('../api/_coeur/regles.js', import.meta.url), 'utf8');
  assert.equal((regles.match(/export function trierListe/g) || []).length, 1);
  assert.match(regles, /const triees = trierListe\(lignes, aujourdhui\)/);
  assert.match(fs.readFileSync(new URL('../api/_coeur/claude.js', import.meta.url), 'utf8'), /maJournee\(\{ taches, relances \}, day\)/);
  assert.match(fs.readFileSync(new URL('../api/_coeur/vueJour.js', import.meta.url), 'utf8'), /const j = maJournee\(/); // C118 : vue « jour » sortie de api.js
  const outil = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8');
  assert.match(outil, /liste_du_jour: j\.liste/, 'l’outil ma_journee donne la liste');
  assert.match(outil, /LIS D'ABORD liste_du_jour/, 'et dit à Claude de la lire en premier');
  assert.equal(typeof ordreListe, 'function');
});

test('TAC16 : « Programme » et « Mois » restent rangés par date, même avec une place mise à la main dans un jour', async () => {
  const { programme, moisDetail } = await import('../api/_coeur/regles.js');
  const J = (n) => ajouterJours(JOUR, n);
  const donnees = { taches: [
    tache('c', { date: J(3), ordre: codeOrdre(J(3), 0) }), tache('a', { date: J(1) }), tache('dd', { date: J(5) }), tache('bb', { date: J(2), ordre: codeOrdre(J(2), 9) })
  ], relances: [{ id: 'r', statut: 'ouverte', genre: 'attente', objet: 'devis inventé', contact: 'Société Exemple', prochaine: J(4) }] };
  // Programme (semaine) : un groupe par jour, dans l'ordre des dates
  const p = programme(donnees, JOUR, 'semaine');
  const dates = p.groupes.flatMap((g) => g.cartes.map((c) => c.date));
  assert.deepEqual(dates, [...dates].sort());
  assert.deepEqual(p.groupes.map((g) => g.cle), [J(1), J(2), J(3), J(4), J(5)]);
  // Mois : chaque carte sous son jour, jours rangés par date
  const m = moisDetail(donnees, JOUR.slice(0, 7), JOUR);
  const jours = Object.keys(m).sort();
  for (const j of jours) for (const g of ['taches', 'relances']) for (const c of m[j][g]) assert.equal(c.date, j);
  assert.deepEqual(jours.filter((j) => j.startsWith(JOUR.slice(0, 7))), jours);
});
