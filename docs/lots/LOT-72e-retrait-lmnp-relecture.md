Verdict : pro

base : 6755e91024dde91c73a923abb60173d4e4f3a975
relu : 909bf33599ad7e0c55ebb47f7110a6a963d7f412

Trois relectures indépendantes du 23/12/2026, sur une copie : le lot au commit cefc0361 (« pro », 0 GRAVE, 3 MOYEN), puis les corrections c523a7da et la fusion 3209bd1e (« pro », 0 GRAVE, 0 MOYEN, 4 FAIBLE), puis au commit relu le déplacement des jeux inventés dans tests/donnees-inventees/reglages/ et la fusion f7f72341 (« pro », 0 GRAVE, 0 MOYEN, 1 FAIBLE). Les deux fusions sont celles que Git fait seul (même arbre).

Lancé par le relecteur : tests/reglages-prives.test.js, 26 réussis sur 26 avec le vrai jeu. Réglages vidés plus vrai jeu : texte identique aux anciens lmnp.json et commun.json (contrôle de l'auteur, refait après fusion).

Corrigé après la première relecture : un chemin introuvable arrête maintenant la construction même si la base répond ; un nombre ou un montant nouveau dans config/lmnp.json ou commun.json rend l'essai 72e-4 rouge ; de vraies dates d'achat restaient dans l'exemple inventé, remplacées (72e-5) ; 72a-9 voit aussi readFileSync.

Pannes posées et vues rouges : arrêt « introuvable » retiré, liste des introuvables toujours vide, vraie date remise dans l'exemple, onze formes de montants ajoutées dans les réglages, lecture directe d'un fichier privé écrite de trois façons.

FAIBLE laissés : l'arrêt « introuvable même si la base répond » n'a pas d'essai à lui quand la base répond (l'essai 72c-5 tourne sans clé) ; 72e-4 ne voit pas une devise écrite devant le nombre en lettres, « mille euros », un nombre nu dans une phrase ou un entier entre 1990 et 2099 ; 72a-9 ne voit pas toutes les façons d'écrire une lecture et ne parcourt pas pc/ ; cinq dates de relevé, d'arrêté ou de règle de l'exemple sont les vraies (aucune date d'achat) ; quelques petites valeurs sans centimes de l'exemple (pourcentages, durées, une case fiscale) sont égales aux vraies au même chemin. L'historique Git garde les anciennes valeurs (écrit dans la carte acceptée).

Non vérifié par le relecteur : la suite complète et les écrans (lancés par l'auteur, voir la fiche), la base (empreintes égales à l'insertion, contrôle de l'auteur) et la mise en ligne.
