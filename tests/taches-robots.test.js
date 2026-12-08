// TAC2 (plan de tests § 4.2) : les tâches que les robots font pour eux-mêmes vont au journal technique
// (qg_etat « journal-technique »), jamais dans la journée ni la liste. Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { maJournee } from '../api/_coeur/regles.js';
import { lignesTechniques, ouvertesTechniques, fermerTechnique, sortirTachesRobots, CLE_JOURNAL_TECHNIQUE } from '../api/_coeur/technique.js';
import { signaler, texteAlerte, alertesAFermer, suivreColonnes } from '../api/_garde.js';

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

test('TAC2 : signaler (sauvegarde) et colonnes à ajouter écrivent au journal technique, pas dans la liste', async () => {
  const c = neuf();
  const r = await signaler({ sujet: 'longues-chaines', detail: '1 longue chaîne' }, { k: c, quand: JOUR });
  assert.equal(r.action, 'cree');
  assert.equal(c.base.tables.qg_taches.length, 0);
  assert.equal((await ouvertesTechniques(c.base))[0].source_id, 'signal:longues-chaines');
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

test('TAC2 : les anciennes tâches des robots encore dans la liste passent au journal technique (rien d’autre ne bouge)', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Robot « Mémoire » en panne : le faire réparer par Claude', source: 'garde', source_id: 'alerte:Mémoire:2026-12-01', date: '2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Ajouter la colonne bien', source: 'garde', source_id: 'colonne:qg_pieces.bien', forcer: true });
  await c.creerTache({ titre: 'Demander les papiers de la banque', source: 'garde', source_id: 'papiers:2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Répondre à Paul', source: 'tri', forcer: true });
  assert.equal(await sortirTachesRobots(c), 2);
  assert.deepEqual((await c.base.lire('qg_taches', { statut: 'ouverte' })).map((t) => t.titre).sort(), ['Demander les papiers de la banque', 'Répondre à Paul']);
  assert.equal((await ouvertesTechniques(c.base)).length, 2);
  assert.equal(await sortirTachesRobots(c), 0, 'une seule fois');
});
