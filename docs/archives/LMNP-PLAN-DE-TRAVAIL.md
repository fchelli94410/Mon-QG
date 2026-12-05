> **Archivé le 05/12/2026 — remplacé par `docs/CADRAGE-COMPTA.md` (planning) et `docs/CAHIER-DES-CHARGES-COMPTA.md` v2 (ordre de travail).** Gardé pour l'historique ; ne plus le suivre.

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
| 8 | Provision 2025 de 1 032 € (grand livre, compte 408100) | EN LIGNE | main 5c2c8ae |
| 9 | Registre alimenté seul depuis les fiches Notion « RÉGLÉ » | EN LIGNE | main 7fb83f9 |
| 10 | Autocontrôle FCI, Chelsy Invest, perso (+ erreurs de recherche visibles) | EN COURS (code écrit, tests et affichage à faire) | modifs locales |
| 11 | Alerte rouge à l'écran FCI, Chelsy, perso | À FAIRE | public/gestion.js |
| 12 | Tests de non-régression de chaque incident passé | FAIT (04/12) | tests/garde-fous.test.js (liste INCIDENTS) |
| 13 | Mise en ligne des étapes 8 à 12 + vérification en réel | À FAIRE (accord de Franck pour chaque envoi en production) | Vercel |

| 14 | Questions de l'accueil : guichet unique (entrées : cœur, robots, Coach du matin, fiches, Claude, ancien Coach Notion ; contrôles : journal, fiche « RÉGLÉ », mail / tâche du même fil, doublons) — une seule question claire à la fois | EN LIGNE 04/12 | api/_coeur/guichet.js, tests/guichet.test.js |

| 15 | Biens, sociétés et chiffres en configuration (`config/*.json`), mêmes résultats avant et après | FAIT (04/12) | docs/CONFIGURATION.md, tests/config.test.js |
| 16 | Zéro écart : plus de tolérance d'1 € (chiffres communs, bilan FCI) ; écart accepté seulement avec sa cause écrite | FAIT (04/12) | api/_commun.js, config/commun.json |
| 17 | Index de la mémoire : fin de la coupure 57014 ; schéma `qg_memoire` écrit | FAIT (04/12) | api/_souvenirs.js, docs/schema-memoire.sql |
| 18 | Étude des bonnes pratiques (40 conformes, 10 écarts, 1 non concerné) | FAIT (04/12) | docs/BONNES-PRATIQUES.md |
| 19 | Écarts restants : sauvegarde Supabase, suppression de `code/pb/` (accord de Franck), limite d'essais de connexion, alerte robot, découpe de mcp.js et _tri.js, linter | À FAIRE | docs/BONNES-PRATIQUES.md §Bilan |

Tests : 508 verts (npm test). Critère de fin : autocontrôle vert en réel pour LMNP, FCI, Chelsy et perso, tests verts, documentation à jour, tout enregistré dans Notion.
