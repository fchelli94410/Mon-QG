# Plan de code de la v4, en 9 lots (préparé le 08/12, lecture seule)

Il s'appuie sur la maquette v4 validée par Franck le 08/12/2026 et sur DC07 § 5 bis et § 5 ter.

- Lot 0 : fusionner claude/agenda-ecran2 dans claude/refonte-agenda, après relecture. « Annuler » dure 4 s. Numéros : jour.js ≥ 38, jour.css ≥ 33, VERSION de sw.js.
- Lot 1 : accueil, écrans 01, 02 et 10.
  - Côté serveur : nouveau fichier api/_coeur/accueilVue.js. La vue jour renvoie aussi faites_jour, attends, reponses_pretes et prenom (pris dans config/profil.json).
  - Côté écran : nouveaux public/accueil.js et public/v4.css ; jour.js appelle accueil.js.
  - Tests : orga-ecran réécrit, nouveau accueil-v4.test.js, nouveau tests/ecrans-v4.mjs avec Playwright.
- Lot 2 : Tout voir, Fiche, Ajouter (écrans 03, 04 et 05). Vues tout et fiche, action comprendre (elle n'écrit rien).
- Lot 3 : J'attends, fiche attente, fiche échéance (écrans 08, 12 et 13). Vue attente.
- Lot 4 : Agenda et un jour de l'agenda (écrans 09 et 11). Bandeau de la semaine. Il faut un autre nom que « Un jour ».
- Lot 5 : Dossiers et Question en grand (écrans 07 et 06). Le nombre de dossiers vient du cœur.
- Lot 6 : Réponses prêtes, À savoir, Fait tout seul (écrans 15, 16 et 14). Aucune suppression.
- Lot 7 : série, brief du soir, Pourquoi, Idées (écrans 20, 19 et 17). La nuit écrit la série ; les écritures Notion passent par _cascade.js.
- Lot 8 : ordinateur (écran 18), puis ménage dans jour.css.

Pour tous les lots :
- jamais de fichier compta ;
- aucune nouvelle route : 12 fonctions au maximum ;
- home.js est à 837 lignes sur 840, il ne faut pas y toucher ;
- toute nouvelle donnée va dans un fichier api/_coeur/*.

Chaque lot est relu par un 2e agent jusqu'à 0 GRAVE, avec npm test à 0 échec, puis passe en recette.
