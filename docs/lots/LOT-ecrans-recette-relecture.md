Verdict : pro
Lot ecrans-recette, relu en entier : a4e03efa9ac88f1b5ffb02cbd34aff766c573902..1ed47197731305ab2a90ccfabd413720fecca322

1. Agent ae957072c0a904db3, sur 17bedb19 : « pro », 0 GRAVE, 2 MOYEN, 6 FAIBLE. Corrigés dans 92841d6e : l'installation de Playwright changeait 10 autres bibliothèques ; formes de chargement non reconnues ; fichier sans aucun test compté réussi ; limite de temps ; textes périmés.
2. Agent a05c3c2de1b4795e0, sur 92841d6e : « pro », 0 GRAVE, 0 MOYEN, 4 FAIBLE sans effet aujourd'hui (délai de cadence.mjs un peu court si l'installation est très lente, formes de chargement théoriques, titre de test finissant par « .test.js », espace manquant dans une légende).

3. Agent a1c797d283eb692ee, sur la fusion 1ed47197 (conflit avec le lot vercel-nuit, réglé à la main dans recette.yml et l'index) : « pro », 0 GRAVE, 0 MOYEN ; rien de perdu des deux côtés, limite de 210 min couvrante. Pour le lot suivant : tests/cadence.test.js devrait exiger 205 min.

Essais réels sur GitHub, par un fichier à part retiré ensuite :
- passage 51167056454 : le premier essai a trouvé un vrai échec, un test qui dépendait de la police de la machine (corrigé, toutes les lettres restent exigées) ; un test sauté exprès a bien rendu l'étape rouge ;
- passage 51168760559 : 3 fois sur 3, 33 réussis, 0 sauté, en 166, 131 (deux fichiers à la fois) et 167 secondes ; navigateur installé en 4 à 6 secondes.
