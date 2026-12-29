Verdict : pro

Base : 3e3a61d0cb7e1c9aeae257e67cae1ab2159da4bf
Relu : be444914ea898b4e4909e5c520784e90e7b7e645

Deux relectures par des agents neufs qui n'ont pas écrit le code :
- agent a84eb107dd3b3871f, tout le lot jusqu'à 907433ed0221f4a072a37aa5205f54f6cdf47208 : « pro », 0 grave, 2 moyens, 3 faibles ;
- agent aeff2a055f175d7fe, l'écart ajouté depuis puis tout le code du lot jusqu'au commit relu : « pro », 0 grave.

Vérifié par eux : preuve « total perçu » changée = journal refait ; pièce d'origine intacte, copie jugée en entier ; un centime d'écart bloque ; journal d'avant le lot jugé comme avant ; champ rangé déclaré ; essai du branchement rouge quand on le retire (demandé par le premier relecteur, ajouté).

Restent, dits :
- moyen : le crédit de janvier d'un gérant est cherché au montant du solde de ce seul lot, ou au nom du gérant. Un crédit du total de tous ses lots, au libellé sans son nom, n'est pas vu. Le compte reste alors « en attente » du relevé de l'année d'avant, jamais « juste » ;
- faible : un autre bien nommé seulement dans la remarque de la pièce de conciergerie n'est pas vu ; l'écriture reste « à prouver » ;
- faible : le solde attendu du gérant vient des mêmes lignes que son 467 ; l'égalité prouve la cohérence, pas le virement de l'année d'avant : le relevé est demandé ;
- faible : des gardes doublées par d'autres dans journal-gerants-ouverture.js et journal-validable.js n'ont pas leur essai propre.

Suite complète de l'auteur : un échec, dans un essai de minuterie (tests/calcul-a-part.test.js) pendant que d'autres essais tournaient ; relancé seul, il est vert.
