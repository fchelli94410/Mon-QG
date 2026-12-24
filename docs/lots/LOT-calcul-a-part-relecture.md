Verdict : pro

Lot calcul-a-part, relu de a19eb6325e10a498030ba81298a4ef3673c6c45d à b8d5c9547f45a5382201930e9531e1bf959ecd30 par deux agents indépendants, en lecture seule.

Première relecture (adc36b8b7a4e127fa, de 75ce5a66 à 351da758) : pro, aucun grave. Ni réponse croisée, ni réponse sans contrôle du jeton, ni secret au journal, ni chiffre faux. Trois points moyens : branchement du vrai serveur non essayé ; double calcul possible après un 504 ; relances de charger.mjs sur coupure réseau en plus de celles du lot. Faible : nom d'erreur perdu.

Correctif : essai du vrai serveur ajouté, calcul rejoint jusqu'à 600 s, nom d'erreur gardé, relances de charger.mjs dites dans les essais.

Seconde relecture (a58cd6aa86ca2152e, correctif et ensemble) : pro, aucun grave, aucun moyen. Le test du vrai serveur échoue bien si la route est remise en import direct. Restent trois faibles, acceptés : calcul de plus de 690 s redemandé une troisième fois ; la fiche de lancement, figée, dit 300 s au lieu de 600 ; un test en échec peut laisser un programme figé sur la machine de test.
