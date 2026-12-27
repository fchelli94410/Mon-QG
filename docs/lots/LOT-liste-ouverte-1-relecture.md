Verdict : pro

Relecture indépendante du lot liste-ouverte-1, agent a8d0abf164ff71715 (ni auteur, ni agent de l'avis avant code).
base : fa9b686a7e90d96ce929634dfbab21f84f45806f
relu : 6a70fbac8be4d41af0c9f0425a047d71aeb413c8

GRAVE : aucun.

MOYEN
1. compta/preuves/sans-justificatif-liste.js:4 et « methode » de la fiche : si la mise à jour change la version des verdicts des pièces, ceux-ci sont dits illisibles (compta/faits/classement-verdicts.js:32) et la liste se ferme encore en « a-recalculer » jusqu'au calcul suivant. Prudent, aucun chiffre faux ; limite à dire et à écrire dans un prochain lot.

FAIBLE
1. sans-justificatif-liste.js:27 : contrôle du champ « ligne » redondant, aucun essai ne rougit sans lui.
2. tests/sans-justificatif-3.test.js : le titre « a-recalculer » couvre maintenant aussi des cas où la liste reste ouverte.

Essayé : fichiers 1 à 5, liste-ouverte et écran (Chromium) verts, 0 sauté ; essais citant A77gm ou A26j verts ; 20 changements du code un à un, 18 rougissent, 2 redondants ; écran de fin sans sa condition : rouge ; dépense devenue interdite : acceptée, jamais comptée, refusée au calcul suivant ; aucun ancien total ; choix gardés ; essais du lot SJ-4 identiques à la base ; aucune valeur privée.
Non vérifié par le relecteur : captures, « rouge avant le code », npm test complet.
