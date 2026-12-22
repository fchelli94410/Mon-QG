Verdict : pro

Lot A24a1 (action 24, premier morceau) : intérêts des prêts courus au 31/12, compte 1648, rangés à part, toujours « à prouver ».
Base : 07d5ce488e6e85bae39c2ecf2e56d9ebe6fa62fa
Relu : 4fc0b12533bdefceff05e3d1b0c0e5cc6f27378a

Avant le code : liste plus large refusée deux fois (agents a6070b46ca7dcc9c4 et aa02b8c8279ab286e, sans point grave) ; ouverture et preuve par le prélèvement en banque mises de côté ; liste réduite relue « pro » par l'agent a4dcfc01cf7cec072. Numéro de compte vérifié sur les textes de l'ANC par l'agent ab3a1ca684b648eeb : 1648, PCG art. 1121-1, exercices ouverts à compter du 01/01/2025 (règlement ANC n° 2022-06, en-tête ; l'article de date d'effet n'a pas été lu lui-même) ; 16884 avant (plan de comptes 2024, art. 932-1).

1re relecture (agent a59a3c03e019e3018, jusqu'à 881b3d831db2726e0771209746c97326472caa09) : pro, 0 GRAVE. MOYEN : total à 0 quand rien n'est lu, franchise capitalisée en fin de tableau dite « rien à courir ». Les deux sont corrigés avec leur test ; choix comptable complété (différés, capitalisés, limites).
2e relecture (agent a006eec176f3707ba, jusqu'à 85cf72d30e06d14a66de74cfe13f31c5ef8e2e4d) : pro, 0 GRAVE, 0 MOYEN.
Dernier commit (commentaires « // inventé » seulement, agent a65037cfef5731552) : pro, aucun code changé.
Fusion de la branche recette (agent a459b2eb8c22e27ed, jusqu'au SHA relu) : pro, 0 GRAVE, 0 MOYEN ; suite entière relancée sur la fusion : 0 échec.
Choix lmnp-interets-courus : pro (expert-comptable, agent a59a3c03e019e3018 ; texte complété confirmé par agent a006eec176f3707ba)

FAIBLE gardés, dits : complétude du FEC jamais prouvée (cause « fec-non-complet » toujours présente) ; la règle écrite ne cite pas les différés LCL encore dus ni les frais CA possibles, que le code signale ; les écritures produites n'ont pas l'extourne d'ouverture et ne sont ajoutées à aucun résultat ; api/_lmnp_liasse.js (ancien écran) corrigé sans test propre ; api/_lmnp_cloture.js (ancienne clôture) utilise encore 168800.
Contrôles : suite entière à 0 échec (2247 + 2129 + 2306), types et eslint sans erreur ; essai sur de vraies lignes de tableaux hors dépôt égal au calcul à la main, au centime.
