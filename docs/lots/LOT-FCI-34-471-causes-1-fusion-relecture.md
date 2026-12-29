Verdict : pro

Relecture indépendante des fusions du lot FCI-34-471-causes-1 (lecture seule ; le relecteur n'a écrit ni le lot ni les fusions et n'a relu aucune version antérieure de 471).
Base du lot : 7934d88ae62e41b779c1e7ca46424030b7be7cbb
Relu (nouveau) : 307463eec89941a03df61d02487cfbbeb9b20760
Ancien relu : a971f204 (relu « pro »). Commits relus depuis : 5b0848a1 (fin, docs/lots seulement), 758d8300 (fusion de la tête Chelsy 103b5321, 24 conflits), d43dc338 (essais), 23b69ebd (fusion de 2e7a7dd0, automatique), 307463ee (essais).

1. Fusions et fusion automatique (git merge-tree --write-tree)
- 758d8300 : 2 parents. Écart avec la fusion automatique : les 24 fichiers en conflit, plus 3 fichiers sans conflit (tests/fci-32-8, tests/fci-32-9, tests/fci-34-471-causes) où seule la chaîne de version attendue passe à banque-entite-18 / journal-11. Écart nécessaire, dans base..relu, vu par controle-lot comme du code à relire : relu ici.
- 23b69ebd : 2 parents, arbre identique à la fusion automatique (0 conflit, git diff vide).

2. Les deux comportements gardés
- compta/faits/banque-entite.js : entreesAvenant, texteAvenant, AVENANT_RANGE, partieAvenant (32-9) ET segmentAutres, SEGMENT_AUTRES_*, raisonGenerique (471) présents ; jugerBanqueEntite prend autresEtat ET avenants ; famille 6 : raison de l'avenant rangé puis « ; <segment des autres comptes> » ; jeuBanqueEntite passe les deux et le jeu porte autres_releves ET pieces_avenant ; AVEC_RECHERCHE exporté (utilisé par journal-entite).
- partieAvenant : motif ancré suivi de (?= ;|$), reconnaît donc la raison suivie du nouveau segment (complets / incomplets / non jugés) ; ca3-entite l'utilise.
- api/_compta_faits_releves.js : etatAutresComptes / jugerAutresReleves / soldesDuJeu (471) ET avenantsRanges (32-9), entrees2 porte autresEtat et avenants.
- journal.js : seule la ligne de version diffère des deux côtés ; le reste est la fusion des deux.
- Tests en conflit : aucun test perdu (nombre de test() égal au maximum légitime ; cc-11 retiré par le lot Chelsy chelsy-qp-prouve-1, documenté).
- Cas construits par le relecteur (/tmp/rel471/cas.mjs, 15 combinaisons état des autres comptes × avenant rangé / absent / non rangé, familles 6 et 10, autre compte) : raison famille 6 = partie avenant + segment juste ; famille 10 et autre compte jamais l'avenant ; partieAvenant reconnaît la partie seulement quand rangé ; statut à prouver et preuve nulle partout ; piecesAvenant porté ; jeu réel : autres_releves et pieces_avenant présents ensemble, clé changée par la clé d'un relevé ou par « rangé ». Tout vert.

3. Versions : banque-entite-18 et journal-11 uniques sur toutes les branches (journal-9 pris par lot-fci-78-achats-1, 8 par 471, 10 par Chelsy) ; commentaires justes et complets (17 et 16 décrits, fusion décrite).

4. Empreintes recalculées par le relecteur : causes-prets-1 (3 jeux : empreinte du code fusionné = valeur du test ; même jeu avec moteur journal-10 = valeur du côté Chelsy) ; forme-journaux (empreinte 16 car. recalculée sur 758d8300 et sur 307463ee = valeur du test). Les tests recalculent eux-mêmes et passent.

5. Essais rejoués : 471 (/tmp/l471work/essai) : compteur après 0 / 180 / 180 (liasse-attente-9), CHELSY compteurs égaux avant/après, comme écrit. 32-9 (/tmp/l329-essai) sur le code du lot : sortie égale à apres.json et fusion-c9ac.json sauf le champ version_classement (banque-entite-18). Aucune écriture en base.

6. Tests : après reglages-prives --essais, 73 fichiers de tests touchés depuis a971f204 : 1136 tests, 0 échec ; tsc 0 erreur ; eslint 0 erreur. controle-lot (version origin/main, comme recette.yml) : 3 erreurs, toutes « code changé après la relecture » sur 758d8300, d43dc338, 307463ee = fiche docs/lots pas encore à relu 307463ee (seule erreur admise).

7. Dépôt public : aucun montant, nom de personne ni IBAN ajouté par 471 ; valeurs-en-dur et autre-personne verts. Les numéros vus dans les docs ajoutés sont des comptes du plan comptable ou des SHA de commits.

GRAVE : aucun.
MOYEN : aucun.
FAIBLE 1 : tests/fci-32-8 et fci-32-9 : le titre du test cite encore banque-entite-16 alors qu'il vérifie banque-entite-18 (texte seulement).
FAIBLE 2 : la fusion 758d8300 change 3 fichiers sans conflit (chaînes de version) ; justifié, mais à citer dans la fiche élargie.
FAIBLE 3 : docs/essais garde des débuts d'empreintes de relevés et de jeux (8 caractères) ; aucun montant, déjà présent avant les fusions.
