Verdict : pro

- base : d3b9f2fa6e4e86661993e4fd213225aa79e6ae52
- relu : 6d5ec044ec8832bcccbacf38c78741b4b812ba3d
- premier relecteur : agent af3ac82fc833bb516, sur le code avant correction (37d894fb) : pro, 0 GRAVE, 2 MOYEN.
- second relecteur : agent a6796b07eb42c9bad, sur base..relu ci-dessus, correction comprise : pro, 0 GRAVE.

## MOYEN, corrigé dans le lot
La panne « cause remise » posait une cause d'une forme que le code ne produit jamais : remise à la vraie forme, toujours vue sur une comparaison.

## MOYEN, hors du lot, dit au fil LMNP
api/_ecritures.js:101 (`aNouveaux`, appelé par api/_lmnp_pieces.js:105 et :112) rouvre l'année après affectation du résultat, alors que le choix dit « avant répartition ». La panne du bénéfice rouvert au 120 ne couvre que compta/faits/journal.js : « testé » vaut pour ce journal, pas pour cet ancien chemin.

## Limites gardées
- compta/preuves/dotations-jours.js ignore une mise en service déclarée dans l'exercice si le tableau porte une entrée l'année d'avant, et rend l'annuité entière : écart entre le texte et le code, dit au fil LMNP.
- Repli prudent : api/_compta_faits_classement.js:73 applique la même règle, sans panne ici.
- « Colonne fin à 0 » : panne vue par le compteur seulement.
- Une panne ne prouve que la phrase « prouve » de sa ligne.
- Trente-trois choix restent à découper : l'étape 51 n'est pas finie.
