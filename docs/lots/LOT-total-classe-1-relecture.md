Verdict : pro

Lot total-classe-1, relecteur agent a5dc3cb6608b6ecf5 (neuf), le 24/12/2026.

- Base : 28c5b947147814e37dfce02faea84dd7067fc0ee
- Relu : e077159f16ad4c17cf029551ee1bf4db522994d0 (code et tests de 23b7e538)

## Lancé, hors dépôt
- Sept vrais textes, avant et après : résultat identique sur six, dont les deux de la base (30 et 100 comptes, 0 refus). Sur le septième, mêmes comptes ; seul disparaît le refus à tort.
- Dernier total avant chaque total de classe effacé, un par un (34 cas) : toujours refusé, jamais perdu en silence.
- Modèle écrit par le relecteur, 13 sortes de lignes : toutes les suites de 1 à 5 lignes (402 233) et 400 000 au hasard, 0 écart. Aucun total de classe compté.
- Sur l'ancien code, 8 des 12 essais du lot échouent ; les 4 autres vérifient un comportement inchangé. 20 pannes posées, 15 font rougir un essai.
- Cas recopiés mot pour mot, résultats exacts ; aucune donnée privée trouvée.

## Constats
- GRAVE : aucun. MOYEN : aucun.
- FAIBLE 1 : quatre détails de lecture sans essai (fin du mot « Classe », casse et fin de ligne de « (Suite) », position du refus). Code juste.
- FAIBLE 2 : un compte sans total suivi directement d'un autre compte disparaît en silence : limite d'avant, écrite dans la fiche.
- FAIBLE 3 : numéros de comptes génériques dans les essais.

## Premier passage : « non » (agent a17b2d66c813fb002, sur 99615f40c6b39383cab91062c3f1e2e0fed277bf)
GRAVE : un compte de trois pages, écritures sur la deuxième et suite vide sur la troisième, n'était plus refusé. Corrigé dans 23b7e538, avec deux essais, puis relu en entier ci-dessus.
