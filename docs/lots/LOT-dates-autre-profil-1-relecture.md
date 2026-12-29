Verdict : pro

Lot dates-autre-profil-1, relecture indépendante (agent a5e33fa2b681ec595, lecture seule) de base..relu :
- base : 6ece1284e5725de51d128116f9e1ba0860fb6850
- relu : 3f62867d1fd20c68ed1ed175820035c9b4ab762a

GRAVE : 0. MOYEN : 0.

Contrôlé : la clé de ligne Airbnb retrouve le fait (faitsA = new Map(entree.tous), mêmes paires que versementsAirbnb ; entree.tous = l'export entier, séjours à cheval compris). La date vient de la colonne « Date » de l'export, bornée par dateAirbnb (arrivée à arrivée + 31 jours), même règle que le profil principal ; clé absente = aucune date, sans exception. Booking : aucune date. Aucune date déduite. Ancien module (base) et nouveau lancés sur six entrées inventées : écritures, familles et lignes écartées identiques hors pieceDate. Version journal-autre-profil-6 présente dans VERSIONS. Pannes de tests/regles-choix.json retrouvées une fois chacune. node --test dates-autre-profil-1, compta-lot-arles-brut-1, compta-lotA77n : 55 réussis, 0 échec. Essais vrais.

FAIBLE :
- tests/dates-autre-profil-1.test.js:79-83 : l'essai « seule la date de papier s'ajoute » compare la sortie à elle-même ; la comparaison avec l'ancien module est faite dans les essais et par le relecteur, pas dans le dépôt.
- La « Date » d'Airbnb est celle de l'opération, imprimée dans l'export, comme pour le profil principal ; alertes date-piece-apres-ecriture et date-piece-avant-exercice attendues (prévues par la fiche).
- Hors lot : un fait daté du 30 février reste écrit par entreeAutreProfil (inatteignable : faits/airbnb.js vide toute date illisible).
