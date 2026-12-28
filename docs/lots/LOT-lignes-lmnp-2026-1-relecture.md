Verdict : pro

Base : 18ee95cafdd416ee93de614344ae869c2d438ee4
Relu : 4500ef9ce5b7b2ad7717bbc74c7409267bde3572

Trois lectures par trois agents neufs qui n'ont pas écrit le code :
- agent aa8d3df3c3a527f3b, « pro », 0 grave, 2 moyens, 6 faibles, sur le premier commit de code 902e5a0b173ddaa52cb87cb986d5ca4c21d73ffc ;
- agent a7d450e6c704c5632, « pro », 0 grave, 0 moyen, 4 faibles, sur d88d77878f4234f2d27e796b341c276753ff5778 ;
- agent a283ab539440377f8, « pro », 0 grave, 2 faibles, sur la version relue ci-dessus (un test et les essais ajoutés, aucun code d'appli).

Corrigé entre les deux : les deux règles « vie privée » et « frais de banque » ne prennent plus un prélèvement, un virement ni un prêt qui contient un de leurs mots, avec un essai ; le journal dit que les scans retrouvés sont gardés quand le recalcul est refusé ; le message d'une relecture arrêtée en route ne dit plus que rien n'a changé.

Limites connues, sans chiffre faux :
- sur un paiement par carte, un mot de la liste est accepté n'importe où dans le libellé : le risque est une charge oubliée, jamais une charge en trop ;
- la fin des libellés de frais de banque reste libre ;
- « N sur N » porte sur les lignes lues : il ne prouve pas que les relevés sont complets ;
- une ligne sans règle est comptée deux fois dans le nombre d'écarts du passage depuis la base, bloquant de toute façon ;
- la phrase « scans retrouvés plus haut » s'affiche aussi quand aucun ne l'a été ; la ligne d'avant donne le vrai nombre.

Vérifié par les relecteurs : anciennes règles identiques et dans le même ordre, 2025 sans relecture ajoutée, compteur qui ne touche aucun montant, aucune règle nouvelle qui crée une charge ou choisisse un bien, six sabotages du code attrapés par les essais, environ 300 libellés inventés, aucune donnée personnelle lisible.

Non vérifié par eux : vraies lignes de banque et suite complète (faits par l'auteur, voir la fiche) ; passage en ligne.
