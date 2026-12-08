// Refonte « organisation » — AGE4 : la ligne « Cette semaine » de l'accueil reste, testée sur le champ `semaine`
// de la vue « jour » (api/_coeur/api.js), sans passer par le brief (avant RET1). Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { accueil } from '../public/jour.js';

test('AGE4 : champ `semaine` de l’accueil (dates butoirs des 7 jours), sans fabriquerBrief, et affiché en ligne 5', async () => {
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
    // pas de question ni de rendez-vous : la ligne 5 de l'accueil est « Cette semaine »
    const html = accueil({ ...v, questions: [], rendez_vous: [], manque: undefined, alertes_robots: undefined });
    assert.match(html, /data-ligne="5"[^>]*><span class="a-c">Cette semaine<\/span><span class="a-t">[^<]*Taxe inventée/);
  } finally { api.lecteurs.projets = lecteur; }
});
