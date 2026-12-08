// Refonte « organisation » — DOS1 : seulement les dossiers en cours sur l'accueil (spec É5 : « En cours » = au moins
// une tâche à faire, même s'il attend aussi quelqu'un). Données inventées, base en mémoire, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis } from '../api/_coeur/dates.js';
import { accueil } from '../public/jour.js';

test('DOS1 : 0 dossier en attente ou pas commencé sur l’accueil', async () => {
  const api = await import('../api/_coeur/api.js');
  const lecteur = api.lecteurs.projets;
  // ids écrits avec et sans tirets (fiches Notion) : ils doivent se reconnaître
  api.lecteurs.projets = async () => [
    { id: 'aaaa-1111', titre: 'Dossier en cours inventé' },
    { id: 'bbbb-2222', titre: 'Dossier en attente inventé' },
    { id: 'cccc-3333', titre: 'Dossier pas commencé inventé' },
    { id: 'dddd-4444', titre: 'Dossier dont la tâche est faite' }
  ];
  try {
    const auj = jourParis();
    const base = baseMemoire({
      qg_taches: [
        { id: 't1', statut: 'ouverte', titre: 'Étape à faire', date: auj, dossier_id: 'aaaa1111' },
        { id: 't2', statut: 'faite', titre: 'Étape faite', date: auj, dossier_id: 'dddd-4444', fait_le: new Date().toISOString() }
      ],
      qg_relances: [{ id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Réponse attendue', contact: 'Société Exemple', prochaine: '2099-01-01', dossier_id: 'bbbb-2222' }]
    });
    const v = await api.lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
    assert.deepEqual(v.projets.map((p) => p.id), ['aaaa-1111'], 'seul le dossier qui a une tâche à faire');
    const html = accueil(v);
    for (const t of ['en attente inventé', 'pas commencé inventé', 'tâche est faite']) assert.ok(!html.includes(t), `« ${t} » absent de l’accueil`);
  } finally { api.lecteurs.projets = lecteur; }
});

test('DOS1 : la règle seule (dossiersEnCours)', async () => {
  const { dossiersEnCours } = await import('../api/_coeur/api.js');
  const p = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];
  assert.deepEqual(dossiersEnCours(p, [{ statut: 'ouverte', dossier_id: 'a' }, { statut: 'supprimee', dossier_id: 'B' }, { statut: 'ouverte' }]).map((x) => x.id), ['A']);
  assert.deepEqual(dossiersEnCours(null, null), []);
});
