Verdict : pro

Lot A26j-11 : dépenses d'un gérant écrites d'après un lien rangé, refacturation au locataire.

- Base : ea160b305b908fb85ae3657744455448379d324f
- Relu : d3bc86a94e59248ec6b6c24437816a29779ea893

Deux relectures indépendantes, par deux agents neufs qui n'ont pas écrit le code.

1. Relecture de tout le lot (agent af347dd6d34e68eed, sur 430948ce5980f21e77cb5592148d970b59495a62) : « pro », aucun GRAVE. 3 MOYEN, corrigés dans le commit suivant : refacturation possible alors qu'une autre dépense du même montant restait listée ; liste des équipements exclus trop courte (cumulus, radiateur, climatisation) ; deux charges égales et détail négatif sans essai. 1 FAIBLE corrigé : ligne d'achat au libellé d'une TVA sur honoraires.
2. Relecture du lot corrigé, dernier code (agent ad5a188b6457f5928) : « pro », aucun GRAVE, aucun MOYEN. 57 tests sur 57 ; copie de la vraie base : 93 écritures avant, 100 après, les 93 identiques, aucune ligne perdue, aucune source en double, les 7 nouvelles « à prouver ».

FAIBLES gardés pour le lot suivant des gérants : essai de la ligne de TVA d'un achat en double compte ; essai de la remarque de facture seule ; mots « changement » et « nouveau » à ajouter aux exclusions (la charge reste « à prouver » avec sa réserve) ; essais de quelques mots exclus. FAIBLES d'avant ce lot : double compte cherché à 45 jours.

Contrôles : aucun test, contrôle ni étape de recette retiré ; aucune valeur privée vue dans les ajouts. Non vérifié par les relecteurs : la suite entière et la base en ligne.
