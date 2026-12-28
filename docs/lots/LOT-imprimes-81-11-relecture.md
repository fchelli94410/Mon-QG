Verdict : pro

Lot imprimes-81-11, relu de afa145f8d186b1ec60d2d9330d60fad806a26fb1 à 1faeb4ae5acda0ca7fe91f62178c57ca66eb05ca par un agent relecteur indépendant neuf, le 28/12/2026.

Première relecture (autre agent) : « non », 0 GRAVE, 2 MOYEN : retirer le verrou de signature ne faisait rougir aucun test ; un chiffre fourni mal écrit (nombre direct, autre clé) disparaissait. Les deux corrigés.

Seconde relecture : « pro ».
- Refus précédents réglés : retirer le verrou fait rougir « le verrou seul », et lui seul ; nombre ou texte direct, autre clé, sans date : case manquante, feuille non signable.
- GRAVE : aucun.
- MOYEN, non bloquant : api/_perso.js:296, montant null, zéro ou vide avec une valeur sous une autre clé est encore ignoré sans raison (saisie doublement fausse).
- FAIBLE : les essais citaient « chiffre fourni sans date », le vrai texte est « chiffre fourni pour la case … sans date ou mal écrit » ; tests/imprimes-81-11.test.js:20 compare au nouveau code sans le champ, pas à l'ancien code (comparaison faite par le relecteur).
- Lancé : 4 fichiers de tests, 32 réussis ; 6 casses toutes rouges ; ancien contre nouveau code sur 6 000 feuilles tirées au hasard (2023, 2024, 2025) : empreinte, raisons et signable identiques ; 18 formes de chiffre fourni : aucune feuille signable.
- Non vu par le relecteur : les déclarations déposées 2024 et 2025, privées ; les libellés imprimés reposent sur la lecture de l'auteur.
