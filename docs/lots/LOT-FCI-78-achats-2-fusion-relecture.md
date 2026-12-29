Verdict : pro

# Relecture indépendante : fusion du lot FCI-78-achats-2 avec FCI-78-br-releve-1

- base : cc71a5cd8aa80fb964f3b430691c206cd236b790
- relu : 815961b5c0548446fe51d9c217899d7bec55293a
- fusion relue : 018111c87bb325d1e66bb0a47a6fc05bfbb12103 (parents 556ea21edd328c34d5bef1db9a703965a5da9000 achats-2 et 5bbafb201ded6312ad876ad6a58c28094219faa4 br-releve-1)

Elle complète la relecture de base..556ea21e (LOT-FCI-78-achats-2-relecture.md, « pro ») : elle porte sur la fusion 018111c8 et sur le commit d'essais 815961b5. Relecteur : agent indépendant, n'ayant écrit ni le lot, ni la fusion, ni la première relecture. Travail dans un worktree détaché en lecture seule, retiré à la fin.

## Contrôles

1. Arbre = fusion automatique : `git merge-tree --write-tree 556ea21e 5bbafb20` donne e0397a2f590077d562f46abf1cee2ca459c723ac, identique à l'arbre de 018111c8. Aucun conflit, aucune retouche manuelle. Base de fusion = cc71a5cd (la base du lot). OK.
2. Versions : 5bbafb20 porte `VERSION_JOURNAL = 'journal-13'` (br-releve-1), 556ea21e et la fusion portent `journal-14` (achats-2), dont le commentaire (compta/faits/journal.js:28) cite « 12 et 13 pris par entite-achat-paye-1 et FCI-78-br-releve-1 » et garde l'historique du 13. Les tests qui figent la version (ex. tests/fci-34-471-2.test.js:242, tests/chelsy-pv-sci3.test.js:186) attendent journal-14. config/decisions-compta.json : 92 choix, aucun id en double. OK.
3. Deux comportements gardés : compta/faits/journal-entite.js:528-532 (mode « releve » de banque_cabinet, banqueSansReleve, br-releve-1) et :583 (achatsPayes avec le fournisseur du réglage « achats », achats-2) coexistent. Le seul apport du côté BR dans la fusion est le relecteur et le rapport des règles fci-banques-512 et fci-virement-580 (config/decisions-compta.json:1026-1027 et :1039-1040) et l'assertion qui va avec (tests/fci-78-choix.test.js:109-111). OK.
4. docs/essais/LOT-FCI-78-achats-2.json : diff 018111c8..815961b5 = 2 lignes : `code` d50c99ba → 018111c8 (ligne 3) et l'ajout de la phrase « Rejoué sur la fusion avec claude/lot-fci-78-br-releve-1 (5bbafb20) : sortie identique. » (ligne 111). Les 21 cas sont mot pour mot des textes de cas_reels et pannes de la fiche docs/lancements/LOT-FCI-78-achats-2.json (inchangée depuis 20a6ebfb) ; aucun champ « cas » modifié. OK.
5. Aucune valeur réelle ajoutée : la phrase nouvelle ne contient ni montant, ni nom, ni compte, ni date réelle.
6. Tests avec TZ=Europe/Paris, après `node scripts/reglages-prives.mjs --essais` (réglages inventés) : les 17 fichiers de tests touchés par base..relu, 355 tests, 355 réussis, 0 échec ; en plus tests/fci-78-br-releve.test.js, tests/entite-achat-paye.test.js, tests/fci-78-achats.test.js : 82 / 82. Je n'ai pas relancé tout `npm test` (12 540 annoncés par l'auteur, non vérifiés ici) ni l'essai réel.

## Remarques

- GRAVE : aucune.
- MOYEN : aucune.
- FAIBLE : docs/essais/LOT-FCI-78-achats-2.json:108 nomme une société réelle (« CHELSY ») dans le résultat d'essai ; déjà présent dans 556ea21e et relu « pro », hors du changement de la fusion, nom déjà employé dans les noms de fichiers de tests du dépôt. À éviter dans les prochains essais.
- FAIBLE : l'assertion « essai réel identique » repose sur la déclaration de l'auteur (chiffres hors dépôt) ; non rejouée par cette relecture.
