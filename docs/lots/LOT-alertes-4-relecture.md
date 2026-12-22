Verdict : pro

Lot alertes-4. Base : d33bf720c525217245d1033d38c06b5f5e1da795. Relu : a4eb1fde861b413ebb8c66cf5a5dde218f7f36d7. Relecteurs : agents indépendants, différents de l'auteur, en lecture seule.

Avis avant le code (ad2560be63aceb977) : « non », trois points repris dans la fiche, mais l'avis n'a pas été redemandé avant de coder. Redemandé après le code, le 22/12/2026 vers 23 h 40 (a28f74d9fdeacaaa5) : « pro », aucun GRAVE. EXCEPTION accordée par l'utilisateur le 22/12/2026 à 23 h 29 (carte « Oui, cette fois »), pour ce seul lot et ce seul motif « avis repris après le code » ; scripts/controle-lot.mjs n'est pas modifié. Pour que la fiche précède le code dans l'historique, les commits relus 50fefacc et 29cee0a2 ont été reposés à l'identique (même empreinte de modification, git patch-id) après la fiche : leur date d'origine, avant l'avis « pro », reste lisible.

Première relecture du code (a31cae5c49d6d615a) : « non », 1 GRAVE : un robot rallumé puis en panne redevenait « suspendu » quand son départ sortait de la liste de GitHub ; corrigé par la marque « repris » gardée dans robots:etat, avec son test. Seconde relecture (a0f0ff6098139313b) : « pro », aucun GRAVE.

Restes dits : MOYEN, un robot rallumé qui ne repart pas reste « suspendu » jusqu'à la date de fin. MOYEN, tant que Contrôles de nuit est coupé, les robots du PC ne sont plus surveillés. MOYEN, un tri interne raté se voit à la lecture suivante, sans alerte au journal. MOYEN, la mesure des fiches (api/_pieces_taux.js) ne lit pas la marque « repris » : son alerte reste affichée, mais peut encore dire « suspendu » après la reprise, jusqu'à ce que la liste soit vidée. FAIBLE : si robots:etat est perdu, la marque l'est aussi, au plus jusqu'à la date de fin.
