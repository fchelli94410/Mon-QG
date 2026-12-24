Verdict : pro

Lot A26j-11 : dépenses d'un gérant écrites d'après un lien rangé, refacturation au locataire.

- Base : ea160b305b908fb85ae3657744455448379d324f
- Relu : 02b433da85d30cbcaaf7a51d4da08ed9d0e671b8

Deux relectures indépendantes, par deux agents neufs qui n'ont pas écrit le code.

1. Relecture de tout le lot (agent af347dd6d34e68eed, sur 430948ce5980f21e77cb5592148d970b59495a62) : « pro », aucun GRAVE. 3 MOYEN, corrigés dans le commit suivant : refacturation possible alors qu'une autre dépense du même montant restait listée ; liste des équipements exclus trop courte (cumulus, radiateur, climatisation) ; deux charges égales et détail négatif sans essai. 1 FAIBLE corrigé : ligne d'achat au libellé d'une TVA sur honoraires.
2. Relecture du lot corrigé, dernier code (agent ad5a188b6457f5928) : « pro », aucun GRAVE, aucun MOYEN. 57 tests sur 57 ; copie de la vraie base : 93 écritures avant, 100 après, les 93 identiques, aucune ligne perdue, aucune source en double, les 7 nouvelles « à prouver ».
3. Fusion avec la recette (lots PP4 et A77lk), trois conflits de version réglés à la main (agent a8c046d45c8619ff9, commit dd3d81c2) : « pro », rien perdu d'un parent ni de l'autre, 185 essais réussis, 19 sautés faute de clé.
4. Règle « lmnp-gerant-brut » complétée : avis d'expert-comptable « pro » (agent a241ed2be932bc75d), docs/lots/LOT-A26j-11-regle.md.
5. Dernier commit, source et avis de la règle (agent a46e6e19493d2bf80) : code et réglages bons, un « non » sur une phrase du rapport de la règle qui disait plus que lu ; phrase corrigée, puis « pro » (agent aca71b95b807bae27).

FAIBLES gardés pour le lot suivant des gérants : essai de la ligne de TVA d'un achat en double compte ; essai de la remarque de facture seule ; mots « changement » et « nouveau » à ajouter aux exclusions (la charge reste « à prouver » avec sa réserve) ; essais de quelques mots exclus. FAIBLES d'avant ce lot : double compte cherché à 45 jours.

Contrôles : aucun test, contrôle ni étape de recette retiré ; aucune valeur privée vue dans les ajouts. Non vérifié par les relecteurs : la suite entière et la base en ligne.
