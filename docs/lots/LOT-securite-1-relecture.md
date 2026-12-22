Verdict : pro

Lot securite-1, relu de 11792fc3f3501efba535b5c2e21ca2473dfc7efa à 691b89749ec6ac81daeeb8fcf35e883210d22ec8.
Relecteur : agents indépendants (sonnet), en lecture seule, dans un dossier séparé. Troisième relecture ; la première avait dit « non », la deuxième « pro » avec deux MOYEN, corrigés puis relus.

Objet : un test bloque la mise en ligne si une donnée personnelle nouvelle (téléphone, IBAN, RIB, carte, numéro de sécurité sociale, clé secrète, document en clair) entre dans le dépôt. Il ne montre jamais la valeur.

Points des relectures précédentes, réglés : écritures manquées (téléphones collés ou en liste, IBAN en minuscules, ponctué ou précédé d'un numéro de TVA, RIB à tirets, cartes Amex et Mastercard 2), secrets et types de fichiers ajoutés, UTF-16, valeur visible dans un nom de fichier, liste contournable par un nombre négatif, faux blocages sur les références collées, sortie pour les fichiers inventés (tests/donnees-inventees/).

Troisième relecture : aucun GRAVE, aucun MOYEN.
- FAIBLE : faux blocages possibles sur des formes rares ; aucun trouvé dans les 200 derniers commits.
- FAIBLE : jeton de plus de 2 000 caractères, téléphone collé à un mot : non vus.
- FAIBLE : clé secrète écrite dans un nom de fichier non masquée ; renommer un fichier listé demande de corriger la liste à la main.

Lancé par le relecteur : le test (4 réussis), cartographie (6 réussis), eslint, contrôle des montants, rejeu des 200 derniers commits, échec provoqué sans valeur affichée.
Lancé sur la première version (mêmes deux fichiers) : suite complète, 6 340 réussis, 0 échec. La recette relance tout.
