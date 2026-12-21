Verdict : pro

Lot 31b : couverture Abritel du jeu « nuits » corrigée. L'écart arrivée → paiement ne se mesure plus que sur les arrivées de l'exercice et de l'année d'avant (seuil nuits.ecart_annees_avant en config, absent = erreur). En production, les régularisations de séjours anciens donnaient un écart d'environ 1 600 jours. Plus petit écart mesuré (paiement avant l'arrivée) : mois à risque « incomplet » sans l'export de l'an d'avant.

Base : 70a63d9ea903c69894fc6aeb5c4731643f55642d
Relu : e9c085b35443963f0a290f6f89cf42a1977ad564

Relecteur indépendant aa8342ff8a048b0b0 : « Verdict : pro », aucun GRAVE. Mutations ecartMin ignoré, borne stricte, mois d'avant : tuées par les tests.

Restes pour un lot suivant :
- MOYEN : garder les arrivées postérieures à l'exercice pour le plus petit écart (mutation M1 non couverte).
- MOYEN : séjour de plus de 30 nuits payé avant le 1er janvier, couverture des mois suivants ; à écrire comme limite (nuits de moyenne durée, hors plafond).
- MINEURS : régularisation de l'an d'avant payée tard (prudent), recul de 30 jours, libellé « Annulée » supposé.

Tests : tests/compta-lot31-nuits.test.js (16) ; npm test complet sur e9c085b35443963f0a290f6f89cf42a1977ad564 : 5 218 tests, 0 échec.
