Verdict : pro

Base : 1ec6fdf0516389f25acf1ca9f5ccb7ad675f554b
Relu : e94d49e9292d61cd619cbbf19a37fa6f80b19b05

Deux relectures du code par deux agents neufs : a3c88469cca7d9a16 (« pro », 0 grave, 5 moyens, 9 faibles, version d'avant) puis ae79eff0e06182bf5 (« pro », 0 grave, 3 moyens, 7 faibles, cette version). Avant le code, deux autres agents avaient jugé la fiche : a5379b10f3e4ae097 (« non », 18 remarques) puis ad346a515f76ef4ec (« pro »).

## Essayé par les relecteurs
- Environ treize mille six cents altérations des vraies factures (chiffre changé, ôté ou séparé, ligne ôtée ou décalée) : aucune ne donne un HT, une TVA, un TTC, un taux, un fournisseur ou un client faux sans raison.
- Vrais textes : aucune vraie facture refusée à tort, les deux avoirs et les autres papiers à prouver, second passage sans relecture ni écriture.
- Dépôt comparé aux vrais textes : aucun nom, numéro ni montant propre à une pièce.
- Trois retouches du rangement commun : la reprise de fiche vaut pour toutes les entrées, à texte identique seulement ; le refus sans SIREN vaut aussi pour les ventes ; les raisons d'incomplet restent propres aux achats.

## Première relecture
Quatorze remarques, toutes reprises avec un test (achats-19) : titres d'avoir, colonnes remplies, étiquettes répétées sur une ligne, libellé coupé, négation, net à payer, devises, numéros étrangers.

## Moyens qui restent, à fermer AVANT toute écriture tirée de ces faits
Ils ne touchent ni HT, ni TVA, ni TTC, et ne se rencontrent sur aucune vraie facture.
- Mention sur la TVA : d'autres négations (« absence d'option », « renonciation », « (non) ») sont encore lues comme une option.
- Libellé du modèle tableau : encore coupé quand une espace tombe juste sur la limite de colonne.
- Net à payer : « Reste dû », « Solde dû », « Montant à régler », « Avance versée », ou une valeur à la ligne suivante, passent sans raison.

## Faibles
- Formes rares non vues : numéro belge à points, couronnes, « Avoirs » au pluriel, unités collées à la quantité.
- Une phrase qui commence par « Avoir un » est refusée à tort (sens prudent).
- Recherche lente sur de très longues suites d'espaces, jamais vues sur les vrais textes.
- Le champ « code » des essais est le commit du code ; le commit relu n'ajoute que le fichier des essais (vérifié).
