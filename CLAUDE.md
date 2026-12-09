# Mon QG : règles pour Claude

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Avant chaque mise en ligne (décision de Franck du 07/12/2026) : lui envoyer un résumé de 5 lignes en mots simples et attendre son « validé ». Il contrôle aussi les résultats visibles (ex. l'Excel du tableau des sites, le nombre de nuits 2026 de Saint-Maurice).
- Minutes GitHub (décision de Franck du 09/12/2026 « il faut tout repenser pour rester sous la barre du gratuit », docs/DECISIONS-AGENDA.md C93) : GitHub Pro comprend 3 000 min/mois, cible 2 400. Donc **une seule recette groupée par jour au plus, sauf urgence** (une recette coûte ~8 min ; 40 par jour en coûtaient 9 600 par mois). Les corrections du jour s'accumulent sur la branche `claude/...` et partent ensemble.
- Aucun nouveau robot GitHub programmé sans compter ses minutes par mois (arrondi à la minute par job) ; ce qui peut tourner sur Vercel passe par ses crons (gratuits, une fois par jour et par entrée sur Hobby, à ± 59 min).
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.

## Documentation à jour dans le même lot (règle de Franck du 09/12/2026, docs/DECISIONS.md D35)
- Chaque changement de code mis en ligne met à jour, dans le même commit : `docs/CAHIER-DES-CHARGES-COMPTA.md` (exigence, colonnes Code et Réel), `docs/DECISIONS.md` (toute décision de Franck, avec sa date et sa source), `docs/LISTE-100.md` et `docs/MATRICE-EXIGENCES.md` (ou les fichiers « -AGENDA » pour l'organisation). Sans cela, le lot n'est pas fini.
- Pourquoi : le 08/12, 108 changements étaient en ligne sans trace dans le cahier (DC33) ; le cahier doit permettre de refaire l'appli à l'identique.

## Méthode de travail (décision de Franck du 09/12/2026, docs/DECISIONS.md D65)
- Une demande est figée et listée avant tout code ; une remarque arrivée pendant le codage va au lot suivant.
- Les tests des calculs (argent réel, impôts, amortissements) sont écrits avant le code.
- Un écran à la fois : jamais plusieurs agents en parallèle sur les mêmes fichiers.

## Rien n'est deviné (rappel de Franck du 07/12/2026)
- Règle déjà écrite dans le skill fabrication-appli (section 6) : toute valeur affichée vient d'une source lue (fichier, relevé, mail), jamais d'une déduction entre plusieurs fichiers ou d'une supposition.
- Si la source manque ou est douteuse : « incomplet » ou « à vérifier », avec ce qu'il faut fournir. Jamais un chiffre déduit.
- Chaque consigne envoyée à un agent la recopie ; chaque relecture classe GRAVE toute valeur déduite au lieu d'être lue.
- Avant toute recherche sur Internet ou toute réponse sur un sujet déjà travaillé : lire d'abord ce qui existe (docs/ETUDE-*.md, docs/DECISIONS.md, outil memoire). Une étude ou une décision déjà validée passe avant un résultat web, surtout s'il est plus ancien (rappel de Franck du 07/12/2026 : export Airbnb redonné à tort).
