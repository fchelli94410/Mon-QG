# Index des documents de Mon QG

À jour du 05/12/2026 (exigence DOC1 du cahier des charges compta). Un document par ligne : à quoi il sert, son état,
et ce qui le remplace s'il est archivé. `tests/cartographie.test.js` échoue si un fichier de `docs/` ou de
`docs/archives/` manque ici, si une ligne désigne un fichier disparu, ou si une archive n'a pas sa mention « remplacé par ».

**Compta : un document par niveau.** Cadrage → `CADRAGE-COMPTA.md` ; exigences → `CAHIER-DES-CHARGES-COMPTA.md` ;
spécifications → `SPECIFICATIONS-COMPTA.md` (fonctionnelles) et `SPECIFICATIONS-TECHNIQUES-COMPTA.md` ;
décisions → `DECISIONS.md` ; règles → `REGLES.md` ; failles → `AUDIT-FAILLES.md` ; tests → `PLAN-TESTS-COMPTA.md` et sa matrice `MATRICE-EXIGENCES.md`.

## Documents en vigueur

| Fichier | Rôle | État |
|---|---|---|
| `docs/PLAN-RECONSTRUCTION.md` | SEULE référence compta depuis le 18/12/2026 (ordre de Franck) : règles, étapes 0 à 8, juges extérieurs | en vigueur (v2 du 18/12/2026) |
| `docs/PLAN-RECONSTRUCTION-AVANCEMENT.md` | Journal des travaux du plan, lot par lot (sorti du plan le 28/12/2026) : y chercher un mot, chaque lot compta y ajoute une ligne à la fin | tenu à jour |
| `docs/CADRAGE-COMPTA.md` | Note de cadrage de la compta (étape 1 sur 10) : objectif, périmètre, « terminé », planning, risques | validée le 05/12/2026, figée |
| `docs/REFERENCE.md` | Règles compta revues par Franck le 22/12/2026, copie sans montants (`scripts/feuille-de-route.mjs`) ; en cas de conflit avec le plan, l'ordre écrit le plus récent de Franck gagne | en vigueur (22/12/2026) |
| `docs/FEUILLE-DE-ROUTE.md` | Plan de travail compta (actions numérotées, « fini quand », état, date prévue), copie sans montants (`scripts/feuille-de-route.mjs`) | en vigueur (21/12/2026) |
| `docs/TABLEAU-PRO.md` | Tableau « travail pro » : 17 métriques vertes ou rouges avec valeur, source et raison (`scripts/tableau-pro.mjs`) | en vigueur (21/12/2026), généré |
| `docs/CAHIER-DES-CHARGES-COMPTA.md` | Cahier des charges de la compta (étape 2 sur 10) : 77 exigences numérotées et priorisées | remplacé le 18/12/2026 par `PLAN-RECONSTRUCTION.md` |
| `docs/SPECIFICATIONS-COMPTA.md` | Spécifications fonctionnelles de la compta (étape 3 sur 10) : écrans, feuille de contrôle, règles de calcul, cas particuliers, alertes | v1.0 validée le 05/12/2026, figée |
| `docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md` | Spécifications techniques de la compta (étape 4 sur 10) : données, verrou des écritures, feuille de contrôle, robots, sécurité, conservation | v1.0 validée le 05/12/2026, figée |
| `docs/DECISIONS.md` | Registre des décisions, contradictions à trancher et état de chaque document | en vigueur |
| `docs/REGLES.md` | Registre des règles en vigueur et remplacées (C1 à C18) | en vigueur |
| `docs/PLAN-B-DECLARATIONS.md` | Plan B (FC4) : déposer chaque déclaration à la main sans Mon QG, avec l'export « plan B » et les pièces ; ce qui reste à vérifier | en vigueur (06/12/2026) |
| `docs/MATRICE-EXIGENCES.md` | Matrice exigence → code → test des 77 exigences (lue par les tests) | v2 du 05/12/2026, à jour à chaque lot |
| `docs/PLAN-TESTS-COMPTA.md` | Plan de tests et de recette de la compta (étape 5 sur 10) : niveaux, règles, tests par lot, scénario de recette | v1.0 validé le 05/12/2026, figé |
| `docs/AUDIT-FAILLES.md` | Failles connues par classe, compteur (objectif 0) | annexe du plan de tests |
| `docs/CARTOGRAPHIE.md` | Carte complète de l'application (écrans, modules, robots, outils Claude, variables) | en vigueur ; carte de la compta au § 4.11 |
| `docs/INDEX-FICHIERS.md` | Rôle de chaque fichier de code non cité dans la carte | en vigueur |
| `docs/INDEX-DOCUMENTS.md` | Ce fichier : rôle et état de chaque document | en vigueur |
| `docs/CONFIGURATION.md` | Biens, sociétés et chiffres en `config/*.json`, jamais dans le code | en vigueur |
| `docs/BONNES-PRATIQUES.md` | Étude des bonnes pratiques, conforme / écart avec preuves | en vigueur ; reprise à l'étape 4 |
| `docs/CADRAGE-AGENDA.md` | Note de cadrage de l'organisation (tâches, relances, agenda ; étape 1 sur 10) : objectif, périmètre, « terminé », planning, risques | v1.0 validée le 07/12/2026, figée |
| `docs/CAHIER-DES-CHARGES-AGENDA.md` | Cahier des charges de l’organisation (étape 2 sur 10) : 137 exigences numérotées et priorisées (dont 11 gardées, 2 ajoutées par DC01, 5 par DC04, 2 par DC06, 7 par DC07, IDE1 par DC08, MAI4 et MAI5 le 09/12, 25 par DC09, 12 par DC10, 3 par la découpe de TAC8), 4 ratés réels de relances | v1.0 validée le 07/12/2026, figée ; v1.5 (DC07, maquette v4) validée le 08/12/2026 ; v1.7 (DC09, DC10) validée le 09/12/2026, v1.8 après relecture |
| `docs/SPECIFICATIONS-AGENDA.md` | Spécifications fonctionnelles de l’organisation (étape 3 sur 10) : comparatif du marché, écrans, règles de calcul, cas particuliers, maquettes, table de passage de REGLES.md | v1.0 validée (07/12/2026) |
| `docs/SPECIFICATIONS-TECHNIQUES-AGENDA.md` | Spécifications techniques de l’organisation (étape 4 sur 10) : données, fuseau, relances, questions, écrans, robots, sécurité et coûts, retraits, lots | v1.0 validée (07/12/2026) |
| `docs/PLAN-V4-AGENDA.md` | Plan de code de la maquette v4 de l’organisation, en 9 lots (lot 0 = fusion de l’écran 2 et « Annuler » 4 s ; lot 1 = accueil) | du 08/12/2026, suit le cahier v1.5 |
| `docs/DC-TRELLO.md` | Demande de Franck du 09/12/2026 (vue « Résumé + 8 jours glissants » façon Trello, fiche remplie par Claude) et sa décision sur les rendez-vous, source de DC09 et DC10 ; captures dans `docs/captures-dc-trello/` (5 du tableau Trello de Franck, 4 de la maquette web validée le 09/12) | en vigueur (09/12/2026), source des exigences ECR21 à ECR42, TAC11 à TAC13, AGE6 à AGE17 |
| `docs/PLAN-TESTS-AGENDA.md` | Plan de tests et de recette de l’organisation (étape 5 sur 10) : niveaux, règles, critères des lots, un test par exigence (80), scénario de recette, planning rechiffré, points ouverts | v1.0 validé le 07/12/2026 |
| `docs/MATRICE-EXIGENCES-AGENDA.md` | Matrice exigence → code → test des 137 exigences de l’organisation, avec la colonne Réel (lue par `tests/matrice-agenda.test.js`) | v1 du 07/12/2026, à jour à chaque point du lot |
| `docs/AUDIT-ECRANS-AGENDA-2026-12-14.md` | Audit noté (forme et fond, sur 10) des 5 écrans organisation de l’ordinateur, comparatif sourcé des meilleures applis et 32 corrections (décision C122) | en vigueur |
| `docs/AUDIT-ECRANS-TELEPHONE-2026-12-14.md` | Audit noté (forme et fond, sur 10) des écrans organisation de l’iPhone, comparatif sourcé, 16 corrections et maquette de la page des jours (décision C123, faites le 14/12) | en vigueur |
| `docs/DECISIONS-AGENDA.md` | Registre des décisions de l'organisation (G01 à G61, C01 à C10) | en vigueur |
| `docs/REFONTE-PHASE1.md` | Plan de migration vers le cœur Supabase (26/11) | historique de la refonte |
| `docs/schema-coeur.sql` | Structure du cœur des données Supabase | en vigueur |
| `docs/schema-compta-journal.sql` | Journal de banque de la compta, tables en ajout seul (plan de reconstruction, étape 2B, 18/12/2026) | en vigueur |
| `docs/schema-compta-faits.sql` | Faits prouvés de la compta, 6 tables en ajout seul + vues (plan de la base v4, lot base 1, 20/12/2026) | proposé, pas appliqué |
| `docs/schema-memoire.sql` | Table de la mémoire | en vigueur |
| `docs/schema-memoire-vraie.sql` | Tables mémoire et discussions lues dans la vraie base le 23/12/2026, pour la base d'essai | en vigueur |
| `docs/index-memoire-vraie.sql` | Index de la mémoire lus dans la vraie base le 23/12/2026, pour la base d'essai | en vigueur |
| `docs/fonctions-memoire.sql` | Fonctions SQL de la mémoire | en vigueur |
| `docs/LMNP-GUIDE-EXPLOITATION.md` | Guide d'exploitation de l'outil LMNP (tests, commandes) | en partie périmé ; remplacé à l'étape 10 |
| `docs/PROMPT-CADRAGE-COMPTA.md` | Consigne de la méthode compta en 10 étapes | en vigueur |
| `docs/ETUDE-TIIME.md` | Étude : récupérer les factures reçues par Tiime (plateforme agréée de FCI, offre gratuite), avec sources | en vigueur |
| `docs/ETUDE-MARCHE-RAPPROCHEMENT.md` | Étude du 15/12 : fonctionnement de Pennylane, Indy, Tiime et Qonto (rapprochement, pièces, doublons, factures dues, relances, clic), sources officielles ; règles MAR1-MAR8 (D291) | en vigueur |
| `docs/ETUDE-NUITEES.md` | Étude des meilleures méthodes pour compter les nuits de courte durée (Booking, Airbnb, Abritel, Smoobu, Cleerz, DAC7), avec sources | en vigueur |
| `docs/LISTE-100.md` | Liste figée des points restants pour finir l'application à 100 % (rien n'est ajouté sans Franck) | en vigueur |
| `docs/POINT-ETAPE.md` | Où on en est, nouvelle façon de travailler (un sujet à la fois), ordre des sujets | en vigueur |
| `docs/AUDIT-COLLECTE-2026-12-07.md` | Audit de collecte (V9) : pour chaque exigence, qui récupère chaque donnée, avec la preuve dans le code, et les trous classés par gravité | en vigueur |
| `docs/PROMPT-REFONTE-AGENDA.md` | Prompt de départ de la refonte de l'organisation (agenda, tâches, relances) dans une discussion à part | en vigueur |
| `docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md` | Analyse du prompt de collecte contre le cahier (06/12) : couverture, 5 questions, demandes de changement DC5 à DC15 | en vigueur |
| `docs/AUDIT-CONNEXION-SITES-2026-12-06.md` | Connexion automatique aux sites : méthodes existantes (facture par mail, vrai Chrome piloté, coffre Windows, TOTP, woob, invoice-collector) et méthode proposée (DC20) | en vigueur |
| `docs/PROMPT-COLLECTE-CORRIGE-2026-12-06.md` | Prompt de collecte corrigé, à recoller dans Claude Chat (06/12) | en vigueur |
| `docs/PROMPT-VERITE-CORRIGE-2026-12-06.md` | Prompt « outil sûr à 100 % » corrigé contre le cahier (V1 à V8, DC17 à DC19), à recoller dans Claude Chat (06/12) | en vigueur |
| `docs/PROMPT-FERMETURE-AUTO.md` | Consigne de session : fermeture automatique des attentes (04/12) | à usage unique |
| `docs/PROMPT-TEST-ECRAN.md` | Consigne de session : tester Mon QG à l'écran comme Franck | à usage unique |
| `docs/AUDIT-2026-12-03.md` | Audit de cohérence du 03/12 | historique |
| `docs/AUDIT-COMPTA-2026-12-05.md` | Audit de la compta du 05/12 | historique (preuve), annexe du plan de tests |

## Archives

| Fichier | Rôle | Remplacé par |
|---|---|---|
| `docs/archives/LMNP-CAHIER-DES-CHARGES.md` | Ancien cahier des charges LMNP (03/12) | `CAHIER-DES-CHARGES-COMPTA.md` v2 |
| `docs/archives/PLAN-COLLECTE-SANS-TROU.md` | Plan de la collecte sans trou (05/12) | `CAHIER-DES-CHARGES-COMPTA.md` v2 (COL, annexe A) |
| `docs/archives/LMNP-PLAN-DE-TRAVAIL.md` | Ancien plan de travail LMNP (04/12) | `CADRAGE-COMPTA.md` et `CAHIER-DES-CHARGES-COMPTA.md` v2 |
| `docs/archives/LMNP-PLAN-V2.md` | Ancien plan LMNP v2 (03/12) | `CADRAGE-COMPTA.md` et `CAHIER-DES-CHARGES-COMPTA.md` v2 |
| `docs/archives/LMNP-JOURNAL-DE-PROJET.md` | Ancien journal du projet LMNP | `DECISIONS.md` et `CADRAGE-COMPTA.md` § 0 |
| `docs/archives/CAHIER-DES-CHARGES.md` | Ancien cahier des charges de la refonte (26/11), organisation | `CAHIER-DES-CHARGES-AGENDA.md` v1.0 (et étape 4 pour la technique) |
| `docs/archives/ETAT-DES-LIEUX.md` | État des lieux et preuves 2025 (05/12) | `CADRAGE-COMPTA.md` § 0 |
