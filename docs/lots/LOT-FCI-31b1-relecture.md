Verdict : pro

Lot FCI-31b-1 : relevés de factures mensuels des frais bancaires d'une entité (FCI) lus une fois et rangés en faits ; chaque ligne de banque de famille 2 « frais bancaires » reliée à une seule facture par le n° de facture imprimé des deux côtés (montant au centime, même sens, date à 5 jours au plus), sinon « à prouver » avec une raison fermée.

base : 3ffad7bad24052c06dd2637d13e7d2dff013e220
relu : 5677dbd4e9fd38e2f50d1c48722a80a92228f907

Relecteurs indépendants : relecture 1 « non » (a36ae43385bb7f837 : G1 contrôles de lecture perdus quand le document est lu au passage d'une autre année ; M1 texte extrait de tous les PDF à chaque passage ; M2 factures des années voisines comptées sans ligne ; M3 nom du fichier et période en double non contrôlés), tout corrigé (3475f94) ; relecture 2 « pro » (aff7d25cab989bd57, 2 MOYEN corrigés en 2fb9340 : contrôles repris des jeux an-2 à an+2, TVA 0 seulement si l'exonération est imprimée) ; relecture 3 « pro » (ae46031ece904266e) ; relecture 4 « pro » (ae65968465e792084) sur 5677dbd : ops documents et documentsfaits réservées au seul robot « Journal de banque » (api/_compta_acces.js), une seule requête op=pdf dans le robot. 0 GRAVE.

Tests : tests/fci31b1-frais.test.js (14, données inventées) ; lecteur vérifié hors dépôt sur les 12 relevés de factures réels 2025 (23 factures, 0 à prouver). FAIBLE restants : op=pdf&document= permise aux trois robots (limitée aux documents suivis du même compte) ; mention d'exonération cherchée dans tout le texte ; positions après une ligne non lue.
