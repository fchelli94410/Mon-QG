Verdict : pro

Lot 37c : correction après l'échec de la recette du lot 37 (tests IND1 et T13 : prénom de l'utilisateur écrit dans scripts/tableau-pro.mjs). config/questions-franck.json renommé config/questions-utilisateur.json (contenu identique), fonction questionsUtilisateur, libellé de la métrique 16 « 0 question comptable posée à l'utilisateur » ; test, index et tableau mis à jour.

- base : 2152627d5e8fc0ee0e0bc53752931637ba2d68fa
- relu : 2cb739ad28d359d9bdc920cf0836961b60215a60
- relecteur indépendant : a0dce7ecd38cd08a5

Résultat : 0 GRAVE, 0 MOYEN. Aucune référence à l'ancien nom hors docs/lots ; métrique 16 inchangée (rouge, 1 question) ; 29 tests sur 29 (independance, valeurs-en-dur, tableau-pro, cartographie, garde-fous). FAIBLE : le prénom reste dans des commentaires d'en-tête antérieurs, dans les textes de config/ (permis par T13) et dans un libellé de docs/INDEX-FICHIERS.md.
