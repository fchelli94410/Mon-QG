Verdict : pro

Lot FCI-32ter-1 (22/12/2026) : à-nouveaux de l'exercice comparés au bilan 2033-A de l'exercice précédent (plaquette N-1 rangée par l'entrée pieces.<entité>.liasse_precedente, jeu liasse-<entité> de N-1). Chaque compte du FEC N-1 est placé dans sa case par les règles de config/liasse_is.json (centimesIS) ; case égale à l'euro, à zéro des deux côtés, écart, non lue ou non comparée (cases sans règle ou hors calcul). 120/129 jugés en case 136. Compte général soldé : case seulement si une seule possible. Panne ou exception de la plaquette N-1 : grand livre et inventaire rangés quand même, robot rouge à la fin.

Base : fcbc5d2a5eafd012474961c3eda34edd99bce9ef
Relu : 8b3555caeec6fbc186f66a34cc2104a70e1b9550

Plan : plan-B2-32ter-1.md v1 « non », v2 « pro ». Code : relecture a267f46fa6b96097e « pro » (3 MOYEN, 1 FAIBLE corrigés) ; a91faae17076b1c7f « pro » (MOYEN test serveur sans assertion, FAIBLE exception : corrigés) ; a124dbcdfaa5c7d48 « pro » ; ac3b39c55e6493845 « pro » (forme req embarquée Vercel). npm test : 6376 tests, 1 échec (vercel-embarque) corrigé puis relancé seul : 0 échec. GRAVE : 0.
