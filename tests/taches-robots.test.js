// TAC2 (plan de tests § 4.2) : les tâches que les robots font pour eux-mêmes vont au journal technique
// (qg_etat « journal-technique »), jamais dans la journée ni la liste. Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { maJournee } from '../api/_coeur/regles.js';
import { lignesTechniques, ouvertesTechniques, fermerTechnique, noterTechnique, sortirTachesRobots, CLE_JOURNAL_TECHNIQUE } from '../api/_coeur/technique.js';
import { signaler, alerte, texteAlerte, alertesAFermer, suivreColonnes } from '../api/_garde.js';

const JOUR = '2026-12-08';
const neuf = () => coeur({ base: baseMemoire(), aujourdhui: () => JOUR, qui: 'garde' });
const journee = async (c) => maJournee({ taches: await c.base.lire('qg_taches', { statut: 'ouverte' }) }, JOUR);

test('TAC2 : tâche source « robot » → 0 dans la journée et la liste, 100 % dans le journal technique', async () => {
  const c = neuf();
  const robots = [
    { titre: 'Robot « Tri des mails » en panne : le faire réparer par Claude', source_id: 'alerte:Tri des mails:' + JOUR },
    { titre: 'Ajouter la colonne date_piece', source_id: 'colonne:qg_pieces.date_piece' },
    { titre: 'Secret trouvé dans qg_taches (1), à retirer', source_id: 'signal:secret-sauvegarde' }
  ];
  for (const r of robots) {
    const x = await c.creerTache({ ...r, date: JOUR, source: 'robot', forcer: true });
    assert.equal(x.technique, true);
  }
  await c.creerTache({ titre: 'Appeler le plombier', date: JOUR, source: 'ecran', forcer: true });
  assert.deepEqual(c.base.tables.qg_taches.map((t) => t.titre), ['Appeler le plombier'], 'liste : 0 tâche des robots');
  const j = await journee(c);
  assert.ok(!JSON.stringify(j).includes('Robot'), 'journée : 0 tâche des robots');
  assert.ok(JSON.stringify(j).includes('plombier'));
  const jt = await lignesTechniques(c.base);
  assert.deepEqual(jt.map((l) => l.titre).sort(), robots.map((r) => r.titre).sort(), 'journal technique : 100 %');
  assert.ok(c.base.kv.has(CLE_JOURNAL_TECHNIQUE));
  // même clé = même ligne, jamais deux ; elle se rouvre si elle était fermée
  await fermerTechnique(c.base, (l) => l.source_id === 'signal:secret-sauvegarde');
  const r2 = await c.creerTache({ titre: 'Secret trouvé dans qg_etat (2), à retirer', source_id: 'signal:secret-sauvegarde', source: 'robot', forcer: true });
  assert.equal(r2.action, 'maj');
  assert.equal((await lignesTechniques(c.base)).length, 3);
  assert.equal((await ouvertesTechniques(c.base)).length, 3);
});

test('Relecture G3 : la panne d’un robot reste une tâche visible dans la journée (jusqu’à MES4), + une ligne du journal technique', async () => {
  const c = neuf();
  const copies = [], journal = [];
  const deps = { k: c, quand: JOUR, copier: async (t, quoi) => { copies.push(quoi); return { id: 'notion-1' }; }, noterJournal: async (x) => { journal.push(x.titre); } };
  await alerte({ robot: 'Pointage banque', lien: 'https://exemple.test/run/1' }, deps);
  await alerte({ robot: 'Pointage banque', lien: 'https://exemple.test/run/2' }, deps); // 2e échec le même jour : jamais deux
  const titre = texteAlerte({ robot: 'Pointage banque' }).titre;
  const ouv = await c.base.lire('qg_taches', { statut: 'ouverte' });
  assert.deepEqual(ouv.map((t) => [t.titre, t.source, t.date]), [[titre, 'garde', JOUR]], 'une tâche de panne, une seule');
  assert.equal(ouv[0].notion_id, 'notion-1');
  assert.deepEqual(copies, ['creee']);
  assert.ok(JSON.stringify(await journee(c)).includes('Pointage banque'), 'visible dans la journée');
  const jt = await ouvertesTechniques(c.base);
  assert.equal(jt.length, 1);
  assert.equal(jt[0].titre, titre);
  assert.equal(journal.length, 2);
  // le passage du soir ne la retire pas de la liste
  assert.equal(await sortirTachesRobots({ ...c, copier: async () => {} }), 0);
  assert.equal((await c.base.lire('qg_taches', { statut: 'ouverte' })).length, 1);
});

test('Relecture G3 : signaler (secret trouvé dans la sauvegarde) reste une tâche visible ; colonnes à ajouter au journal technique', async () => {
  const c = neuf();
  const r = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (1)' }, { k: c, quand: JOUR });
  assert.equal(r.action, 'cree');
  const ouv = await c.base.lire('qg_taches', { statut: 'ouverte' });
  assert.deepEqual(ouv.map((t) => [t.source, t.source_id]), [['garde', 'signal:secret-sauvegarde']]);
  assert.ok(JSON.stringify(await journee(c)).includes('Secret trouvé'), 'visible dans la journée');
  assert.equal((await ouvertesTechniques(c.base))[0].source_id, 'signal:secret-sauvegarde');
  // nuit suivante : même tâche mise à jour et rouverte, jamais deux
  await c.terminerTache(ouv[0].id);
  await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_etat (2)' }, { k: c, quand: JOUR });
  assert.equal(c.base.tables.qg_taches.length, 1);
  assert.equal(c.base.tables.qg_taches[0].statut, 'ouverte');
  assert.match(c.base.tables.qg_taches[0].titre, /qg_etat/);
  // l'alerte d'un robot se ferme quand il remarche : anciennes tâches « garde » et lignes « robot » reconnues
  const titre = texteAlerte({ robot: 'Sauvegarde' }).titre;
  assert.deepEqual(alertesAFermer([{ id: 1, statut: 'ouverte', source: 'robot', titre }, { id: 2, statut: 'ouverte', source: 'garde', titre }, { id: 3, statut: 'ouverte', source: 'tri', titre }], 'Sauvegarde').map((x) => x.id), [1, 2]);
  // colonnes : un k du journal (même forme) garde la règle « une seule, mise à jour, fermée quand la colonne existe »
  const lignes = [];
  const k = { taches: async () => lignes.filter((t) => t.statut === 'ouverte'), creer: async (t) => lignes.push({ ...t, id: 'jt:' + t.source_id, statut: 'ouverte', source: 'robot' }), modifier: async () => {}, terminer: async (id) => { lignes.find((t) => t.id === id).statut = 'faite'; } };
  const manque = [{ table: 'qg_pieces', colonne: 'date_piece', sql: 'alter table qg_pieces add column if not exists date_piece date;' }];
  assert.deepEqual(await suivreColonnes(manque, k), { creees: 1, maj: 0, fermees: 0 });
  assert.deepEqual(await suivreColonnes(manque, k), { creees: 0, maj: 0, fermees: 0 });
  assert.deepEqual(await suivreColonnes([], k), { creees: 0, maj: 0, fermees: 1 });
});

test('TAC2 : les anciennes tâches « colonne » passent au journal technique (copie Notion marquée faite) ; pannes et secrets restent', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Robot « Mémoire » en panne : le faire réparer par Claude', source: 'garde', source_id: 'alerte:Mémoire:2026-12-01', date: '2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Ajouter la colonne bien', source: 'garde', source_id: 'colonne:qg_pieces.bien', forcer: true });
  await c.creerTache({ titre: 'Demander les papiers de la banque', source: 'garde', source_id: 'papiers:2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Secret trouvé dans qg_taches, à retirer', source: 'garde', source_id: 'signal:secret-sauvegarde', forcer: true });
  await c.creerTache({ titre: 'Répondre à Paul', source: 'tri', forcer: true });
  const copies = [];
  const k = { ...c, copier: async (t, quoi) => { copies.push([t && t.titre, t && t.statut, quoi]); } };
  assert.equal(await sortirTachesRobots(k), 1);
  assert.deepEqual(copies, [['Ajouter la colonne bien', 'faite', 'faite']]);
  assert.deepEqual((await c.base.lire('qg_taches', { statut: 'ouverte' })).map((t) => t.titre).sort(), ['Demander les papiers de la banque', 'Robot « Mémoire » en panne : le faire réparer par Claude', 'Répondre à Paul', 'Secret trouvé dans qg_taches, à retirer']);
  assert.equal((await ouvertesTechniques(c.base)).length, 1);
  assert.equal(await sortirTachesRobots(k), 0, 'une seule fois');
});

test('M1 : dix écritures en même temps dans le journal technique → dix lignes (verrou), aucune perdue', async () => {
  const c = neuf();
  await Promise.all(Array.from({ length: 10 }, (_, i) => noterTechnique(c.base, { titre: 'Essai ' + i, source_id: 'essai:' + i })));
  assert.equal((await lignesTechniques(c.base)).length, 10);
  assert.equal(await fermerTechnique(c.base, () => true), 10);
  assert.equal((await ouvertesTechniques(c.base)).length, 0);
});
