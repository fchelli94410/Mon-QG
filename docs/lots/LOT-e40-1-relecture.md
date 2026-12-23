Verdict : pro

Lot e40-1 (action 40 de la déclaration de revenus : statut de chaque case), relu par l'agent indépendant a2d307f4d9c899979 (sonnet), en lecture seule, sur base eacaf6ce0a8b4993d1756630dcc4b30abe1b02b1 et relu d6771255852fc6c09739d43418bf0dc576be2836.

GRAVE : aucun. MOYEN : aucun.

Vérifié par le relecteur : tests/e40-cases.test.js 9/9, tsc sans erreur ; la règle DSAE lit le bon chemin du vrai jeu « statutbic » (valeur.statut.affiliation.reponse) et suit la fiche (« oui » et cochée = juste, « oui » sans coche = écart, sinon à prouver ; illisible et imprimée deux fois avant tout statut) ; 5GA = exercice - 10 … 5GJ = exercice - 1 ; 0 case sans statut ; le robot lance cases40 après statutbic ; ni montant ni nom réel dans le code, les tests ou la ligne du robot ; rien de deviné ; cas et pannes de la fiche couverts.

FAIBLE (laissés, probabilité faible) :
- compta/faits/cases40.js:42 : lecture nulle à cause de plusieurs déclarations : la raison dit « pas encore rangée » (la vraie cause est dans le jeu « declaration ») ; environ 3 %.
- compta/faits/cases40.js:73 : bloc unique entièrement illisible : il disparaît sans mention ici (moins de 1 %).
- tests/e40-cases.test.js:21 : « statutbic » simulé, pas produit par jeuStatutBic ; ordre du robot non testé.
- La fiche de lancement nomme des sociétés et plateformes déjà citées dans d'autres documents du dépôt (aucun montant ni numéro).
