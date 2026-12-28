Verdict : pro

Base : ace4515695c69b07e7f5557e61339033cc0a0e03
Relu : d98ab12ffda128427b95054442e3251fc3a94fba

Relecture par trois agents neufs qui n'ont pas écrit le code : a3bfc74ae5fcbc1df (lot entier), ae3ab5ffccd97d372 (corrections, fusion de la recette, lot entier), ab3f4751f066166c4 (dernières corrections, module relu en entier). 0 grave à chaque fois.

Corrigé : refus (contradiction, année hors réglage, intégration fiscale) testé avant la borne, donc plus d'impôt « établi » à 0 dans ces cas ; limites du report des déficits contrôlées (erreur qui nomme la règle) ; réglage absent et durée illisible dits clairement ; carte des cases complétée ; montants d'un jeu périmé jamais rendus ; réserve « sans intégration fiscale » aussi sur les cases au taux normal ; table du cadre C dans son propre fichier (config/liasse-cadre-c.json), comptée comme fichier de calcul, pour ne pas périmer les jeux LMNP.

Vérifié : aucun taux par défaut, aucun 0 sans preuve, 370 et 372 reprises sans second calcul, partiel jamais dans une case, un total ou une écriture ; appels existants d'impotSocietes inchangés ; fusion égale à la fusion automatique hors six fichiers en conflit, les deux apports gardés, version 27.

Restent, dits :
- FAIBLE : bénéfice juste à 0 et groupe non lu : C1-15 et C1-normal restent à 0 sans la réserve (0 ventilé donne 0 à tout taux) ;
- FAIBLE : la durée de l'exercice n'est encore lue nulle part : au taux réduit, les cases restent sans montant même si toutes les conditions sont lues ;
- FAIBLE : le compteur de l'étape 38 range les options du cadre C (brevets, SIIC, outre-mer) parmi les bloquantes, sa liste de papiers ne les nomme pas encore.
