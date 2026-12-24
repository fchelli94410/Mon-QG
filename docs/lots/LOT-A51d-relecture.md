Verdict : pro

Lot A51d (action 51, troisième partie : compteur 2025 gelé), 23/12/2026.
Base : 66ba14ff6fc00dfcd411f4f1a66d6ad6c1b9f85e
Relu : 8709d5f00685f84cc936ef79bd134a8678a6c0db

Relecteurs indépendants, lecture seule : a9990877c24a044c2 (avis avant le code, « pro »), a4a21a23c3bfdd650 (code au commit 3436b712, « pro », 2 MOYEN), ac6cec4a5e2ae0896 (commit relu ci-dessus, « pro », 0 GRAVE, 0 MOYEN).

Histoire : la première version (lot A51c) a été refusée trois fois et jamais envoyée ; elle déduisait l'année d'une copie dans l'historique git. Ici la mesure de nuit écrit toujours l'année.

MOYEN de la première relecture, corrigés avant la seconde :
- le test sur le vrai dépôt exigeait tous les exercices et toutes les entités : seuls les exercices gelés sont exigés ;
- une raison retirée puis remise resservait : son retrait est refusé.

FAIBLE gardés :
- une liste de raisons déjà en ligne qui commencerait par un élément vide laisserait passer le retrait des suivantes (forme jamais écrite) ;
- une raison en ligne fausse ne se corrige pas sur place : garder l'ancienne et ajouter une ligne ; le message « elle a servi » peut être inexact ; un git revert d'un lot qui a apporté une raison doit la garder ;
- la seconde commande de remise en état a été essayée à la main le 23/12/2026 (16 tests réussis après elle), aucun test ne la rejoue ;
- une chaîne de raisons peut passer par un nombre jamais mesuré, visible à la relecture ; une hausse puis une baisse avant la mise en ligne ne se voit pas ; une date de mesure future n'est pas refusée.

Essais des relecteurs : 16 pannes volontaires (15 vues, la dernière a maintenant son test) puis 4 neutralisations, toutes vues ; 17 copies ou réglages modifiés ; clones à un commit, recette, main, branche en retard et fusion. 44 tests réussis, 0 échec, 0 sauté.

Limite principale : la recette n'a pas les vraies données ; la baisse est refusée quand la copie qui la porte entre au dépôt.
