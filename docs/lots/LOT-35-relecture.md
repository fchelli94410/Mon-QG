Verdict : pro

Lot 35 (action 13 de la feuille de route : pièces des gérants reliées aux lignes des comptes rendus).
Base : 3d028336fc299af21b554485418fc49892021052
Relu : 9bea79893eec62eeb8758310f5ac5ba68a036cdb

Relecteur indépendant : agent affcd3defadd1a5a5 (4e relecture ; les 3 précédentes « non » ont été corrigées : plage de SHA, période lue comme mois, pièce rivale sans période, bloc « Total du lot » à plusieurs lots, montant en clair dans un test, période contraire qui rendait une autre ligne unique, écritures de dates et de lots).

Contrôles : node --test lots 35/27/26 + garde-fous : 37 réussis, 0 échec ; npm test complet : 5 272 tests, 0 échec, 139 sautés ; controle-lot --montants : 0 erreur ; aucune valeur propre à l'utilisateur dans le code ; tests sur données fictives.

GRAVE : 0.
MOYEN (pour un lot suivant, aucun lien faux possible sans ligne du gérant au même montant, même mois, même bien, même source) :
1. partDuLot : un 2e lot écrit « Garage 8 », « Appartement 8 », « Lot8 » collé n'est pas reconnu dans un bloc « Total du lot ».
2. periodeImprimee : « Émis le 20/06/2025 - 01/07/2025 au 30/09/2025 » lit une fausse période (au pire une pièce reste à prouver).
FAIBLE : « Sous-Total du lot » ; jour non contrôlé dans « appel de fonds du jj/mm/aaaa » (hérité du lot 27) ; mois/jour non contrôlés dans periodeImprimee ; dates d/m sur un chiffre après le mois d'appel.
