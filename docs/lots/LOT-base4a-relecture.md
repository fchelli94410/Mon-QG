Verdict : pro

Relecture indépendante, en lecture seule, du lot « base 4a » : soldes imprimés des relevés (ancien et nouveau solde, totaux, période) et achats de carte à débit différé rangés en faits « releve » et « carte », jeu « releves » par exercice (équilibre, chaîne, couverture, solde au 31/12, carte = prélèvement, compteurs a_prouver et docs_sans_fait), op POST relevefaits réservée au robot, table « soldes » de chercher_base.

SHA de base : fec000598144f511737d4b0539fa606def0feed6
SHA relu : 03899dcf989a55e15fe7405c8eaef881540fa7ef

1re relecture (agent a6dc8c64d6c20b742) de fec00059..e89afe3325f32ca1b99ff4f800301f8a49b21b2c : « pro », 0 GRAVE, 2 MOYEN. Positions o<pos> sondées sur relevés fictifs des 5 banques ; non-régression de lireReleve et lireCartesDifferees sur 120 000 textes fictifs : 0 différence ; ajout seul par api/_faits.js ; passage interrompu sans jeu ni fin ; 417 tests 0 échec, tsc propre.
MOYEN 1 (table soldes « prouvé » alors qu'un point à prouver du compte restait ouvert) corrigé dans 03899dcf avec un test ; 2e relecture (agent a8edd2393294d9094) de la correction et du diff entier : « pro », 0 GRAVE, 0 MOYEN, 155 tests 0 échec, tsc propre.
Restes pour un lot suivant : MOYEN 2 (bloc de carte sans ligne « Montant prélevé » : aucun fait, compté seulement par le sens journal → détail ; numérotation des blocs) ; FAIBLE : libellé imprimé pris dans une autre colonne ou un signe, « du … au … » dans un libellé LCL = faux incomplet, plafond en octets des envois, étiquette « montant non vérifié sur le texte » peu parlante.
npm test complet sur e89afe33 : 5 130 passés, 0 échec.
