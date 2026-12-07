# Mon QG : règles pour Claude

## Avant de dire « je ne peux pas » (rappel de Franck du 07/12/2026)
- Avant de dire « je ne peux pas » ou « impossible » : relire le cahier des charges (docs/CAHIER-DES-CHARGES-COMPTA.md) et docs/DECISIONS.md.
- Connexion aux comptes de Franck (Airbnb, Booking, opérateurs, assureurs…) = le robot de son PC (SEC4, DC20, pc/factures.mjs, pc/sites-factures.json) : son propre Chrome, mots de passe du coffre de Windows, Franck ne fait que les codes SMS, la double authentification et les captchas. Interdits inchangés : impots.gouv, FranceConnect, connexion par Google, Apple, Facebook ou Microsoft, paiement, virement. Banques : lecture seule, avec la validation de Franck.
- Claude dans le cloud ne se connecte pas lui-même : il fait passer la demande par le robot du PC, jamais « je ne peux pas ».

## Quand un point est « fini » (décision de Franck du 07/12/2026)
- Un point n'est fini que quand on l'a vu marcher de bout en bout en production, sur les vraies données (cahier des charges § 3).
- Ce qui tourne sur le PC de Franck est lancé avec lui. Les tests et la lecture des fichiers depuis le serveur ne suffisent pas.
- Sans essai réel vu : « codé, essai réel à faire le … », jamais « fini » ni « fait ».

## Mise en ligne (décision de Franck du 04/12/2026)
- Vercel gratuit : 100 mises en ligne par jour au plus, sinon tout est bloqué 24 h.
- Pendant le travail : commits et envois seulement sur la branche `claude/...` (elle ne se construit pas, voir vercel.json).
- Mise en ligne : UNE fois par lot de corrections, quand tout est fini et `npm test` à 0 échec, par `git push origin HEAD:recette` (jamais directement sur main). Le robot `.github/workflows/recette.yml` relance les tests et pousse sur main seulement si tout passe ; s'il bloque, fusionner origin/main puis repousser.
- Avant chaque mise en ligne (décision de Franck du 07/12/2026) : lui envoyer un résumé de 5 lignes en mots simples et attendre son « validé ». Il contrôle aussi les résultats visibles (ex. l'Excel du tableau des sites, le nombre de nuits 2026 de Saint-Maurice).
- Le projet Vercel « product-builder » est un doublon : sa construction est coupée (commande d'ignorance `exit 0`). Ne pas la rallumer.

## Rien n'est deviné (rappel de Franck du 07/12/2026)
- Règle déjà écrite dans le skill fabrication-appli (section 6) : toute valeur affichée vient d'une source lue (fichier, relevé, mail), jamais d'une déduction entre plusieurs fichiers ou d'une supposition.
- Si la source manque ou est douteuse : « incomplet » ou « à vérifier », avec ce qu'il faut fournir. Jamais un chiffre déduit.
- Chaque consigne envoyée à un agent la recopie ; chaque relecture classe GRAVE toute valeur déduite au lieu d'être lue.
- Avant toute recherche sur Internet ou toute réponse sur un sujet déjà travaillé : lire d'abord ce qui existe (docs/ETUDE-*.md, docs/DECISIONS.md, outil memoire). Une étude ou une décision déjà validée passe avant un résultat web, surtout s'il est plus ancien (rappel de Franck du 07/12/2026 : export Airbnb redonné à tort).
- Chercher d'abord dans l'appli (décision de Franck du 07/12/2026, cahier § 1, REGLES.md C7) : avant de fouiller OneDrive, Outlook ou Internet, et avant de répondre sur un document ou un fait passé, utiliser `chercher_document`, `etat_lmnp`, `etat_gestion` et `memoire`. Jamais de réponse de mémoire.
