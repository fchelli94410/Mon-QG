Verdict : pro

- base : 5d611fa49530c60e3566d36f8dfb273816a9ca8a
- relu : 20616110d6eff017a71f5fdb5b2260f0014ee66c
- premier relecteur : agent ab8d69ea0c48b8c5a, sur le code avant correction (51dd8c33) : pro, 0 GRAVE, 2 MOYEN.
- second relecteur : agent af936fdd8fd7324bf, sur base..relu ci-dessus, correction comprise : pro, 0 GRAVE, 0 MOYEN.

## MOYEN, corrigés dans le lot
- La panne « seul le compte de don des réglages est lu » retirait deux filtres à la fois : elle ne retire plus que le compte.
- « Un don débité dans l'exercice » n'était prouvé que sur la fonction : essai C1-J-1 ter et panne ajoutés au journal (don jamais compté deux fois).

## Limites gardées
- 76 règles contraires au lieu des 75 annoncées par la fiche de lancement (la dernière vient de la relecture).
- TVA : un acompte ou un encaissement partiel rend aussi la TVA due ; l'appli dit « à prouver » sans calculer la part. Société aux débits : jamais calculée par trimestre.
- Facture reçue après la clôture : le code lit la date de la facture, pas celle de sa réception.
- Compte 267 : dit par un essai, sans panne propre.
- Le tableau recopie mot pour mot le texte des choix, noms compris (déjà dans config/decisions-compta.json) : à changer aux deux endroits si le texte change.
- Une panne ne prouve que la phrase « prouve » de sa ligne. L'étape 51 n'est pas finie.
