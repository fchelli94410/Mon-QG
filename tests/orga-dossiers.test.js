// Refonte « organisation » — DOS1 : seulement les dossiers en cours sur l'accueil. L'accueil É1 n'a qu'un lien « Dossiers »
// (ligne 6) : aucun dossier n'y est affiché, et la vue « jour » ne lit plus les dossiers. Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis } from '../api/_coeur/dates.js';
import { accueil } from '../public/jour.js';

test('DOS1 : 0 dossier en attente ou pas commencé sur l’accueil ; les dossiers ne sont même plus lus pour l’accueil', async () => {
  const api = await import('../api/_coeur/api.js');
  const lecteur = api.lecteurs.projets;
  let lus = 0;
  api.lecteurs.projets = async () => { lus++; return [{ id: 'p1', titre: 'Dossier en attente inventé' }, { id: 'p2', titre: 'Dossier pas commencé inventé' }]; };
  try {
    const auj = jourParis();
    const base = baseMemoire({
      qg_taches: [{ id: 't1', statut: 'ouverte', titre: 'Étape à faire', date: auj, dossier_id: 'p3' }],
      qg_relances: [{ id: 'r1', statut: 'ouverte', genre: 'attente', objet: 'Réponse attendue', contact: 'Société Exemple', prochaine: '2099-01-01', dossier_id: 'p1' }]
    });
    const v = await api.lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
    assert.equal(lus, 0, 'la vue jour ne relit plus les dossiers à chaque ouverture');
    assert.equal(v.projets, undefined);
    const html = accueil(v);
    for (const t of ['en attente inventé', 'pas commencé inventé']) assert.ok(!html.includes(t), `« ${t} » absent de l’accueil`);
    assert.match(html, /data-vue="projets">Dossiers</, 'un seul lien vers la page Dossiers');
  } finally { api.lecteurs.projets = lecteur; }
});
