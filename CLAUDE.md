# Mon QG : règles pour Claude

## En tête : MÉTHODE (Franck, 20/12/2026)
- Avant tout travail, charger le skill fabrication-appli (Skill tool) et l'appliquer, en particulier : comparer la vitesse avant de coder, lire une fois = ranger en base, ne relire que le nouveau.

## En tête : COMPTABILITÉ (ordre de Franck du 18/12/2026)
- COMPTA = `docs/PLAN-RECONSTRUCTION.md` SEUL. Le lire en entier avant de toucher à un chiffre, à un fichier `api/_lmnp*`, `api/_compta*`, `api/_ecritures*`, `compta/`, ou à un robot compta.
- ABANDONNÉS pour la compta (ordre de Franck du 18/12, ~1 080 anciennes règles) : `docs/CAHIER-DES-CHARGES-COMPTA.md`, `docs/DECISIONS.md`, `docs/MATRICE-EXIGENCES.md`, LISTE-100, les règles `config/` antérieures au 18/12, le test D72 sur le registre, le registre Excel comme source. Ne pas les appliquer, ne pas coder dessus.
- Pour la compta, les sections plus bas marquées « non compta » ne s'appliquent pas ; en cas de conflit, le plan gagne.
- Franck ne valide rien et ne veut pas de nouvelles avant que l'appli soit fiable (18/12 9 h 34) : compte rendu au coordinateur du projet.

## Méthode de code (Franck, 20/12/2026)
- Tout travail de code : d'abord le skill fabrication-appli de Franck, puis les skills Superpowers (`.claude/skills/`).
- En cas de conflit : fabrication-appli gagne sur quoi construire, budget, validations ; Superpowers gagne sur la façon de coder, les tests, le débogage.
- Lot 15a (20/12/2026, bloqué par la recette, `scripts/controle-lot.mjs`, version prise sur main) : tout lot qui change du code (tout fichier sauf les `.md` de `docs/`, donc aussi `docs/*.sql`, `CLAUDE.md`, skills) porte `docs/lots/LOT-<n>.json` : `{ lot, auteur, relecteur (agent indépendant ≠ auteur), verdict: "pro", graves: 0, base: <SHA complet d'avant le lot>, relu: <SHA complet du dernier commit de code relu>, rapport: "docs/lots/LOT-<n>-relecture.md", rapport_sha256 }`. Le rapport commence par la ligne exacte « Verdict : pro », recopie les deux SHA en entier et fait au moins 200 caractères. Ordre : code + tests → relecture indépendante de `base..relu` → commit du rapport et de la fiche (docs seulement) → recette. Refusés : code hors `base..relu` d'une fiche (code changé après la relecture, ou venu d'un autre fil sans fiche) ; fusion différente de la fusion automatique de ses parents (hors `.md` de docs/) ; fusion à plus de 2 parents. Un `git revert` est du code : il a sa propre fiche. Limite : un lot qui retire l'étape de recette.yml se soustrait au contrôle ; la relecture le vérifie (GRAVE).

## En tête (Franck, 15/12/2026 18 h 54)
- Messages à Franck : 25 mots maximum, compter avant d'envoyer.
- LISTE-100 figée à 17 points restants, rien ajouté sans son ordre écrit (test bloquant tests/liste-100-figee.test.js, D313). Ne s'applique plus à la compta.
- Tout ce qui est indépendant avance en parallèle, sans pause.
- Outil Mon QG nouveau invisible dans une session déjà ouverte (liste chargée à l'ouverture) : le faire appeler par un nouveau fil, ou passer par le robot ; ne jamais rester bloqué.

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Plus aucune demande de « validé » à Franck avant une mise en ligne (ordre de Franck du 17/12/2026 16 h 39 : « arrête de me demander les mises en ligne, mets-les tout seul » ; confirmé le 18/12 9 h 34). Condition : `npm test` à 0 échec + relecture par un 2e agent. Compta : chemin exact = règle 14 du plan.
- Avant de pousser sur `recette` : vérifier qu'elle ne porte aucun commit d'un fil arrêté (ex. D475, D404) ; sinon le retirer par `git revert`, jamais par écrasement.
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.

## Documentation à jour dans le même lot (règle de Franck du 09/12/2026, D35) — non compta
- Compta : la doc du lot = `docs/PLAN-RECONSTRUCTION.md` (section Avancement) + rapport d'étape (règle 15 du plan), plus le cahier ni DECISIONS.
- Chaque changement de code mis en ligne met à jour, dans le même commit : `docs/CAHIER-DES-CHARGES-COMPTA.md` (exigence, colonnes Code et Réel), `docs/DECISIONS.md` (toute décision de Franck, avec sa date et sa source), `docs/LISTE-100.md` et `docs/MATRICE-EXIGENCES.md` (ou les fichiers « -AGENDA » pour l'organisation). Sans cela, le lot n'est pas fini.
- Pourquoi : le 08/12, 108 changements étaient en ligne sans trace dans le cahier (DC33) ; le cahier doit permettre de refaire l'appli à l'identique.

## Méthode de travail (décision de Franck du 09/12/2026, docs/DECISIONS.md D65)
- Une demande est figée et listée avant tout code ; une remarque arrivée pendant le codage va au lot suivant.
- Les tests des calculs (argent réel, impôts, amortissements) sont écrits avant le code.
- Un écran à la fois : jamais plusieurs agents en parallèle sur les mêmes fichiers.
- Relecture par un 2e agent seulement si un calcul ou une donnée change ; pur affichage (texte, mise en page) : pas de relecture, mais tests et recette toujours ; remarques groupées en un seul lot, une seule mise en ligne (décision de Franck du 09/12/2026, D87).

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
- Le test d'écran `tests/navigateur.test.js` tourne en recette avec Chromium et bloque la mise en ligne (aujourd'hui il est sauté sans Chromium ; à installer dans recette.yml).
- Aucun écran codé sans maquette validée par Franck.
- « Fini » seulement après lecture des journaux et preuve montrée sur ses vraies données en production.
- Un lot de code sans mise à jour du cahier, de DECISIONS, de LISTE-100 et de la matrice est bloqué par un test (D35). Test à coder ; d'ici là, chaque relecture le contrôle.

## Fouiller avant d'ouvrir un site (ordre de Franck du 16/12/2026, docs/DECISIONS.md D286)
- Avant d'ouvrir un site de Franck, par n'importe quel moyen (robot, script, Chrome, navigateur de l'appli) : chercher la pièce partout et écrire le résultat : `node pc/fouille.mjs --site=<id> --piece="…" --mots="a b|c d|e f" --index="réponse de chercher_document"` (OneDrive, PC, texte des PDF, relevés « Passages sites », mails).
- Trouvé = la lire, pas d'ouverture. `pc/factures.mjs` refuse seul d'ouvrir sans cette fiche (moins de 24 h) ; tout autre script du PC appelle `exigerFouille(id)` (robots GitHub : `api/_agenda_collecte.js` › verrou, D288 ; bouton « Tester » réservé à Franck). Jamais `--par-franck` par Claude.
- Un chemin suivi sur un site est écrit dans le robot (`pc/`) dans le même lot (D287) : rejoué sans IA, jamais refait à la main.

## Carte du code : CodeGraph et graphify (ordre de Franck du 21/12/2026, docs/DECISIONS-AGENDA.md C182)
- Dans le cloud (fil de projet compris), au début de tout travail sur le code : lancer `bash scripts/outils-cloud.sh` (environ une minute, gratuit ; relancer après de gros changements). Il installe les deux outils et fait la carte de tout le code, agenda et compta.
- Ensuite, avant grep ou de lire des fichiers entiers : `codegraph explore "<noms ou question>"` (le code et qui l'appelle) ; `graphify query "<question>"` ou `graphify callers <nom>` (les liens entre fichiers).
- Si le script échoue : dire lequel des deux manque et continuer avec grep. Jamais « installé » sans ses deux lignes « prêt ».
