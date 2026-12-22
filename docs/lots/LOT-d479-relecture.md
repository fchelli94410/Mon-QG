Verdict : pro

Lot d479 (dossier réservé aux robots du PC), relu de 24ab76d2d15e93b0e570020afc6f0adfcc4dad2c à cf84399ba8fac4fbffb403ef6e1ecd40a7cebf55.
Relecteur : agent indépendant (sonnet), en lecture seule, dans un dossier séparé. Trois relectures : la première avait dit « non » (1 GRAVE, 7 MOYEN, 3 FAIBLE) ; la deuxième, sur 8d19917b, « pro » ; la troisième, sur l'écart jusqu'à cf84399b, « pro ».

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
1. pc/depot-robots.mjs:150 : dossier installé avant ce lot (sans « tenue ») et version en ligne cassée au tout premier --maj : reste sur la version cassée ; l'erreur est dite et la mise en service refusée.
2. pc/depot-robots.mjs:70 : un verrou pris par le veilleur au même instant pourrait être effacé (fenêtre minuscule, lecture seulement).
3. pc/taches-robots.ps1:70 : si la remise en place des tâches échoue mais que --hors-service réussit, l'alerte est coupée alors qu'une tâche peut encore lancer le dossier des robots (lecture seulement ; l'erreur est affichée).

Troisième relecture : départ du contrôle X-2 / AG-X recalé sur 2785b7fa (home.js : une seule ligne changée, la branche quoi=robots-pc, derrière vientDeGithub) ; avec une ligne ajoutée à home.js les deux tests échouent encore ; message de taches-robots.ps1 juste dans les deux appels ; tests du lot 17 sur 17 en LF et en CRLF.
La fiche avait oublié ce nouveau SHA relu (MOYEN) : mise à jour ici.

Exécuté par le relecteur : tests du lot, coupure, installation refusée, OneDrive absent, script des tâches avec commandes factices, X-2 et AG-X. Aucune tâche Windows modifiée. Suite complète non lancée par le relecteur.
