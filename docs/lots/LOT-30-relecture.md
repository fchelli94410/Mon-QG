Verdict : pro

Lot 30 : capital restant dû des prêts lu sur les tableaux d'amortissement (compta/preuves/prets-bilan.js), contrôle de la case 156 de la 2033-A dans compta/preuves/liasse-entiere.js, rangement des tableaux par le robot Classement (api/_compta_liasse_juge.js, op liassejuge doc=pret), signature des tableaux dans la base de la liasse (api/_compta_base.js).

Base : 404b4d3079837b86ec55d0a57e2763a356d72abb
Relu : dc628a02930e5e9f29886f39e970b6418292f7e5

Relecteurs indépendants : relecture 1 « non » (échéance illisible sautée, signature non testée, colonne LCL, texte d'un autre document accepté, montant dans un chemin), corrigé en 835f87ac ; relecture 2 « non » (statut 156 non testé sur une case lue, dernière colonne CA non contrôlée, ligne ECH non reconnue sautée), corrigé en dc628a02 ; relecture 3 (agent ac2de26b0a6f6c785) : « Verdict : pro », aucun GRAVE.

Restes notés pour un lot suivant (non bloquants) : MOYEN bornes du taux de quote-part et source de cause_ecart non exigée par un test ; MOYEN câblage prets: pretsPourLiasse non testé de bout en bout ; MINEURS : tableau déjà rangé avec un nouvel identifiant, colonne différés LCL dans les montants admis, Object.hasOwn, prêts soldés, Montévrain sans tableau, chaîne contrôlée sur la seule ligne retenue.

Tests : tests/compta-lot30.test.js (10 tests) ; npm test complet sur dc628a02930e5e9f29886f39e970b6418292f7e5 : 5 185 tests, 0 échec.
