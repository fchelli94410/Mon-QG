Verdict : pro

Lot grand-livre-entite-1, relecture indépendante (lead développeur + expert-comptable), lecture seule dans un worktree.
base = 860bda34600ba3d2a3866ea5177deae7aeabbd00
relu = 410638ad82a2f0b5cd3bff6feb401c2563d050c9

GRAVE : 0.

Points regardés et preuves :
- Contrôle « Σ débits = Σ crédits » LMNP : avant, il portait déjà sur les sommes recalculées depuis les lignes (total des comptes recalculés), pas sur la balance. Le nouveau `lu('debit') !== lu('credit')` porte sur les mêmes lignes : contrôle identique, pas affaibli. La comparaison compte par compte à la balance (débit, crédit, solde, a_prouver) est gardée, et un contrôle « entier » est ajouté.
- Deux pannes lmnp-grand-livre de tests/regles-choix.json : seul le texte « de » suit le nouveau nom (c.solde → c.cumul.solde, c.credit → c.cumul.credit) ; même panne, même règle contraire. Rejouées avec tests/aide-pannes.js › voitLaPanne : les 8 pannes de compta-lotA77gm et la panne entite-grand-livre sont vues (test vert sans, rouge avec).
- LMNP inchangé : tests/compta-lotA77gm.test.js non modifié ; le code de 860bda346 lancé sur le journal inventé redonne exactement lmnp_json, lmnp_csv, journal_lmnp, journal_societe et jeu_societe de tests/donnees-inventees/grand-livre-avant.json (fichier figé par le vieux code, commit de tests avant le code).
- Une seule fonction de solde (journal.js › cumuler) pour balance, auxiliaires et grand livre ; montants rendus lus dans la balance ; sommes en contrôles seulement : aucun second calcul.
- MOYEN 1 de l'avis gardé : a_prouver de chaque compte comparé avec le prédicat partagé douteuse (exporté de journal-entite.js, réutilisé par recompter), repris-n-1 non compté.
- od-fin.js : seule la raison de la ligne de compte courant et de l'OD change, statut « a-prouver » gardé ; la ligne 761000 garde p.raison ; corrections-fiscales lit la raison de la ligne de produit prouvée : case 350 intacte.
- OPS_INTERDITES_LECTURE : 'grand-livre-entite' ajouté, comme 'grand-livre-lmnp' : la session lecture seule ne peut pas l'appeler (plus restrictif, aucun risque).
- lot2-plafonds et lot4-agenda : commit de départ a391be89 = commit qui ajoute la ligne op=grand-livre-entite à home.js ; tests verts.
- Aucun nouvel écran, aucune valeur réelle (données inventées ; la fiche ne donne que des nombres de lignes et une clé de jeu, pas de montant). Règle entite-grand-livre conforme au code.
- bash tests/syntaxe.sh OK ; 86 fichiers de test qui touchent journal, journal-entite, od-fin, grand-livre, _compta_grand_livre, _lib : 1211 tests, 0 échec, 2 sautés. npm test complet non relancé ici (trop long pour la limite de 10 min).

MOYEN :
1. Le contrôle « nombre de lignes = nombre de jambes » compte deux fois les mêmes lignes : il est toujours vrai. Une ligne absente est vue par la comparaison à la balance, pas par lui. Ne pas le présenter comme une preuve.
2. Contrôle en ligne : l'op est interdite à la session lecture seule ; le contrôle après mise en ligne demande une session connectée.
3. Le départ a391be89 de lot2/lot4 est un commit de la branche : il doit arriver dans main par une fusion, jamais par un rebase.

## Annexe : relecture de la fusion de l'envoi unique (28/12/2026)

Relecture indépendante (non auteur du code ni de la fusion), 28/12/2026, lecture seule dans un worktree détaché (/tmp/rel-fus sur e6638dc2ac3d9337a97a0dc77674cd18932a7067).

Commits relus (faits après les relectures « pro » des lots liasse-chelsy-ameliorations-1 et grand-livre-entite-1) :
- a00630f2724ab309e92b56bd1f85279ef632bd07 : VERSION_LIASSE_ENTITE liasse-entite-32 → 33 et 6 tests qui l'attendent. Une ligne de version, aucune logique.
- 53a77c4898d9095a49be800af8c5df195d1d7c44 (essais), puis fusion 3eae32626cd0df1130f31a5af371276b5614f122 (parents 53a77c4898d9095a49be800af8c5df195d1d7c44 et 2b4072c2482a9d4ca7d21829e8f4bbdde2e9dbe7, claude/envoi-unique-2812 ; base commune 217a96800f43ccd88eca2c0b0199b7b2195dd545).
- 1649e1f27021f08f45243d41335091d198fe4914 : essais refaits (docs/essais seulement).
- e6638dc2ac3d9337a97a0dc77674cd18932a7067 : fusion des docs du lot FCI-34-471-2 (docs/ seulement, aucun code).

Contrôles :
1. Aucune logique perdue. Pour chaque fichier de compta/, api/, config/ : les lignes ajoutées/retirées par notre côté (base..53a77c489) sont identiques à celles que la fusion ajoute à l'envoi unique (2b4072c24..3eae32626), et réciproquement pour l'autre côté (base..2b4072c24 = 53a77c489..3eae32626). Seul compta/faits/liasse-entite.js diffère, et uniquement sur la ligne VERSION_LIASSE_ENTITE (34 = liasse-chelsy-ameliorations-1, 33 = FCI-34-471-2, 32 = FCI-34-causes-1).
2. Aucun second calcul : liasse-entite.js garde un seul bloc « non à fournir 2033-E » (avant le cadre C) et un seul bloc « statuts à cases nommées » (FCI, après le cadre C) ; le compteur (ligne 521) est fait après les deux. Le bloc FCI ne peut que passer une case en « à prouver », jamais en « juste » : ordre sûr. journal.js : cumuler/prouvee (grand livre) et VERSION_JOURNAL journal-2 (FCI) coexistent, une seule fonction de solde.
3. Aucun contrôle retiré (diff ligne à ligne ci-dessus).
4. tests/regles-choix.json : entrées des deux côtés ; cases-sans-regle garde l'empreinte de notre côté (1048d9bb014416ed, méthode changée par liasse-259-prefixes), pme-ca-libere identique des deux côtés. compta-lot51e et les tests nommés dans ces entrées : verts.
5. tests/donnees-inventees/grand-livre-avant.json : seules 3 lignes changent, « journal-1 » → « journal-2 » (journal_lmnp.version, journal_societe.version, jeu_societe.version_code) ; aucun montant, solde ni ligne changé : aucune différence de sortie masquée.
6. config/decisions-compta.json et tests/regles-choix.json : JSON valides, choix des deux côtés présents.

Essais : bash tests/syntaxe.sh → OK. node --test sur tests liasse*/chelsy*/fci*/grand-livre*/regles*/compta-lot51e/pme-ca/e48/reprise-n1 : 1551 tests, 1527 pass, 0 fail (24 sautés : vraies données chiffrées, clé absente hors recette). Puis cases-sans-regle, pme-ca-libere, intermediaires-papier-1, is-cadre-c, deficits-entite, lignes-cadre-b, e48-calc, reprise-n1-branche, compta-lot51e, tests journal : 341/341.

GRAVE : 0. MOYEN : 0. FAIBLE : les fiches de fin des deux lots citent encore liasse-entite-32 (à corriger en 34, fait dans le commit de docs qui suit).
