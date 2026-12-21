Verdict : pro

Lot FCI-31d-3 : lettrage des encaissements de ventes (ecrituresVentes, api/_compta_tva_ventes.js) sans ancienneté. Avant : la plus ancienne de plusieurs factures du même client au même reste dû était prise. Après : une seule facture possible, sinon « à prouver » avec les n° en cause. Note config/fci.json › ventes réécrite ; test sur 3 factures inventées d'un même client au même TTC (rouge avant, vert après).

Base : bc4e98bd274f53d61a37020ae015dff2fbaebeac
Relu : f08dc2e09823c0650017160cb33f83471e8cded3

Relecture 1 (agent a3fb0926d58ea46c8, Sonnet) : « pro », 0 GRAVE, 0 MOYEN. Même prédicat qu'avant (find devenu filter), appelant unique api/_ecritures.js, comportement inchangé pour 0 ou 1 facture possible (antérieures, ouverture, TVA virée, créances). Tests : tva-ventes 18/18 ; 12 fichiers liés, 0 échec.
FAIBLE reportés au lot 31d-2 : payeur comparé en sous-chaîne (client imprimé en mots entiers dans 31d-2) ; test dédié « facture antérieure + facture de l'exercice au même reste dû » (vérifié à la main par le relecteur) ; deux encaissements identiques pour deux factures identiques restent à prouver tant que le lien par n° imprimé n'existe pas.
