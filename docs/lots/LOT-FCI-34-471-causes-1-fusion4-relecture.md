Verdict : pro

Relecture indépendante de la fusion fa6bcf0fb0b1093f217b27efa7d90bebd97569e2 (parents c100cc0c115ca648fbc76786dd2ef05a253b223a, lot FCI-34-471-causes-1 déjà fusionné et relu « pro », et 65c677cf7bca908f4b1181ca32d2af2e9b202c3e, tête du fil Chelsy : lots attente-papiers-1 et papiers-lus-1) et des essais 095f86684166edb2aebee64cc3c85f76d021fff0. Relecteur : agent indépendant, auteur ni du lot ni de la fusion. Worktree détaché en lecture seule (/tmp/rel4), retiré après la relecture.

- base (fiche docs/lots/LOT-FCI-34-471-causes-1.json) = 7934d88ae62e41b779c1e7ca46424030b7be7cbb
- relu = 095f86684166edb2aebee64cc3c85f76d021fff0

## 1. Fusion automatique, hors conflit
`git merge-tree --write-tree c100cc0c 65c677cf` (base de fusion 87c762e2ee973b115e22cc7a6751c9b70817438b) donne l'arbre ce1c4b97 avec UN seul conflit : tests/forme-journaux.test.js. Auto-fusionnés : config/forme-journaux.json, docs/INDEX-FICHIERS.md. `git diff ce1c4b97 fa6bcf0f` : seul tests/forme-journaux.test.js diffère (marqueurs retirés, une seule empreinte). Rien d'autre touché à la main.
Résolution (tests/forme-journaux.test.js:95-97) : commentaire du lot 471 (F4) gardé, commentaire de fusion mis à jour, empreinte unique 0c309679b8b4357c dont le commentaire cite les ajouts des deux côtés (raison_origine, causes_calculees[].pieces, attente-papiers-1, papiers-lus-1, a-part-1, etc.). Le test passe : l'empreinte est bien celle de la liste fusionnée. config/forme-journaux.json fusionné contient les ajouts Chelsy (fin-annee-en-attente-papiers N, papiers-lus-illisible B, état en-attente-papiers N, .fin_annee.familles[].papiers…, .journal.sans_justificatif.papiers_lus…, papier_lu) et celui du 471 (.ecritures[].pieceManque.raison_origine).
Versions : fichiers de code disjoints entre les deux côtés (471 : compta/faits/*, api/_compta_faits_releves.js ; Chelsy : compta/preuves/*, api/_compta_journal_lmnp.js). Versions présentes dans la fusion : journal-lmnp-base-52 (api/_compta_journal_lmnp.js:82), journal-lmnp-34 (compta/preuves/journal-lmnp.js:33), journal-fin-annee-10 (compta/preuves/journal-fin-annee.js:19), interets-courus-2 (compta/preuves/interets-courus.js:14), banque-entite-18 (compta/faits/banque-entite.js:25), journal-11 (compta/faits/journal.js:28). Aucune ancienne version attendue dans un test (seul un titre historique dans tests/fci-32-8.test.js:225). Pas de collision.

## 2. Rien de perdu
`git diff c100cc0c fa6bcf0f` = exactement l'apport Chelsy (forme-journaux.json, ligne d'index papiers-lus.js) ; `git diff 65c677cf fa6bcf0f` sur les fichiers communs = exactement l'apport 471 (raison_origine, ligne d'index fci-34-471-causes). Les 36 fichiers Chelsy (87c762e2..65c677cf) et les 38 fichiers 471 (87c762e2..c100cc0c) n'ont que trois fichiers en commun, tous vérifiés ci-dessus.

## 3. Essais (docs/essais/LOT-FCI-34-471-causes-1.json)
code = fa6bcf0fb0b1093f217b27efa7d90bebd97569e2. 15 cas, chacun identique mot pour mot à un des 15 cas_reels de docs/lancements/LOT-FCI-34-471-causes-1.json (fiche inchangée depuis 34c887c9) ; champ cas inchangé, conforme true, résultat = ancien résultat + même suffixe (578 caractères) décrivant le rejeu sur fa6bcf0f. Comparaison /tmp/l471cmp : o471-pre/o471-fus et o329-pre/o329-fus identiques octet pour octet (cmp).

## 4. Valeurs réelles
Le commit 095f8668 n'ajoute ni montant, ni nom, ni identifiant : seuls des SHA, des nombres de tests et des noms de lots. Les identifiants tronqués (80003796…, 79702282…) étaient déjà présents avant. La fusion n'ajoute aucun contenu propre hors du commentaire de tests/forme-journaux.test.js:96-97.

## 5. Tests (TZ=Europe/Paris, après `node scripts/reglages-prives.mjs --essais`)
20 fichiers touchés par la fusion (forme-journaux, fci-34-471-causes, attente-papiers-1, papiers-lus-1, sans-justificatif-3, causes-prets-1, fci-32-8, fci-32-9, etc.) : 321 tests, 0 échec. Suite complète `node --test tests/*.test.js` : 12 458 tests, 0 échec (même nombre que l'auteur). Les scripts annexes de npm test (syntaxe, eslint, tsc, tests/*.mjs) n'ont pas été relancés ici.

## Remarques
- GRAVE : aucune.
- MOYEN : aucune.
- FAIBLE 1 (docs/essais/LOT-FCI-34-471-causes-1.json:5 et suivantes) : le champ resultat s'allonge à chaque fusion (quatre rejeux recopiés dans chacun des 15 cas) ; le lire devient pénible. À garder tel quel pour ce lot.
- FAIBLE 2 (hors relu) : la tête de branche d2cbbb27 ajoute un rapport fusion3 (docs seulement), après 095f8668 ; sans effet sur le code relu.
- FAIBLE 3 : les fichiers de /tmp/l471cmp ne disent pas eux-mêmes sur quel commit ils ont été produits ; l'identité octet pour octet est vérifiée, l'origine des sorties « pre » et « fus » est celle que l'auteur déclare.
