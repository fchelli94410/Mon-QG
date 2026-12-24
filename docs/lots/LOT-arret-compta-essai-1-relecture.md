Verdict : pro

Base : b3bf6b1b512850a646d7bb26c94e21411d1470e3
Relu : a7a5b05467339ca92b6ce89ae96c113a0df5a8c4

Relecture indépendante par l'agent ac1eeba000ee1359e, en lecture seule, dans une copie : pro, 0 GRAVE, 0 MOYEN. Le fichier relu et essayé est, à l'octet près, celui du commit 3d7a27959466f0e929560d648e9142cc4ba637da ; il a été relu juste avant d'être enregistré, et n'a pas changé depuis.

Vérifié : la course disparaît (compte baissé avant la réponse) ; valeurs exigées inchangées ; six essais ensemble puis trois fois 24, verts ; erreur mise exprès dans compta/preuves/plafond.js vue à chaque fois.

Remarques laissées : en mode « vraie » fonction, le compte n'est plus baissé, sans effet car remis à zéro avant chaque essai ; un appel laissé en attente par l'essai du programme tué peut le baisser pendant un essai suivant, qui ne le lit pas.
