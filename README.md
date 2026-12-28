# Mon QG

Assistant personnel de Franck (iPhone + ordinateur) : tâches, rendez-vous, relances, dossiers, tri des mails, mémoire pour Claude, et quatre outils de comptabilité (LMNP, Perso/impôts, Chelsy Invest, FCI).

**Pour reprendre le projet, lire dans cet ordre :**
1. `docs/CARTOGRAPHIE.md` : la carte complète (architecture, écrans, modules, robots, outils Claude, variables, tests, risques connus, conventions).
   `docs/INDEX-FICHIERS.md` : à quoi sert chaque fichier non cité dans la carte (la carte + l'index couvrent tous les fichiers ; un test le vérifie).
   `docs/MATRICE-EXIGENCES.md` : matrice exigence → code → test des 77 exigences de la compta (un test vérifie qu'aucune ne manque et que chaque fichier cité existe) ; `docs/PLAN-TESTS-COMPTA.md` : plan de tests et de recette (étape 5 sur 10), validé le 05/12/2026. `docs/ETUDE-NUITEES.md` : étude de la meilleure méthode pour compter les nuits de courte durée, plateforme par plateforme (07/12/2026). `docs/ETUDE-MARCHE-RAPPROCHEMENT.md` : comparaison sourcée du fonctionnement de Pennylane, Indy, Tiime et Qonto (règles MAR1-MAR8, D291) ; `docs/ETUDE-TIIME.md` : comment récupérer les factures reçues par Tiime, la plateforme agréée de FCI (07/12/2026). `docs/LISTE-100.md` : liste figée des points restants pour finir l'application à 100 % (07/12/2026). `docs/POINT-ETAPE.md` : où on en est et ordre de travail, un sujet à la fois (07/12/2026). `docs/AUDIT-COLLECTE-2026-12-07.md` : audit V9, qui récupère chaque donnée et les trous à boucher (07/12/2026).
   `docs/AUDIT-FAILLES.md` : la liste des failles connues, par classe, reliées aux exigences ; `node scripts/compteur-failles.mjs` donne le compteur (objectif 0).
   `docs/INDEX-DOCUMENTS.md` : chaque document, son rôle, son état, et ce qui remplace les archives (`docs/archives/`) ; un test le vérifie.
2. `docs/REGLES.md` : **les règles en vigueur et celles remplacées** (la plus récente gagne). À mettre à jour à chaque nouvelle règle, après avoir cherché l'ancienne partout.
3. `docs/CAHIER-DES-CHARGES-AGENDA.md` : les exigences numérotées de l'organisation (validé le 07/12/2026, v1.5 le 08/12/2026 avec la maquette v4 ; l'ancien cahier est dans `docs/archives/`) ; plan de code de la maquette v4 en 9 lots : `docs/PLAN-V4-AGENDA.md` ; demande « Résumé + 8 jours » et préparation des rendez-vous (DC09, DC10, 09/12/2026) : `docs/DC-TRELLO.md`. Dernier audit : `docs/AUDIT-2026-12-03.md`.
4. `docs/REFONTE-PHASE1.md` et `docs/schema-coeur.sql` : plan de migration et base du cœur ; `docs/schema-memoire.sql` : table de la mémoire ; `docs/schema-memoire-vraie.sql` et `docs/index-memoire-vraie.sql` : les mêmes tables et index lus dans la vraie base, pour l'essai d'allègement ; `docs/fonctions-memoire.sql` : fonctions SQL de la mémoire. `docs/schema-compta-journal.sql` : journal de banque de la compta en ajout seul (plan de reconstruction, étape 2B). `docs/schema-compta-faits.sql` : faits prouvés de la compta en ajout seul (plan de la base v4, pas encore appliqué ; aujourd'hui `api/_faits.js` range dans qg_etat).
5. `docs/BONNES-PRATIQUES.md` : étude des bonnes pratiques de A à Z (conforme / écart / non concerné, avec preuves).
6. `docs/CONFIGURATION.md` : les biens, sociétés et chiffres sont dans `config/*.json`, jamais dans le code.
7. **Compta (18/12/2026) : `docs/PLAN-RECONSTRUCTION.md` est la seule référence** (travaux passés, lot par lot : `docs/PLAN-RECONSTRUCTION-AVANCEMENT.md`) ; les documents compta ci-dessous sont abandonnés (ordre de Franck), gardés pour l'historique. Ancienne organisation : un document par niveau : cadrage, cahier des charges, décisions (ci-dessous) ; les anciens plans sont dans `docs/archives/`.
7 bis. `docs/REFERENCE.md` : règles compta revues par Franck le 22/12/2026, copie sans montants. `docs/FEUILLE-DE-ROUTE.md` : plan de travail compta (actions, « fini quand », dates prévues), copie sans montants de la feuille tenue hors dépôt ; `docs/TABLEAU-PRO.md` : tableau « travail pro » (17 métriques, dont la 17 : durée des robots sous plafond, `scripts/tableau-pro.mjs`, demande de Franck du 21/12/2026).
8. `docs/CAHIER-DES-CHARGES-COMPTA.md` : ancien cahier des charges de la compta, REMPLACÉ le 18/12/2026 par `docs/PLAN-RECONSTRUCTION.md`.
   `docs/SPECIFICATIONS-COMPTA.md` : spécifications fonctionnelles de la compta (étape 3 sur 10 : écrans, feuille de contrôle, règles de calcul, cas particuliers), validées le 05/12/2026.
   `docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md` : spécifications techniques de la compta (étape 4 sur 10 : données, verrou, robots, sécurité), validées le 05/12/2026.
   `docs/CADRAGE-COMPTA.md` : note de cadrage de la compta (étape 1 sur 10), validée le 05/12/2026 ; `docs/DECISIONS.md` : registre des décisions, contradictions à trancher et état de chaque document.
   `docs/CADRAGE-AGENDA.md` : note de cadrage de l'organisation (tâches, relances, agenda ; étape 1 sur 10), validée le 07/12/2026 ; `docs/CAHIER-DES-CHARGES-AGENDA.md` : cahier des charges de l'organisation (étape 2), validé le 07/12/2026 ; `docs/SPECIFICATIONS-AGENDA.md` : spécifications fonctionnelles (étape 3), validées le 07/12/2026 ; `docs/SPECIFICATIONS-TECHNIQUES-AGENDA.md` : spécifications techniques (étape 4), validées le 07/12/2026 ; `docs/PLAN-TESTS-AGENDA.md` : plan de tests et de recette (étape 5), v1.0 validé le 07/12/2026 ; `docs/MATRICE-EXIGENCES-AGENDA.md` : matrice exigence → code → test des 80 exigences de l'organisation (un test vérifie qu'aucune ne manque) ; `docs/DECISIONS-AGENDA.md` : registre des décisions de l'organisation.
   `docs/PLAN-B-DECLARATIONS.md` : plan B, déposer chaque déclaration à la main sans Mon QG (export « plan B », `node scripts/plan-b.mjs`).

## Démarrage rapide
- Installer : `npm install`
- Tester : `npm test` (rapide : `TZ=Europe/Paris node --test --test-concurrency=1 tests/*.test.js`). Zéro échec exigé avant toute mise en ligne.
- Mettre en ligne : push sur `main` → déploiement Vercel automatique (projet `mon-qg`).
- Variables d'environnement : liste des noms dans `docs/CARTOGRAPHIE.md` §7 (à définir sur Vercel, jamais dans le code).

## Règles qui ne se négocient pas
- Rien ne se supprime ; seul Franck envoie un mail, supprime ou paie (brouillons Outlook uniquement).
- Une seule porte d'écriture pour les tâches et relances (`api/_coeur/index.js`).
- Règles écrites une fois, sans IA, testées. L'IA propose, une règle fixe écrit.
- En cas de désaccord entre un relevé bancaire et une pièce, le relevé fait foi ; doute = question à Franck.
- Un document n'est « reçu » que s'il existe réellement dans OneDrive.
- Zéro écart : un chiffre qui ne tombe pas juste est signalé ; un écart n'est accepté qu'avec sa cause écrite (`config/commun.json`).
- Biens et chiffres = configuration (`config/`), jamais du code : un test refuse un nom de bien ou un montant écrit en dur.
