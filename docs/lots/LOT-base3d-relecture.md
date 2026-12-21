Verdict : pro

Base : 19c411797062eb90b8961592bf2140c9fa7a602f
Relu : 67062dbeb706404910644a24e352bec0409155b7

Relecteur indépendant (agent abe0925f3a2daf423), 10e relecture du lot (les 9 précédentes « non », toutes corrigées : clé de titre en double, étiquettes d'identifiant, montants sans milliers, séparateurs et signes typographiques, chiffre avant un montant, montants réels dans un commentaire et la fixture). 0 GRAVE.

Vérifié : aucun nouveau montant, nom, adresse, n° de lot ni identifiant réel dans le diff (22 montants et tous les nombres de 3 chiffres ou plus des vrais textes comparés sous trois formes) ; commentaire BASE_APRES/BASE_AVANT en montants inventés ; vrais textes Baltard détail, récapitulatif et Poulet : 0 fuite, 0 clé en double, 0 hors colonne, 0 sans sens ; fuzz 21 546 cas : restes tous classés hors GRAVE par le barème (séparateur de 4 espaces ou plus, lettres dans un nombre, compensation exacte avec hors_colonne > 0 donc jamais « complet ») ; 67 tests réussis, tsc 0 erreur ; « complet » exige hors_colonne = 0, totaux_controles renvoyé.

MOYEN (lot suivant) : exemple « 620 € » du commentaire SUSPECT (compta/faits/gerant.js:39) et ligne d'acompte, dates et taux de la fixture (tests/compta-faits-gerant.test.js:20-22) encore calqués sur un vrai compte rendu (déjà dans la base) : à remplacer par des valeurs inventées ; « 1.23 4,56 » sur ligne et solde = montant faux marqué controlee mais jeu jamais complet.

FAIBLE : étiquettes « Parking : », « Alarme : », « Sésame : » non masquées (jamais vues dans les vrais comptes rendus) ; test de la base d'un pourcentage par absence plutôt que par vérification positive.
