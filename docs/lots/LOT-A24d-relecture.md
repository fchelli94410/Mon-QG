Verdict : pro

Base : 0f5fdc9c3d708c5defca50715a851fcec80c33de
Relu : 2ee72970c4ec5be5ec8c39355807948f862651aa

Quatre relectures par des agents indépendants de l'auteur, en lecture seule.

1. Relecture du lot entier (jusqu'à 4d2f46f3) : « pro », aucun défaut grave. Moyens : ancien solde ou impayés sur un appel, période de garantie sur un achat, période en toutes lettres à côté d'une période en chiffres. Les trois ont été corrigés ensuite.
2. Relecture du complément (46b4d946) : « non », aucun défaut grave ; les mots « garantie » et « impayé » écartaient des avis d'assurance ordinaires. Corrigé.
3. Relecture finale à 80a39ddb (complément et lot entier) : « pro », aucun défaut grave. Tests A24d et lot 25 : 26 sur 26. Expressions valides et rapides (1,3 ms au pire sur 30 000 caractères). Aucun nom ni montant réel.
4. Relecture du dernier commit (2ee72970c4ec5be5ec8c39355807948f862651aa) : « pro » ; seul un commentaire « inventé » ajouté à un essai. La plage contient aussi la fusion automatique de la recette, déjà en ligne, relue dans ses propres lots.

Restes notés, non bloquants (tout montant reste « à prouver ») :
- « sommes impayées », « reprise de solde » ou « montant restant dû » ne sont pas reconnus sur un appel de fonds ;
- un avis rangé dans l'exercice précédent et payé dans l'exercice n'apparaît pas ;
- une facture qui cite « ancien solde : 0 » va à part par prudence ;
- une panne de lecture des textes est signalée dans les sources, et réglée au recalcul suivant.
Les tests ont été écrits en même temps que le code, pas avant.
