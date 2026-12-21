Verdict : pro

Relecture indépendante de la fusion du lot C1 avec origin/main.
- base : 0288d0caa1c9edcfa0318d9f0da1a8cf5532a337 (lot C1 relu « pro »)
- relu : caa984c1fe5e17724d498540805682dbd9e4d48f (fusion, parents 0288d0caa1c9edcfa0318d9f0da1a8cf5532a337 et 4d7b40b24a455c9c39d47c2ec3683fbaeb9279e2 = origin/main au moment du contrôle)

Méthode : `git show --cc caa984c1` ; `git merge-tree --write-tree 0288d0ca 4d7b40b2` (arbre automatique 445b936e3cdf39f926831388be09caad917bb507) puis `git diff <arbre> caa984c1` ; comparaison avec chaque parent (`git diff 0288d0ca caa984c1`, `git diff 4d7b40b2 caa984c1`).

Constats :
1. Écart avec la fusion automatique : exactement les 3 fichiers en conflit (.github/workflows/compta-journal.yml, api/_compta_acces.js, tests/compta-garde.test.js). Tous les autres fichiers (api/compta.js, config/lecteurs.json, docs/INDEX-FICHIERS.md, docs/PLAN-RECONSTRUCTION.md, etc.) sont identiques à la fusion automatique. config/lecteurs.json : JSON valide, 17 clés, aucune clé en double (fec-entite, gl-entite, dat-entite du C1 + relevefactures de main).
2. api/_compta_acces.js:19-20 : les deux lignes gardées (piecesentite/journalentite et documentsfaits/documents), toutes à JOURNAL (compta-journal.yml de main seul). Aucune garde élargie ; constantes TROIS/CLASSEMENT/JOURNAL/INTERMEDIAIRES/GARDE et opAutorisee inchangées.
3. tests/compta-garde.test.js:39 : `seul` = union exacte des deux côtés (documentsfaits, documents, piecesentite, journalentite → compta-journal.yml) ; le deepEqual sur les clés de ACCES_COMPTA vérifie qu'aucune op n'est ajoutée ni perdue, et chaque op n'est permise qu'à compta-journal.yml.
4. .github/workflows/compta-journal.yml:37-55 : étapes checkout, setup-node, poppler/tesseract, « Juger (et charger) », « Pièces et journal … (lot C1) » (si entité non vide et ≠ LMNP), « Avis … action 41 (actions 39, 41a, 41b et 41c) » avec le nom de main. Ordre sain : le C1 suit le chargement des relevés de l'entité, l'avis reste en dernier avec `if: always()`. Rien de perdu par rapport aux deux parents (diff avec main = seule l'étape C1 ajoutée ; diff avec C1 = seul le nom de l'étape avis venu de main).

Exécutions :
- `TZ=Europe/Paris node --test tests/compta-garde.test.js tests/compta-intermediaires.test.js tests/chelsy-c1-journal.test.js` : 44 tests, 44 réussis, 0 échec.
- `git fetch -q origin main; node scripts/controle-lot.mjs --montants` : 0 erreur (aucun montant décimal ajouté en clair).
- Pour information, `node scripts/controle-lot.mjs` (sans --montants) : 1 erreur attendue, la fusion caa984c1 (résolution manuelle) n'a pas encore sa fiche ; la fiche de cette relecture (base 0288d0ca…, relu caa984c1…) la couvrira.

GRAVE : 0
MOYEN : 0
FAIBLE :
- api/compta.js:83 (venu de main / C1, hors résolution) : la garde historique en double liste piecesentite et journalentite mais pas documents/documentsfaits ; sans effet, la table ACCES_COMPTA (plus stricte, JOURNAL seul) est vérifiée avant (api/compta.js:70-71).
- tests/compta-garde.test.js:39 : commentaire de fin de ligne à jour mais long ; purement cosmétique.
