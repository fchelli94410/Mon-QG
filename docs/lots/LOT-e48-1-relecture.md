Verdict : pro

Lot e48-1 (étape 48, page /justes « X justes sur Y »). Base 491ef83b010a54746f356e0872c4d43d2a48fef2 (fiche de lancement seule), relu 94906e9187ed9bd8f4d68ad701343fef055f2e94.

Avis avant code : a5fbbc0eee244c044 « non » (mention « 0 € sans écriture » déduite du montant ; fraîcheur de la location meublée à aligner sur liasseFraiche), fiche corrigée ; a863ac0baacb1ef06 « pro » (« juste » présenté comme le statut du dernier calcul tant que e48-2 n'a pas relié banque et pièce ; justes à 0 € distinguées ; règles de fraîcheur réutilisées).

Relecture 1 (aa7277f8b2ea5fcfa, sur 43d856302fa7229ef5673d44fefa4b3b54d6d9df) : pro, 0 GRAVE. MOYEN : montant du cabinet des cases 2033-A, C, D de la location meublée lu dans fec_centimes (absent) au lieu du champ cabinet en euros. FAIBLE : Math.round au lieu d'arrondiEuro ; base-liasse absente dite « illisible » ; Y = cases du jeu (une case ajoutée à la liste commune n'y est pas, peu probable).

Corrections (94906e9) : cabinet lu dans le bon champ selon la page, arrondiEuro, base-liasse absente = « pas de liasse rangée », tests ajoutés. Et justes(), perime(), sourcesDe(), meme() sortis de compta/preuves/tableau-nuit.js vers compta/preuves/justes-liasse.js : api/ importait sinon le code des robots (juge-restaure, charger.mjs), tsc échouait.

Relecture 2 (a3aa5bee8d889532c, sur 94906e9187ed9bd8f4d68ad701343fef055f2e94) : pro, 0 GRAVE, 0 MOYEN. Déplacement à l'identique, métrique 13 inchangée (tests tableau-nuit 37/37), « juste » seulement si statut rangé juste ou prouvée ET calcul à jour. FAIBLE : une ligne 39C prouvée sans prouve_centimes s'afficherait juste avec « — » (très peu probable, pas un chiffre faux).

Rien de l'écran /compta n'est touché. Aucune donnée réelle dans le dépôt (données inventées dans les tests).
