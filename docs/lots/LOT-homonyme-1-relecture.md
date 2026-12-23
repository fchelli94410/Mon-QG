Verdict : pro

Base : c5eea46d7922da421605082676b31d353da3e6d4
Relu : 267755270ac07d74acb63b18aff571e8ad544af2

Relecteur indépendant adaa0c1feb8feae79, après un premier « pro » (acda6af4660c6648b, sur 382e0fe8) dont les remarques ont été corrigées.

GRAVE : aucun. MOYEN : aucun.

FAIBLE
1. api/_coeur/guichet.js : contact au nom composé écrit « Nom Composé, Prénom », sans adresse : un expéditeur qui affiche seulement ce nom composé est retenu. Rare ; correction proposée : garder le nom entier s'il commence par une particule.
2. api/_coeur/guichetProd.js : sans adresse connue, « Prénom Nom - Société » n'est pas reconnu pour « Prénom Nom ». La question reste ouverte, sans dégât, comme la fiche le prévoit.
3. Un ancien commit du lot portait dans un test un nom proche d'un contact déjà présent dans le dépôt ; retiré.

Vérifié : remarques précédentes corrigées et testées ; tests homonyme 13/13, guichet et c119 30/30 ; 9 pannes mises exprès dans une copie, toutes vues par les tests ; format des mails de _souvenirs.js conforme au découpage ; fermeture normale avec adresse, accents, parenthèses, destinataire unique ; adresses des tests inventées. Non fait par le relecteur : suite complète, vraies données.
