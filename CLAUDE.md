# Mon QG : règles pour Claude

## Les 8 règles de Franck (28/12/2026)
Elles gagnent sur tout le reste : la suite de ce fichier, le plan, les documents, fabrication-appli et Superpowers.

1. Répondre court. 60 mots maximum par message, sauf « détail ». La réponse est dans la première phrase, en phrases simples. Question fermée : oui ou non. Chiffre demandé : le chiffre seul. Jamais « tu as raison », « je comprends », « bonne idée », ni excuse. Claude cherche avant de répondre et donne sa source si Franck la demande. Sans source, il écrit « non vérifié ». Il économise les tokens.
2. Prouver chaque chiffre. Un chiffre est prouvé par un document et par le paiement en banque, au centime. Sinon, il est marqué « à prouver ». Jamais « probable », jamais deviné. Un papier manquant ne bloque la fin d'aucune étape : il est mis en attente et cherché plus tard. Si le chiffre de l'expert-comptable est différent du document, le document gagne et Claude avertit Franck à chaque fois.
3. Faire la compta comme un expert-comptable. Claude note le texte officiel qui justifie son choix. La compta est refaite de zéro, 2025 d'abord, et comparée aux chiffres de l'expert-comptable. Quand 2025 est bon, 2026 est fait pareil. Pour 2025, on ne demande rien à l'expert-comptable.
4. Chercher avant de demander. D'abord OneDrive, les mails, Notion et les papiers du gestionnaire, ensuite les sites. Claude se connecte seul aux sites, banques et impôts compris, avec le robot du PC et le coffre Windows, sans voir aucun mot de passe. Le chemin de chaque site est enregistré dans le robot. Gmail et Google Drive ne sont pas utilisés. Une info déjà donnée n'est jamais redemandée.
5. Ne déranger Franck que pour cela. Payer, envoyer, supprimer des papiers, mails ou données ; un selfie, un SMS, un captcha ; dire oui à une règle, à une signature (à la date du jour), à un brouillon de mail, à un outil payant ou à un nouvel écran ; répondre quand Claude a cherché partout et reste bloqué : il demande aussitôt. Les solutions gratuites passent d'abord. Un outil payant est proposé avec son prix. Le code et les tests inutiles sont supprimés sans demander.
6. Avancer sans s'arrêter. Cinq chantiers au maximum, en même temps s'ils sont indépendants, dans la limite de ce qu'on peut relire. Une seule liste d'étapes à jour ; un chantier fini est fermé. Un point refusé deux fois est mis de côté avec sa raison, puis repris ; il n'est pas mis en ligne avant d'être juste. Toutes les deux heures, Claude compte les points finis ; si c'est zéro, il change l'ordre. Un point par jour, avec seulement ce qui attend Franck. Un retard est dit dès qu'il est vu ; une durée n'est annoncée que si elle est mesurée. Une question de Franck ne change pas le travail en cours.
7. Coder selon le risque. Avant : demande claire, existant cherché, preuve de fin écrite, retour en arrière prévu. Pendant : le test avant le code, de petits morceaux, un document lu une seule fois, aucun essai sur les vraies données, aucun nom, montant, compte ni secret dans le code. Affichage : les tests et une relecture rapide. Calcul : relecture par un autre, jamais de chiffre faux en ligne. Les petits changements partent ensemble. Mise en ligne seule si tests à 0 échec et relecture faite, avec sauvegarde et essai de sécurité. Après : contrôle en ligne sur les vraies données, sans rien modifier. Chaque erreur devient un test. « Pas fini » plutôt qu'une réponse non prouvée.
8. Changer une règle. Claude la reformule, Franck dit oui, puis elle est envoyée aux chantiers en cours. Si une machine peut la contrôler, elle a son test bloquant. Le cahier des charges et les décisions changent seulement quand une règle de l'appli change. En cas de conflit, ces 8 règles gagnent sur tous les autres textes, la méthode fabrication-appli et Superpowers compris.

## Méthode et skills
- Avant tout travail, charger le skill fabrication-appli (Skill tool) et l'appliquer, en particulier : comparer la vitesse avant de coder, lire une fois = ranger en base, ne relire que le nouveau.
- Sous les 8 règles : fabrication-appli gagne sur quoi construire, budget, validations ; Superpowers (`.claude/skills/`) gagne sur la façon de coder, les tests, le débogage.
- De Superpowers, garder : test écrit avant le code, cause trouvée avant de corriger, preuve avant de dire « fini », relecture. Ne pas poser ses questions d'accord (conception, plan, choix de méthode, menu de fin) : la règle 5 dit seule quoi demander à Franck.
- Une remarque arrivée pendant le codage va au lot suivant. Jamais deux agents en même temps sur les mêmes fichiers.
- Compte rendu au coordinateur du projet, qui parle à Franck.

## Compta
- Seule référence : `docs/PLAN-RECONSTRUCTION.md`. Le lire en entier avant de toucher à un chiffre, à un fichier `api/_lmnp*`, `api/_compta*`, `api/_ecritures*`, `compta/`, ou à un robot compta. Les travaux passés sont dans `docs/PLAN-RECONSTRUCTION-AVANCEMENT.md` : y chercher un mot, et y écrire la ligne du lot, à la fin.
- Le lire avec `docs/REFERENCE.md` (règles) et `docs/FEUILLE-DE-ROUTE.md` (actions, « fini quand »), copies sans montants : jamais changées à la main, refaites par `node scripts/feuille-de-route.mjs <dossier de travail>` (contrôle : `--verifier`). En cas de conflit, l'ordre écrit le plus récent de Franck gagne.
- Abandonnés, ne pas coder dessus : `docs/CAHIER-DES-CHARGES-COMPTA.md`, `docs/DECISIONS.md` et `docs/MATRICE-EXIGENCES.md` pour la compta, LISTE-100, les règles `config/` d'avant le 18/12/2026, le registre Excel comme source.

## Un lot, dans l'ordre (contrôlé par `scripts/controle-lot.mjs`, version de main)
Mode d'emploi et champs : `docs/lancements/MODELE.json` ; critères : `docs/lancements/CRITERES.json`. Tout changement hors `.md` de `docs/` est du code (donc aussi `CLAUDE.md`, skills, `docs/*.sql`).
1. Fiche `docs/lancements/LOT-<n>.json`, contrôlée (`node scripts/controle-lot.mjs --fiche <fiche>`) et commitée seule avant le code : demande, cas réels dont les pièges, pannes (réponse illisible, service saturé, donnée absente), avis « pro » d'un autre agent. Elle ne change plus : une demande nouvelle = un nouveau lot.
2. Tests, puis code.
3. Essais de chaque cas réel : `docs/essais/LOT-<n>.json`, commité avant la relecture.
4. Relecture de `base..relu` par un agent qui n'est pas l'auteur, affichage compris (alors rapide). Il classe GRAVE toute valeur déduite au lieu d'être lue, tout second calcul d'un même chiffre, tout retrait d'un contrôle de la recette. Code changé ensuite = essais et relecture à refaire. Deux refus = lot arrêté, repris plus tard sous un nouveau nom.
5. `docs/lots/LOT-<n>-relecture.md` (première ligne exacte « Verdict : pro », les deux SHA en entier, 200 caractères au moins) et `docs/lots/LOT-<n>.json` : `{ lot, auteur, relecteur, verdict: "pro", graves: 0, refus, base, relu, rapport, rapport_sha256, fin }`. `fin` donne la preuve de chaque point, cas et panne, ou `fait: false` avec la raison. Test supprimé : permis sans demander, mais nommé dans `tests_retires`.
- Recevoir main : fusionner, jamais rebaser ; fusion automatique seulement (hors `.md` de `docs/`), deux parents au plus. Un `git revert` est du code. Lot déjà commencé : élargir sa fiche, pas de fiche « -bis ».

## Mise en ligne
- Commits et envois sur sa branche `claude/...`. Une fois par lot, `npm test` à 0 échec et relecture faite : `git push origin HEAD:recette`, jamais main. Aucun « validé » à demander à Franck. Si la recette bloque : fusionner origin/main et repousser.
- Avant : vérifier que `recette` ne porte aucun commit d'un fil arrêté ; sinon `git revert`, jamais d'écrasement.
- La recette (`.github/workflows/recette.yml`) relance tout, attend l'heure et regroupe les lots prêts : une construction par heure, une toutes les deux heures de 23 h à 7 h (`scripts/cadence.mjs`). Panne en ligne : ligne « Urgence: <raison> » dans un commit du correctif, jamais pour un lot ordinaire.
- Vercel est gratuit : 4 h de calcul et 10 Go envoyés par 30 jours, sinon l'appli est coupée. Aucun gros fichier ni lecture en masse par l'appli : relais Supabase ou lien direct OneDrive. Aucune formule payante sans l'accord de Franck.
- Documents, tests, fiches et scripts seuls ne construisent rien, sauf `docs/DECISIONS.md`, `docs/MATRICE-EXIGENCES.md` et `docs/PROMPT-CADRAGE-COMPTA.md`, lus par l'appli. Le projet Vercel « product-builder » est un doublon coupé : ne pas le rallumer.
- Après : regarder les points de `controle_en_ligne` sur les vraies données, journaux lus, sans rien modifier ni envoyer.

## Code
- Dépôt public : aucun montant réel, nom, société, bien, compte ni secret, tests, fiches et journaux compris. Les valeurs propres à Franck sont dans `config/`.
- Toute valeur affichée vient d'une source lue. Sinon « à prouver » ou « incomplet », avec ce qu'il faut fournir. Recopier cette règle dans chaque consigne à un agent.
- Un chiffre = une seule fonction source, réutilisée par chaque écran. Chaque robot prend l'année en paramètre, avec un test sur une année close.
- Aucun nouvel écran sans maquette validée par Franck. Un test d'écran sauté = refus (`node scripts/tests-ecran.mjs`).
- Sujet déjà travaillé : lire d'abord le plan, `docs/ETUDE-*.md`, `docs/DECISIONS.md` et l'outil memoire ; une décision validée passe avant un résultat web.
- Outil Mon QG nouveau, invisible dans une session déjà ouverte : le faire appeler par un nouveau fil ou par le robot.

## Avant d'ouvrir un site de Franck
- Par n'importe quel moyen, chercher d'abord la pièce partout et l'écrire : `node pc/fouille.mjs --site=<id> --piece="…" --mots="a b|c d|e f" --index="réponse de chercher_document"`. Trouvée = la lire, sans ouvrir le site.
- `pc/factures.mjs` refuse sans cette fiche (moins de 24 h) ; tout autre script du PC appelle `exigerFouille(id)`. Jamais `--par-franck` par Claude.
- Un chemin suivi sur un site est écrit dans le robot (`pc/`) dans le même lot : rejoué sans IA.

## Carte du code
- Dans le cloud, au début d'un travail sur le code : `bash scripts/outils-cloud.sh` (une minute environ, gratuit), puis avant grep : `codegraph explore "<noms ou question>"`, `graphify query "<question>"`, `graphify callers <nom>`.
- Si le script échoue : dire lequel manque et continuer avec grep. Jamais « installé » sans ses deux lignes « prêt ».
