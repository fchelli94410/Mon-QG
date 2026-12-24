# Mon QG : règles pour Claude

## En tête : VÉRIFIER AVANT DE LANCER (consigne 24, 22/12/2026 ; bloqué par la recette, `scripts/controle-lot.mjs`)
- Avant le premier code d'un nouveau lot : commiter seule la fiche `docs/lancements/LOT-<n>.json` (modèle et mode d'emploi : `docs/lancements/MODELE.json` ; la contrôler avant : `node scripts/controle-lot.mjs --fiche <fiche>`). Elle ne change plus ensuite ; une demande nouvelle = un nouveau lot. Un contrôle à « non » se règle avant de coder. Elle porte les cas réels (dont les pièges), les pannes possibles (réponse illisible, service saturé, donnée absente) avec ce que fait le code, et l'avis « pro » d'un autre agent sur ces listes, donné avant le code.
- Avant de dire « fini » : champ `fin` dans `docs/lots/LOT-<n>.json` : chaque point de la demande, chaque cas réel et chaque panne avec sa preuve, ou `fait: false` avec la raison.
- Après la mise en ligne : regarder ce qui est écrit dans `controle_en_ligne`, sur les vraies données, sans rien modifier ni envoyer.
- Critères des trois rôles (lot criteres-1, 22/12/2026, même programme ; liste : `docs/lancements/CRITERES.json`) : nouveaux champs de `docs/lots/LOT-<n>.json` (`regles_comptables`, `regles_en_attente`, `sans_test`, `tests_retires`), expliqués au point 4 de `docs/lancements/MODELE.json`. Ce qu'un programme ne juge pas y est écrit : c'est au relecteur.
- Un lot commencé avant n'est pas concerné : il a au moins un commit de code, pas encore en ligne, fait avant d'avoir reçu le modèle. Pour recevoir main : fusionner, jamais rebaser. Pour continuer ce lot ou régler un conflit : élargir sa fiche (même nom, même base, nouveau relu) ; une fiche nouvelle, même « -bis » ou « -fusion », demande sa fiche de lancement.

## En tête : MÉTHODE (Franck, 20/12/2026)
- Avant tout travail, charger le skill fabrication-appli (Skill tool) et l'appliquer, en particulier : comparer la vitesse avant de coder, lire une fois = ranger en base, ne relire que le nouveau.

## En tête : COMPTABILITÉ (ordre de Franck du 18/12/2026)
- Règles revues par Franck le 22/12/2026 : `docs/REFERENCE.md` ; plan de travail (actions, « fini quand ») : `docs/FEUILLE-DE-ROUTE.md`. Les lire avec le plan ci-dessous ; en cas de conflit, l'ordre écrit le plus récent de Franck gagne. Ce sont des copies sans montants : ne jamais les changer à la main, les refaire avec `node scripts/feuille-de-route.mjs <dossier de travail>` (contrôle : `--verifier`).
- COMPTA = `docs/PLAN-RECONSTRUCTION.md` SEUL. Le lire en entier avant de toucher à un chiffre, à un fichier `api/_lmnp*`, `api/_compta*`, `api/_ecritures*`, `compta/`, ou à un robot compta.
- ABANDONNÉS pour la compta (ordre de Franck du 18/12, ~1 080 anciennes règles) : `docs/CAHIER-DES-CHARGES-COMPTA.md`, `docs/DECISIONS.md`, `docs/MATRICE-EXIGENCES.md`, LISTE-100, les règles `config/` antérieures au 18/12, le test D72 sur le registre, le registre Excel comme source. Ne pas les appliquer, ne pas coder dessus.
- Pour la compta, les sections plus bas marquées « non compta » ne s'appliquent pas ; en cas de conflit, le plan gagne.
- Compte rendu au coordinateur du projet, qui parle à Franck. Bloqué après avoir cherché partout : le dire aussitôt (consigne 16 du 22/12). Chiffre de l'expert-comptable différent du document : le document gagne et Franck est averti à chaque fois (consigne 17).

## Méthode de code (Franck, 20/12/2026)
- Tout travail de code : d'abord le skill fabrication-appli de Franck, puis les skills Superpowers (`.claude/skills/`).
- En cas de conflit : fabrication-appli gagne sur quoi construire, budget, validations ; Superpowers gagne sur la façon de coder, les tests, le débogage.
- Lot 15a (20/12/2026, bloqué par la recette, `scripts/controle-lot.mjs`, version prise sur main) : tout lot qui change du code (tout fichier sauf les `.md` de `docs/`, donc aussi `docs/*.sql`, `CLAUDE.md`, skills) porte `docs/lots/LOT-<n>.json` : `{ lot, auteur, relecteur (agent indépendant ≠ auteur), verdict: "pro", graves: 0, fin, base: <SHA complet d'avant le lot>, relu: <SHA complet du dernier commit de code relu>, rapport: "docs/lots/LOT-<n>-relecture.md", rapport_sha256 }`. Le rapport commence par la ligne exacte « Verdict : pro », recopie les deux SHA en entier et fait au moins 200 caractères. Ordre : fiche de lancement → code + tests → relecture indépendante de `base..relu` → commit du rapport et de la fiche (docs seulement) → recette. Refusés : code hors `base..relu` d'une fiche (code changé après la relecture, ou venu d'un autre fil sans fiche) ; fusion différente de la fusion automatique de ses parents (hors `.md` de docs/) ; fusion à plus de 2 parents. Un `git revert` est du code : il a sa propre fiche. Limite : un lot qui retire l'étape de recette.yml se soustrait au contrôle ; la relecture le vérifie (GRAVE).

## En tête (Franck, 15/12/2026 18 h 54)
- Messages à Franck : 60 mots maximum, sauf s'il dit « détail » ; la réponse dans la première phrase (consigne 1 du 22/12).
- LISTE-100 n'est plus mise à jour ni figée (Franck 22/12/2026).
- Tout ce qui est indépendant avance en parallèle, dans la limite de ce qu'on peut relire ; ce qui attend quelque chose se fait l'un après l'autre (consigne 4 du 22/12).
- Outil Mon QG nouveau invisible dans une session déjà ouverte (liste chargée à l'ouverture) : le faire appeler par un nouveau fil, ou passer par le robot ; ne jamais rester bloqué.

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel est GRATUIT (Hobby) depuis le 22/12/2026, décision de Franck : 0 €. Limites par 30 jours : 4 h de calcul et 10 Go envoyés par les fonctions ; au-delà, l'appli est mise en pause. Donc aucun gros fichier ni lecture en masse par l'appli : relais Supabase (sauvegarde) ou lien direct OneDrive. Ne jamais reprendre une formule payante sans son accord.
- Une construction par heure au plus, une toutes les deux heures de 23 h à 7 h (22/12/2026, `scripts/cadence.mjs`) ; tant que Vercel coupe l'appli (réponse 402), une par demi-heure, jour et nuit, retour automatique ensuite (24/12/2026) : la recette attend l'heure et regroupe les lots prêts ; l'heure de départ est au journal du passage. Recette verte = en ligne, sauf « Documents et tests seulement ».
- Panne en ligne : écrire la ligne « Urgence: <raison> » dans un commit du correctif, il part dès ses tests réussis. Jamais pour un lot ordinaire.
- Documents, tests, fiches, scripts seulement : Vercel ne construit rien (réglage « Ignored Build Step » du projet mon-qg), sauf les trois documents que l'appli lit en ligne : `docs/DECISIONS.md`, `docs/MATRICE-EXIGENCES.md`, `docs/PROMPT-CADRAGE-COMPTA.md`. Seule la branche main se construit.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (seule main se construit, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Plus aucune demande de « validé » à Franck avant une mise en ligne (ordre de Franck du 17/12/2026 16 h 39 : « arrête de me demander les mises en ligne, mets-les tout seul » ; confirmé le 18/12 9 h 34). Condition : `npm test` à 0 échec + relecture par un 2e agent. Compta : chemin exact = règle 14 du plan.
- Avant de pousser sur `recette` : vérifier qu'elle ne porte aucun commit d'un fil arrêté (ex. D475, D404) ; sinon le retirer par `git revert`, jamais par écrasement.
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.

## Documentation à jour dans le même lot (règle de Franck du 09/12/2026, D35) — non compta
- Compta : la doc du lot = `docs/PLAN-RECONSTRUCTION.md` (section Avancement) + rapport d'étape (règle 15 du plan), plus le cahier ni DECISIONS.
- Règle de Franck du 22/12/2026 (remplace l'ancienne D35) : « Claude met à jour le cahier des charges et les décisions seulement quand une règle de l'appli change. LISTE-100 n'est plus mise à jour. »
- Pourquoi : le 08/12, 108 changements étaient en ligne sans trace dans le cahier (DC33) ; le cahier doit permettre de refaire l'appli à l'identique.

## Méthode de travail (décision de Franck du 09/12/2026, docs/DECISIONS.md D65)
- Une demande est figée et listée avant tout code ; une remarque arrivée pendant le codage va au lot suivant.
- Les tests des calculs (argent réel, impôts, amortissements) sont écrits avant le code.
- Un écran à la fois : jamais plusieurs agents en parallèle sur les mêmes fichiers.
- Relecture par un 2e agent selon le risque (consigne 19 du 22/12, remplace D87 sur ce point) : affichage = tests et une relecture rapide ; calcul comptable = jamais de chiffre faux en ligne ; après deux refus, le point est mis de côté (consigne 22). Remarques groupées en un seul lot, une seule mise en ligne.

## Rien n'est deviné (rappel de Franck du 07/12/2026)
- Règle déjà écrite dans le skill fabrication-appli (section 6) : toute valeur affichée vient d'une source lue (fichier, relevé, mail), jamais d'une déduction entre plusieurs fichiers ou d'une supposition.
- Si la source manque ou est douteuse : « incomplet » ou « à vérifier », avec ce qu'il faut fournir. Jamais un chiffre déduit.
- Chaque consigne envoyée à un agent la recopie ; chaque relecture classe GRAVE toute valeur déduite au lieu d'être lue.
- Avant toute recherche sur Internet ou toute réponse sur un sujet déjà travaillé : lire d'abord ce qui existe (compta : docs/PLAN-RECONSTRUCTION.md ; ailleurs : docs/ETUDE-*.md, docs/DECISIONS.md, outil memoire). Une étude ou une décision déjà validée passe avant un résultat web, surtout s'il est plus ancien (rappel de Franck du 07/12/2026 : export Airbnb redonné à tort).

## Erreurs de méthode à ne plus refaire (décision de Franck du 09/12/2026, D72) — compta : remplacé par le plan (test D72 et maquettes non applicables)
- Un chiffre = une source unique ; chaque écran la réutilise, jamais un nouveau calcul.
- Test bloquant sur les vrais chiffres : l'appli refait 2025 et `npm test` échoue si un total diffère des comptes Fideliance (un écran de comparaison ne suffit pas). Codé le 13/12/2026 : `tests/d72-2025-bloquant.test.js` (D92).
- Chaque robot prend l'année en paramètre ; un test le fait tourner sur une année close (le robot du pointage ne lisait que l'année en cours, D71).
- Aucune valeur propre à Franck dans le code (prénom, sociétés, années, biens) : tout dans `config/` ; le test T13 bloque tout nouveau cas.
- Les tests d'écran tournent en recette avec Chromium et bloquent la mise en ligne (tâche « ecrans », lot ecrans-recette du 22/12/2026) ; un test d'écran sauté = refus. En local : `node scripts/tests-ecran.mjs`.
- Aucun écran codé sans maquette validée par Franck.
- « Fini » seulement après lecture des journaux et preuve montrée sur ses vraies données en production.
- (Supprimé le 22/12/2026 : mise à jour du cahier et de DECISIONS seulement quand une règle de l'appli change ; LISTE-100 n'est plus mise à jour.)

## Fouiller avant d'ouvrir un site (ordre de Franck du 16/12/2026, docs/DECISIONS.md D286)
- Avant d'ouvrir un site de Franck, par n'importe quel moyen (robot, script, Chrome, navigateur de l'appli) : chercher la pièce partout et écrire le résultat : `node pc/fouille.mjs --site=<id> --piece="…" --mots="a b|c d|e f" --index="réponse de chercher_document"` (OneDrive, PC, texte des PDF, relevés « Passages sites », mails).
- Trouvé = la lire, pas d'ouverture. `pc/factures.mjs` refuse seul d'ouvrir sans cette fiche (moins de 24 h) ; tout autre script du PC appelle `exigerFouille(id)` (robots GitHub : `api/_agenda_collecte.js` › verrou, D288 ; bouton « Tester » réservé à Franck). Jamais `--par-franck` par Claude.
- Un chemin suivi sur un site est écrit dans le robot (`pc/`) dans le même lot (D287) : rejoué sans IA, jamais refait à la main.

## Carte du code : CodeGraph et graphify (ordre de Franck du 21/12/2026, docs/DECISIONS-AGENDA.md C182)
- Dans le cloud (fil de projet compris), au début de tout travail sur le code : lancer `bash scripts/outils-cloud.sh` (environ une minute, gratuit ; relancer après de gros changements). Il installe les deux outils et fait la carte de tout le code, agenda et compta.
- Ensuite, avant grep ou de lire des fichiers entiers : `codegraph explore "<noms ou question>"` (le code et qui l'appelle) ; `graphify query "<question>"` ou `graphify callers <nom>` (les liens entre fichiers).
- Si le script échoue : dire lequel des deux manque et continuer avec grep. Jamais « installé » sans ses deux lignes « prêt ».
