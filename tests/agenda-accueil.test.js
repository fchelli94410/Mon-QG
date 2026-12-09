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

// AGE4 (09/12, avant RET1) : la fonction de la ligne « Cette semaine » seule, sans le brief : dates butoirs et rendez-vous des
// 7 jours, du plus proche au plus lointain ; rappels « ⏰ » et rendez-vous annulés écartés ; ceux de demain retirés pour l'accueil.
test('AGE4 : semaineAVenir seule (échéances et rendez-vous des 7 jours, triés, sans rappel ni annulé, sans demain pour l’accueil)', async () => {
  const { semaineAVenir } = await import('../api/_coeur/semaine.js');
  const auj = '2026-11-28';
  const d = {
    relances: [
      { statut: 'ouverte', genre: 'echeance', prochaine: '2026-11-30', objet: 'Taxe inventée' },
      { statut: 'ouverte', genre: 'attente', prochaine: '2026-11-29', objet: 'Pas une échéance' },
      { statut: 'close', genre: 'echeance', prochaine: '2026-11-30', objet: 'Close' },
      { statut: 'ouverte', genre: 'echeance', prochaine: '2026-12-09', objet: 'Trop loin' }
    ],
    evenements: [
      { titre: 'Rendez-vous du jour', debut: '2026-11-28T10:00' },
      { titre: 'Dentiste inventé', debut: '2026-11-29T09:30' },
      { titre: '⏰ Dans 1 h : Visite inventée', debut: '2026-12-04T14:30' },
      { titre: 'Fait : Réunion inventée', debut: '2026-12-03T11:00' },
      { titre: 'Visite inventée', debut: '2026-12-04T15:30' },
      { titre: 'Salon inventé', debut: '2026-12-02', journee: true }
    ]
  };
  const tout = semaineAVenir(d, auj);
  assert.deepEqual(tout.map((x) => x.texte), [
    'Dentiste inventé demain à 09h30',
    'Taxe inventée, dernier délai lundi 30/11',
    'Salon inventé mercredi 2/12',
    'Visite inventée vendredi 4/12 à 15h30'
  ]);
  assert.deepEqual(semaineAVenir(d, auj, { sansRdvDemain: true }).map((x) => x.court), ['Taxe inventée lundi 30/11', 'Salon inventé mercredi 2/12', 'Visite inventée vendredi 4/12 15h30']);
  assert.deepEqual(semaineAVenir({}, auj), [], 'rien à lire : liste vide');
  // C81 : « Retiré : » (anciens doubles coupés par RET6) et « Annulé : » étaient gardés (\b après une lettre accentuée)
  const annules = semaineAVenir({ evenements: [{ titre: 'Retiré : Tâche inventée', debut: '2026-11-30T10:00' }, { titre: 'Annulé : Réunion inventée', debut: '2026-12-01T11:00' }, { titre: 'ANNULÉ Visite', debut: '2026-12-01T12:00' }, { titre: 'Faites le plein', debut: '2026-12-01T13:00' }] }, auj);
  assert.deepEqual(annules.map((x) => x.court), ['Faites le plein mardi 1/12 13h'], 'seul un titre qui commence par un autre mot reste');
  // C81 (relecture) : sans la casse, féminin, anglais, « é » décomposé ; un verbe à l'infinitif reste
  const ev = (titre) => ({ titre, debut: '2026-12-01T10:00' });
  const ecartes = ['annulé : Réunion', 'RETIRÉ : Tâche', 'Annulée : Visite', 'Retirée : Fête', 'Canceled: Call', 'Cancelled: Call', 'cancelled - Call', 'Annulé : Réunion', 'RETIRÉE : Tâche', 'fait : Dentiste'];
  assert.deepEqual(semaineAVenir({ evenements: ecartes.map(ev) }, auj), [], 'tous écartés');
  const gardes = ['Retirer le colis', 'Annuler la commande', 'Faites le plein', 'Cancel culture'];
  assert.deepEqual(semaineAVenir({ evenements: gardes.map(ev) }, auj).map((x) => x.texte.replace(/ mardi 1\/12 à 10h$/, '')), gardes);
});

test('AGE4 : bornes de la semaine (échéance le jour même : oui ; rendez-vous à J+7 pile : oui ; J+8 : non ; aujourd’hui : non)', async () => {
  const { semaineAVenir } = await import('../api/_coeur/semaine.js');
  const auj = '2026-11-28';
  const s = semaineAVenir({
    relances: [{ statut: 'ouverte', genre: 'echeance', prochaine: auj, objet: 'Échéance du jour' }, { statut: 'ouverte', genre: 'echeance', prochaine: '2026-11-27', objet: 'Échéance d’hier' }],
    evenements: [{ titre: 'RDV J+7', debut: '2026-12-05T09:00' }, { titre: 'RDV J+8', debut: '2026-12-06T09:00' }, { titre: 'RDV du jour', debut: '2026-11-28T18:00' }]
  }, auj);
  assert.deepEqual(s.map((x) => x.texte), ['Échéance du jour, dernier délai aujourd’hui', 'RDV J+7 samedi 5/12 à 09h']);
});
