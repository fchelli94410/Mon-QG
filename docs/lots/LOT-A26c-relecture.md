Verdict : pro

Base : f73b72862625d75e334e8411cf821f840bd40c63
Relu : 708b2c6829a44ab38b4be8a793c3ce77839ece92

Relecteur indépendant, lecture seule. 0 GRAVE.

Attention au SHA de base : celui transmis au relecteur (f73b72863bba1ad6…) n'existe pas dans le dépôt. La vraie base (parent de d4fbd13e) est celle écrite ci-dessus ; la fiche docs/lots/LOT-A26c.json doit la reprendre telle quelle.

Vérifié
- Tests ciblés (A26c, lot20, lot21, lotA16, lot28, compta-base, liasse, empreinte chelsy) : 151 tests, 148 réussis, 0 échec, 3 sautés. npm test complet non lancé.
- Classement : trancherPieces ignore les lignes hors « piece-attendue » (compta/faits/classement-verdicts.js).
- Lecteurs de base-verdicts : api/_compta_base.js (chercher_base banque : les lignes lmnp portent désormais un verdict, comptes en hausse, attendu) et le classement.
- Tests modifiés : suivent le comportement voulu, aucun assoupli. Fichiers ≤ 700 lignes. Montants de test inventés.

MOYEN
1. compta/preuves/liasse.js:25 : VERSION_LIASSE reste « liasse-7 » alors que la règle de preuve change. liasseAJour (api/_compta_liasse_suivi.js:24) tient l'ancien base-liasse pour à jour jusqu'au recalcul, et l'historique ne voit aucun changement de version (nonRegression, même fichier). Sans faux « prouvé » attendu en ligne, l'ancien calcul n'ayant aucun verdict sur les lignes lmnp rapprochées (ecarts.js:75 : toutes sont lmnp).
2. Hors périmètre, préexistant : compta/preuves/liasse.js:156-159 (chemin « pièce », compta/preuves/ecarts.js:98-101) compte prouvée une écriture dont la pièce n'a qu'un montant lu par OCR (montant_verifie faux), et ne regarde pas le bien de la ligne de paiement. La nouvelle exigence ne couvre que les lignes rapprochées : à traiter dans un lot suivant (règle « document ET banque »).

FAIBLE
3. tests/compta-lotA26c.test.js : pas de test pour les cas de la fiche « lmnp » annulée, contrepartie croisée, pièces de domaines différents, crédit sans pièce, ni pour « statuts du classement identiques » annoncé dans les risques (même code que « piece »).
4. api/_compta_base.js:14 et :403 : commentaires encore limités aux lignes « pièce attendue ».
