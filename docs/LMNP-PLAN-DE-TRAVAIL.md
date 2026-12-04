# Plan de travail — Outil LMNP autonome (suivi tenu à jour à chaque étape)

Dernière mise à jour : 04/12/2026. Règle : ce fichier et la fiche Notion « Outils Gestion LMNP » sont mis à jour à chaque étape, et lus avant toute réponse sur l'avancement.

| # | Livrable | Statut | Preuve |
|---|----------|--------|--------|
| 1 | Audit complet (fonctionnel + code) | FAIT | docs/LMNP-JOURNAL-DE-PROJET.md |
| 2 | Cahier des charges (règles R1–R10, catalogue A–H) | FAIT | docs/LMNP-CAHIER-DES-CHARGES.md + artefact Docs |
| 3 | Preuve du pointage bancaire (fin des 9 faux « reçu sans preuve ») | EN LIGNE | main 352e9a5 |
| 4 | Registre des points réglés + filtre des constats | EN LIGNE | main 352e9a5 |
| 5 | Second moteur de calcul, doublons, recette sur deux biens, double amortissement | EN LIGNE | main 352e9a5 |
| 6 | Questions déjà tranchées jamais posées | EN LIGNE | main 352e9a5 |
| 7 | Correctif délai dépassé de la recherche partout | EN LIGNE, vérifié en réel (281 cases, 0 anomalie) | main 030b29b |
| 8 | Provision 2025 de 1 032 € (grand livre, compte 408100) | PRÊT, PAS EN LIGNE | commit local 5c2c8ae |
| 9 | Registre alimenté seul depuis les fiches Notion « RÉGLÉ » | PRÊT, PAS EN LIGNE | commit local 7fb83f9 |
| 10 | Autocontrôle FCI, Chelsy Invest, perso (+ erreurs de recherche visibles) | EN COURS (code écrit, tests et affichage à faire) | modifs locales |
| 11 | Alerte rouge à l'écran FCI, Chelsy, perso | À FAIRE | public/gestion.js |
| 12 | Tests de non-régression de chaque incident passé | À FAIRE | tests/ |
| 13 | Mise en ligne des étapes 8 à 12 + vérification en réel | À FAIRE (accord de Franck pour chaque envoi en production) | Vercel |

| 14 | Questions de l'accueil : guichet unique (entrées : cœur, robots, Coach du matin, fiches, Claude, ancien Coach Notion ; contrôles : journal, fiche « RÉGLÉ », mail / tâche du même fil, doublons) — une seule question claire à la fois | EN LIGNE 04/12 | api/_coeur/guichet.js, tests/guichet.test.js |

Tests : 480 verts (npm test). Critère de fin : autocontrôle vert en réel pour LMNP, FCI, Chelsy et perso, tests verts, documentation à jour, tout enregistré dans Notion.
