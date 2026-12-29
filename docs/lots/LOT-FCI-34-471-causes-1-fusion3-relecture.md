Verdict : pro

Relecture indépendante de la fusion cce953b98e645bd1e6ee51b483aa4f447614c1d6 (parents 8176d5e4a2ee49b470a1d0055f5a99455786f630, lot FCI-34-471-causes-1, et 87c762e2ee973b115e22cc7a6751c9b70817438b, tête du fil Chelsy) et des essais c100cc0c115ca648fbc76786dd2ef05a253b223a. Relecteur : agent indépendant, auteur ni du lot ni de la fusion. Worktree détaché en lecture seule, retiré après la relecture.

- base (fiche docs/lots/LOT-FCI-34-471-causes-1.json) = 7934d88ae62e41b779c1e7ca46424030b7be7cbb
- relu = c100cc0c115ca648fbc76786dd2ef05a253b223a

## 1. Fusion automatique, hors conflit
`git merge-tree --write-tree 8176d5e4a 87c762e2e` (base de fusion 2e7a7dd07e29c44d4f9022efcea099b3cdb4fe61) donne l'arbre 95a15a12 avec UN seul conflit : tests/forme-journaux.test.js. Auto-fusionnés sans conflit : config/forme-journaux.json, config/journal-entites.json. `git diff 95a15a12 cce953b98` : seul tests/forme-journaux.test.js diffère (marqueurs de conflit retirés, une seule ligne d'empreinte). Aucun autre fichier n'est touché à la main.
Résolution : tests/forme-journaux.test.js:97 garde une empreinte unique d8d40c8039fffb7a dont le commentaire cite les deux ajouts (.ecritures[].pieceManque.raison_origine du lot 471 et .comparaison.causes_calculees[].pieces du lot causes-pret-expliquees-1). config/forme-journaux.json fusionné contient bien les trois clés (.comparaison.causes_calculees[].pieces, .comparaison.causes_calculees[].pieces[], .ecritures[].pieceManque.raison_origine). Le test passe, donc l'empreinte est celle de la liste fusionnée.
Versions : seul le côté 471 change compta/faits/journal.js (journal-11) et banque-entite ; le côté Chelsy ne touche aucune version du journal, de banque-entite ni de la forme. Pas de collision de numéro. config/journal-entites.json : les deux côtés touchent des blocs distincts (réserves copro-mtv, assur-pret-caae, eau-arles côté Chelsy ; leve_attente et raison_famille_admise côté 471), les deux gardés.

## 2. Lot 471 conservé
banque-entite.js › raisonGenerique, journal-entite.js › raison_origine (pièce en attente), leve_attente avec raison_famille_admise et trouve (dette), tests/fci-34-471-causes.test.js : présents et verts.

## 3. Côté Chelsy conservé
tests/regles-lues-1.test.js, tests/textes-complets-1.test.js, tests/causes-pret-expliquees-1.test.js, tests/periode-en-lettres-1.test.js présents et verts ; compta/preuves/fec-causes.js (pieces des causes calculées), config/classement.json, config/decisions-compta.json identiques au parent Chelsy (fusion automatique).

## 4. Essais
docs/essais/LOT-FCI-34-471-causes-1.json : code = cce953b98e645bd1e6ee51b483aa4f447614c1d6 ; 15 cas, tous « conforme: true » ; les 15 textes « cas » sont identiques, caractère pour caractère, aux 15 cas_reels de docs/lancements/LOT-FCI-34-471-causes-1.json (fiche non modifiée depuis 34c887c9). Le commit c100cc0c ne touche que ce fichier docs.

## 5. Dépôt public
La fusion n'ajoute qu'une empreinte et un commentaire ; les essais n'ajoutent que des SHA, des compteurs de tests et du texte. Aucune valeur réelle (nom, montant, compte bancaire) ajoutée.

## 6. Tests (TZ=Europe/Paris, après `node scripts/reglages-prives.mjs --essais`)
- Ciblés (forme-journaux, fci-34-471-causes, causes-pret-expliquees-1, regles-lues-1, textes-complets-1, periode-en-lettres-1, fci-34-attente-cg, fci-34-471-2, causes-prets-1, chelsy-qp-prouve, fci-32-9, grand-livre-entite-1, societes-base, classement-provisoire, hors-suivis-a-prouver-1, compta-lotA24d) : 247 / 247, 0 échec.
- Suite complète `node --test tests/*.test.js` : 12 421 tests, 12 168 passés, 0 échec, 253 sautés. Même total que celui annoncé par l'auteur. Lint, tsc et scripts .mjs de npm test non relancés ici.
- Essais réels 471 et 32-9 « identiques » : non rejoués (données réelles hors de ce worktree), pris sur la parole de l'auteur.

## Remarques
GRAVE : aucune.
MOYEN : aucune.
FAIBLE F1 : docs/lots/LOT-FCI-34-471-causes-1.json:8 porte encore relu = 307463eec89941a03df61d02487cfbbeb9b20760 ; à élargir à c100cc0c115ca648fbc76786dd2ef05a253b223a (même nom, même base) avec ce rapport et son rapport_sha256, sinon la recette refusera le code hors base..relu.
FAIBLE F2 : tests/forme-journaux.test.js:96 : le commentaire « fusion FCI-34-471-causes-1 + tête du fil Chelsy (29/12/2026) » vient d'une fusion précédente et ne dit pas laquelle ; sans effet, à préciser au prochain passage.
