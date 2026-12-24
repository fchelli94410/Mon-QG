Verdict : pro

Lot A77q, 2e relecture indépendante (lead développeur senior et contrôle comptable), par l'agent a6830edbf6a70d896, différent de l'auteur (fil « Vérifier FCI et Chelsy 2025 »), de l'expert-comptable ab9be5c5e3e8c0ad8 et du 1er relecteur a1c588ce423f3bf87. Base a231bb76820750cd0d196ab90a270038f3675b1c, dernier commit de code relu 6f6520daf7d9ae5e0cfa1df4cfddb7ed2edb6e19 (3ff15c7a ne change que docs/essais). Lecture seule.

Fichiers changés : config/decisions-compta.json, docs (essais, lancements, lots), tests/regles-choix.json, et la liste PARTIES de tests/compta-lot51e.test.js. Aucun code de calcul changé, aucune donnée réelle.

1re relecture (a1c588ce423f3bf87) : « non » (1 GRAVE : essai « compte de destination absent » dit conforme alors qu'une perte sans destination part au 119 sans erreur ; 1 MOYEN : pas de panne pour « illisible » ; FAIBLE : panne qui supprimait la ligne de résultat, étiquette d'essai mélangée). Corrections faites et justes : essai passé à conforme false avec sa raison, manque écrit dans non_couvert ; refait : une perte sans compte de destination part au 119 sans erreur ; la configuration porte le 108 (api/_lmnp_pieces.js:105). La partie « illisible » a sa propre panne. La panne de la partie « 120 ou 129 » porte le résultat au 108000.

Pannes de tests/regles-choix.json essayées sur le vrai fichier, puis original remis et git status propre : JRN-9 (résultat au 108000), A77d fec-precedent-absent, A77d fec-precedent-illisible, A51m cas 1 (dest = '119000'). Les 4 tests sont verts sans la panne et rouges avec, sur une comparaison. Lancés : TZ=Europe/Paris node --test tests/compta-lot51e.test.js (10 réussis, 0 échec) et node scripts/controle-lot.mjs --fiche docs/lancements/LOT-A77q.json (fiche complète).

Réserves (FAIBLE) :
1. La source des deux choix ne dit pas « lu en partie », contrairement à la fiche (seul le rapport de l'expert le dit).
2. Les essais « repli _lmnp_pieces » et « première année » sont notés conforme true alors qu'ils restent en réserve.
3. non_couvert n'énumère pas « résultat nul » ni « report à nouveau (11) ».
4. Le mot « jamais recalculés » est gardé, faute d'un nouvel avis d'expert.

Le code n'applique pas encore tout le choix : perte sans destination portée au 119, apurement du 119, réserve légale, 120 ancien réuni avec celui de N-1, affectation absente du journal de l'étape 77. Tout cela est à régler avec a11.

Version relue en entier (HEAD au moment de la relecture : 6f6520daf7d9ae5e0cfa1df4cfddb7ed2edb6e19 plus le seul fichier docs/essais/LOT-A77q.json) : 3ff15c7a6fdc5366a5d1b3cc0f1cd97c6c82e882
