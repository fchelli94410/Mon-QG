Verdict : pro

Lot A26j-1, relu de 1ab762f8084ab8eea5be4fa94c2b33df273e079f à f0a2547cc0015c97b842f72693bd583fc68d2c42.

Première relecture (agent a19d5e3ae2673733c), verdict « non », un grave : écriture coupée après le journal, la clé des cases gardait un ancien montant prouvé et la lecture le disait à jour. Un moyen : l'essai manquait. Tout le reste vérifié sans défaut : effet limité au compte 40, première échéance, signes, contrôle contre le solde, statuts et montants de la liasse inchangés, aucun montant réel ni nom ajouté ; sept altérations du code, chacune fait échouer un essai.

Correctif : la clé des cases dit « à recalculer » avant l'écriture du groupe ; essai des coupures ajouté.

Contrôle du correctif (agent a3d4f67a05766b5fd), verdict « pro », 0 grave : vingt coupures essayées, toutes conformes ; marque retirée du code, trois essais échouent. compta/preuves/cases-lmnp.js et api/_compta_cases_lmnp.js relus en entier.

Remarques gardées pour un lot suivant : le « calcul » des cases n'est pas comparé à celui du journal à la lecture (limité : chaque nouvelle liasse la redate) ; les cases réécrites seules ne sont pas relues (le robot « Classement » ne fait qu'un passage à la fois) ; un jeu rangé après le journal sans nouvelle liasse n'est vu que par la date.
