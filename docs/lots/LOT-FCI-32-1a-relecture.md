Verdict : pro

Lot FCI-32-1a : jeu « tva-<entité> » = 6 cases de TVA par trimestre (base HT, collectée, déductible, crédit reporté, nette due, crédit à reporter), compta/faits/ca3-entite.js et api/_compta_faits_tva.js, calculé après le classement depuis ses lignes et preuves, les factures émises et les relevés de factures déjà lus. Collectée à l'encaissement (facture entière dans le trimestre, somme = TTC imprimé), déductible = TVA imprimée des frais bancaires reliés, avoir en négatif. À prouver si compte hors suivi actif (BRED, config entites.FCI.comptesHorsSuivi), ligne bloquante (config entites.FCI.tva, quel que soit son statut) ou crédit T1. Statut maximum « a-comparer » : périodicité non lue, arrondi non sourcé, zéro sans preuve, mention d'option pour les débits non lue (lot 32-1b). TVA non calculée = robot rouge ; journal sans montant.

Base : c9cfdb50ae0ff0255d8e779d2f2daf4afbbabefb
Relu : 2b9f6dd67050b251c116673924095e206d89f169

Relectures : code 1 « non » (zéro sans preuve « prouvée », robot vert si panne, lignes bloquantes reliées, garde premierExercice), code 2 « non » (mention d'option pour les débits non lue) : lot découpé en 32-1a (ce lot, plafond « a-comparer » avec raison) et 32-1b (lecture de la mention). Relecture du lot 32-1a : « pro », 0 GRAVE. MOYEN reporté à 32-2 : jeu tva non remis à « à prouver » quand les relevés deviennent incomplets (classement non recalculé, robot rouge, aucun écran ne lit encore ce jeu). FAIBLE : libellé « débit sans facture » pour un crédit sans règle.
Tests : npm test 5584 réussis, 0 échec (avant le dernier commit) ; tests ciblés 55/55 après.
