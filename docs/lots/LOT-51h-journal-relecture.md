Verdict : pro

- base : e1ccd7d119d54eadd1a08af6da65d392093a623a
- relu : fcbcab294b92517a0c54941c7452a66ef821bb59
- premier relecteur : agent a29ffd6bbcb3bd2fa, sur 56f6f010..9993b917 : pro, 0 GRAVE, 2 MOYEN ; il a relancé les 29 pannes une par une dans une copie : toutes rouges sur une comparaison, aucune sur un plantage.
- second relecteur : agent a8c4302a007f21364, sur 56f6f010..e770fd59, corrections comprises : pro, 0 GRAVE, 0 MOYEN.
- confirmation : agent af48bd90c5762c585, sur base..relu ci-dessus : pro. Le lot a été reporté tel quel sur la recette à jour, pour ne pas emmener de vieux commits étrangers ; les deux diffs sont identiques (même patch-id), 41 essais réussis sur 41.

## MOYEN, corrigés dans le lot
1. « Vaut tant qu'aucun compte bancaire n'est inscrit au bilan » passait pour couverte : l'ouverture et la clôture par le 108 sont écrites même quand un 512 est dans les à-nouveaux. Dit en « sans_code » (étape 77) : 4 parties sans code au lieu de 3.
2. « journal gardé en brouillon » n'était pas prouvé par la panne des achats de décembre : intitulé corrigé.

## FAIBLE, gardés
- La liste fermée porte les noms des parties, pas leur essai ni leur panne : un nom rebranché sur une panne plus faible n'est vu qu'à la relecture.
- « Même panne » compare le texte exact : un espace la contourne.
- « compte de contrepartie illisible » et « compte illisible » (moteur du journal) ne sont pas dans la liste des plantages.
- Les parties « ne va pas en charge » et « va au 108 » s'appuient en partie sur les mêmes comparaisons : 29 parties ne sont pas 29 preuves indépendantes.

## Mis de côté
L'échéance de prêt (lot 51h-parties) : deux avis « non » avant code. Rien n'en est repris ici.
