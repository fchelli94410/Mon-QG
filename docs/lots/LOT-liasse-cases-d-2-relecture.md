Verdict : pro
Base : 64ba3713d952f723f8ff26ee6211c732cbee0dd5
Relu : 15eb6f918eb619056eaa28d5d1765006e6a6e6f3 (essais, docs seulement ; dernier commit de code : 1c3841f7e930e04e03e31ecaedf5feceaee9c4a3)
Relecteur : agent a341541e80ffc2b86 (relecture neuve, lecture seule). Auteur : fil « Refaire l'appli compta de zéro ». Reprise à l'identique du lot liasse-cases-d-1, relu « pro » par l'agent adba0a85257bfa323 (0 grave, 0 moyen), refait parce que sa fiche citait des numéros de compte à six chiffres pris pour des montants privés.

GRAVE : aucun. MOYEN : aucun.

Vérifié : diff relu en entier ; aucun faux 0 (397 à 0 seulement avec une écriture de l'exercice hors à-nouveaux, aucune ligne illisible, aucun crédit ni débit négatif sur 101, 104, 4561, 4562, 4563, compte parent compris, aucun statut, réglage ou alternative qui les cite) ; 374, 378, 398, 399, 690 à 693 et 780 sans montant, pièce nommée ; seul autre changement : texte de repli de raisonHors (2033-C, 2033-D) ; entrées du fil Recettes inchangées ; aucune valeur réelle. Code et tests identiques au lot -1 (5c1f0dbbf97a43b5675b90281c419461c5af4e24) sauf le chemin du rapport de règle et une ligne de commentaire. Essais : 10 cas recopiés mot pour mot. tests/liasse-cases-d.test.js et tests/cases-sans-regle.test.js : 21/21.

FAIBLE : compta/faits/liasse-entite.js:275 : « cites » prend les valeurs des alternatives et pas leurs clés, comme « connus » (ligne 216) ; une écriture de l'exercice sur le compte bloquerait le 0 de toute façon.
