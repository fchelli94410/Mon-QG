Verdict : pro

Base : fdba4cc49cddd3adeb570f39acbc1464cd132c3e
Relu : 7f4ab64002744ebbf441c3608d93ecbc67546eea

# Relecture du lot EC-2 (écran « Écarts constatés »)

Avis avant le code : a8e5970f246fb3827 (« non »), puis a6a94d00094f910bf (« non », « pro » une fois 1 grave et 2 moyens corrigés dans le texte, ce qui a été fait avant la fiche).

Relectures du code, chacune par un agent différent, en lecture seule :

- ad27ac00b6118d25f, sur 16de03ce : « non », 1 GRAVE (« C'est terminé » et plantage quand une annulation aboutit tard depuis l'écran de fin), 3 MOYENS, 5 FAIBLES. 13 pannes remises, 7 sans essai rouge. Les 121 vraies lignes passées dans l'écran, hors du dépôt : toutes lisibles, rien de coupé ni de recouvert.
- a1adc1c263a145c50, sur d169a820 : « pro », corrections tenues, 11 pannes sur 13 rougissent ; 1 MOYEN (essai de la connexion coupée) et 2 FAIBLES, corrigés ensuite.
- a6fdb24fa4a8d1273, sur 7f4ab640 : « pro », 0 GRAVE, 0 MOYEN, 3 FAIBLES.

Restes connus, non corrigés : le retrait du message quand une annulation muette puis coupée est vue passée n'a pas son essai ; deux annulations muettes du même choix, la seconde coupée, peuvent laisser « peut encore aboutir » jusqu'au geste suivant ; deux boucles d'attente des essais sont sans limite propre ; une entité sans écart mais une ligne illisible affiche « Rien d'autre à choisir », exprès (la ligne illisible peut être la sienne).

Ajout pendant le codage : les taux des majorations sont lus par la route dans config/fiscalite.json (majorationsRappel), comme l'exige l'essai des règles fiscales ; config illisible = phrase sans chiffre.
