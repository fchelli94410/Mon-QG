Verdict : non

Relecture indépendante du lot FCI-32-5 (code), 28/12/2026.
Relecteur : agent neuf, expert-comptable et développeur. Il n'a écrit ni le lot, ni la fiche, ni les avis. Lecture seule : rien n'a été commité.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : ab080b2dbed7fb42f321301fbcafdfc877ccf278 (code 032f4ce0 et 26386ecf2f84b75e7eb6954e5a0b761cae359c5f, essais ab080b2d)
Lu : CLAUDE.md (consigne 24, lot 15a), fiche docs/lancements/LOT-FCI-32-5.json et son avis, /tmp/l325-avis2.md, tout le diff base..relu.

## Ce qui a tourné
- `node --test tests/fci-32-5.test.js` : 33/33 verts.
- Les 14 fichiers de tests touchés par le lot : 205/205 verts.
- `npm test` complet : 11 233 réussis, 0 échec, 252 sautés (11 485 au total, comme dans les essais).
- `node scripts/controle-lot.mjs` : une seule erreur, « code changé sans docs/lots/LOT-<n>.json », attendue tant que la fiche de fin manque.

## Pannes réelles essayées dans une copie détachée (/tmp/l325p, ab080b2d)

| Panne | Test qui la prend |
|---|---|
| M2 : étape C coupée dans jugerBanqueEntite | V13 |
| M3 : contrôle du solde N-1 retiré | V3 |
| M4 : copies gardées dans ventesEtapeC | V12 |
| M5 : noms à voir jamais transmis (achatsControles) | A8 |
| M6 : nom à plusieurs tiers accepté | A4 |
| M7 : contrôle « n° en double du même client » retiré | V2 |
| M8 : info « contrôles faux » coupée | L5 |
| **M1 : `ventesC` retiré de `entrees2` (api/_compta_faits_releves.js:179)** | **aucun** : 0 échec dans fci-32-5 et dans les 4 tests qui appellent rangerClassementEntite |

Les tests V12 et V13 écrits après le branchement prennent donc bien leur propre panne. En revanche, le branchement réel n'est couvert par aucun test (voir MOYEN 1).

Sondes, sur données inventées :
- **S1** : version datée d'un n° dont une autre version n'a pas de date → **RELIÉE** par l'étape C.
- **S2** : ligne 411 sans compte auxiliaire → ignorée, solde du client à 0, **RELIÉE**.
- **S4** : deux factures dont le reste dû égale l'encaissement, et une facture entière au même montant → **RELIÉE** à la facture entière.
- **S3** : noms à voir avec majuscules et accents, « _ », n° seul, deux tiers → tout est conforme (bloqué ou dit comme prévu).

## GRAVE (2)

### GRAVE 1 : lien deviné quand le reste dû d'autres factures du client égale aussi l'encaissement
Fichier : compta/faits/ventes-entite.js:164 et 187 (`touchees` exclut des candidates toute facture déjà touchée par A ou B).

Le défaut :
- Une facture déjà payée en partie par A garde un reste dû.
- Si ce reste égale l'encaissement, cette facture est aussi une destination possible de l'encaissement.
- L'étape C ne la compte pourtant pas comme concurrente.

Sonde S4 (inventé) :
- Le client a trois factures : F801 (TTC 1 500, payée 600 par A, reste 900), F802 (TTC 1 900, payée 1 000, reste 900) et F803 (TTC 900, non touchée).
- Un encaissement de 900 € arrive, sans n°.
- L'étape B le refuse : « plusieurs factures ou plusieurs encaissements candidats ».
- L'étape C le relie quand même à F803.

Or trois factures peuvent recevoir ces 900 €. La règle de la demande, « client, TTC et candidat uniques des deux côtés », n'est pas tenue. C'est un lien deviné. Côté TVA, la collectée de F803 est comptée dans le trimestre de l'encaissement, peut-être à tort.

Correction attendue : avant l'étape C, compter comme concurrente toute facture touchée du client, datée au plus tard le jour de l'encaissement, dont le reste dû est égal au montant. Au minimum : pas d'étape C pour une ligne que l'étape B a jugée « candidats ». Il faut aussi un test du cas S4.

### GRAVE 2 : l'étape C désigne une version que le lot FCI-72b interdit
Fichiers : api/_compta_faits_documents.js:508-527 (ventesEtapeC) et compta/faits/ventes-entite.js:194.

Le défaut :
- ventesEtapeC n'applique pas marquerSansDate. ventesControlees l'applique (l. 550), comme le veut le lot FCI-72b.
- Cas visé : une version DATÉE d'un n° dont une autre version n'a pas de date certaine.
- ventesControlees donne à cette version la raison « autre version du même n° sans date certaine (aucune version choisie) ». Le lot 72b dit d'elle « jamais désignée par un encaissement ».
- Dans les factures de l'étape C, elle arrive sans cette raison.
- `controlesEnsemble` ne lui pose pas non plus « n° en double » : la version sans date n'est pas dans `lisibles`.

Sonde S1 (inventé) :
- Facture 901, datée, TTC 900, sans raison.
- Autre version 901 du même client, sans date, TTC 500.
- Encaissement de 900 € sans n°, solde N-1 du client à 0.
- Résultat : RELIÉ à la version datée. L'étape C choisit donc une version que la règle 72b refuse de choisir.

Correction attendue : appliquer marquerSansDate dans ventesEtapeC, et refuser le lien quand la raison sansDate est présente (elle n'est pas « n° en double »). Ajouter un test.

## MOYEN (4)

### MOYEN 1 : le branchement réel n'est testé par rien
Fichier : api/_compta_faits_releves.js:172-179.

Les lignes en cause :
- lecture du jeu fec-<e> de N-1 ;
- `faitsDuDoc('fec', …)` ;
- `soldesClientsN1` ;
- passage de `ventesC`.

Panne M1 : retirer `ventesC` laisse tous les tests verts. V13 teste jugerBanqueEntite, pas rangerClassementEntite. Le cas défavorable (aucun lien) est sans risque, mais l'étape C peut disparaître sans alerte. Il faut un test de rangerClassementEntite sur stockage mémoire : jeu fec N-1 inventé et jeu des ventes, pour vérifier `fec_n1` et un lien C.

### MOYEN 2 : ligne 411 sans compte auxiliaire ignorée
Fichier : compta/faits/ventes-entite.js:86.

Une ligne du 411 sans `aux_num` n'est rattachable à aucun client. Elle est ignorée, et le solde du client peut alors paraître nul (sonde S2 : lien fait).

La fiche (pannes › réponse illisible) prévoit pour ce cas « pièces de l'exercice précédent du client non lues ». Correction : si une ligne 411 n'a pas de compte auxiliaire, `lu: false`, et donc aucun lien. Ajouter un test.

### MOYEN 3 : une cause d'écart dite sans être vraie
Fichier : compta/faits/ca3-entite.js:309.

`causeOdLiasse` (« OD de TVA du cabinet hors liquidation ») est ajoutée dès que la config porte les textes OD. C'est le cas même quand le grand livre est lu et qu'il n'y a aucune OD hors liquidation, ou seulement au T4.

La demande exige « chaque cause vraie ». Conditionner la cause à au moins une OD hors liquidation lue (`cab.regs`), ou au grand livre non lu.

### MOYEN 4 : version de la règle « sans date » non contrôlée dans l'étape C
Fichier : api/_compta_faits_documents.js:524.

Même cause que GRAVE 2 : les raisons de l'étape C ne passent pas par la règle commune des lots 72b et 31d. Une fonction unique qui fournit les raisons à ventesControlees et à ventesEtapeC évitera la divergence suivante. À régler avec GRAVE 2.

## FAIBLE (5)

1. **api/_compta_liasse_entite.js:26** : la raison écrite dans le jeu TVA contient « jeu liasse-<entité> » littéralement, sans le nom de l'entité. C'est vrai mais pas précis.
2. **api/_compta_faits_tva.js:65-77** : les cases de la liasse sont en euros entiers (compta/faits/liasse-entite.js:411 exige centimes % 100 = 0). L'arrondi à l'euro de la liasse manque dans `causes_possibles`, alors qu'il explique un écart de 0,50 € au plus.
3. **api/_compta_faits_releves.js:173-174** : le jeu fec N-1 est lu sans contrôle de sa version ni de son nombre de lignes. Le cas défavorable va vers « non lues » ou un solde partiel ; voir MOYEN 2.
4. **compta/faits/ventes-entite.js:189** : l'unicité côté encaissements ne regarde que les lignes de l'exercice. Une ligne de N+1 de même client et même montant n'est pas comptée. Risque faible : la facture est datée avant.
5. **Dépôt public**
   - **config/classement-entites.json:659** : le motif d'un commerçant réel est conforme à T13 (« tout dans config/ ») et à l'usage des fournisseurs (l. 643, 650). Sa `source` dit pourtant qu'il s'agit de deux fichiers de décembre 2025 payés par le gérant : c'est un détail de vie réelle inutile. Garder « nom des fichiers à voir lus dans le jeu documents-<e>-frais ».
   - La fiche cite l'identifiant du projet Supabase dans l'avis recopié.
   - Aucun montant ni n° réel n'a été trouvé dans le diff.

## Points vérifiés conformes
- **Liasse partagée.** `liasseLue` (api/_compta_liasse_entite.js:25-30) donne exactement les mêmes réponses que lue et lue1 d'avant (l. 69 et 74). Test L1 sur 9 formes de jeu ; liasse IS verte.
- **liasseTva.** C'est une comparaison seulement :
  - jamais de valeur reprise, jamais de statut relevé (ca3-entite.js:305-311) ;
  - case non lue = sa raison, sans 0 ;
  - jeu de l'exercice seulement, jamais N-1.
- **TVA déductible.**
  - « décision de Franck » et « lot suivant » sont retirés de la config (l. 755-757), de TEXTES_OD_DEFAUT (l. 348) et de la règle du jeu.
  - Le statut monte au plus à « a-comparer », jamais « prouvée ».
  - OD3-1, OD3-11 et OD3-21 : le changement est voulu et déclaré (changements_methode « tva-od-cabinet-sans-regul »). Les tests vérifient toujours le non-lu et le doute à l'identique, l'absence de « prouvée », le T2 et le T4 inchangés. Ce n'est pas un affaiblissement.
- **Achats.**
  - `tiers_hors_fournisseurs` est en config, avec motif et source.
  - Un nom sans tiers, avec plusieurs tiers, ou avec un n° seul bloque toute la famille.
  - Un ancien jeu ou une liste illisible bloque tout.
  - Le blocage se fait fournisseur par fournisseur.
  - Un n° ne désigne jamais un tiers (A10 refuse un chiffre dans le motif).
  - Famille 7 et jeu des frais inchangés (A9).
  - Les fichiers restent dans hors_motif du jeu des frais. Le débit d'un tiers listé est « à prouver », jamais relié : aucune facture d'achat non lue n'est cachée.
- **Versions** : ca3-entite-7 et banque-entite-14 sont montées ; les clés de classement-provisoire sont recalculées.
- **Essais.**
  - `code` = 26386ecf2f84b75e7eb6954e5a0b761cae359c5f, le dernier commit de code ; ab080b2d ne touche que docs/essais.
  - Les 32 cas sont recopiés mot pour mot de la fiche (vérifié par comparaison exacte).
  - Les résultats réels sont écrits tels quels : encaissements « lien à confirmer » (solde N-1 non nul) ; achats encore bloqués jusqu'au prochain rangement.
- **Aucun 0 créé.** Montant FEC illisible = `lu: false` ; case illisible = raison.

## Conclusion
Deux liens encaissement-facture peuvent être devinés (GRAVE 1 et 2). Sur les vraies données FCI 2025, aucun lien C n'est fait aujourd'hui (solde N-1 du client non nul), mais le code peut en faire un faux sur d'autres données ou à l'exercice suivant. À corriger, avec un test pour chaque cas, avant la mise en ligne.
