Verdict : pro

- base : e2d75cb93b9086be9fe19ef39246a744e0903b0a
- relu : 72e7985a7114de847cd9439548bd29f45d9b7836
- relecteur : agent a9b0d77e828195a33 : 0 GRAVE, 0 MOYEN, 3 FAIBLE.

## Contrôles
- 90 essais relancés avec leur panne depuis le tableau commité, chacun rougit sur le cas nommé ; 6 phrases sans code et 2 hors règle vérifiées dans le code ; seuil 420.
- Les deux remarques MOYEN du lot 51n sont corrigées. Aucun code de calcul ni réglage changé.

## FAIBLE, gardés
- Somme de résolution : l'essai compare la réserve, pas le compte 706 ; « prouve » le dit.
- « Sans règle de classement à compte fixe » : pas d'essai propre.
- Taxe retirée du brut et extourne : l'ancien moteur (api/_compta_releve_booking.js, api/_lmnp_cloture.js) en fait une part ; les « sans code » parlent du nouveau (compta/preuves).

L'étape 51 n'est pas finie.
