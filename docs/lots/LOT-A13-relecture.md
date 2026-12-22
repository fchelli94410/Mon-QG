Verdict : pro

Lot A-13 (action 13 : pièces de gérants, compteur avant/après et raisons des pièces non reliées en liste fermée), plage relue :
base 2d7c971fbb99e09f1dfecd1869dbc334acd90682
relu a542a7a0a2e0eb1b6e3c7ea1e2792326c5c7bba7

Relecteur indépendant ae1105fb7d1fb9bdf (lecture seule). GRAVE : aucun. Tests du lot et voisins 60/60 ; fuzz de joindre : 23/23 codes produits, aucun texte mal codé. npm test complet par l'auteur : 6444 tests, 0 échec.
MOYEN reportés au lot suivant : (1) câblage de recalculerLiens non prouvé par un cas avec pièce de gérant et pièce non reliée (tests/compta-lotA13.test.js:133-146) ; (2) textes de raison recopiés à la main dans le test : un texte modifié dans joindre.js bloquerait les liens en production (blocage voulu et tracé : ok:false, robot en écart).
FAIBLE : texte inconnu coupé à 80 caractères (api/_compta_base.js:531) ; « reliées » de basebanque sans les gérants alors que le compteur « après » les compte ; api/_compta_base.js à 699 lignes.
