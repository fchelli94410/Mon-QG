Verdict : pro

Relecture indépendante NEUVE du commit d'essais du lot FCI-32-9, lecture seule, 29/12/2026. Le relecteur n'a écrit ni le lot, ni la fusion, ni les essais, et n'a fait aucune autre relecture de ce lot.
Base : 8de3354809badf684511429b7620573347e0295f
Relu : 5af80934fd8014260d272084ed496bb0c0bf8715 (parent 2ca6be2572bbbaa172eaa6cd3bb436c818772976, lui-même après la fusion c9ac67feb895843440c1f6dbbece02d34f2e7684 déjà relue « pro »)

1. Périmètre du commit relu. `git show --stat` : un seul fichier, docs/essais/LOT-FCI-32-9.json (16 lignes changées). Le champ `code` passe de e20860f5 à c9ac67feb895843440c1f6dbbece02d34f2e7684, c'est-à-dire la fusion. Entre c9ac67fe et le relu, seuls trois fichiers de docs bougent : les essais, la fiche docs/lots/LOT-FCI-32-9.json et le rapport de relecture de la fusion. Aucun fichier de code ni de test n'a changé depuis la relecture de la fusion.

2. Cas des essais. Les 15 cas sont mot pour mot les 15 `cas_reels` de la fiche de lancement figée en 5f4805a8. La fiche de lancement n'a pas changé depuis : le diff 5f4805a8..relu sur docs/lancements n'ajoute que les fiches d'autres lots, venues avec la fusion. Pour chaque cas, le texte du cas et `conforme` sont inchangés. Le résultat d'avant est gardé en tête, et seules des phrases de rejeu y sont ajoutées. Les 3 pannes de la fiche ne figurent pas dans les essais : elles ne sont pas demandées comme cas.
Résultats vérifiés par moi :
- Après `node scripts/reglages-prives.mjs --essais` (réglages inventés), l'essai réel /tmp/l329-essai/essai.mjs a été rejoué. Sur la copie c9ac67fe, sa sortie a le même sha256 que apres.json (cd612ec3…). Sur la copie 8de33548, sa sortie a le même sha256 que avant.json. Les deux copies n'ont aucun fichier suivi modifié.
- Entre l'avant et l'après, seuls changent les avenants, les loyers, les raisons et les causes (12 sur 55 causes), ainsi que les versions (banque-entite-16, ca3-entite-9). Le hors-champ, la comparaison CA3, le contrôle annuel, les compteurs, les totaux et les cases et statuts des 4 trimestres restent identiques. Les 12 lignes de famille 6 sont au statut a-prouver, avec une preuve nulle et la raison « avenant signé rangé en base … autre date d'effet : lien à confirmer ».
- Les clés ont été relues en base par SELECT seulement (qg_etat). Le jeu documents-fci-loyer 2025, sa fin, les 18 faits de l'attestation (dernière modification le 23/12) et la fiche piece_lue (29/12 02:35, avec `montants: []` en plus) sont conformes aux données de l'essai. Un second rejeu, avec les vraies clés des faits et la fiche telle qu'elle est en base, redonne la même empreinte cd612ec3….
- Les 62 fichiers de tests ajoutés ou modifiés entre la base et c9ac67fe ont été relancés sur la fusion : 1 082 tests, 1 082 réussis, 0 échec, aucun sauté.

3. Survol de base..relu : 157 fichiers et 65 commits de code. Toutes les fusions ont 2 parents. Depuis la relecture de la fusion, rien d'autre que les docs listées au point 1.

4. controle-lot, version origin/main, lancé comme dans recette.yml. Il sort 2 erreurs : commit 5af80934 « jamais relu », et « essais à refaire, code changé après eux ». Les deux viennent de la fiche docs/lots, qui porte encore relu = c9ac67fe. Dans une copie jetable (worktree détaché, supprimé ensuite) où la fiche porte relu = 5af80934, puis ce rapport et son sha256, controle-lot sort 0 erreur.

5. Valeurs réelles : le texte ajouté ne contient aucun montant, aucun nom de personne, aucun compte bancaire. Il ne contient que des noms d'entités déjà présents dans la fiche, des empreintes de jeu tronquées et des nombres de tests.

GRAVE : aucun.
MOYEN : aucun.
FAIBLE : la phrase « Rejoué … 62 fichiers de tests … » est recopiée à l'identique dans les 15 cas, ce qui alourdit le fichier sans gêner la lecture. Les cas 1, 12 et 13 portent deux fois la mention « rejoué sur c9ac67fe » (essai réel, puis tests), ce qui est redondant mais exact.
