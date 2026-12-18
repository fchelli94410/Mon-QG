# Mon QG : règles pour Claude

## En tête (Franck, 15/12/2026 18 h 54)
- (18/12/2026, ordre de Franck) COMPTA = docs/PLAN-RECONSTRUCTION.md SEUL. Le cahier des charges compta, docs/DECISIONS.md et les règles `config/` antérieurs au 18/12/2026 sont ABANDONNÉS : ne pas les appliquer, ne pas coder dessus. Une étape à la fois, juge extérieur (relevés, comptes Fideliance 2025, pièces, PCG/BOFiP), écart 0 € avant l'étape suivante.
- Messages à Franck : 25 mots maximum, compter avant d'envoyer.
- LISTE-100 figée à 17 points restants, rien ajouté sans son ordre écrit (test bloquant tests/liste-100-figee.test.js, D313).
- Tout ce qui est indépendant avance en parallèle, sans pause.

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Avant chaque mise en ligne (décision de Franck du 07/12/2026) : lui envoyer un résumé de 5 lignes en mots simples et attendre son « validé ». Il contrôle aussi les résultats visibles (ex. l'Excel du tableau des sites, le nombre de nuits 2026 de Saint-Maurice).
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.

## Documentation à jour dans le même lot (règle de Franck du 09/12/2026, docs/DECISIONS.md D35)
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
- Avant toute recherche sur Internet ou toute réponse sur un sujet déjà travaillé : lire d'abord ce qui existe (docs/ETUDE-*.md, docs/DECISIONS.md, outil memoire). Une étude ou une décision déjà validée passe avant un résultat web, surtout s'il est plus ancien (rappel de Franck du 07/12/2026 : export Airbnb redonné à tort).

## Erreurs de méthode à ne plus refaire (décision de Franck du 09/12/2026, docs/DECISIONS.md D72)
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
