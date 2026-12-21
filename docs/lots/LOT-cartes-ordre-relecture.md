Verdict : pro
SHA de base : 597c0433fe1648285e519903dbf56144e057d9e8
SHA relu : 563e9c1b54cf5a9b89971b1beace1155ea164a4e

# Relecture 3 du lot C183 / ECR37 (ordre libre dans un jour des 8 jours)

0 GRAVE, 0 MOYEN, 5 FAIBLE. Rien modifié dans le dépôt.

## GRAVE
Aucun.

## MOYEN
Aucun. M1 bis est corrigé (`public/jours-tel.js:200-201`) et couvert par deux cas de test.

## FAIBLE (non bloquants)
- F1. `api/_coeur/huitJours.js:180` : si la lecture de la clé du jour échoue, le geste réussit maintenant, mais le marqueur « * » est perdu : les rendez-vous en tête se rangent de nouveau par heure ce jour-là. Repli acceptable.
- F2 (assumé). `vueHuit` relit toutes les clés « huit-ordre: », jours passés compris, à chaque ouverture ; elles ne sont jamais effacées.
- F3 (assumé). Pas de bouton ni de clavier pour déplacer un rendez-vous.
- F4. « Annuler » après un déplacement de rendez-vous remet le bon ordre, mais le « * » reste pour ce jour.
- F5. Des rendez-vous placés sous une tâche gardent leur ancien ordre entre eux si l'un change d'heure dans Outlook.

## Vérifié
- Gestes au hasard passés par le serveur puis relus (`relecture-cartes/essai3.mjs`), lancés 3 fois : 2 000 sans échéance due et 2 000 avec, 0 écart à chaque fois, 0 carte perdue ou en double.
- Même essai avec deux échéances fixes, dues ou en retard (`essai5.mjs`) : 2 000 gestes, 0 écart, 0 carte perdue. L'écart se mesure échéances mises de côté, car GAR2 les remet en tête.
- Lecture de l'ordre en panne simulée : le geste aboutit.
- 3 fichiers de tests ciblés : 61 réussis, 0 échec. eslint (fichiers du dernier changement) et tsc : sans erreur.
- jours-tel.js : 692 lignes, sous 700.

## Pas vérifié
- Suite complète et tests navigateur (exclus de la consigne), à passer sur ce SHA avant la mise en ligne.
- « Annuler » d'un déplacement de rendez-vous dans un vrai navigateur : aucun test ne le couvre.
- Vrai iPhone, base Supabase et Outlook réels.
