Verdict : pro

Lot d479 (dossier réservé aux robots du PC), relu de 24ab76d2d15e93b0e570020afc6f0adfcc4dad2c à 8d19917b20db2db944f17d4b0630423be2951913.
Relecteur : agent indépendant (sonnet), en lecture seule, dans un dossier séparé. Deuxième relecture ; la première avait dit « non » (1 GRAVE, 7 MOYEN, 3 FAIBLE).

Points de la première relecture, tous revus corrigés :
1. GRAVE, coupure ou installation refusée dites « à jour » : rejoué, l'ancienne version revient, l'erreur reste dite, mise en service refusée.
2. Échec de --hors-service ignoré : rejoué, le script s'arrête en erreur.
3. Alerte jamais fermée après le retour : test ciblé et lecture.
4. Fausse alerte si mise en service tardive : test ciblé.
5. Verrou seulement lu : test ciblé ; --retour à la main pendant le tour de 3 h reste une limite écrite dans D479.
6. Panne au 2e lot de paquets : test ciblé, rien échangé, retour sans Internet.
7. Tâche Windows repointée ailleurs : test ciblé, et lecture juste des vraies tâches.
8. « Bandeau rouge » annoncé à tort : texte de D479 corrigé.
Faibles (état après échec OneDrive, --hors-service sauté, imports tardifs) : corrigés pour les chemins écrits en clair.

GRAVE : aucun. MOYEN : aucun.
FAIBLE, restants et connus :
1. pc/depot-robots.mjs:159 : dossier installé avant ce lot (sans « tenue ») et version en ligne cassée au tout premier --maj : reste sur la version cassée ; l'erreur est dite et la mise en service refusée.
2. pc/taches-robots.ps1:40 et :70 : si la remise en place des tâches ET --hors-service échouent ensemble, le message dit à tort que les tâches sont remises.
3. tests/depot-robots.test.js, dernier test : échoue sur une copie aux fins de ligne Windows (CRLF) ; passe en LF, comme sur la recette.
4. pc/depot-robots.mjs:80 : un verrou pris par le veilleur au même instant pourrait être effacé (fenêtre minuscule, lecture seulement).

Exécuté par le relecteur : tests du lot (17 sur 17 en LF), coupure, installation refusée, OneDrive absent, script des tâches avec commandes factices. Aucune tâche Windows modifiée. Suite complète non lancée par le relecteur.
