Verdict : pro

# Relecture du lot 52e-montants-essais

Relu : `38ab20b3aa3014194f16f28c0bea7f85e7731425..7f4216ca6794a62b60937983212f89a9fa8d9279`, par un agent indépendant (a7e55b2c3a015ecb2) qui n'a pas écrit le lot.

- GRAVE, MOYEN, FAIBLE : aucun au dernier passage.
- Premier passage (a8cbfdec11c08782a) : « non », cinq graves (essai sauté dont l'attendu avait changé, deux gardes sur un texte ou un montant en dur, deux totaux faux). Corrigés.
- Deuxième passage (a748ad15ff5bd7f8e) : « non », un grave (tests/d349-facture-repartie.test.js : la somme de trois parts n'était plus exacte, l'attendu négatif passait toujours). Corrigé ; la panne posée est de nouveau vue.
- Attendus négatifs : 25 653 couples de code changé et de fichier essayés, 4 558 détectés avant le lot, aucun ne passe après.
- 76 fichiers d'essais lancés avant et après avec le jeu inventé : 784 réussis, 0 échec, 76 sautés des deux côtés ; même code parcouru.
- Asserts : même nombre avant et après. Compte des restes : seulement en baisse.
- Non vérifié par le relecteur : les essais sautés avec le jeu inventé (lancés à part avec les vrais réglages, 0 échec), tests/ecrans-lot8.mjs (seules des marques de fin de ligne y changent).
- Dernier commit (61 marques « inventé » en fin de ligne) : relu à part par afd6cbd631299b871, « pro », aucune valeur ni texte changé.
- Limite : un montant absent des réglages n'est pas reconnu par le programme. L'étape 52 reste ouverte.
