Verdict : pro

Relecture indépendante, en lecture seule, par l'agent ae64e89658bc7ae23 du lot FCI-32-hc-3.
Base : e58b0f1435c4a15afaa8a7f366fbff587bd875e0
Dernier commit relu : 130dae0aa1fcab510f3c8a037828d594cf84fd45

Je n'ai trouvé aucun défaut GRAVE et aucun MOYEN. J'ai seulement lu et essayé : rien n'a été modifié dans /tmp/a32c (`git status` est vide) ; tous mes essais sont dans /tmp/rvhc3/.

## Ce que j'ai vérifié pour essayer de casser le lot

- Valeurs et statuts inchangés : vérifié par une sortie régénérée. J'ai extrait le code de base (e58b0f14) et le nouveau code (130dae0a) dans /tmp/rvhc3/base et /tmp/rvhc3/new, puis rejoué la même entrée inventée que tests/fci-32-hc-3.test.js.
  - Les trois blocs de tests/donnees-inventees/fci-32-hc-3-v5.json (`config`, `sans`, `sansComplet`) sont identiques, au caractère près, à ce que donne le code de base : la sortie figée est donc fidèle à ca3-entite-5.
  - J'ai comparé la sortie complète base/nouveau avec la config TVA : 56 différences, toutes dans un champ `raison` ou `raisons`, aucune ailleurs. Rien ne change dans les valeurs, les statuts de case ou de trimestre, `a_prouver`, le contrôle annuel ni la liste des causes.
- Clés recalculées de tests/classement-provisoire.test.js : seul le changement de config en est la cause. Le code de base avec la nouvelle config donne exactement les nouvelles clés (742b9d50… et 8c8be7cb…). Le code de base avec l'ancienne config redonne les anciennes (6a781162… et a2bc21e0…).
- Famille non écrite en dur. Les familles hors champ sont lues dans `tva.horsChamp`, la famille des notes de frais dans `tva.notesFrais` (compta/faits/ca3-entite.js:175). Aucun numéro de famille n'apparaît dans le nouveau code.
- Raisons.
  - Un libellé sans mot repère donne « forme non lue », jamais « note » par défaut (ca3-entite.js:59-60, champ `repere` ajouté dans frais-entite.js:37 et 46).
  - Un km n'est jamais lu comme une note : un km relié suit la forme de son document (l. 52-53), un libellé « km » ou « kilometrique » donne le texte km (l. 61), et le test HC3-6 le vérifie.
  - Un motif lu en face donne « forme non lue » (l. 57-58).
  - La lecture de la forme est la même que celle du classement (`nette` est exportée sans changement, banque-entite.js:295).
- Test fci31c2b1-frais l. 41 : il n'est pas relâché, il est plus strict. `deepEqual` exige maintenant aussi `repere: true`, et les lignes 42 à 45 sont inchangées.
- Données réelles dans le dépôt public : aucune trouvée. La config ajoute seulement des numéros de famille, des natures génériques et des articles du CGI. La fiche d'essais ne donne que des nombres de lignes, sans montant ni nom.
- Ligne 707 de la config (recherches.2025.5) laissée telle quelle. C'est voulu et dit dans la fiche ; seule la ligne 734 (`tva.deposees`) est réécrite.
- Contrôle de la fiche. `node scripts/controle-lot.mjs --fiche docs/lancements/LOT-FCI-32-hc-3.json` répond « Fiche de lancement complète ». La fiche est seule dans le commit e58b0f14.
- Tests lancés : `node --test` sur fci-32-hc-3, fci31c2b1-frais, classement-provisoire, fci-32-od-3, fci32-1-ca3, fci32-4-ca3 et fci-32-achats-2 : 100 tests, 0 échec.

## GRAVE

Aucun.

## MOYEN

Aucun.

## FAIBLE

1. compta/faits/ca3-entite.js:248 : la branche « famille à la fois déductible et hors champ » passe avant le calcul de la TVA déductible. Si la config mélangeait un jour les deux, une valeur changerait (TVA retirée du total et mise dans « manque »), et les crédits seraient touchés aussi. Ce cas ne peut pas arriver aujourd'hui : le test HC3-10 refuse ce mélange dans la vraie config. Le risque irait vers la prudence.
2. compta/faits/ca3-entite.js:53 et 61 : la raison km remplace celle du classement au lieu de s'y ajouter. Par exemple, « aucun document du mois rangé » disparaît pour une ligne km non reliée. Un peu d'information est perdue ; la valeur et le statut ne changent pas.
3. compta/faits/ca3-entite.js:61 : un libellé qui contient « km » n'importe où après le mot repère donne « aucune TVA déductible ». Un virement qui mêlerait km et tickets (péages, par exemple) serait mal décrit. Cas inventé, aucune vraie ligne connue.
4. compta/faits/frais-entite.js:61 : le classement garde la famille 7 écrite en dur (c'était déjà le cas avant ce lot), alors que la TVA lit `tva.notesFrais`. Deux sources pourraient diverger plus tard.
5. Les clés du classement FCI et du jeu TVA changent avec la config : effet en ligne seulement après un passage complet du classement et de la TVA FCI. C'est dit dans les limites de la fiche.

## Rapport

Relecture indépendante du lot FCI-32-hc-3, de base e58b0f1435c4a15afaa8a7f366fbff587bd875e0 à relu 130dae0aa1fcab510f3c8a037828d594cf84fd45. Le passage à ca3-entite-6 ne change que des raisons et ajoute deux champs, `comparaison_ca3` et `hors_champ`. J'ai régénéré moi-même la sortie de ca3-entite-5 depuis le code de base sur la même entrée inventée : elle est identique à la sortie figée du dépôt. La sortie complète de ca3-entite-6 n'en diffère que par des champs de raison : aucune valeur, aucun statut de case ou de trimestre, aucun contrôle annuel ni aucune cause ne change. Les familles hors champ et celle des notes de frais viennent de la config. La forme des notes de frais est lue dans l'ordre fixé (reliée, motif en face, libellé, sans mot repère = forme non lue), sans « note » par défaut ni km lu comme une note. Les nouvelles clés de classement-provisoire viennent seulement de la config ; le test fci31c2b1 l. 41 est plus strict ; aucune donnée réelle n'est dans le dépôt. Les 100 tests ciblés passent : 0 GRAVE, 0 MOYEN, 5 FAIBLE.

Note de clôture : après la relecture, la branche a reçu par fusion automatique (b7768bb2) la fiche de fin du lot FCI-32-od-3 (deux fichiers de docs/lots seulement), pour que l'envoi groupé porte les deux lots.

## Relecture de la fusion (élargissement de la fiche, 28/12/2026)

Verdict : pro — relecteur indépendant a7f00d380395511ef, en lecture seule. 0 GRAVE, 0 MOYEN.

Fusion relue : 53bf422e99c3a27a0c22ef268efc8ef9e6da17dd, parents 6333d73bff5fe5deee4490d84ae9dcbdd4a991e5 (lots FCI-32-achats-2, FCI-32-od-3, FCI-32-hc-3, imprimes-81-4 et imprimes-81-7) et ace4515695c69b07e7f5557e61339033cc0a0e03 (origin/main). L'arbre de la fusion automatique (git merge-tree, arbre 87f56d17) a été comparé à celui de 53bf422e99c3a27a0c22ef268efc8ef9e6da17dd : le seul écart est la résolution du conflit dans tests/regles-reglages-valeurs.test.js, table HORS. La raison de papiers-annee.json est celle de main (commit 4adfb43e, lot nuits Booking) ; l'entrée classement-entites.json est retirée de HORS comme l'avait fait la branche (lot FCI-32-achats-2, be5476cf). Cette entrée existait dans la base commune depuis le lot 51t (1d5bb782) ; main n'a modifié ni elle ni config/classement-entites.json. Le test refuse un fichier à la fois dans HORS et dans SUIVIS (l. 347), donc ce retrait est obligatoire ; le fichier reste suivi avec son filtre (numéros de famille écartés, deux bornes du lot achats-2 suivies). Le résultat est la fusion à trois voies correcte et n'affaiblit aucun contrôle de main. Essais : tests/regles-reglages-valeurs.test.js, tests/compta-lot-nuits-booking-mois-1.test.js, tests/compta-lot-papiers-gerants-2026-1.test.js : 66 réussis, 0 échec ; npm test complet sur la fusion : 11 138 tests, 0 échec.

FAIBLE : la consigne de relecture disait à tort que main avait ajouté l'entrée HORS ; elle venait du lot 51t.

Essais repointés sur la fusion : commit 725edb9c41efa64ffad572cd7822628a4fc970df (docs/essais/LOT-FCI-32-hc-3.json, code = 53bf422e99c3a27a0c22ef268efc8ef9e6da17dd), dernier commit relu de la fiche élargie.
