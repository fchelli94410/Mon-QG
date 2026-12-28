Verdict : pro
Base : aa8f236817e46f20b0e16146eb577ca75a65958a
Relu : 0eb51797226e4964e36509f3072eca03598f6b08

Relecture indépendante du code du lot chelsy-c1 (commits 82dcf0ad, ac4a8000, 88a7cd82, 0eb51797), faite dans un worktree à part au commit relu.

## Tests lancés
- tests/chelsy-c1-fin.test.js, tests/chelsy-don-fait.test.js, tests/chelsy-c1-journal.test.js : tous verts.
- tests/compta-lot51e.test.js : les 4 nouvelles lignes chelsy-* de tests/regles-choix.json voient leur panne et l'empreinte est juste. 2 essais sont rouges (lmnp-prorata-jours, a-nouveaux-bilan-cloture, lmnp-sans-justificatif) parce que ce worktree n'a pas les réglages privés (« lancer d'abord bash tests/syntaxe.sh ») : la cause vient de l'environnement, pas du lot.
- Lots voisins (chelsy*, fci*, journal*, forme*, reprise*) : 1181 réussis, 16 échecs. Les 16 mêmes échecs se produisent au commit de base (même cause : réglages privés absents). Aucune régression.
- node scripts/controle-lot.mjs --fiche docs/lancements/LOT-chelsy-c1.json : « Fiche de lancement complète ».

## GRAVE
Aucun. Pas de valeur déduite : la date de pièce du don est date_versement, lue sur le fait recu-don et contrôlée égale à la fiche du même fichier. Pas de « prouve » sans document + banque : le chemin « prouve » ne change pas. Le contrôle b′ est en lecture seule (controles.ok et à-nouveaux inchangés, vérifié par C1-AN-17). Aucune valeur privée nouvelle : « Lyr Msel », « Capex » et « Chelsy Invest » sont déjà dans config/classement-entites.json et config/chelsy.json ; SIREN 000000000 ; montants marqués « // inventé ». Les passages des 4 choix « pro » sont recopiés mot pour mot dans docs/lots/LOT-chelsy-c1-expert.md et dans expert-chelsy-c1-choix.md. L'option IS et le fait « non assujettie » sont bien dits « à prouver » dans le texte des choix.

## MOYEN
1. compta/faits/journal-entite.js:1034 (finirDon) avec tests/chelsy-don-fait.test.js:521. Quand un don « prouve » repasse « à prouver » (banque-autre-piece), son OD garde pieceDate. Avant le lot, ce cas donnait l'erreur de forme date-piece-non-rangee. Il passe maintenant en « date-piece-lue », et la pièce qui manque (copie ou talon du chèque) disparaît de forme.pieces_a_relier : l'écriture n'a pas de pieceManque, seule l'entrée des statuts la porte. Trois problèmes :
   - c'est contraire à la fiche figée (cas réel 2 : « Don à prouver (reçu absent ou non relié) : aucune pieceDate ») et à la demande (« aucune date pour un don à prouver ») ;
   - c'est incohérent avec compta/faits/don-fait.js:159, où le même cas banque-autre-piece, atteint dans donParFait (l.231), n'a pas de date ;
   - le commentaire don-fait.js:152-153 dit le contraire du comportement.
   Sur le fond, la date est bien celle du reçu lu : rien n'est deviné, donc pas de GRAVE. À choisir : (a) poser pieceManque sur l'écriture dans finirDon (la date reste, l'alerte piece-manque-et-date et l'entrée pieces_a_relier reviennent) et élargir la fiche ; ou (b) retirer la date. Si rien ne change, l'écrire dans « fin » avec la raison.
2. compta/faits/journal.js:220 et 241 (controleResultatN1). L'écriture de détermination n'est reconnue que si une même écriture porte une ligne 12x et une ligne 6 ou 7. Une clôture en deux temps (6 et 7 soldés contre un 89x, puis 89x contre 12x) est fréquente dans les logiciels. Dans ce cas le contrôle rend « sans-objet », resultat_calcule 0, aucune raison, même quand le 12x est faux. Essai fait avec un 120 faux (montants inventés, retirés de cette copie par l'auteur) → sans-objet. Le critère 79 dit pourtant « s'il en a une, 12x lu au FEC et contrôle Σ7 − Σ6 = 12x ». Correctif simple : si des lignes 6 ou 7 existent, qu'aucune détermination n'est repérée, mais qu'une écriture porte un 12x et un compte qui ne sert qu'à la clôture (89x) ou que Σ7 − Σ6 = 0 avec un 12x présent, rendre « a-prouver » avec la raison, et ajouter un test. Les à-nouveaux restent justes, car le 12x est lu au FEC : c'est le contrôle qui ne voit rien. MOYEN, non bloquant.

## FAIBLE
- compta/faits/journal.js:239 : resultat_calcule est rendu (0) en « sans-objet » alors que les 6 et 7 sont soldés. C'est un chiffre trompeur s'il est affiché un jour : mettre null quand determination est false et que Σ7 − Σ6 vient d'une clôture.
- config/decisions-compta.json, choix chelsy-societe-is : « à prouver : option non lue » n'existe que dans le texte. Rien dans config/chelsy.json ne le porte (pour la TVA, c'est fait par tva.aConfirmer). config/chelsy.json:115 dit « société civile », donc l'option conditionne le choix : à câbler avant le lot C2.
- Fiche de fin à vérifier (pas encore écrite) : le compte de réduction mécénat (expert « non ») et le choix fournisseur (non jugé) doivent aller dans regles_en_attente. Les 7 libelle-a-verifier de la demande n'ont pas de code dans base..relu : il faut les dire dans « fin ».

## Relecture de la correction 8176990ca222c16305cf2510841a09b605510f29

Verdict : pro (aucune GRAVE, aucun MOYEN). Relecteur indépendant, lecture seule ; périmètre `git show 8176990ca222c16305cf2510841a09b605510f29` ; worktree détaché à ce commit.

Vérifié :
- MOYEN 1 réglé : compta/faits/journal-entite.js:1034-1038 (finirDon). Le don repassé « à prouver » par la banque n'a plus de pieceDate (`delete x.pieceDate`) et porte pieceManque { cas: 'banque-autre-piece', papier } sur l'écriture. Le papier vient de PAPIERS_DON (même table que donParFait, aucun texte recopié) et c'est le même objet que st.piece_manque. Test « date de pièce 3 » réécrit : pieceDate null, pieceManque égal à l'entrée des statuts, aucune date-piece-lue.
- MOYEN 2 réglé : compta/faits/journal.js:214-253 (controleResultatN1). Une clôture en deux temps (12x dans une écriture qui touche un compte hors classes 1 à 7, comme un 89x, ou 6 et 7 soldés à 0 avec un 12x mouvementé) donne « a-prouver » avec la raison « écriture de détermination non repérée (clôture en deux temps) » et resultat_calcule null. « sans-objet » donne resultat_calcule null (FAIBLE de la 1re relecture réglé aussi). Tests C1-AN-15 et 15b : 12x juste et 12x faux, compte de passage 89x et 471, affectation 12x/106 restée « sans-objet ». resultat_calcule n'est lu nulle part ailleurs (stocké seulement dans j.controles.resultat_n1, journal-entite.js:467) : aucune régression d'appelant.
- Tests lancés dans le worktree : chelsy-don-fait, chelsy-c1-fin, chelsy-c1-journal, forme-journaux : 84/84 verts, 0 échec.
- Valeurs privées : aucune ajoutée (montants marqués « inventé », SIREN fictif, papier générique).

Question posée : `banque-autre-piece` absent de CAS_MANQUE (compta/preuves/forme-fec.js:22), donc absent de pieces_a_relier. Avis : acceptable pour ce lot, classé FAIBLE.
- Ce n'est pas une régression. Tous les dons « à prouver » de donParFait (banque-0, banque-n, aucun-recu, etc.) ont déjà des cas hors de la liste fermée. La correction aligne finirDon sur eux : aucune date inventée, l'erreur date-piece-non-rangee est comptée, le papier est dit dans les statuts. Aucun chiffre faux.
- Mais forme-fec.js:172 ajoute alors l'alerte « piece-manque-illisible », qui est fausse (le pieceManque est bien formé), et le papier ne figure pas dans pieces_a_relier. L'attendu littéral du cas réel 2 de la fiche (« erreur date-piece-<cas> et entrée pieces_a_relier ») n'est donc pas tenu pour les cas banque-*. Il faut le dire dans le champ `fin` (fait partiel, avec sa raison) et ouvrir un lot suivant qui ajoute les cas du don à CAS_MANQUE (forme-fec, avec sa fiche).

FAIBLE :
- forme-fec.js:22/172 : voir ci-dessus (alerte piece-manque-illisible trompeuse, pieces_a_relier incomplet pour le don). À dire dans `fin` et à traiter dans un lot suivant.
- journal.js:243 : un exercice dont Σ7 − Σ6 vaut 0 par hasard (sans clôture) et qui a un 12x mouvementé (affectation) passe « a-prouver » au lieu de « sans-objet ». C'est prudent, jamais bloquant, aucun montant n'en dépend.
- Le test « date de pièce 3 » ne vérifie pas l'alerte piece-manque-illisible : elle reste donc invisible au test.

---

## Relecture de e24071fe36d5f38d30cb711c1586e84240bb81d5 (lot chelsy-c1 : deux derniers choix « pro », second avis d'expert)

Relecteur indépendant (lead développeur + expert-comptable), 28/12/2026, lecture seule, worktree détaché sur ce SHA.

Verdict : pro. GRAVE : aucun.

Vérifié :
- Passages de config/decisions-compta.json (chelsy-reduction-mecenat-compte, chelsy-fournisseur-auxiliaire) : les 4 extraits sont recopiés mot pour mot de expert-chelsy-c1-choix-2.md (contrôle par programme, apostrophes comprises) ; les 3 extraits du PCG se retrouvent aussi tels quels dans /tmp/pcg2025.txt ; l'extrait BOFiP § 1 est celui de l'avis (texte BOFiP non relu par moi).
- Aucun « pro » sans texte : chaque entrée porte source, passage non vide, verdict « pro » de l'expert, relecteur, rapport, première année 2025, date du texte.
- « À prouver » dit dans les deux choix (IS 2025 réellement nul, montant et report 2069-RCI, organisme ; égalité auxiliaires = 401000 au 31/12/2025, solde débiteur non reclassé, pièces des codes tiers, R123-177 non lu), et repris dans non_couvert de tests/regles-choix.json.
- Remarque de l'expert sur la dette du don au 401 (467 / 468) gardée « à trancher », non cachée.
- docs/lots/LOT-chelsy-c1-expert.md : 1re ligne « Verdict : pro » inchangée ; section « non jugés pro » renommée en historique, l'avis « non » du premier expert reste écrit.
- Tests non vides : C1-401-1 (auxiliaire lu par alias, relié, total des auxiliaires = solde 401000, nom absent de la table : aucun auxiliaire, « a-prouver ») ; C1-MEC-1 (aucune ligne 695 / 699, case 350 à 0). Pannes de regles-choix.json vues rouges par compta-lot51e (test « réussit sans la panne et échoue avec elle » vert).
- Valeurs privées : montants marqués « inventé » ; aucun montant réel ni nom de tiers ajouté au code.
- Essais (après bash tests/syntaxe.sh, réglages inventés) : compta-lot51e, chelsy-c1-fin, chelsy-don-fait, chelsy-cause-repris : 73 / 73, 0 échec. (Sans syntaxe.sh : 2 échecs de 51e sur des règles lmnp et a-nouveaux, dus aux réglages absents, sans lien avec ce commit.)

Points FAIBLE (non bloquants) :
1. C1-MEC-1 ne couvre que l'impôt nul ; l'imputation 695 / 444 au net quand un impôt est dû n'a ni code ni test (dit en non_couvert, lot C2).
2. La source cite /tmp/pcg2025.txt, fichier hors dépôt : la preuve du texte n'est pas refaisable par un autre poste.
3. La section du second avis dit « aucun nom de personne » mais nomme Franck (déjà présent plus haut dans le même fichier) : sans gravité.

---

Ajout de l'auteur pour la fiche de fin (l'avis ci-dessus n'est pas changé) : base aa8f236817e46f20b0e16146eb577ca75a65958a ; relu 930c9bd695efd0754d457affa4d1f3d8525ef80c = commit des essais docs/essais/LOT-chelsy-c1.json (version essayée e24071fe36d5f38d30cb711c1586e84240bb81d5, dernier code relu ci-dessus) ; ce commit n'ajoute que le fichier des essais, aucun code.
Copie : les deux montants d'exemple de l'essai du MOYEN 2 sont retirés de cette copie (contrôle des valeurs privées du dépôt public) ; aucun autre mot changé.

---

## Relecture de la fusion c38f533b et du test 20195f48 (élargissement du lot chelsy-c1)

Relecteur indépendant a45926ffa37acf333 (n'a écrit ni la fusion ni le test), 28/12/2026. Copie de son rapport (seuls les deux nombres de la suite entière sont écrits sans espace de milliers, contrôle des valeurs privées ; aucun autre mot changé) :

Verdict : pro

Relecture de la fusion c38f533ba8cb421e3694ca6244e7cc6e201eb553 et du test 20195f4892ee242b5d02285fcdaefda6755fa265

- base : aa8f236817e46f20b0e16146eb577ca75a65958a
- relu : 20195f4892ee242b5d02285fcdaefda6755fa265
- Relecteur indépendant (n'a écrit ni la fusion ni le test). Lecture seule ; essais dans des copies de travail temporaires, supprimées ensuite.

## 1. Fusion c38f533b (parents a5abe17dc336bccf79a828adecb8a573b0e87600 et ace4515695c69b07e7f5557e61339033cc0a0e03)

Fusion automatique refaite (`git merge-tree --write-tree`, arbre e021bdf2…) : 10 fichiers en conflit. Écart entre la fusion automatique et c38f533b (13 fichiers) :
- compta/faits/liasse-entite.js : seule la ligne VERSION_LIASSE_ENTITE change → 'liasse-entite-26' (26 cause reprise, 25 compteur, 24 rf-lignes-1). Le reste du fichier = fusion automatique : import motifsCadreB / table CORR (rf-lignes-1), compterEtape38 (étape 38) et causeEcartCase avec « repris-n-1 » présents ensemble, rien de perdu.
- config/decisions-compta.json et tests/regles-choix.json : union. Contrôle par identifiant (fusion à trois voies règle par règle) : chaque règle de c38f533b = celle attendue, 67 choix sans doublon (et 23 entités dans regles-choix sans doublon). lmnp-pret-hors-bilan : changée par main dans regles-choix.json, la version de main est gardée ; inchangée dans decisions-compta.json.
- Tests de version : passent à 'liasse-entite-26' (cc2-0, cause-case-1, E48C-1, reprise-n1-branche, c2c-15, cr-0) ; les essais de version retirés par main (C2-2c6-0, repris-0, rf28-5, lot tests-inutiles-1) restent retirés.
- docs/PLAN-RECONSTRUCTION.md = main (aucune différence avec ace45156) ; docs/PLAN-RECONSTRUCTION-AVANCEMENT.md : seulement 3 lignes ajoutées à la fin (chelsy-c1, chelsy-c2-compteur, chelsy-cause-repris-1).
- Aucun autre écart. Fusion à 2 parents.

Essais au commit relu 20195f48 : `bash tests/syntaxe.sh` OK ; chelsy-c2-compteur, chelsy-cause-repris, chelsy-c1-fin et les 36 fichiers de test qui importent liasse-entite / lignes-cadre-b / liasse-etape38 (dont lignes-cadre-b.test.js de rf-lignes-1/2) : 384/384 réussis ; toute la suite `node --test tests/*.test.js` : 11130 tests, 10877 réussis, 0 échec, 253 sautés (tests d'écran sans Chromium ici) ; eslint et tsc à 0 erreur. Les scripts .mjs de `npm test` n'ont pas été lancés.

## 2. Test 20195f48 (C1-LOYER-1, tests/chelsy-c1-fin.test.js)

Le test couvre le sous-point (d′) de l'étape 79, dernière phrase de docs/FEUILLE-DE-ROUTE.md l. 153 : « loyers du bureau = deux lignes inverses reliées par la règle de l'action 8, même montant, même pièce, un seul classement (REFERENCE n° 8) ».
- Règle de l'action 8 : le crédit est classé par loyer-chelsy (config/classement.json réelle), son lien `contrat` pointe vers CHELSY › loyer, la même entrée que celle qui relie le débit côté Chelsy ; ce crédit est relié par contratDuJeu / jugerLignes.
- Un seul classement : chaque ligne a sa règle, et la règle de l'autre côté ne la prend pas.
- Même pièce : preuve Chelsy = pièce du bailleur = le document.
- Même montant : les deux côtés sont jugés sur le même loyer mensuel lu. Le piège (montant différent) met chaque côté « à prouver ».
- Pas de code changé. Toutes les valeurs du test sont inventées.

Tests de mutation (une mutation à la fois, ensuite remise en état) :

| Mutation | Résultat |
|---|---|
| contrôle du montant côté Chelsy retiré (banque-entite.js) | ROUGE |
| contrôle du montant côté bailleur retiré (contrat-loyer.js) | ROUGE |
| lien loyer-chelsy → entrée « autre » | ROUGE |
| pièce du bailleur vide | ROUGE |
| preuve Chelsy différente | ROUGE |
| sens « debit » retiré de chelsy-loyer-bureau | ROUGE |
| règle Chelsy sans motif | ROUGE |
| sens « credit » retiré de loyer-chelsy | VERT |

Le test n'est pas vide.

## Remarques

- GRAVE : aucune.
- MOYEN : aucune.
- FAIBLE 1 : `assert.equal(debit.montant, -credit.montant)` est vrai par construction du jeu inventé ; la preuve du « même montant » vient en fait du même loyer lu des deux côtés et du piège.
- FAIBLE 2 : retirer le sens « credit » de loyer-chelsy n'est pas détecté. Le libellé du débit ne correspond pas à son motif, donc rien n'est faux aujourd'hui.
- FAIBLE 3 : les deux lignes sont reliées chacune à la même pièce, jamais l'une à l'autre. La ligne d'en face reste « candidate non prouvée » (famille 6), ce qui est conforme au texte (d′) et à REFERENCE n° 8. Le test ne vérifie pas la raison « ligne de montant opposé trouvée ».

Ajout de l'auteur pour la fiche de fin (l'avis ci-dessus n'est pas changé) : base aa8f236817e46f20b0e16146eb577ca75a65958a ; relu 12fbf58123e5d44c120509e04f1e30f94052d73a = commit des essais docs/essais/LOT-chelsy-c1.json refaits à la version essayée 20195f4892ee242b5d02285fcdaefda6755fa265 (dernier code relu ci-dessus) ; ce commit ne change que le fichier des essais, aucun code.
