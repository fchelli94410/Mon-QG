Verdict : pro

Lot 31 : nuits louées par bien et par mois depuis la base (jeu « nuits », compta/faits/nuits.js, api/_compta_faits_nuits.js, op nuitsfaits réservée au robot « Comptes intermédiaires », table « nuits » de chercher_base). Règle de comptage importée de api/_lmnp_nuits.js › compterBien ; couverture Abritel et marge Airbnb mesurées dans les faits ; une seule table propriété/annonce → bien (config/intermediaires.json).

Base : 59b5c320f0697e532d3fc404f32dd6274edf727e
Relu : c9e259026862d1d80ba07e2e89ad9da9572339d6

Méthode : plan v1 « non », v2 « non », v3 « pro » (relecteurs indépendants). Code : relecteur indépendant afb155ed02428b0bd, « Verdict : pro », aucun GRAVE ; mutations (lignes négatives dans l'écart, +1 Airbnb, statut M5, export de l'an d'avant, borne stricte, retour déjà rangé) détectées par les tests. Marge Airbnb tranchée : arrivée → versement + 1 (le plan disait fin du séjour, à tort).

Restes pour un lot suivant : MOYEN paiement Abritel avant l'arrivée ramené à 0 (mesurer le plus petit écart ou exiger l'export de l'an d'avant) ; MINEURS : source du libellé « Annulée », mention de la marge dans l'Avancement, nuits variables d'un séjour long Airbnb.

Tests : tests/compta-lot31-nuits.test.js (13) ; npm test complet sur c9e259026862d1d80ba07e2e89ad9da9572339d6 : 5 215 tests, 0 échec.
