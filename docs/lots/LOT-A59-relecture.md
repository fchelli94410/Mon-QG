Verdict : pro

Lot A59 (article 39 C, limite de déduction et amortissements reportés) relu par l'agent a2f058eae0dd28698, distinct de l'auteur, sur l'étendue 09a85caff811cb288bb9b855893bbe4d4b0365f8..52a6eca0dce81953f4b8153cf0b680fb25a1c13f (code du lot jusqu'à 4575db18aa1ccaa94b2f51428f63ee4737db1d8a, puis fusion avec la recette). Aucun défaut grave.

Le dernier commit de cette étendue ajoute seulement un marqueur « inventé » en fin de ligne d'un test ; il a été relu par l'agent a55ff4da1ce08d7ff (« pro »), le reste jusqu'à e868f9c97bc44d8eda9b94e928d63992341822b6 par le premier.

Exécuté par le relecteur : tests/compta-lotA59.test.js (16 réussis, 0 échec), tsc et eslint sans erreur, 14 essais sur ses propres chiffres inventés (montants, signes et somme des causes exacts au centime, null jamais devenu 0) ; bout en bout sur une copie jetable : les 301 cases et le compte des statuts identiques avant et après le lot ; panne provoquée dans le module : liasse rangée, erreur à part ; version présente dans les sources de la fin d'année, donc liasse rangée recalculée ; aucun import circulaire ; aucune donnée privée ajoutée. 28 erreurs introduites une à une : 22 vues par les tests, 5 non vues, 1 sans objet.

MOYEN (non corrigé dans ce lot, aucun montant faux, sens prudent) : l'arrondi d'un euro n'est pas reconnu sur le report imputé (cases 350, 39C-G, et 39C-H qui en dépend) : une telle case sort « inexpliqué » au lieu de « arrondi ». Sans effet si les cases déposées sortent « égal ».

FAIBLE : une case déposée lue est dite « non-lu » quand c'est le calcul qui manque ; écart dû au seul arrondi rendu avec une liste de causes vide ; dotation passée au compte générique 681000 prise pour une charge sans raison dite ; contrôles, débit négatif d'une immobilisation et filtre des charges à trancher peu testés ; branchement vérifié en lisant le code, pas en l'exécutant dans le test de câblage.

Non vérifié par lui : le § 70 du BOI-BIC-AMT-20-40-10-20 (relu par les relecteurs de la règle, docs/lots/LOT-A59-regle.md) et la correspondance de la déclaration avec le FEC rangé (à contrôler en ligne).

Fusion avec la recette (60e80142ea0ac7a0000a4d15abc0b8ab137f39e9) : conflit avec le lot A24d dans api/_compta_base.js et compta/preuves/fin-lmnp.js, réglé en gardant les ajouts des deux côtés. Relu par l'agent a7e2691461dcf1441 (« pro ») : les deux fichiers ne contiennent que l'apport de l'autre côté, aucun autre fichier de code ne diffère de la fusion automatique ; tests A59, A24d et branchement : 41 réussis, 0 échec. Tests touchés relancés par l'auteur : 762 réussis, 0 échec, 6 sautés.

Deuxième fusion avec la recette (52a6eca0dce81953f4b8153cf0b680fb25a1c13f) : conflit avec le lot A22a dans config/decisions-compta.json seulement, tous les choix des deux côtés gardés. Relu par l'agent a33cfbbb7f1e3843c (« pro ») : 28 choix, union exacte des deux parents, aucun doublon. Tests touchés relancés par l'auteur : 624 réussis, 0 échec, 6 sautés.
