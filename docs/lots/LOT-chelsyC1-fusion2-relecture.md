Verdict : pro

Relecture indépendante de la fusion du lot C1 avec origin/main (lecture seule).
- base : 0fa875084c6295ae223d887d0bf34079848b712f (lot C1, relu « pro »)
- relu : f4cff81b08fd00fdc5aa65c12a8858aaeaea4855 (fusion ; parents 0fa875084c6295ae223d887d0bf34079848b712f et 19f6d1b463898df500f0f51180b625fa6846b553 = origin/main)
- 2 parents seulement.

Contrôles faits
1. `git merge-tree --write-tree 0fa87508 19f6d1b4` → arbre f91b78e3a54f332c88c00a7af49c2ab401e939b0, un seul conflit (tests/compta-garde.test.js). `git diff f91b78e3 f4cff81b --stat` : seul tests/compta-garde.test.js diffère (1 insertion, 5 suppressions = marqueurs de conflit remplacés par une ligne). Tous les autres fichiers (dont api/_compta_acces.js, api/compta.js, config/lecteurs.json, docs/INDEX-FICHIERS.md, docs/PLAN-RECONSTRUCTION.md, auto-fusionnés) sont identiques à la fusion automatique.
2. Résolution (tests/compta-garde.test.js:39) : la liste `seul` = version de main (avec cacherobot → compta-classement.yml) + piecesentite et journalentite → compta-journal.yml. Diff contre chaque parent : une seule ligne changée, qui ajoute uniquement les ops de l'autre côté. Aucun workflow élargi, aucune op passée en TROIS, aucune op retirée. Le test reste plus strict : chaque op de `seul` n'est permise qu'à son seul workflow (boucle ligne 42).
3. api/_compta_acces.js (fusion) : piecesentite/journalentite: JOURNAL (ligne 19, côté C1) et cacherobot: CLASSEMENT (ligne 23, côté main) présents ; table cohérente avec le deepEqual du test (ligne 40). api/compta.js : opAutorisee appelé ligne 73 avant tout accès ; gestionnaires cacherobot (l.101), journalentite (l.152), piecesentite (l.154) présents.
4. `TZ=Europe/Paris node --test tests/compta-garde.test.js tests/compta-intermediaires.test.js` : 38 tests, 38 réussis, 0 échec.
5. `git fetch -q origin main` (origin/main = 19f6d1b463898df500f0f51180b625fa6846b553) puis `node scripts/controle-lot.mjs --montants` : « 0 erreur(s) », code de sortie 0.

Constats
- GRAVE : aucun.
- MOYEN : aucun.
- FAIBLE : tests/compta-garde.test.js:39 — le commentaire de fin de ligne a perdu la mention « ; piecesentite, journalentite : lot C1 » présente côté C1 (traçabilité seulement, sans effet sur la garde ; la source reste dans api/_compta_acces.js:19).
- FAIBLE (préexistant, côté main, hors fusion) : api/compta.js:85, la garde en double (liste TROIS) ne cite pas cacherobot ; sans effet car la table ACCES_COMPTA, plus stricte (CLASSEMENT seul), est appliquée avant (ligne 73).
