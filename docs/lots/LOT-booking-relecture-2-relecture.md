Verdict : pro

Base : 6e9d6a25f26df0789939218d31608957a7595559
Relu : 3dfbc62951a1c9e4d06d56be9dcd023e17d13dc0

Quatre lectures, par quatre agents qui n'ont pas écrit le code :
1. agent a5068d819f6c1526b, jusqu'à 9787719f021777b64082e46c68bb0c1cff783ba9 : pro, 0 grave, 1 moyen, 3 faible.
2. agent a5563a8d436b5dee3, correction jusqu'à 22b99623db5ab1d4c92cabd0041726a5f28c5e03 : pro, 0 grave, 0 moyen, 3 faible.
3. agent a49cae6e3958272c3, trois dernières lignes jusqu'à ef2a8c21bafc88089e00daafce542544beb3c90e : pro, aucun constat.
4. agent a7b445a09bfee3c05, réunion avec le lot calcul-a-part jusqu'au commit relu ci-dessus : pro, 0 grave, 0 moyen, 1 faible.

MOYEN, corrigé : taxe de séjour en panne juste après la relecture des factures, le journal était refait contre l'ancienne taxe et perdait des écritures. Maintenant le journal en place reste, l'écart est compté et dit (compta/preuves/classement-base.mjs), et les deux opérations sont relancées après une coupure (charger.mjs).

FAIBLE, laissés
- Même PDF sous deux noms : refus à tort, rien écrit.
- Course résiduelle entre la dernière lecture et l'écriture : dite dans le code. Relance pendant que le premier appel finit : faux écart possible, sans perte.
- Commission seule et frais pas comparés à l'ancien jeu, qui ne les a pas ; s'ils ne font pas le total dû, la TVA est écartée.
- Relecture des factures plus longue que 300 s : la taxe partirait avant sa fin et pourrait viser l'ancien jeu ; improbable, écart dit, relancer le passage.
- Passage complet (compta/preuves/classement.mjs, déjà là) : refait encore le journal si la taxe échoue ; même garde à poser dans un prochain lot.

Vérifié par les relecteurs : montants, dates, biens, périodes, totaux et « à prouver » comparés avant toute écriture ; coupure au milieu = ancien jeu actif ; aucun doublon ; robot « Classement » seul autorisé ; journal public sans valeur privée ; retour du robot habituel sans conflit.
Non vérifié par eux : les vraies factures (essai de l'auteur, hors dépôt), la suite complète, l'appli de secours.
