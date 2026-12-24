Verdict : pro

Lot FCI-71b (étape 71, 24/12/2026) : libellé d'un compte absent du FEC de N-1, lu au grand livre de l'exercice rangé, ou, pour un compte créé par la configuration (attente, virement interne) seulement, libellé du plan comptable général d'une liste fermée de config.

Base : 60b6b9c54df5cd4683f4ec95642e81a144022df3
Relu : 81bf5f3b5808d4e3aa023c4ed6729b0790267ae4

## Première relecture (agent aa1391af, de la base à 5a0e859bd51cdf1fc9aa7f9b51011338fde4bbe7) : pro, 0 GRAVE
- MOYEN 1 : sources.gl citait un grand livre ignoré (autre version, sans totaux). Corrigé (4a53add9) : sources.gl = null dans ce cas, test ajouté.
- MOYEN 2 : la source PCG de config/journal-entites.json se dit elle-même à relire sur le texte officiel (site de l'ANC refusé depuis le cloud). Gardé et dit : libellés recoupés sur trois plans comptables publiés ; un seul compte réel concerné (FCI 471000) ; la forme reste un brouillard jamais transmissible. À relire sur le règlement ANC 2014-03 dès que le site est joignable.
- FAIBLE 2 : a_prouver non tableau sautait le contrôle des doubles. Corrigé : grand livre ignoré.
- FAIBLE gardés : texte « compte X imprimé deux fois » recopié du lecteur (constante partagée à faire) ; version forme-fec-3 réécrit une fois la forme LMNP, mêmes nombres ; pas de test du texte du libellé posé ; pas de test « grand livre perdu » ni de panne du seul jeu gl ; compte « __proto__ » perdu sans bruit.

## Deuxième relecture (agent ae0a5d21, de 5a0e859b à a7f9f7e2721e7a9a2543fe6c2f45588eaf2dd5e8) : pro, 0 GRAVE, 0 MOYEN
- Corrections justes ; empreinte, « déjà rangé », branche LMNP et panne de lecture inchangés ; aucune valeur déduite ; aucune donnée privée.
- FAIBLE : a_prouver null maintenant refusé (le lecteur écrit toujours un tableau) ; une base déjà rangée avec un grand livre refusé est réécrite une fois.

## Troisième relecture (agent acb79050, de a7f9f7e2721e7a9a2543fe6c2f45588eaf2dd5e8 à 81bf5f3b5808d4e3aa023c4ed6729b0790267ae4) : pro
- Seul changement de code : commentaire « // inventé » sur une date de test (contrôle des nombres avant la recette) ; essais remis sur b7753ad08367a241e6243cde9abf61dae5a81314 ; test 11/11.

Essais : docs/essais/LOT-FCI-71b.json (code b7753ad08367a241e6243cde9abf61dae5a81314). Tests : tests/fci-71b-libelles.test.js (11), tests/compta-fec-forme.test.js, 855 tests liés verts.
