Verdict : pro

Base : b6960278b16bf073705d566dd7a93bce92300698
Relu : 75368f252ec5a9904d393137a440b5bfe96613d3

Ce lot remplace dette-reglee-1 (branche claude/dette-reglee-1, jamais mise en ligne), arrêté par la règle du dépôt après trois relectures « non », quatrième « pro » : débit au compte d'attente ou rendu qui prouvait un 408 ; un même 408 pour plusieurs dettes ; dette au paiement non sûr prenant la place d'une dette payée. Reparti d'une fiche neuve de 21 cas qui contient ces pièges, jugée avant le code.

Deux relectures de tout le lot, puis une de sa réunion avec les lots envoyés le 28/12 au soir, par trois agents neufs qui n'ont pas écrit le code.

1. Agent a86d7763189554e99, sur 1d63377eabec64e537597264f79c9e66731badfa : « non », 1 grave (la ligne qui règle la dette était cachée au module des gérants : la même dépense imprimée par un gérant pouvait passer en charge sans alerte de double compte), 1 moyen (dette dite réglée quand le classement diffère de la ligne imprimée), 4 faibles. Tous corrigés, avec un essai pour chacun.
2. Agent a3565f0e7eab7c19e, sur 6c5f9598126ec6afc9f831b3c907a4d158c99116 : « pro », 0 grave, 1 moyen, 5 faibles.
3. Agent a83862d0aa919bd98, sur le commit relu, pour la réunion (parents b2a444f58 et 8cb91730d) et les causes posées : « pro », 0 grave, 0 moyen, 1 faible.

Vérifié par la deuxième : douze mille mondes tirés au hasard, chaque ligne écrite une seule fois, journal équilibré, jamais un 408 servi deux fois, aucune dette perdue ; dix-sept mutations dont seize vues ; tous les usages du classement par les gérants ; fonctions sorties du journal identiques ; règle comptable inchangée ; aucune donnée personnelle. Vraies lignes rejouées hors ligne par l'auteur, pas par les relecteurs : une seule ligne change l'année suivante, aucune l'année fermée.

Restent, dits, pour un prochain lot :
- moyen : la facture d'une dette, si elle était reliée à un autre débit que son paiement, compterait encore l'année suivante ; le journal d'avant fait déjà pareil, et aucun chemin réel n'y mène (une facture d'une autre année est reportée au compte d'attente) ;
- faible : une part de classement au montant illisible à côté d'une ligne entière : la liste dit « réglée », la ligne est au compte d'attente ;
- faible : un 408 écarté par une ligne qui finit au compte d'attente (il faut trois dettes, dont deux de même montant) ;
- faible : paiement rejeté, puis même dépense imprimée par un gérant : à prouver, sans parler de la dette ;
- faible : le filtre « ni appel ni taxe de l'exercice » des gérants n'a pas d'essai propre ;
- faible : 408 à départager et paiement représenté après le 31 mars : la ligne d'avril n'en porte pas la raison ;
- faible : une dette au 401 dont le 408 a servi à une autre porte la seule cause « ouverture non soldée », la raison étant juste.
