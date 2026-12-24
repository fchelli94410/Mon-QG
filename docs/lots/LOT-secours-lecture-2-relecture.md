Verdict : pro

Relecture indépendante du lot secours-lecture-2, en lecture seule et sans réseau.
Base : 3ce0e4081ef478cf6433c81f3489178d2b71a594
Relu : 8ccfeb52e43340de7c18fecc911f39a481a83b85 (dernier commit de code : 6f772bbecd364807679387efdd0dc42b381c4ab7 ; après lui, seul le fichier d'essais dans docs/ change)

## GRAVE
Aucun.

## MOYEN
Aucun.

## FAIBLE (aucun n'empêche la mise en ligne)
1. Protection juste, mais sans essai : `api/_ms_lecture.js:170`, condition `v.id === id`. Elle évite qu'une fin de connexion redemandée efface le code d'une demande plus récente. Sans elle, les 31 essais restent verts. Correction : vérifier dans l'essai que le code de la nouvelle demande est encore en base.
2. « base-refuse » possible à tort : `api/_ms_lecture.js:211`, si la dernière écriture arrive après la limite de 75 s. Rien de faux n'est écrit. Mode d'emploi : après « base-refuse », lancer « essayer » avant de redemander un code.
3. Raison du refus parfois perdue : `api/_ms_lecture.js:178`. Base muette au moment de ranger un refus : le robot finit sur « code-a-refaire » au lieu de la vraie raison. Rien n'est accepté à tort.
4. Essai seulement textuel pour le cas 19 : `tests/ms-lecture.test.js:368-375`. Le lancement réel du calcul à part a été refait par le relecteur, conforme.
5. « essayer » coupe une connexion en attente : `.github/workflows/compta-acces.yml:20`, même groupe pour les deux modes.

## Défauts des deux refus du lot précédent
- Import en boucle, faux secrets d'essai, copie sans la compta, place du robot, durée de la fin de connexion, attentes croisées et écriture tardive : réglés, chacun avec son essai.

## Points de sûreté contrôlés
- Écriture impossible : une demande d'écriture, ou sans droit précisé, ne reçoit aucun jeton, avant même les jetons gardés ; droits en liste fermée à la connexion et à chaque jeton neuf.
- Ancienne connexion jamais utilisée quand un réglage de lecture est posé, même à moitié.
- Appli principale : sans réglage, la demande à Microsoft est comparée champ par champ, égale à celle d'avant.
- Journal public : mots d'une liste fermée, y compris par la vraie route quand la base échoue.
- Opération réservée au nouveau robot de la branche principale, en POST seulement.

## Essayé par le relecteur
- ms-lecture 31, interdits 16, ind2-autre-personne 7, arret-compta 24, compta-garde 13, journaux-publics 13, journaux-publics-robots 36, inventaire 18, inventaire-docs 17, serveur-secours 12, calcul-a-part 11 : 0 échec, 0 sauté.
- Lancement réel du calcul à part, laissez-passer inventé, réseau joué : lecture ouverte dans le calcul, « pas-branche » dans le programme des pages, aucun appel à Microsoft.
- 30 mutations, 28 détectées ; les deux autres : le point FAIBLE 1, et une sans conséquence.
- 28 cas de la fiche : chacun a au moins un essai joué ou un contrôle ; le cas 10 et une partie des cas 13, 17 et 19 reposent sur une lecture du texte des fichiers.

## Non vérifié par le relecteur
- La suite complète, lancée ailleurs. Le vrai Microsoft, la vraie base et le vrai hébergeur : après la mise à jour du secours.
