# Lot huit-regles-1 : que devient chaque ancienne consigne de CLAUDE.md

Version d'avant : main aa8f2368. Les sections citées sont celles du nouveau `CLAUDE.md` ; les règles sont les 8 règles de Franck du 28/12/2026.

| N° | Ancienne ligne | Début de la consigne | Devient |
|---|---|---|---|
| 1 | 4 | Avant le premier code d'un nouveau lot : commiter seule la fiche `docs/lancements/LOT-<n>.… | gardée : « Un lot », points 1 et 3 |
| 2 | 5 | Avant de dire « fini » : champ `fin` dans `docs/lots/LOT-<n>.json` : chaque point de la de… | gardée : « Un lot », point 5 (`fin`) |
| 3 | 6 | Après la mise en ligne : regarder ce qui est écrit dans `controle_en_ligne`, sur les vraie… | gardée : « Mise en ligne », dernier point |
| 4 | 7 | Critères des trois rôles (lot criteres-1, 22/12/2026, même programme ; liste : `docs/lance… | fusionnée : « Un lot », renvois à MODELE.json et CRITERES.json, `tests_retires` |
| 5 | 8 | Un lot commencé avant n'est pas concerné : il a au moins un commit de code, pas encore en … | fusionnée : « Un lot », dernier point (fusionner, élargir la fiche) |
| 6 | 11 | Avant tout travail, charger le skill fabrication-appli (Skill tool) et l'appliquer, en par… | gardée : « Méthode et skills », point 1 |
| 7 | 14 | Règles revues par Franck le 22/12/2026 : `docs/REFERENCE.md` ; plan de travail (actions, «… | gardée : « Compta », point 2 |
| 8 | 15 | COMPTA = `docs/PLAN-RECONSTRUCTION.md` SEUL. Le lire en entier avant de toucher à un chiff… | gardée : « Compta », point 1 |
| 9 | 16 | ABANDONNÉS pour la compta (ordre de Franck du 18/12, ~1 080 anciennes règles) : `docs/CAHI… | gardée : « Compta », point 3 ; le test D72 est déjà écarté par la tête du plan |
| 10 | 17 | Pour la compta, les sections plus bas marquées « non compta » ne s'appliquent pas ; en cas… | retirée : plus de section « non compta » ; conflit réglé par la règle 8 et « Compta », point 2 |
| 11 | 18 | Compte rendu au coordinateur du projet, qui parle à Franck. Bloqué après avoir cherché par… | gardée : « Méthode et skills », dernier point ; blocage = règle 5 ; écart avec l'expert-comptable = règle 2 |
| 12 | 21 | Tout travail de code : d'abord le skill fabrication-appli de Franck, puis les skills Super… | fusionnée : « Méthode et skills », points 1 et 2 |
| 13 | 22 | En cas de conflit : fabrication-appli gagne sur quoi construire, budget, validations ; Sup… | gardée : « Méthode et skills », point 2, sous les 8 règles |
| 14 | 23 | Lot 15a (20/12/2026, bloqué par la recette, `scripts/controle-lot.mjs`, version prise sur … | gardée, raccourcie : « Un lot », points 4 et 5, dernier point ; `base` et `relu` définis au point 5 |
| 15 | 26 | Messages à Franck : 60 mots maximum, sauf s'il dit « détail » ; la réponse dans la premièr… | remplacée par la règle 1 |
| 16 | 27 | LISTE-100 n'est plus mise à jour ni figée (Franck 22/12/2026).… | remplacée par la règle 8 et « Compta », point 3 (LISTE-100 abandonnée) |
| 17 | 28 | Tout ce qui est indépendant avance en parallèle, dans la limite de ce qu'on peut relire ; … | remplacée par la règle 6 |
| 18 | 29 | Outil Mon QG nouveau invisible dans une session déjà ouverte (liste chargée à l'ouverture)… | gardée : « Code », dernier point |
| 19 | 32 | Vercel est GRATUIT (Hobby) depuis le 22/12/2026, décision de Franck : 0 €. Limites par 30 … | gardée : « Mise en ligne », point 4 ; formule payante = règle 5 |
| 20 | 33 | Une construction par heure au plus, une toutes les deux heures de 23 h à 7 h (22/12/2026, … | gardée : « Mise en ligne », point 3 ; le détail du 402 reste dans `scripts/cadence.mjs` |
| 21 | 34 | Panne en ligne : écrire la ligne « Urgence: <raison> » dans un commit du correctif, il par… | gardée : « Mise en ligne », point 3 |
| 22 | 35 | Documents, tests, fiches, scripts seulement : Vercel ne construit rien (réglage « Ignored … | gardée : « Mise en ligne », point 5 |
| 23 | 36 | Pendant le travail : commits et envois seulement sur la branche `claude/...` (seule main s… | gardée : « Mise en ligne », point 1 |
| 24 | 37 | Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 éch… | gardée : « Mise en ligne », points 1 et 3 |
| 25 | 38 | Plus aucune demande de « validé » à Franck avant une mise en ligne (ordre de Franck du 17/… | gardée : « Mise en ligne », point 1 ; règle 7 |
| 26 | 39 | Avant de pousser sur `recette` : vérifier qu'elle ne porte aucun commit d'un fil arrêté (e… | gardée : « Mise en ligne », point 2 |
| 27 | 40 | Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande… | gardée : « Mise en ligne », point 5 |
| 28 | 43 | Compta : la doc du lot = `docs/PLAN-RECONSTRUCTION.md` (section Avancement) + rapport d'ét… | remplacée par « Compta », point 1 (ligne dans le journal) et la règle 15 du plan |
| 29 | 44 | Règle de Franck du 22/12/2026 (remplace l'ancienne D35) : « Claude met à jour le cahier de… | remplacée par la règle 8 |
| 30 | 45 | Pourquoi : le 08/12, 108 changements étaient en ligne sans trace dans le cahier (DC33) ; l… | retirée : historique, sans consigne |
| 31 | 48 | Une demande est figée et listée avant tout code ; une remarque arrivée pendant le codage v… | gardée : « Méthode et skills », point 4 ; demande figée = « Un lot », point 1 |
| 32 | 49 | Les tests des calculs (argent réel, impôts, amortissements) sont écrits avant le code.… | remplacée par la règle 7 (test avant le code) |
| 33 | 50 | Un écran à la fois : jamais plusieurs agents en parallèle sur les mêmes fichiers.… | gardée : « Méthode et skills », point 4 |
| 34 | 51 | Relecture par un 2e agent selon le risque (consigne 19 du 22/12, remplace D87 sur ce point… | remplacée par la règle 7 et « Un lot », point 4 |
| 35 | 54 | Règle déjà écrite dans le skill fabrication-appli (section 6) : toute valeur affichée vien… | gardée : « Code », point 2 |
| 36 | 55 | Si la source manque ou est douteuse : « incomplet » ou « à vérifier », avec ce qu'il faut … | gardée : « Code », point 2, avec le mot de la règle 2 (« à prouver ») |
| 37 | 56 | Chaque consigne envoyée à un agent la recopie ; chaque relecture classe GRAVE toute valeur… | gardée : « Code », point 2, et « Un lot », point 4 (GRAVE) |
| 38 | 57 | Avant toute recherche sur Internet ou toute réponse sur un sujet déjà travaillé : lire d'a… | gardée : « Code », point 5 |
| 39 | 60 | Un chiffre = une source unique ; chaque écran la réutilise, jamais un nouveau calcul.… | gardée : « Code », point 3 |
| 40 | 61 | Test bloquant sur les vrais chiffres : l'appli refait 2025 et `npm test` échoue si un tota… | retirée : dit remplacé par le plan dans le titre de sa section ; le test, s'il existe, n'est pas touché par ce lot |
| 41 | 62 | Chaque robot prend l'année en paramètre ; un test le fait tourner sur une année close (le … | gardée : « Code », point 3 |
| 42 | 63 | Aucune valeur propre à Franck dans le code (prénom, sociétés, années, biens) : tout dans `… | gardée : « Code », point 1 |
| 43 | 64 | Les tests d'écran tournent en recette avec Chromium et bloquent la mise en ligne (tâche « … | gardée : « Code », point 4 |
| 44 | 65 | Aucun écran codé sans maquette validée par Franck.… | gardée : « Code », point 4 ; règle 5 (nouvel écran) |
| 45 | 66 | « Fini » seulement après lecture des journaux et preuve montrée sur ses vraies données en … | gardée : « Mise en ligne », dernier point ; règle 7 |
| 46 | 67 | (Supprimé le 22/12/2026 : mise à jour du cahier et de DECISIONS seulement quand une règle … | retirée : ligne déjà supprimée le 22/12/2026, doublon de la règle 8 |
| 47 | 70 | Avant d'ouvrir un site de Franck, par n'importe quel moyen (robot, script, Chrome, navigat… | gardée : « Avant d'ouvrir un site », point 1 |
| 48 | 71 | Trouvé = la lire, pas d'ouverture. `pc/factures.mjs` refuse seul d'ouvrir sans cette fiche… | gardée : « Avant d'ouvrir un site », points 1 et 2 ; bouton « Tester » : reste dit dans DECISIONS (D288) |
| 49 | 72 | Un chemin suivi sur un site est écrit dans le robot (`pc/`) dans le même lot (D287) : rejo… | gardée : « Avant d'ouvrir un site », point 3 |
| 50 | 75 | Dans le cloud (fil de projet compris), au début de tout travail sur le code : lancer `bash… | gardée : « Carte du code », point 1 |
| 51 | 76 | Ensuite, avant grep ou de lire des fichiers entiers : `codegraph explore "<noms ou questio… | gardée : « Carte du code », point 1 |
| 52 | 77 | Si le script échoue : dire lequel des deux manque et continuer avec grep. Jamais « install… | gardée : « Carte du code », point 2 |
