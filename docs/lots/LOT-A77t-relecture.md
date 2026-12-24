Verdict : pro

Relecture indépendante du lot A77t (étape 77, a11 repris : affectation du résultat de N-1 d'une location meublée en OD du 1er janvier), sur git diff 288ea30cf33f00f7760422ea04bd0a9d3f0b5bde..0ada315015cd4725597184516e59b3cf7f97782b (base 288ea30cf33f00f7760422ea04bd0a9d3f0b5bde, relu 0ada315015cd4725597184516e59b3cf7f97782b, version qui contient les essais docs/essais/LOT-A77t.json du code eea4a4fea176a63a2ac591af54c3684144028ac2).

1re relecture (agent ab382d94426cea2fe) sur 288ea30cf33f00f7760422ea04bd0a9d3f0b5bde..bec2f1df8b0dcd242204551aeeac45d2ad3b2172 : « pro », 0 GRAVE ; 93 tests lancés, 0 échec. OD seulement avec exactement une ligne marquée et aucune autre ligne 12x ; montants repris de la ligne marquée, jamais déduits ; lignes « a-prouver » ; journal et compte de l'exploitant lus dans la config ; à-nouveaux écartés = second calcul sans l'OD et code dit, sans effet de bord ; marque sans effet chez les sociétés (construireJournal ne garde que des champs nommés) ; codes dans la liste fermée et rangés hors des totaux non sûrs ; versions changées ; aucune valeur réelle.
MOYEN : tests/compta-lotA77d.test.js:229, un commentaire désactivait la vérification des versions. Corrigé (eea4a4fe).
FAIBLE (reportés) : premier calcul en erreur pas refait sans l'OD (sortie « journal-en-erreur », rien d'écrit) ; journal des OD lu dans fin-lmnp.json, hors config_sha.

2e relecture (agent ab22e724122912d08) sur bec2f1df8b0dcd242204551aeeac45d2ad3b2172..0ada315015cd4725597184516e59b3cf7f97782b : « pro », 0 GRAVE, 0 MOYEN, 0 FAIBLE ; vérification réactivée et vue en échec avec une version vide ; 55 tests verts.


## Fusion de la recette (élargissement de la fiche)

La recette a été fusionnée dans le lot (commit 0c93c0ca4b8009c16f3fde229e7682f6a9fb4571 ; essais rejoués sur cette version (commit 64ff7e887d2efb119b5b80ec42aeb0569e461d22, nouveau « relu » de la fiche)) avec trois conflits résolus à la main : branchement du journal LMNP, test A77d, test sans-justificatif-3. Un relecteur neuf a comparé ce que la fusion ajoute au-dessus de la recette à ce que le lot avait ajouté : rien de la recette n'est perdu, l'appel du journal garde tous ses arguments, seul l'ajout de l'affectation aux OD apparaît, la version du branchement passe à 25. Tests ciblés 383 sur 383, eslint et tsc sans erreur. Verdict de la fusion : pro, aucun défaut.
