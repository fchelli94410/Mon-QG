// Refonte « organisation » — AGE4 : le champ `semaine` de la vue « jour » (api/_coeur/api.js) reste, sans passer par le brief
// (avant RET1). L'accueil v4 (maquette du 08/12) n'a plus de ligne « Cette semaine » : ces dates sont dans Programme et Tout voir.
// Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { accueil } from '../public/accueil.js';

test('AGE4 : champ `semaine` de l’accueil (dates butoirs des 7 jours), sans fabriquerBrief, ; l’accueil v4 se dessine sans lui', async () => {
  const api = await import('../api/_coeur/api.js');
  const lecteur = api.lecteurs.projets;
  api.lecteurs.projets = async () => [];
  try {
    const auj = jourParis();
    const base = baseMemoire({ qg_relances: [
      { id: 'e1', statut: 'ouverte', genre: 'echeance', objet: 'Taxe inventée', prochaine: ajouterJours(auj, 3) },
      { id: 'e2', statut: 'ouverte', genre: 'echeance', objet: 'Trop loin', prochaine: ajouterJours(auj, 20) }
    ] });
    const v = await api.lireVue('jour', {}, coeur({ base, qui: 'ecran' }));
    assert.ok(Array.isArray(v.semaine), 'la vue jour donne `semaine`');
    assert.equal(v.semaine.length, 1);
    assert.match(v.semaine[0], /Taxe inventée/);
    assert.ok(!v.semaine.some((x) => /Trop loin/.test(x)), 'au-delà de 7 jours : non');
    // accueil v4 : pas de ligne « Cette semaine » (maquette validée le 08/12) ; l'échéance n'est pas due aujourd'hui, elle n'y est pas
    const html = accueil({ ...v, questions: [], rendez_vous: [], manque: undefined, alertes_robots: undefined });
    assert.doesNotMatch(html, /Cette semaine|Taxe inventée/);
    assert.match(html, /class="journee/);
  } finally { api.lecteurs.projets = lecteur; }
});
