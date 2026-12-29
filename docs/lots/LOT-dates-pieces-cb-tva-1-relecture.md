Verdict : pro

Lot dates-pieces-cb-tva-1. Relecture indépendante de base..relu, base d7614ff0cbda49ce10755c5b4b8c700174039c0d, relu 728169429b435b74a53cafcbf106717277eec8f4 (fiche 549fafe8, code 7f89a632, essais a2fb60ae). Relecteur : agent a3c178c2faee609da, lecture seule.

GRAVE : aucun.

MOYEN
- compta/preuves/journal-tva-commissions.js:83 (chemin jeu) et :220 (chemin texte) : la règle des deux « Date : » n'est pas la même sur les deux chemins. Le chemin texte a une garde (uneDate), le chemin jeu n'en a pas ; une facture Booking inventée à deux « Date : » passée par le jeu donne la première date. Valeur lue sur le même document que la pièce, donc pas GRAVE. Au lot suivant : même condition sur le chemin jeu, ou refus par le lecteur booking (compta/faits/factures.js:53) d'un texte à plusieurs « Date : ».
- Écart « deux Date : différentes » (chemin texte) accepté : la fiche se trompait dans son existant (le lecteur prend la première date, regex non globale). Le code garde le comportement d'avant (une écriture, montant inchangé) sans choisir de date : date de pièce vide, erreur de forme gardée. Essais honnêtes (conforme false).
- Cas « Journal LMNP 2025 validé et figé » sans test propre. Vérifié : empreinteEcritures hache l'écriture entière, pieceDate compris (journal-fige.js:17) ; tests/journal-fige-lmnp.test.js 15/15.

FAIBLE
- tests/dates-pieces-cb-tva-1.test.js:107, 115, 125 : condition if (r.od.length) ; les trois prennent bien la branche qui vérifie (1 écriture chacun, vérifié par traces).
- journal-tva-commissions.js:134 : datePiece recopie le contrôle dateOk de journal-lmnp.js:85 (contrôle, pas un second calcul de chiffre).
- journal-tva-commissions.js:181 : nouvelle regex uneDate, qui ne sert qu'à refuser une date, jamais à en fournir une.

Vérifié : A47 / A-1 LPF, pièce et date de pièce du même document (carte : u.id et u.date_achat de la même ligne ; jeu : l.doc et l.date ; texte : fs[0].sha et fs[0].ligne.date). Aucun montant changé. Versions journal-lmnp-37 et journal-tva-commissions-5 ; trois tests changés seulement sur la chaîne de version, avec commentaire. 13 cas des essais identiques à la fiche. Fichiers 588, 252, 133 lignes. Tests lancés (TZ=Europe/Paris), 0 échec : dates-pieces-cb-tva-1, compta-lotA77g1, compta-lotA77n, hors-suivis-a-prouver-1, achats-decembre-carte-1, compta-fec-forme, compta-lot-tva-commissions-1, compta-lot-tva-plateformes-1, compta-lot-tva-factures-texte-2, compta-lot-booking-relecture-1, compta-lotA77d, forme-journaux, restes-plateformes-1, journal-fige-lmnp.

## Relecture complémentaire (agent a54c9c941a1d49e62, 29/12/2026) : pro, 0 GRAVE
Commits relus après la première relecture (relu précédent a2fb60ae6d259678de89f9b4d6d68a76b243b114) : panne de tests/regles-choix.json remise sur l'appel changé de journal-tva-commissions.js (vraie panne : 3 échecs dans compta-lot-tva-commissions-1 quand elle est posée) ; fusion de c3118b77 identique à la fusion automatique hors des 3 conflits réglés (journal-lmnp-37, journal-lmnp-base-54, deux lignes d'avancement). compta-lot51e 10/10, tests voisins 68/68.


## Essais rejoués (agent abe1c06fdade65ae2, 29/12)

Verdict pro, GRAVE 0. Depuis 1dd502c33c914c3f899de156f75371498cefc03d (dernier code relu), seul le fichier d'essais change (code = 1dd502c3, phrase « rejoué » ajoutée) ; cas mot pour mot ceux de la fiche ; 27 tests du lot verts. Relu final : 728169429b435b74a53cafcbf106717277eec8f4.
