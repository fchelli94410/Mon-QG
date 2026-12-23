Verdict : pro

Lot e65-branche (étape 65, branchement du contrôle de format de la liasse au robot). Base 7a6d2c834c3a0f298652bf7b4e3a915d31a5ff60 (fiche de lancement seule), relu e6d2dfbe329bc569d59d55a409219a604a932e9d.

Avis avant code : a084b37643240435d « non » (clés du retour comparées exactement par le test 2b2-1 du fil Chelsy, cas « réponse sans format », cas « case ajoutée » faux), fiche corrigée ; a463ef8f17930ccb8 « pro ».

Relecture 1 (a1c1d453e7a75fb66, sur 25ac02e) : pro, 0 GRAVE, 0 MOYEN. Synthèse recopiée : le diff ajoute seulement un champ « format » au jeu et à la réponse, sans toucher aux cases, statuts, compteur ni impôt ; la ligne du robot n'apparaît que si « format » est un texte et ne change pas le code de sortie ; ni nom nouveau, ni montant réel, ni valeur déduite ; inventaire et INDEX à jour. FAIBLE laissés : E65B-1 ne compare pas l'impôt à un calcul sans contrôle (l'absence de changement se voit dans le diff) ; E65B-5 ne prouve pas sansChiffre (message sans suite de chiffres) ; panne « cases illisibles » théorique (casesEntite rend toujours un objet) ; PLAN-RECONSTRUCTION sans section e65 (étape 65 suivie dans la feuille de route du projet).

Relecture 2 (ad6e4f26739bf36cd, sur e6d2dfb) : pro, 0 GRAVE, 0 MOYEN. e6d2dfb (millésime lu dans une constante typée pour tsc) ne change aucun comportement ; tsc sort en 0, trois fichiers de tests 20 sur 20. FAIBLE : numéros de comptes du plan comptable et centimes inventés dans le test, comme les tests du fil Chelsy.
