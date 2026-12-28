Verdict : pro

Seconde relecture indépendante du lot chelsy-c2-zero après corrections (lead développeur + expert-comptable), 28/12/2026. Je n'ai écrit ni le lot ni les corrections.
Base : e4e2ae840c1f95d2e712b8249c689bb74eb36857
Relu : 8b7368f182dc1b8a136d3ff7f2f3c8d69179cc8c
Périmètre relu : be9621849d8245ffef701620cc5dccc285a0ec6e..8b7368f182dc1b8a136d3ff7f2f3c8d69179cc8c (e1dcf74b, fusion 049d7028, 471a6372, 4b66e2ed, 8b7368f1).

Exécution (worktree /tmp/wt-rel-z0b, supprimé à la fin) : tests/syntaxe.sh OK ; eslint 0 ; tsc 0 ; tests/chelsy-c2-zero.test.js et tests de liasse et du lot IS (deficits-entite, deficits-rangement, is-cadre-c, pme-ca-libere, liasse-is, liasse-cases, liasse-format, compta-lot38-liasse, chelsy-c2-compteur, cause-case, cause-case-2, cause-repris, e48-calc, reprise-n1-branche, fci-repris-depose…) : 408 tests, 0 échec, 4 sautés ; suite complète node --test : 11223 tests, 10970 réussis, aucune ligne « not ok » (253 sautés, comme au premier rapport).

## GRAVE
Aucun.

## MOYEN
Aucun. Les 3 MOYEN du premier rapport sont réglés :
1. 260 (compta/faits/liasse-entite.js:351-362 ; config/liasse_is.json:1199) : libellés de la balance lus ; un compte 61/62 qui bouge sans écriture lisible donne « à prouver ». Puis 4b66e2ed élargit la règle : toute ligne 6281, 658, 618, 628, 61 ou 62 donne « à prouver ». C'est plus prudent. Aucun zéro supposé (tests Z-260, Z-260-BAL, Z-260-PIECE).
2. 2033-E (liasse-entite.js:434-447 ; config/liasse_is.json:1128-1131) : tout le tableau est « non à fournir » (tableau = 2033-E, contrôlé par verifierReglesLot l.132). La seule exception est 125 (comparees), qui reste calculée et comparée selon le choix d'expert chelsy-c2z-loyer. 137 et 152 passent à null : l'écran ne se contredit plus.
3. Loyer (liasse-entite.js:279-291 ; api/_compta_liasse_entite.js:43-49 ; config/liasse_is.json:1140-1141) : piece_sha est une empreinte de 64 caractères, contrôlée. Le code exige cette pièce parmi les documents lus et contrôlés du jeu documents-<e>-loyer (complet, a_prouver vide), avec une date d'effet lue au plus tard le 30/06. Sinon, 125 et 146 sont « à prouver ». La source pieces_loyer est suivie dans le contrôle de péremption (l.98-102).

## FAIBLE
4. config/liasse_is.json:1141 : debut 2013-03-12, bien_corporel et sous_location restent vus à l'image, et aucun programme ne les lit. Je les accepte, pour trois raisons :
   - Ce sont des qualifications, pas des montants. Le montant vient du journal prouvé par la banque.
   - La condition « plus de 6 mois » est désormais tenue par une valeur lue par programme : la date d'effet de l'avenant (2015), au plus tard le 30/06/2025. Le champ debut est donc redondant.
   - La source est écrite (_piece, preuve-loyer-249.md).
   À reprendre quand la convention de 2013 sera en base (lecteur de nature du bien et de sous-location).
5. liasse-entite.js:447 : sous « non à fournir », une case du tableau hors de la liste « cases » qui porte un montant imprimé passe « juste », avec appli null et la raison « montant imprimé, non comparé (tableau non dû) ». C'est cohérent avec la règle, mais un montant du cabinet n'est alors jamais confronté. À garder en tête pour le contrôle en ligne.
6. regles-choix.json (chelsy-c2z-loyer) : le titre et le champ non_couvert disent encore « aucun lecteur de la convention ». Depuis e1dcf74b, l'avenant lu est exigé. Texte à mettre à jour au prochain lot (docs seulement).
7. 2033-A 193 (essai non conforme, 8b7368f1) : la raison « aucune règle de compte » est bien bloquante. config/liasse-attente.json:3 la range dans _exclues, et le test c2c-7 (tests/chelsy-c2-compteur.test.js:129) le vérifie. Elle n'est ni comptée en attente ni juste. Le renvoi au lot suivant est acceptable, à condition que la fiche de fin porte fait: false avec cette raison.

## Points demandés
- Fusion 049d7028 contre `git merge-tree` de e1dcf74b et 2bd54543 (arbre 0a77d2c1) : 10 conflits. Chacun est résolu en gardant les deux côtés :
  - appel de casesEntite avec n1, entite et pieces ;
  - sources liasse_n1 et pieces_loyer ;
  - imports nonAFournir et deficitsEntite ;
  - signature avec n1, transferts, entite et pieces ;
  - return avec statutImpot(…, pme, borne, cadre), du côté recette, et non_a_fournir, du côté du lot ;
  - union des choix dans decisions-compta et regles-choix.
  La seule autre différence est la version liasse-entite-30 dans les tests (dont chelsy-c2-zero, sans conflit, mais nécessaire). Le code IS/2065 du fil Refaire est intact : deficits, is-cadre-c et pme-ca-libere sont verts.
- FCI : liste non_a_fournir réduite à CHELSY. Z-NAF-6 et Z-FCI sont verts : aucune case FCI juste à tort. Chelsy : aucune case ne passe juste à tort. 260 est plus stricte, et 146, 137 et 152 sont null seulement sous la règle.
- Aucun GRAVE au sens de CLAUDE.md : pas de valeur déduite au lieu de lue (date d'effet et empreinte lues), pas de second calcul, pas de contrôle retiré.
- Valeurs privées : aucun montant réel dans le code, les tests ou les essais (23 € et 7777 € inventés). La config porte CHELSY, 613200, l'empreinte et la référence de l'avenant, ce qui est permis en config.

---

## Historique : premier rapport (relecture du code be9621849d8245ffef701620cc5dccc285a0ec6e : pro, 3 MOYEN, corrigés par e1dcf74b et 4b66e2ed)

Verdict : pro

Relecture indépendante du CODE du lot chelsy-c2-zero (lead développeur + expert-comptable), 28/12/2026. Je n'ai pas écrit ce code.
Base (9064d4ed^) : e4e2ae840c1f95d2e712b8249c689bb74eb36857
Relu : be9621849d8245ffef701620cc5dccc285a0ec6e
Périmètre : git diff e4e2ae840c1f95d2e712b8249c689bb74eb36857..be9621849d8245ffef701620cc5dccc285a0ec6e (23 fichiers ; code : api/_compta_liasse_entite.js, compta/faits/liasse-entite.js, compta/faits/non-a-fournir.js, config/liasse_is.json, config/liasse-dependances.json, config/decisions-compta.json, tests).

Exécution (worktree /tmp/wt-rel-z0, supprimé à la fin) : tests/syntaxe.sh OK ; eslint et tsc sans erreur ; tests/chelsy-c2-zero.test.js 29/29 ; tests modifiés (2c2, 2c3, 2c4, 2c6, 2d1, compteur, cause-case, cause-case-2, cause-repris, config-sans-montant, e48-calc, reprise-n1-branche) tous verts ; suite node --test complète : 11159 tests, 0 échec, 253 sautés.
Essais inventés en plus (script hors dépôt), base contre relu sur 3 journaux (type FCI, petite société, prêt remboursé) × plaquette imprimée / vide.

## GRAVE
Aucun.

## MOYEN
1. compta/faits/liasse-entite.js:333 : le contrôle « libellés » de 2033-B 260 (appel de cotisation sur une ligne 61 / 62) ne tourne que sur les écritures. Journal sans écritures (ecritures absent ou []) mais avec balance : 260 « juste » à 0 même si une ligne 622600 porte « APPEL DE COTISATION » (essai : juste). La garde existe pour « mouvements » (l.332), pas pour « libellés ». C'est un zéro supposé dans un cas limite (le journal réel a ses écritures). Correction : marquer 260 « écritures du journal absentes » quand z.libelles et que les écritures manquent ou sont vides alors que la balance a des comptes 61 / 62. Test à ajouter.
2. 2033-E « non à fournir » partiel (config/liasse_is.json:1127, liasse-entite.js:406) : seules 11 cases passent à null « juste ». Or config/fiscalite.json:17 (regle2033E) dit que tout le tableau (effectifs et valeur ajoutée) n'est exigé qu'au-dessus du seuil. Les autres cases (108-125, 106, 144, 152, 137, 376…) restent calculées et comparées. Essai « petite société » : 146 = null « non à fournir », mais 152 = 80 € (loyer de 146 inclus) et 137 = −80 €, en « écart » contre la plaquette. Ce n'est pas un faux « juste » (ces totaux ne passent pas « juste »), mais l'écran se contredit et le compteur de l'étape 38 garde des écarts sur un tableau non dû. À trancher dans un lot suivant : tout le 2033-E à null, ou dire pourquoi la liste est fermée à 11 cases.
3. Loyer (config/liasse_is.json:1136-1138, liasse-entite.js:274) : debut 2013-03-12, bien_corporel, sous_location et fin sont écrits à la main dans la config. Aucun programme ne les lit. Le lecteur compta/faits/convention-loyer.js ne lit que les avenants (« AVENANT » exigé) : parties, loyer, date d'effet, signature. Il ne lit ni la convention de 2013, ni la nature du bien, ni la sous-location. Aucun fait en base ne porte donc ces valeurs. Ce n'est pas GRAVE au sens « valeur déduite » : elles ont été lues sur la pièce (preuve-loyer-249.md, images convention 2013 p1-p2) et le repo a un précédent (config › signes, vu à l'image et noté). Ce ne sont pas des montants affichés, et le montant reste celui du journal prouvé par la banque. Mais « piece » est une phrase sans empreinte ni clé de fait : le lien à la pièce n'est pas vérifiable. Correction : citer l'empreinte (sha) de la pièce lue, et faire exiger par le code le fait « convention-loyer » (avenant) de l'entité en base, avec sa date d'effet au plus tard le 30/06, au lieu de la seule date tapée.

## FAIBLE
4. 2033-D 399 (config/liasse_is.json:1198) : la liste fermée (31-37, 601, 602, 607, 70, 108) laisse 399 « juste » avec 603, 604 ou 606 au journal (essais). La notice vise aussi les « services » prélevés par le dirigeant. Liste acceptée par l'expert ; à surveiller si l'entité vend des services sans compte 70.
5. Borne du chiffre d'affaires (non-a-fournir.js) : 79 (transferts de charges, refacturations d'avant le PCG 2025) n'est pas dans la borne. Effet nul si le journal applique le PCG 2025. Le 398 met bien 79 « à prouver ».
6. Banques : « remboursement » (liasse-entite.js, banqueE) prend /^5[13]/ en dur, alors que non-a-fournir lit regle.banques. Deux définitions, même résultat aujourd'hui.
7. Le « journal complet » reste prouvé par les seuls soldes des banques en réglage. Une banque absente du réglage ne se voit pas. C'est un reste écrit par l'expert, d'avant ce lot.

## Points demandés
- FCI, jeu de type FCI inventé (TVA 445660, salaires 641 / 421, achat 218, dotation 681 / 281, vente 706) : passent « juste » à 0 seulement 131, 184, 259, 260, 397 et 128. Leurs préfixes sont absents, donc c'est correct. 374 / 378 (445), les effectifs (641, 421) et 780 (681) sont « à prouver ». 398 et 399 (706) sont « à prouver ». Le cadre III est « juste », car il n'y a aucune cession ni aucun crédit de compte 2 hors 28. La règle « non à fournir » est inactive pour FCI (liste CHELSY seule, test Z-NAF-6). Aucune case FCI juste à tort trouvée.
- « Non à fournir » = « juste », appli null : acceptable. La case est légalement sans valeur, la raison le dit, et la règle est refusée à la moindre condition non prouvée (12 mois, commission 6222, crédit sans contrepartie, statut 6 / 7 sans borne, plaquette contraire : testés). Réserve : voir MOYEN 2.
- Seuil 152500 : seuil légal public, déjà dans config/fiscalite.json. Sa présence dans decisions-compta est autorisée nommément par tests/config-sans-montant.test.js (LOI). Pas de valeur privée.
- MOY-1 : un crédit de 261, 271, 211 contre la banque, de 274 contre 462, 757, 7671, 467 ou 580, ou un remboursement au-delà du solde donnent « à prouver » (Z-C3-2 et mes essais). Un 274 crédité contre la banque seule donne 578-599 et 184 « juste ». Un 274 crédité avec des intérêts dans la même écriture, ou un 2768, donne « à prouver » par prudence.
- MOY-2 (6281, 658, 618, 628 + libellés fermés) et MOY-5 (755, 757, 74, 79, 7713 donnent « à prouver » ; 76 seul donne « juste ») : conformes.
- Zéro supposé : une case vide de la plaquette n'est jamais « 0 lu » (raison « case vide, non comparée », imprime null). Une cause globale (contrôles faux) bloque tout zéro (Z-NAF-8). Un compte présent seulement en alternative ou en statut donne « à prouver » (Z-PIEGE-ALT). Seul trou trouvé : MOYEN 1.
- Régressions : base contre relu, seules les cases visées changent (131, 184, 259, 260, 374, 378, 397-399, 780, 128, cadre III, 2033-E de la liste, effectifs vides). Aucune case ne passe de « juste » à autre chose de façon inattendue (133 juste 0 devient juste null sous « non à fournir »).
- Valeurs privées : aucun montant réel ni nom de personne dans le code ou les tests (données inventées, entité ENTITE-ESSAI). La config porte CHELSY, 613200 et une date de convention, ce qui est permis en config (T13).
