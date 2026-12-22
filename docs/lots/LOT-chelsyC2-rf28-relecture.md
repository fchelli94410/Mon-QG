Verdict : pro

Lot chelsyC2-rf28 : ligne « sci-n » des corrections fiscales (2033-B 330 / 350) chiffrée sur la ligne 28 de la 2072 de chaque SCI (résultat fiscal de l'associé, euros imprimés, sans prorata), jamais sur le résultat comptable ; motif du PV d'affectation de l'AG de l'année sur les comptes de l'année précédente ajouté aux lignes « sci-n1 ».

Base : f73b72862625d75e334e8411cf821f840bd40c63
Relu : 3c425984d5924e5de62735ef4b241ddde52b6cd6

Relecteur : agent indépendant Sonnet, lecture seule, 22/12/2026 vers minuit (Paris). Tests lancés par le relecteur : chelsy-c2-rf28, 2b3a, 2b3b2, 2c6 : 19 passent, 0 échec.

GRAVE : aucun. Essais de casse sans succès : × 100 sans prorata ; signe 330 / 350 ; zéro (et moins zéro) → case nulle ; null, non entier, chaîne ou absent → ligne sans montant, aucun repli sur le résultat comptable ; ancien fait (pieces-entite.js:376) → null avec sa raison ; cases 330 / 350 sans montant quand une ligne sci-n n'en a pas ; N-1 = OD du journal ; années du motif tirées de l'exercice ; is-bornes.js non touché ; version liasse-entite-16 et test épinglé à jour ; données de test inventées, aucune valeur de l'utilisateur.

MOYEN (reportés au lot suivant du rattachement) :
1. config/decisions-compta.json:177 et od-fin.js:174 disent encore « statuts non lus » alors que deux statuts sont lus ; ce texte est recopié dans les lignes sci-n1. Corriger od-fin.js demande de monter la version du journal.
2. La décision ne cite que les statuts de deux SCI ; ceux de la troisième sont introuvables : le dire dans le texte.

FAIBLE : lignes sci-n1 sans montant sans motif du PV ; raison sci-n sans mesure de l'écart avec le résultat comptable × parts ; tests sans exercice direct de rfAssocie ni de la conversion de l'ancien fait ; commentaire od-fin.js:141-143 à revoir ; section Avancement du plan à tenir.
