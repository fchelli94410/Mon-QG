Verdict : pro

Lot FCI-34-attente-cg-2, relecture indépendante de la fusion avec la recette (lecture seule, 28/12/2026).
base = 8cb91730d2e9f55f05b50557eea36d2f8baf7a6d
relu = bc62ebd0a420407f9357634729e6afbd2b88a2bb
Relu : 9d0e1fa996b4b56f8fd3e3c20e555873117dc0e1..bc62ebd0a420407f9357634729e6afbd2b88a2bb, soit la fusion ebee8fc10f3ffe557604763cc4587b511b638a70 (parents 9d0e1fa9 et origin/recette 5be309dcd98ddcb746b921b69a5aaaba6bdbd121), le correctif 6f5be7153154709cb54156e9f496689953c177ba et les essais bc62ebd0. La relecture « pro » précédente (base..e7feb4be6b9464835ded343fe3c55e5ae18e258b) couvre le code du lot lui-même ; elle n'est pas refaite ici.

1. Fusion égale à la fusion automatique, sauf le fichier en conflit
- git merge-tree --write-tree 9d0e1fa9 5be309dcd : arbre bb3ac76c, un seul conflit, tests/forme-journaux.test.js.
- git diff de cet arbre avec ebee8fc1 : un seul fichier différent, tests/forme-journaux.test.js (les marques de conflit remplacées par une seule ligne d'empreinte). Aucun autre fichier touché à la main.
- scripts/controle-lot.mjs (version de origin/main, identique à celle de la branche) compare chaque fusion à git merge-tree de ses deux parents ; le seul écart (ce fichier de test) est du code, donc il doit être dans base..relu d'une fiche : c'est le cas avec relu = bc62ebd0. Fusion à 2 parents, pas plus.

2. Empreinte de la liste figée (tests/forme-journaux.test.js)
- Les deux côtés ont changé config/forme-journaux.json sans conflit : la recette ajoute les données des lots factures-dites-1 et dette-reglee-2, ce lot ajoute .statuts[].controles, .statuts[].recherche, .statuts[].recherche_notee et .ecritures[].pieceManque (cas, compte, papier, recherche). La liste fusionnée garde les deux (lu dans git diff 5be309dc..ebee8fc1 et base..5be309dc).
- La nouvelle empreinte est celle de la liste fusionnée : le test passe sur la tête ; elle diffère des deux anciennes, ce qui est attendu puisque la liste réunit les ajouts des deux lots, chacun déjà relu dans son lot. Les commentaires des deux lots sont gardés sur la ligne.

3. Correctif 6f5be715 (tests/causes-prets-1.test.js)
- Seul FIGE change (12 empreintes) et un commentaire ; le test lui-même, le calcul de l'empreinte (tests/aide-causes-prets.js) et les jeux ne changent pas.
- Vérifié jeu par jeu, hors dépôt (script dans /tmp) : les 12 journaux construits avec le code de la recette 5be309dc et avec le code de la tête, comparés en entier (causes, version et empreinte comprises, clés triées) : la seule différence, dans chacun des 12 jeux, est le champ moteur journal-3 → journal-4. Rien d'autre, aucune écriture, ligne, cause ni montant.
- Les 12 empreintes recalculées sur la recette sont égales aux anciennes valeurs de FIGE ; les 12 recalculées sur la tête sont égales aux nouvelles. Aucun changement de résultat caché.

4. Versions
- Recette 5be309dc : journal-lmnp-31, moteur journal-3, liasse-entite-39. Ce lot : moteur journal-4, liasse-entite-40, liasse-attente-7, sans toucher journal-lmnp. Tête : journal-lmnp-31, journal-4, liasse-entite-40. Aucune version prise deux fois pour deux contenus différents. origin/recette (295094e3) et origin/main ne portent ni journal-4 ni liasse-entite-40.

5. Essais
- node --test forme-journaux, causes-prets-1, fci-34-attente-cg : 68 tests, 0 échec. Il n'existe pas de fichier liasse-etape38*.test.js : à sa place, les fichiers qui lisent l'étape 38 (chelsy-c2-compteur, chelsy-qp-ag, chelsy-qp-preuve-pv, fci-34-causes, liasse-ameliorations, liasse-attente-cases, liasse-attente-cases-2, liasse-ecarts-2) et g4-prets-1 : 143 tests, 0 échec.
- Suite complète sur la tête bc62ebd0 (TZ=Europe/Paris node --test --test-concurrency=3 tests/*.test.js) : 12 037 tests, 11 784 réussis, 0 échec, 0 annulé, 253 sautés ; syntaxe, eslint (0 erreur) et tsc passés ; relances, nuit, lmnp, gestion, perso, zip, pointage : sortie 0.
- docs/essais : « code » = 6f5be715 ; bc62ebd0 ne change que docs/essais (aucun code après la version essayée). L'essai réel (lecture seule) dit 0 case changée, comme avant la fusion ; non rejoué ici.
- Fiche de lancement docs/lancements/LOT-FCI-34-attente-cg-2.json : inchangée depuis 9d0e1fa9 ; les autres fiches de lancement de la plage sont seulement ajoutées par la recette, aucune modifiée.
- Dans les fichiers changés par la plage hors recette : aucun nom de personne ni montant réel (jeux de causes-prets-1 inventés ; essais : seulement des nombres de cases).

GRAVE : aucun.

MOYEN : aucun.

FAIBLE
- F1 : origin/recette a avancé (295094e3, 22 commits absents de la branche). git merge-tree HEAD origin/recette : sans conflit. Avant de pousser sur recette, il faudra fusionner encore ; une fusion propre n'ajoute rien à relire, mais npm test est à refaire sur le résultat.
- F2 : la mission cite « liasse-etape38 » comme test : aucun fichier de ce nom ; remplacé par les tests qui lisent l'étape 38 (ci-dessus).
- F3 : un premier npm test lancé ici a été coupé par une limite de temps de 590 s (un processus enfant y a aussi manqué de mémoire) ; la suite relancée seule est passée en entier (0 échec, 0 annulé).
