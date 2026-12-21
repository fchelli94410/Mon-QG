Verdict : pro

- SHA de base : a068ca7612e767eed6c5be470e1b1daab10a570c
- SHA relu : b09443992e69c81719aa4b5ba8ce459e183b76b9
- Relecteur : agent indépendant (n'a pas écrit le code), lecture seule.
- Décompte : 0 GRAVE, 2 MOYEN, 6 FAIBLE.
- Limite principale : le script n'a été exécuté ni sous Linux, ni par le relecteur. Le verdict repose sur la lecture du script, des paquets publiés et de la documentation.

## GRAVE

Aucun.

## MOYEN

1. scripts/outils-cloud.sh:11 à 14 : « prêt » peut être écrit à tort. Les lignes 13 et 14 regardent seulement si le fichier existe.
   - Si `codegraph sync` ou `graphify update` échoue avec une carte déjà là, la ligne « prêt » sort quand même (le code de sortie, lui, vaut bien 1).
   - Plus gênant : `codegraph init` crée la base avant d'indexer. Dans le code de la version 1.6.7 (`runInit`, `printIndexResult`), un index raté (0 fichier, ou tous en erreur) affiche une erreur sans changer le code de sortie. Le message est en plus envoyé dans /dev/null. Résultat : « CodeGraph prêt » et sortie 0 avec un index vide.
   - CLAUDE.md fait de ces deux lignes la preuve que les outils marchent.
   - Correction : écrire « prêt » seulement si la commande a réussi ET si l'outil répond, par exemple `codegraph status . --strict >/dev/null` (option lue dans la version 1.6.7 ; sort 1 si l'index n'est pas fini ou à jour ; à essayer, elle peut être trop sévère) ou une vraie recherche sur un nom connu ; pareil pour graphify avec une vraie question. Nommer aussi l'outil en échec ligne 15.

2. scripts/outils-cloud.sh:10 : paquets PyPI moins verrouillés que le texte ne le dit.
   - graphifyy 0.9.132 a été publié le 20/12/2026, la veille du lot : aucun recul en cas de version piégée. Il s'installe en root dans une session qui a accès au dépôt.
   - Seule la version de graphifyy est fixée ; ses dépendances (numpy, networkx, rapidfuzz, pyyaml, analyseurs tree-sitter) sont des plages, donc différentes d'un jour à l'autre.
   - Correction : ajouter `--only-binary :all:` (aucun script d'installation exécuté ; des roues Linux existent pour toutes les dépendances obligatoires), puis un fichier de versions avec empreintes (`--require-hashes`), et de préférence une version publiée depuis au moins une semaine.

## FAIBLE

1. scripts/outils-cloud.sh:9 et 11 : CodeGraph envoie par défaut des statistiques d'usage à telemetry.getcodegraph.com (identifiant de machine au hasard, langages, tranche du nombre de fichiers, commandes utilisées ; pas de code, de chemin ni de nom d'après son texte). Ce domaine n'est pas nommé dans la page de documentation des environnements du cloud, donc sans doute bloqué en accès limité. C182 n'en parle pas. Correction : `codegraph telemetry off` juste après l'installation (choix gardé pour les commandes suivantes ; un simple export dans le script ne le serait pas).
2. scripts/outils-cloud.sh:9 et 10 : `command -v` accepte un outil déjà présent quelle que soit sa version (image du cloud gardée en cache, montée de version). La version fixée n'est alors pas appliquée. Correction : comparer `codegraph --version` et `graphify --version`.
3. tests/interdits.test.js:147 et 382 : « jamais versionné » est écrit, pas contrôlé. Un fichier ajouté de force (`git add -f`) dans `.codegraph/` ou `graphify-out/` échapperait à SEC1 et au contrôle Gmail / Drive. Il n'échapperait PAS au contrôle des secrets, qui lit `git ls-files`. Correction : dans tests/outils-cloud.test.js, vérifier que `git ls-files .codegraph graphify-out` est vide.
4. CLAUDE.md:64 : « environ une minute » n’a pas été mesuré dans le cloud (C182 : 36 s sur le PC, sans dire si les outils y étaient déjà installés) ; il faut y compter environ 66 Mo de téléchargement pour CodeGraph et les paquets Python. Une commande y est coupée ou passée en arrière-plan après 2 minutes par défaut. Correction : demander un délai de 10 minutes.
5. tests/outils-cloud.test.js : ne teste que la sortie hors du cloud et des textes. Aucun cas d'échec (npm ou pip absent, index raté) : le MOYEN 1 n'est vu par aucun test. Correction : faux `codegraph`, `graphify`, `npm`, `python3` dans un dossier temporaire placé en tête du PATH, sur une copie du script.
6. Documentation (règle D35) : le lot met à jour DECISIONS-AGENDA et INDEX-FICHIERS, pas MATRICE-EXIGENCES-AGENDA ni le cahier. À compléter, ou écrire dans C182 que c'est un outil de travail hors de l'appli.

## Vérifié

- Fusions 4986f913 et b0944399 : arbre identique à `git merge-tree --write-tree` de leurs deux parents. Elles n'ajoutent rien. `origin/main...b0944399` ne contient que les 7 fichiers de 597c0433.
- `node --test tests/outils-cloud.test.js` : 2 réussis, 0 échec (sous Windows). `bash -n` du script : correct.
- Versions : @colbymchenry/codegraph 1.6.7 existe sur npm (dernière version, provenance signée), ainsi que ses paquets linux-x64 et linux-arm64 ; graphifyy 0.9.132 existe sur PyPI, non retirée.
- CodeGraph Linux : aucun script d'installation dans les deux paquets lus ; lanceur et Node embarqué exécutables dans l'archive. Si le paquet Linux manque, le lanceur le télécharge depuis GitHub (empreinte vérifiée seulement si elle est publiée).
- Cloud, d'après la documentation Claude Code : Ubuntu 24.04 x86_64, Node 22, Python avec pip, npm et PyPI autorisés par défaut, CLAUDE_CODE_REMOTE à « true ». Un fil de projet lit CLAUDE.md, pas `.mcp.json` ni les hooks : la raison donnée dans C182 est exacte.
- PEP 668 : le premier pip échoue, le second passe avec `--break-system-packages`. graphifyy demande Python 3.11.5 au moins ; Ubuntu 24.04 fournit 3.12 par défaut.
- Commandes et options utilisées ou citées : `init`, `sync`, `explore` (CodeGraph), `update`, `query`, `callers` (graphify) existent dans ces versions. `graphify update` n'appelle pas de modèle d'après son code et son message, et réussit quand rien n'a changé.
- Bit exécutable absent (100644) : sans effet, le script est lancé par `bash`. Fins de ligne LF dans git.
- Dossiers générés ignorés par git (`git check-ignore`) et aucun fichier suivi dedans.
- Contrôle des secrets : la liste vient de `git ls-files` ; l'exclusion ajoutée ligne 412 ne sert que sans git.
- Lignes ajoutées par le lot : aucun montant trouvé, aucun secret vu.

## Pas vérifié

- L'exécution réelle, sous Linux ou dans un fil du cloud. Un essai prévu sur une copie jetable du dépôt, avec les outils déjà présents sur le PC, a été refusé par le contrôle des permissions ; il n'a pas été contourné.
- Le deuxième passage du script et les cas d'échec : lus dans le code, pas rejoués.
- La version exacte de Python et le PATH dans l'image du cloud : la documentation dit seulement « Python 3.x » ; elle dit que les scripts de préparation tournent en root, pas explicitement les commandes de la session. Si l'outil n'est pas dans le PATH, le script finit en erreur.
- Le contenu complet des deux paquets et de leurs dépendances : seules les parties utiles ont été lues.
- La suite complète `npm test` (exclue par la consigne).
- À faire avant de dire « fini » : lancer le script dans un nouveau fil du cloud et montrer les deux lignes « prêt » plus une vraie réponse de chaque outil.
