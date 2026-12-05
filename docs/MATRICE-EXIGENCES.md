# Matrice exigences → tests (version 1, 04/12/2026)

Source : Doc « Étude zéro faille - outil compta Mon QG » (claude.ai), section « Liste de ce que l'outil doit faire ». Objectif de Franck : suivre 100 % des documents, calculer à 100 %, afficher les bons chiffres à 100 %, aider à faire les 4 déclarations annuelles (LMNP, impôts personnels, FCI, Chelsy Invest) sans expert-comptable.
État : `fait`, `partiel`, `manque`. La colonne « Tests existants » ne cite que des fichiers qui existent (vérifié par `tests/matrice.test.js`). Un `manque` sans test est normal : le test d'acceptation à écrire est donné.

| N° | Exigence | État | Tests existants | Test d'acceptation à écrire |
| --- | --- | --- | --- | --- |
| L1 | Liasse LMNP : 2033 A à D, 2031, 2031 bis et suite, suivi 39 C (2033-E seulement au-dessus de 152 500 €, règle testée dans tests/regime.test.js) | fait | tests/lmnp.mjs, tests/declaration-lmnp.test.js | relecture case par case de 2026 par l'expert (répartition 39 C par bien au prorata à confirmer) |
| L2 | Recouper chaque année la liasse avec la plaquette du cabinet | partiel | tests/lmnp.mjs | même recoupement pour 2026 |
| L3 | Reports mis à jour après toute correction de liasse | fait | tests/ecarts-2025.test.js, tests/copie-test.test.js | refuser une copie de test différente du registre réel |
| L4 | Règles de la loi de finances 2027 (amortissement, micro-BIC) | fait | tests/loi-finances.test.js | valeurs datées et sourcées, alerte au vote |
| P1 | Impôt du foyer (2042, 2042 C PRO) | fait | tests/perso.mjs | avis 2025 rejoué depuis les cases de la 2042 déposée : revenu 24 741 €, impôt 1 203 € ; 0 € après Pinel |
| P2 | Revenus fonciers (2044) | fait | tests/foncier.test.js | même contrôle sur la 2044 2026 (montants par immeuble à saisir) |
| P3 | Comparer chaque case N-1 et N, signaler toute case disparue | fait | tests/comparer-cases.test.js | même contrôle pour la 2031/2033 du LMNP et les liasses des sociétés |
| P4 | DRI (revenus des indépendants) et 3916 (comptes à l'étranger) | fait | tests/dri3916.test.js | DSEC 2026 à remplir dès la fiche de paie et les cotisations FCI de décembre |
| F1 | Comptabilité à partie double de FCI | fait | tests/liasse-is.test.js, tests/ecritures.test.js | écritures passées par l'outil (à-nouveaux, affectation, FEC, liasse) ; opérations 2026 réelles lues sur les relevés de tous les comptes (A17, A18) |
| F2 | Liasse FCI : 2033 A à D, F et G, 2065, 2065 bis et ter (2033-E seulement au-dessus de 152 500 €) | fait | tests/liasse-is.test.js | liasse 2025 refaite : résultat comptable −41 422 €, fiscal −31 825 € |
| F3 | IS et report des déficits FCI | fait | tests/fci.test.js, tests/audit-calculs-0412.test.js | |
| C1 | Comptabilité à partie double de Chelsy Invest | fait | tests/liasse-is.test.js, tests/ecritures.test.js | écritures passées par l'outil (à-nouveaux, affectation, FEC, liasse) ; opérations 2026 réelles lues sur les relevés (A17, A18) |
| C2 | Liasse de Chelsy et solde d'IS | fait | tests/liasse-is.test.js | liasses 2024 et 2025 refaites : résultat 4 349 €, fiscal −226 € |
| C3 | Quotes-parts des SCI détenues, traitées depuis leurs comptes | fait | tests/participations.test.js | résultat de chaque SCI × parts détenues (config sci2025) = liasse 2025 déposée |
| T1 | Date limite de chaque déclaration, rappel automatique | fait | tests/calendrier.test.js | calendrier testé contre impots.gouv.fr |
| T2 | Règles fiscales avec source et date de contrôle | fait | tests/veille.test.js | échoue si la valeur de l'année est absente ou non contrôlée |
| T3 | Écran de contrôle avant dépôt : ce qui a changé depuis l'an dernier | fait | tests/avant-depot.test.js | écran validé par Franck le 05/12/2026 |
| T4 | Dépôt gratuit en ligne de la liasse : écran qui donne chaque chiffre case par case (choix de Franck, 05/12) | fait | tests/liasse-is.test.js, tests/liasse-lmnp-2025.test.js | chaque case des 2033, 2031 et 2065 de 2025 est sortie et égale à la liasse déposée |
| T8 | Contrôle du plafond du réel simplifié (dépôt gratuit possible) | fait | tests/regime.test.js | chiffre d'affaires aux bornes : 80 %, plafond, plafond + 1 € |
| T5 | Restauration de la sauvegarde testée | fait | tests/restauration.test.js | restaurer dans une base vide et comparer |
| T6 | Aucun test ne s'appuie sur un chiffre périmé | fait | tests/ecarts-2025.test.js, tests/copie-test.test.js | même preuve que L3 (fait) |
| T7 | Double lecture de tout chiffre tiré d'un scan avant de l'enregistrer | fait | tests/double-lecture.test.js | |
