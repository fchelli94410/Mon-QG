Verdict : pro

Lot date-montant, base 7c60fc39b79eb78a3e2499814cecc8d1b0fe40c6, dernier commit de code relu cfc0dfeecc784df0f81908c8d9f03e5f4eb2818c.

Deux agents indépendants, différents de l'auteur, en lecture seule.

Première relecture (7c60fc39b79eb78a3e2499814cecc8d1b0fe40c6..5f8ee190b79fbf02e8cb1dbefa4b1ccc7339bf02) : pro, aucun GRAVE.
- Ancienne et nouvelle lecture comparées sur 300 000 textes générés : aucun vrai montant perdu quand il est connu.
- Montants de mille euros et plus déjà vérifiés : 17 sur 17 trouvés, aucun changement (lignes des montants passées dans les deux lectures).
- Pièces au montant noté mais non prouvé : 16, dont 9 sans texte ; sur les 7 autres, aucun changement.
- MOYEN : bornes (jour, minutes, longueur) et position du montant non éprouvées par les tests. Corrigé.
- FAIBLE : « nn/nn » qui n'est pas une date devant de vrais milliers perd ses milliers (choix de la fiche, écrit dans le plan) ; montant complété par des zéros (très rare) ; le jour sorti reste un nombre faible, jamais une preuve.

Seconde relecture (jusqu'à cfc0dfeecc784df0f81908c8d9f03e5f4eb2818c) : pro, aucun GRAVE ni MOYEN.
- Les quatre points sont éprouvés : retirer une garde ou la position fait échouer un test.
- FAIBLE : le 31 du mois n'a pas de cas de test ; la règle du zéro n'est pas citée dans le plan.
