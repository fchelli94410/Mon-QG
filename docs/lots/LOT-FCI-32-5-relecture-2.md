Verdict : non

Deuxième relecture indépendante du lot FCI-32-5 (code), 28/12/2026.
Relecteur : agent neuf, expert-comptable et développeur. Il n'a écrit ni le lot, ni la fiche, ni ses avis, ni la première relecture. Lecture seule : rien n'a été commité.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : 5d0d3acc6ae981155e39987d36eb4e6ff23473c4 (code jusqu'à abe271bbee2c15e85e9f5b3e806e9a116e982696, essais 5d0d3acc)
Lu : CLAUDE.md (consigne 24, lot 15a), fiche docs/lancements/LOT-FCI-32-5.json, première relecture /tmp/l325-relecture.md (2 GRAVE, 4 MOYEN, 5 FAIBLE), tout le diff base..relu, en insistant sur ab080b2d..abe271bb.

## Ce qui a tourné
- `node --test tests/fci-32-5.test.js` : 39/39 verts.
- Les 13 autres fichiers de tests modifiés par le lot : 172/172 verts.
- Les 63 fichiers de tests qui importent un module touché (ventes, documents, ca3, liasse, achats, banque, relevés, tva) : 693/693 verts.
- `npm test` complet : je ne l'ai pas terminé (arrêté au bout de 10 min). Les essais disent 11 491 tests et 0 échec sur abe271bb. Je n'ai pas vérifié ce chiffre moi-même.
- `node scripts/controle-lot.mjs` : **2 erreurs**. L'erreur attendue (« code changé sans docs/lots/LOT-<n>.json ») et une erreur de plus, voir GRAVE 1.

## Pannes essayées dans une copie détachée (/tmp/l325q, 5d0d3acc, supprimée ensuite)

| Panne | Test qui la prend |
|---|---|
| P1a (GRAVE 1 de la 1re relecture) : contrôle `restes` retiré (ventes-entite.js:202) | R1 |
| P1b (GRAVE 1) : refus après « candidats » de l'étape B retiré (ventes-entite.js:200) | R1 |
| P1c (GRAVE 1) : les deux contrôles retirés | R1 |
| P2a (GRAVE 2) : `marquerSansDate` retiré de ventesEtapeC (_compta_faits_documents.js:528) | R2 |
| P2b (GRAVE 2) : `noterSansDate` retiré de ventesEtapeC (l. 523) | R2 |
| P2c (GRAVE 2) : raison « sans date » laissée passer dans l'étape C (ventes-entite.js:205) | R2 |
| P3 (MOYEN 1) : `ventesC` retiré de `entrees2` (_compta_faits_releves.js:178) | R6 |
| P4 (MOYEN 2) : ligne 411 sans aux_num ignorée de nouveau (ventes-entite.js:90) | R3 |
| P5 (MOYEN 3) : `odLiasse = odActif` (ca3-entite.js:304) | R4 |
| P6 : retrait de `n1.lu ?` (ventes-entite.js:208) | aucun test, mais cette panne ne change rien : `comptes` vaut déjà [] quand `lu` est faux |

Chaque correction de la première relecture est donc prise par son propre test.

Sondes sur données inventées :
- **S1** : facture 801 touchée par A (reste dû 900), facture 803 non touchée (TTC 900), encaissement 900 sans n° → **relié à 801 par l'étape B**. Voir MOYEN 1.
- **S2** : facture « CLIENT ALPHA » 901 (TTC 900) et facture « CLIENT ALPHA SAS » 905 (TTC 900), encaissement « Virement Client Alpha » 900 → **relié à 901 par l'étape C**. Voir MOYEN 2.
- **S3** : encaissement hors exercice (`annee: false`), même client et même montant → « plusieurs encaissements », aucun lien. C'est conforme (FAIBLE 4 de la 1re relecture).
- **S4** : facture sans n° lu au même TTC → « plusieurs factures du client à ce TTC ». Conforme.
- **S5** : facture touchée par A en dépassement : son reste dû est compté comme le TTC entier → « autre facture du client avec un reste dû égal ». Conforme et prudent.
- **S7** : facture sans n° et sans raison → reliée. Ce cas n'arrive jamais avec le vrai lecteur, qui pose toujours RAISONS_FACTURES.numero (compta/faits/facture-emise.js:168). Rien à signaler.

## Les corrections de la première relecture

1. **GRAVE 1 (étape C, unicité sur les restes dus) : corrigé.**
   - compta/faits/ventes-entite.js:198-202 : l'étape C ne relie pas quand une autre facture du client, déjà touchée, garde un reste dû égal au montant, quelle que soit sa date.
   - Elle ne relie pas non plus quand l'étape B a refusé la ligne pour « candidats ».
   - Côté encaissements, l'unicité compte aussi les lignes hors exercice (l. 185) et les lignes à n° refusé par A.
   - La sonde S4 de la 1re relecture est maintenant testée (R1).
2. **GRAVE 2 et MOYEN 4 (règle « sans date ») : corrigé.**
   - Les raisons viennent d'une seule fonction, `raisonsLien` (_compta_faits_documents.js:535), et la règle 72b d'une seule fonction, `noterSansDate` (l. 537). ventesControlees et ventesEtapeC appellent toutes deux ces fonctions, puis `marquerSansDate`.
   - R2 vérifie que les raisons sont identiques facture par facture et qu'aucun lien n'est fait.
3. **MOYEN 1 : corrigé.** R6 passe par rangerClassementEntite (stockage mémoire, jeu des ventes rangé, jeu FEC N-1 inventé) et prend la panne P3.
4. **MOYEN 2 : corrigé.** Une ligne 411 sans aux_num donne `lu: false`, donc « pièces de l'exercice précédent du client non lues » (ventes-entite.js:90, R3).
5. **MOYEN 3 : corrigé.** La cause « OD hors liquidation » n'est dite que si une OD hors liquidation est lue ou si le grand livre n'est pas lu (ca3-entite.js:304, R4).
6. **FAIBLE 1, 2, 4 et 5 : corrigés.**
   - Le nom du jeu absent est écrit avec l'entité.
   - La cause « arrondi à l'euro » n'est dite que si le total a des centimes.
   - Les encaissements hors exercice sont comptés.
   - La source en config a perdu son détail de vie réelle (config/classement-entites.json:659).

## GRAVE (1)

### GRAVE 1 : la recette refusera le relu : montant décimal sans marque « inventé » en fin de ligne
Fichier : tests/fci-32-5.test.js:420 (test R2, ajouté par abe271bb).

`node scripts/controle-lot.mjs` rend :
« montant décimal ajouté en clair : tests/fci-32-5.test.js:420 ».

Les montants de cette ligne sont inventés (1,200.00 € ; 1,250.00 € ; 1,300.00 €). Mais la ligne finit par « // inventé : 2e version sans date certaine ; 904 hors ordre », et non par « // inventé ». La règle du dépôt public (scripts/controle-lot.mjs:344) exige que la ligne finisse par « // inventé ». <!-- inventé -->

Cette erreur n'existait pas à ab080b2d : la 1re relecture n'avait relevé qu'une erreur. Le relu ne peut donc pas passer la recette tel quel. Le corriger change du code hors base..relu, ce qui demande une nouvelle relecture.

Correction attendue :
- déplacer le commentaire sur la ligne d'au-dessus, pour que la ligne 420 finisse par `// inventé` ;
- relancer controle-lot : seule l'erreur de fiche absente doit rester ;
- faire relire ce seul diff.

Sur le fond (chiffres, liens, TVA), cette relecture n'a trouvé aucun GRAVE.

## MOYEN (2)

### MOYEN 1 (déjà dans le code de base, hors diff) : l'étape B relie au reste dû alors qu'une facture non touchée a ce TTC
Fichier : compta/faits/ventes-entite.js:156-162 (étape B, lot FCI-31d-2, déjà en ligne).

Sonde S1 : l'étape B ne regarde que les factures déjà touchées par A. Elle relie l'encaissement de 900 au reste dû de 801, sans voir la facture 803 (TTC 900, non touchée) du même client. Les deux peuvent pourtant recevoir ces 900 €. C'est le miroir du GRAVE 1 de la 1re relecture, du côté de l'étape B.

Ce comportement est le même à la base 16a252a5 : il ne vient pas de ce lot et ne bloque pas ce verdict. Mais il va contre la règle « uniques des deux côtés ».

Correction à prévoir dans un lot suivant : l'étape B refuse le lien quand une facture non touchée du client a un TTC égal au montant (les factures sont déjà disponibles dans `etapeC.factures`).

### MOYEN 2 : client reconnu par égalité exacte des mots : un nom lu qui en contient un autre n'est pas compté comme concurrent
Fichier : compta/faits/ventes-entite.js:190-192.

Sonde S2 : avec « Client Alpha » sur 901 et « Client Alpha SAS » sur 905, au même TTC, le libellé « Virement Client Alpha » ne désigne qu'un client (`cl` = « client alpha »). La 905 n'est donc pas candidate et l'étape C relie à 901.

La 905 peut pourtant être le même client lu autrement, ou un client voisin. Dans ce cas, la créance au 31/12 de l'une des deux factures serait fausse. C'est conforme à la définition « client imprimé » de la fiche, mais l'unicité côté factures est moins stricte que la demande (« client et candidat uniques »).

Correction proposée : compter comme concurrente toute facture du même TTC dont les mots du client contiennent `cl` ou y sont contenus. Ce risque est faible sur les vraies données.

## FAIBLE (3)

1. **compta/faits/banque-entite.js:293** : le texte `regle` du jeu classement décrit les étapes A et B de la famille 12, mais ni l'étape C ni le jugement des noms à voir tiers par tiers. Seul le commentaire de VERSION_BANQUE_ENTITE (l. 25) les cite. Le jeu ne dit donc plus entièrement comment il est calculé.
2. **compta/faits/ventes-entite.js:89** : le solde N-1 du client ne lit que les comptes 411. Une pièce ouverte au 416 (clients douteux) ou au 4191 (avances reçues) sur le même compte auxiliaire n'est pas vue. C'est rare. Si ce cas arrive, il donne un solde à 0 sur des pièces non lues.
3. **docs/lancements/LOT-FCI-32-5.json:179** (avis avant code) : l'identifiant du projet de base de données y est cité. Il figure déjà ailleurs dans le dépôt à la base, et la fiche ne peut plus changer. À éviter dans les prochaines fiches.

## Contre-lecture du reste du lot : conforme
- **Achats.**
  - `jugerNomsAVoir` (compta/faits/achats-entite.js) bloque fournisseur par fournisseur.
  - Un nom sans tiers, avec plusieurs tiers ou avec un n° seul bloque toute la famille.
  - Un ancien jeu (nombre de noms sans les noms) ou une liste illisible bloque tout.
  - Un débit au libellé d'un tiers listé reste « à prouver » avec sa raison propre, jamais relié.
  - La liste `tiers_hors_fournisseurs` est en config, avec motif sans chiffre et source.
  - achatsControles ne fait plus des noms à voir un manque, mais rend leurs noms (null si inconnus).
  - Famille 7 et jeu des frais : inchangés (A9).
- **TVA.** La comparaison à la liasse ne relève jamais le statut. La déductible monte au plus à « a-comparer » (OD1, OD3-*). Les textes « décision de Franck » et « lot suivant » sont retirés.
- **liasseLue / liasseTva.** liasseLue est une seule règle qui remplace lue et lue1 (L1, liasse IS verte). Avec liasseTva :
  - une case illisible donne sa raison, jamais 0 ;
  - seul le jeu de l'exercice est lu ;
  - les contrôles faux des autres pages sont dits pour information.
- **Versions.** ca3-entite-7 et banque-entite-14 sont montées ; les clés du classement provisoire sont recalculées dans les tests.
- **Aucun 0 créé, aucune valeur déduite.**
  - Montant FEC illisible ou ligne 411 sans auxiliaire : `lu: false`.
  - Aucun lettrage n'est refait.
  - La liasse n'est jamais reprise dans une case.
- **Aucune donnée réelle dans le diff** (montants inventés, marqués), hormis le point GRAVE 1 (marque mal placée) et FAIBLE 3.
- **Essais.**
  - docs/essais/LOT-FCI-32-5.json : `code` = abe271bbee2c15e85e9f5b3e806e9a116e982696, dernier commit de code ; 5d0d3acc ne touche que ce fichier.
  - Les 32 cas sont recopiés mot pour mot de la fiche (comparaison exacte : 32/32).
  - Les résultats réels sont écrits tels quels, montants hors du dépôt.

## Conclusion
Les 2 GRAVE et les 4 MOYEN de la 1re relecture sont corrigés, et chaque correction est prise par son test. Sur le fond comptable, aucun lien deviné n'a été introduit par ce lot.

Le verdict reste « non » pour une seule raison, de forme mais bloquante : la recette refusera tests/fci-32-5.test.js:420. Une correction d'une ligne, puis la relecture de ce seul diff, suffiront.

Les MOYEN 1 (étape B, déjà dans le code de base) et 2 (noms de clients voisins) sont à mettre dans un lot suivant.
