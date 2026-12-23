Verdict : pro

Lot e48-calc : deux relectures indépendantes (agents sonnet, lecture seule) de base 1e58615b0f6e41eeb5b4aea8f81b06b88287776a à relu 8fb7a14ba3e8fa552adffd1b0e8983873fe3b542.

1re relecture (a54d8dc78fd7a2399, sur 1137ab6f) : pro, GRAVE aucun. MOYEN : classerCases ignorait le statut de la case (case « écart » ou « à prouver » pouvant sortir juste) ; ancien jeu sans comptes par case et journal sans preuves_lignes non traités. Corrigés au commit 8fb7a14b (seule une case juste au calcul est classée ; ancien rangement = à prouver avec sa raison, jamais juste ni « à 0 ») et testés (E48C-6, E48C-7). FAIBLE : test E48C-2 creux (réécrit : comptes rangés = comptesDesCases), commentaire « vente encaissée » corrigé.

2e relecture (a1eccccd14864d842, sur 8fb7a14b) : pro, GRAVE aucun, MOYEN aucun ; 250/250 tests e48 et Chelsy C2. FAIBLE laissés pour le lot de l'écran : vérifier que la liasse vient du journal lu (sources.journal) ; statut de la ligne 512 non relu (aucune n'est « à prouver » dans la configuration) ; E48C-2 compare deux sorties du même code (E48C-1 couvre le contenu).

Statuts et montants de casesEntite inchangés (suite Chelsy C2 entière verte, seule la version change). Taille du jeu journal-fci 2025 actuel mesurée : 312 436 octets, 265 écritures, 585 lignes (avant ajout des preuves).
