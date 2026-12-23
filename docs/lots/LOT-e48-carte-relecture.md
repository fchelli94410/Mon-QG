Verdict : pro

Lot e48-carte : carte « Liasse <année> · cases prouvées » (X justes sur Y) en haut de l'Accueil Compta des sociétés à l'IS.
Base : 44272c493f6c1119f9b97f5334067102337377b6 (commit de la fiche de lancement, parti de recette cd047f923bf12abc878aabeb4249bd97a14bb89b)
Relu : d3ac355f0f53627956801a9097afbfced420e0a9 (relecture complète jusqu'à f70b4d4a345d58e9f9f433d648abcc04eb71dfa4, puis relecture rapide de l'affichage)

Avis avant code : 1er relecteur sonnet a2ea9bb476e5e6f9a « non » (pièces et dates seulement lues, montant par ligne sans compensation, montants de l'appli seuls, raison du jeu, réponse tardive, lecture en échec sans repli) ; manques ajoutés ; 2e relecteur sonnet ab626f488c28ac884 « pro » (recopié dans docs/lancements/LOT-e48-carte.json).

Relecture du code, 1er passage : agent sonnet indépendant ab9a6f479fbef2b37, lecture seule, diff cd047f92..01693b56 : « Verdict : pro », 0 GRAVE ; MOYEN : pièges codés mais non testés (montant null sans écriture, case non nulle sans écriture, jeux illisibles) ; FAIBLE : titre sans année pendant la lecture, case ouverte gardée chez une autre société, branche de raison morte. Tous traités au commit f70b4d4a345d58e9f9f433d648abcc04eb71dfa4.

Relecture du code, 2e passage : agent sonnet indépendant a0190848043972669, lecture seule, diff cd047f923bf12abc878aabeb4249bd97a14bb89b..f70b4d4a345d58e9f9f433d648abcc04eb71dfa4 : « Verdict : pro », 0 GRAVE, 0 MOYEN. FAIBLE laissés : lecture sans réponse = « en cours » sans « Réessayer » (rare) ; 401 = « illisibles » sans mot de passe ; nom de pièce répété si cité deux fois ; taille de la réponse FCI à mesurer au contrôle en ligne ; réponse tardive testée par lecture du source.

Relecture rapide de l'affichage (consigne 19 : affichage = tests et relecture rapide), après l'échec du test D108 (style commun des dépliants) au npm test : agent sonnet indépendant a8287732bb7022c0a, lecture seule, diff f70b4d4a345d58e9f9f433d648abcc04eb71dfa4..d3ac355f0f53627956801a9097afbfced420e0a9 (classes des dépliants et CSS seulement) : « Verdict : pro », aucun calcul ni donnée changé, échappement intact. Remarques laissées : titre de case ouverte sans marge intérieure (à voir à l'écran) ; ouvrir une case referme ses voisines (comportement commun des lignes .cf-li, D216).
