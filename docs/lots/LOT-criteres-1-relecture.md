Verdict : pro
Lot criteres-1, relu en entier : eecc7f95e385293f922bbe71504cdb328cb7d2fd..27d3870155e8bab79622e8fda66b362ee4dcc7de

Trois relectures par trois agents différents de l'auteur, dans des clones à part.
1. Agent a4783bf18e3f302fe, sur 0c957037 : « non ». 1 GRAVE (suppression d'un fichier de tests sur vrais papiers, « testD( », pas vue), 7 MOYEN, 10 FAIBLE. Corrigés dans 383316a2, sauf les limites écrites ci-dessous.
2. Agent ac54cf13bf51d1c12, sur 383316a2 : « non ». GRAVE A : règle comptable de main perdue ou remise à l'ancienne version en réglant un conflit, acceptée ; corrigé dans 27d38701 avec un test dans les deux sens. GRAVE B : contrôle enlevé dans un tests/*.mjs sans « test( », pas vu ; refusé deux fois, donc mis de côté pour le lot suivant ; la limite est écrite au critère 65 et affichée « PAS vu » à chaque passage.
3. Agent a59ce794a4266cdd0, sur 27d38701 : « pro », 0 GRAVE, 1 MOYEN, 4 FAIBLE. Corrections vérifiées par essai dans les deux sens ; un lot normal est accepté sans rien écrire de plus ; 74 tests sur 74.

Reste, pour le lot suivant :
- contrôles enlevés dans un tests/*.mjs (GRAVE B ci-dessus) ;
- fusion à 3 parents couverte par une fiche : fichiers pas comparés (0 fusion de ce type sur 119 dans le dépôt) ;
- noms très courts (« fil 1 » et « fil 2 » pris pour la même personne) ; écrire l'identifiant de l'agent ;
- « BOI-LETTRE » sans numéro accepté ; quelques écritures de sources encore refusées, le message donne trois exemples.
Durée mesurée : 0,6 à 2 s pour un lot ; 25 à 34 s ici pour 60 commits et 9 fiches envoyés ensemble, dont 28 s avant ce lot.
