Verdict : pro

Relecture indépendante du lot cles-absentes, par l'agent a97bee6e0a4613c37 (n'a pas écrit le code), 24/12/2026.
Base : 0c0d73d121511ab5b217b5a5db9fc841435c2924
Relu : 416c6028d04bfe71acf6a0dffa752119a21c5768

0 GRAVE, 0 MOYEN, 2 FAIBLE.
- FAIBLE : le refus d'un avis fabriqué est essayé automatiquement par la valeur de la signature seulement ; les trois adresses ont été essayées à la main, refusées.
- FAIBLE : « clé posée après coup » est prouvé par le code (réglage lu à chaque demande), pas par un essai à part.

Essayé : 4 tests sur 4 ; essais 1 et 3 en échec sur le code d'avant ; retirer une seule des deux gardes fait échouer l'essai 1 ; serveur local sans réglage : 401, 503 et 404 comme prévu ; avec réglage : signatures et codes inchangés. Même module partout, donc une seule valeur au hasard par démarrage. Aucune valeur réelle écrite en dur.

Ajout du 24/12/2026 (agent aa1700a9d44534f6e) : relu jusqu'à 1b5a0a89e1399e43c3cd7c93ef0e8df047095e0b. Seul changement de code depuis 416c6028 : tests/cles-absentes.test.js, textes d'essai nommés autrement pour le contrôle des secrets écrits ; assertions et valeurs envoyées identiques. « pro », 0 GRAVE, 0 MOYEN, 0 FAIBLE ; 20 tests sur 20. Puis jusqu'à f4c5b72f0b25a7d54ee917b605120df1912be020 (agent a28c2bba39c95858b) : essais rejoués sur cette version, seul le numéro de version change ; « pro », 0 GRAVE, 0 MOYEN, FAIBLE : l'avis Outlook refusé est un essai à la main, sans test ; case vide (et non faite d'espaces) pas essayée telle quelle.
