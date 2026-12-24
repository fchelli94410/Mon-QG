Verdict : pro

Lot A26j-2, relu de 87490a9e235d1272b93b7be1d8e71caff7f770a9 à 2f638b13e76df8428d7284c2893befc46e332006 par l'agent a77de15f257d280d9, indépendant, une seule relecture. Aucun grave.

Moyens, gardés pour le morceau suivant (Abritel), sans effet sur les vraies données :
1. compta/preuves/versements-airbnb.js : un versement relié sur PayPal sort avant le comptage des autres profils ; un versement jumeau d'un autre profil le même jour, sans crédit en banque, n'est pas vu.
2. compta/preuves/journal-autre-profil.js, exportsAutresProfils : un export d'un autre profil tiré avant la fin de l'exercice est accepté ; exportTropTot (compta/faits/taxe-releves.js) doit y servir aussi.

Faibles : réservation au net négatif et au brut nul ou illisible pas vue comme une reprise ; crédit de décembre rejeté en janvier pas vu, limite à écrire ; aucun essai du dépôt ne change le jeu « paypal » avant l'écriture (essayé par le relecteur : refusé, « entrees-changees »).

Vérifié sans défaut : crédit découpé, appariement par dates, jeux relus avant l'écriture, Abritel et Booking, taxe d'un autre export, ni année ni valeur privée dans le code. Exécuté : 109 tests ciblés, 0 échec ; neuf entrées inventées ; vingt et un essais du robot avec un jeu changé pendant le passage. Non refait par le relecteur : les chiffres sur les vraies données.
