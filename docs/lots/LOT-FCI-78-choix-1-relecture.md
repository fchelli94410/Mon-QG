Verdict : pro

# Relecture indépendante n° 2 du lot FCI-78-choix-1

Relecteur : agent indépendant neuf, en lecture seule. Je n'ai écrit ni la fiche, ni le code, ni l'avis, ni la 1re relecture.
base = 02297f24a0e4b4950ef8b25e3ca7a1668c880f6d
relu = 31b64d4efc1ec880856ff747f03856591ea93ac1
Diff relu en entier (5 commits, 6 fichiers) : config/decisions-compta.json, docs/essais/LOT-FCI-78-choix-1.json, docs/lancements/LOT-FCI-78-choix-1.json, docs/lots/LOT-FCI-78-choix-1-regle.md, tests/fci-78-choix.test.js, tests/regles-choix.json.

## Points de la 1re relecture

- G1 (panne d'annulation qui ne cassait pas la paire) : RÉGLÉ. Pannes posées moi-même, en vrai dans le fichier, sur une copie hors worktree (/tmp/rel78c2-copie) :
  - `"annulation": "580000",` → `"annulation": "471000",` (vue 1 fois dans config/journal-entites.json:418) : 78C-annulation rouge sur la PAIRE n1/n2 (assertion tests/fci-78-choix.test.js:86).
  - `"fci-annulation": "580000"` → `"fci-annulation": "471000"` (l. 405) : 78C-annulation rouge sur la LIGNE SEULE (assertion l. 90). Contre-essai : test réduit à la seule assertion de la paire, cette panne-là reste verte ; c'était bien le défaut G1, et la nouvelle panne le couvre.
  - Les deux essais 78C-panne-annulation (l. 135-138) et 78C-panne-annulation-seule (l. 140-143) passent (voitLaPanne rend null). Textes de l'essai (docs/essais/LOT-FCI-78-choix-1.json:23) et du non_couvert (tests/regles-choix.json:1123) corrigés et justes.
- M1 : RÉGLÉ. tests/regles-choix.json:1122 nomme « journal propre à chaque compte » et « non-compensation » en non_couvert « sans panne propre ici ».
- F1 : RÉGLÉ. docs/lots/LOT-FCI-78-choix-1-regle.md:56 ne porte plus la date de la décision de l'associé unique.
- F2 : VÉRIFIÉ. npm test complet (TZ=Europe/Paris) sur un clone git de relu : 12109 tests, 11856 réussis, 252 sautés, 1 échec dû au seul clone (tableau pro, métrique 3 « pas d'historique git » ; le même test passe dans le worktree /tmp/l78c). Aucun échec venu du lot.

## Vérifié et tient

- Textes officiels : copie ANC du PCG relue par Microsoft 365 (sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, identique). Les passages de fci-banques-512, fci-virement-580 (deux puces) et fci-societe-is (444 puis 695) sont trouvés mot pour mot, blancs normalisés ; chacun suit bien l'article cité (Art. 1215-51, 1215-58, 1214-44, 1221-69).
- Chaque choix « pro » a une source (PCG + avis d'expert commité, commence par « Verdict : pro »). Texte du choix identique à l'avis (controle-lot le vérifie, sans erreur sur ce point).
- fci-societe-is : verdict, relecteur et rapport vides ; aucun od.is ; aucune ligne 695 ni 444 ; jamais « IS de plein droit ». Non actif.
- fci-titres-cloture-releve : non touché (le diff n'insère que trois entrées après fci-prevoyance-gerant) ; passage_l123_12 toujours « non vérifié (à recopier) ».
- Aucun statut, montant ou lien changé : aucun fichier de compta/, api/ ni config/journal-entites.json dans le diff.
- Fichiers interdits : aucun dans base..relu.
- Fiche de lancement : contenu identique entre 7ff2f7ed et relu (même sha256) ; seul 7ff2f7ed la touche.
- Autres pannes posées moi-même sur la copie, chacune rouge sur une vraie comparaison : fci-ca-excedent → 512001 (78C-512, l. 42), fci-interne → 471000 (78C-580-moitie, l. 76), « DGFIP » → 695000 (78C-IS, l. 97). Sans panne : vert.
- Dépôt public : aucun montant, IBAN, nom de personne ni date réelle ajoutés ; montants des tests marqués inventés.
- Lancés : tests/fci-78-choix.test.js 8/8 ; tests/compta-lot51e.test.js 10/10 ; controle-lot (version origin/main comme recette.yml, et version de la branche) : 4 erreurs, toutes « code changé après la relecture ou jamais relu » sur 76574ac2, b46a625d, 8d3e6952, 31b64d4e, dues à la fiche docs/lots absente (admise).

## GRAVE

Aucun.

## MOYEN

Aucun.

## FAIBLE

- F-a. docs/lots/LOT-FCI-78-choix-1-regle.md:56 : le rapport commité n'est plus la copie exacte de l'avis hors dépôt (une phrase réécrite pour F1). La règle et le texte des choix ne changent pas ; le dire dans la fiche de fin (« rapport = avis, une date retirée pour le dépôt public »).
- F-b. tests/fci-78-choix.test.js:42 : la panne de fci-banques-512 est vue par une assertion sur le réglage (nombre de subdivisions), avant tout calcul du journal. C'est une vraie comparaison et la limite est écrite en non_couvert (regles-choix.json:1122) ; rien à faire dans ce lot.
- F-c. tests/fci-78-choix.test.js:83-93 : le titre de 78C-annulation dit « soldées », mais le solde nul du 580 pour la paire n'est vérifié que par 78C-580 (l. 65, même jeu de lignes qui contient n1 et n2). Une assertion directe serait plus claire.
- F-d. docs/essais/LOT-FCI-78-choix-1.json:43 annonce 253 sautés et 0 échec ; ma mesure : 252 sautés et 1 échec lié à mon clone. Écart d'environnement, pas du lot.
