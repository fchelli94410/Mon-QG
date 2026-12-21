Verdict : pro

Relecture indépendante (3e) du lot base 3, plage 609e76c7ac333d627e28259b9fcdcf5932c82066..a828d062dd8a39c1187ec0f16663051087cbca64 (exports Abritel rangés en faits « abritel » par api/_faits.js, jeu par exercice de paiement comparé aux faits « fec », op POST plateformefaits&source=, chercher_base table « plateformes »). Lecture seule, essais hors dépôt (/tmp). Relecteur : agent ae03775d7976ca41b (n'a pas écrit le code).

Historique : relecture 1 (agent ae9b9d3f7ed1218e2) « non » : G1 nom de plateforme écrit dans api/compta.js et api/_outils_notes.js (test IND1) ; M1 règles de config absentes du jeu ; M2 lignes identiques d'un même export fondues ; M3 fichiers identiques font planter l'envoi ; M4 ligne sans date rejette tout l'export ; M5 hors exercice sans trace ; M6 incomplet non dit ; M7 mcp.js n'embarque pas la config. Tous corrigés (commit 3dd3f6be1735002907a68149d7221c7c0af25765). Relecture 2 (agent af27dae57e5ebfcb0) « pro » avec M-a devise hors du jeu, M-b q « abritel arles 2025 » = 0 € complet, M-c paiement + remboursement d'un même export mis à prouver, F-a sans date non dédoublonné : corrigés (a828d062).

Tests lancés par le relecteur : node --test tests/compta-faits-abritel.test.js tests/compta-faits.test.js tests/compta-faits-fec.test.js tests/compta-base.test.js tests/compta-intermediaires.test.js tests/vercel-embarque.test.js tests/independance.test.js tests/interdits.test.js : 124 réussis, 0 échec. Suite complète (auteur, TZ=Europe/Paris npm test sur a828d062) : 4 973 tests, 4 970 réussis, 0 échec, 3 sautés.

Vérifié : seul api/_faits.js écrit doc:/fait:/jeu:/fin: ; nom du voyageur et adresse jamais stockés (COLONNES) ; centimes entiers, erreur explicite si montant, date ou colonne illisible ; config lue par req sur sa ligne ; journal du robot sans montant ; 2e passage 0 téléchargement 0 écriture ; aucune valeur de l'utilisateur dans le code (biens et règle d'année en config) ; op réservée au robot ; vercel.json embarque lecteurs.json et intermediaires.json pour mcp.js.

GRAVE : 0.

MOYEN (au lot suivant) :
1. compta/faits/abritel.js:80-84 : ligne sans date vue d'abord dans l'export de l'an d'avant modifié plus tard, puis doublon dans l'export courant : jamais « à prouver ».
2. api/_compta_base.js:395 : paramètre bien inconnu (hors q) ou mois hors exercice = 0 € complet ; à refuser d'après jeu.config.proprietes.
3. api/_compta_base.js:388 : bien de la config sans ligne dans l'exercice refusé comme « mot non reconnu » (reconnaître sur jeu.config.proprietes).

FAIBLE : devise par défaut EUR dans le code (à mettre en config) ; hors_exercice compté avant dédoublonnage ; « incomplet » global à l'exercice et non au bien ; groupe mixte non testé ; section Avancement du plan à compléter pour la relecture 2.
