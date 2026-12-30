// TAC2 (plan de tests § 4.2) : les tâches que les robots font pour eux-mêmes vont au journal technique
// (qg_etat « journal-technique »), jamais dans la journée ni la liste. Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { maJournee } from '../api/_coeur/regles.js';
import { lignesTechniques, ouvertesTechniques, fermerTechnique, noterTechnique, sortirTachesRobots, pannesPourClaude, CLE_JOURNAL_TECHNIQUE } from '../api/_coeur/technique.js';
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

test('C146 : la panne d’un robot n’est plus une tâche ; une ligne du journal technique, lue par Claude (pannesPourClaude)', async () => {
  const c = neuf(), journal = [];
  const deps = { k: c, quand: JOUR, noterJournal: async (x) => { journal.push(x.titre); } };
  await alerte({ robot: 'Pointage banque', lien: 'https://exemple.test/run/1' }, deps);
  await alerte({ robot: 'Pointage banque', lien: 'https://exemple.test/run/2' }, deps);
  assert.equal((await c.base.lire('qg_taches')).length, 0, 'aucune tâche créée');
  const p = await pannesPourClaude(c.base);
  assert.deepEqual(p.map((x) => x.panne), [texteAlerte({ robot: 'Pointage banque' }).titre], 'une seule ligne pour Claude');
  assert.match(p[0].detail, /run\/2/);
  assert.equal(journal.length, 2);
  await noterTechnique(c.base, { titre: 'Ajouter la colonne x', source_id: 'colonne:t.x' });
  assert.equal((await pannesPourClaude(c.base)).length, 1, 'seulement les pannes');
  await fermerTechnique(c.base, (l) => /^alerte:/.test(l.source_id));
  assert.deepEqual(await pannesPourClaude(c.base), [], 'robot réparé : plus rien');
});

test('C146 : une ancienne carte de panne encore ouverte ne se voit plus (journée), avant même le passage du soir', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Robot « X » en panne : le faire réparer par Claude', source: 'garde', source_id: 'alerte:X:' + JOUR, date: JOUR, forcer: true });
  await c.creerTache({ titre: 'Appeler le plombier', source: 'ecran', date: JOUR, forcer: true });
  assert.deepEqual((await journee(c)).lignes.map((l) => l.titre), ['Appeler le plombier']);
});

test('C110 : signaler (secret trouvé) ne crée plus de tâche ; journal technique + Journal Mon QG pour Claude ; colonnes au journal technique', async () => {
  const c = neuf(), journal = [];
  const noterJournal = async (l) => { journal.push(l); };
  const r = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (1)' }, { k: c, quand: JOUR, noterJournal });
  assert.equal(r.action, 'journal');
  assert.equal(c.base.tables.qg_taches.length, 0, 'aucune tâche dans la liste');
  assert.ok(!JSON.stringify(await journee(c)).includes('Texte sensible trouvé'), 'absent de la journée');
  assert.equal((await ouvertesTechniques(c.base))[0].source_id, 'signal:secret-sauvegarde');
  assert.match(journal[0].titre, /^⚠ Pour Claude : Texte sensible trouvé dans qg_taches/);
  // nuit suivante : la même ligne du journal technique est mise à jour, jamais deux
  await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_etat (2)' }, { k: c, quand: JOUR, noterJournal });
  const tech = await ouvertesTechniques(c.base);
  assert.equal(tech.length, 1);
  assert.match(tech[0].titre, /qg_etat/);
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

test('TAC2, C110 : les anciennes tâches « colonne » et « secret trouvé » passent au journal technique (copie Notion marquée faite) ; les pannes aussi (C146)', async () => {
  const c = neuf();
  await c.creerTache({ titre: 'Robot « Mémoire » en panne : le faire réparer par Claude', source: 'garde', source_id: 'alerte:Mémoire:2026-12-01', date: '2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Ajouter la colonne bien', source: 'garde', source_id: 'colonne:qg_pieces.bien', forcer: true });
  await c.creerTache({ titre: 'Demander les papiers de la banque', source: 'garde', source_id: 'papiers:2026-12-01', forcer: true });
  await c.creerTache({ titre: 'Secret trouvé dans qg_taches, à retirer', source: 'garde', source_id: 'signal:secret-sauvegarde', forcer: true });
  await c.creerTache({ titre: 'Répondre à Paul', source: 'tri', forcer: true });
  const copies = [];
  const k = { ...c, copier: async (t, quoi) => { copies.push([t && t.titre, t && t.statut, quoi]); } };
  assert.equal(await sortirTachesRobots(k), 3);
  assert.deepEqual(copies.map((x) => x[0]).sort(), ['Ajouter la colonne bien', 'Robot « Mémoire » en panne : le faire réparer par Claude', 'Secret trouvé dans qg_taches, à retirer']);
  assert.deepEqual((await c.base.lire('qg_taches', { statut: 'ouverte' })).map((t) => t.titre).sort(), ['Demander les papiers de la banque', 'Répondre à Paul']);
  assert.equal((await ouvertesTechniques(c.base)).length, 3);
  assert.equal(await sortirTachesRobots(k), 0, 'une seule fois');
});

test('M1 : dix écritures en même temps dans le journal technique → dix lignes (verrou), aucune perdue', async () => {
  const c = neuf();
  await Promise.all(Array.from({ length: 10 }, (_, i) => noterTechnique(c.base, { titre: 'Essai ' + i, source_id: 'essai:' + i })));
  assert.equal((await lignesTechniques(c.base)).length, 10);
  assert.equal(await fermerTechnique(c.base, () => true), 10);
  assert.equal((await ouvertesTechniques(c.base)).length, 0);
});

// ---------- cahier TAC2 (C85) : 0 tâche de robot dans la journée NI dans la liste (accueil, Tout voir, Claude) ; 100 % au journal ----------
test('TAC2 (cahier) : 20 tâches de robots par toutes les entrées → 0 dans l’accueil, Tout voir et la liste de Claude ; 20 sur 20 au journal technique (200 lignes au plus)', async () => {
  const { lireVue, lecteurs } = await import('../api/_coeur/api.js');
  const QG = await import('../api/_coeur/claude.js');
  const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
  const auj = jourParis();
  const base = baseMemoire();
  const c = coeur({ base, qui: 'garde' });
  const robots = [];
  // entrée 1 : creerTache source « robot » (aujourd'hui, en retard, demain, sans date)
  for (const [i, date] of [auj, ajouterJours(auj, -2), ajouterJours(auj, 1), null].entries()) {
    for (let n = 0; n < 4; n++) { const titre = `Robot inventé ${i}-${n} : vérifier la sauvegarde`; robots.push(titre); await c.creerTache({ titre, date, source: 'robot', source_id: `essai:${i}:${n}`, forcer: true }); }
  }
  // entrée 2 : colonnes à ajouter (k du journal technique, comme api/_garde.js)
  const J = await import('../api/_coeur/technique.js');
  const k = { taches: () => J.ouvertesTechniques(base), creer: (t) => c.creerTache({ ...t, date: auj, source: 'robot', forcer: true }), modifier: (id, x) => J.modifierTechnique(base, id, x), terminer: (id) => J.fermerTechnique(base, (l) => l.id === id) };
  const manque = [{ table: 'qg_pieces', colonne: 'date_piece', sql: 'alter table qg_pieces add column if not exists date_piece date;' }];
  assert.equal((await suivreColonnes(manque, k)).creees, 1);
  robots.push((await lignesTechniques(base)).at(-1).titre);
  // entrée 3 : anciennes tâches « colonne » encore dans la liste, sorties au passage du soir
  for (const col of ['bien', 'lot']) { const titre = `Ajouter la colonne ${col} inventée`; robots.push(titre); await c.creerTache({ titre, date: auj, source: 'garde', source_id: `colonne:qg_pieces.${col}`, forcer: true }); }
  assert.equal(await sortirTachesRobots({ ...c, copier: async () => {} }), 2);
  await c.creerTache({ titre: 'Appeler le plombier inventé', date: auj, source: 'ecran', forcer: true });
  // F5 : une vraie tâche faite aujourd'hui compte encore (Faites, anneau, métriques)
  const vraie = await c.creerTache({ titre: 'Poster le colis inventé', date: auj, source: 'ecran', forcer: true });
  await c.terminerTache(vraie.tache.id);
  assert.equal(robots.length, 19);
  robots.push((await c.creerTache({ titre: 'Robot inventé : dernier essai', source: 'robot', source_id: 'essai:fin', forcer: true })).tache.titre);
  // 0 dans la journée et la liste
  const avant = lecteurs.idees; lecteurs.idees = async () => [];
  QG.brancherBase(base);
  try {
    const vues = { jour: await lireVue('jour', {}, coeur({ base, qui: 'ecran' })), tout: await lireVue('tout', {}, coeur({ base, qui: 'ecran' })), claude: await QG.journee(auj), taches: await base.lire('qg_taches', { statut: 'ouverte' }) };
    for (const [nom, v] of Object.entries(vues)) {
      const texte = JSON.stringify(v);
      assert.ok(texte.includes('plombier inventé'), `${nom} : la vraie tâche est là`);
      assert.deepEqual(robots.filter((t) => texte.includes(t)), [], `${nom} : 0 tâche de robot`);
    }
    assert.deepEqual(vues.taches.map((t) => t.titre), ['Appeler le plombier inventé']);
    assert.deepEqual(vues.jour.faites_jour.map((t) => t.titre), ['Poster le colis inventé'], 'la vraie tâche faite compte, les 2 colonnes sorties au soir non');
    assert.equal(vues.jour.fait, 1);
    const { metriques } = await import('../api/_coeur/regles.js');
    const m = metriques({ taches: base.tables.qg_taches }, auj);
    assert.equal(m.semaines.reduce((n, x) => n + x.faites, 0), 1, 'métriques : 1 tâche faite (les 2 de robots exclues)');
  } finally { lecteurs.idees = avant; QG.brancherBase(null); }
  // 100 % au journal technique
  const jt = (await lignesTechniques(base)).map((l) => l.titre);
  assert.equal(robots.filter((t) => jt.includes(t)).length, robots.length, '20 sur 20');
  // 200 lignes au plus : les lignes faites partent les premières, aucune ligne ouverte perdue
  await fermerTechnique(base, () => true);
  for (let i = 0; i < 200; i++) await noterTechnique(base, { titre: 'Essai ' + i, source_id: 'plein:' + i });
  const toutes = await lignesTechniques(base);
  assert.equal(toutes.length, 200);
  assert.equal(toutes.filter((l) => l.statut === 'ouverte').length, 200);
});
