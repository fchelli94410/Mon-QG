Verdict : pro

Relecture indépendante n° 2 du lot FCI-32-6, faite le 28/12/2026 après la relecture « non » (/tmp/l326-relecture.md).
Relecteur : agent neuf, expert-comptable et développeur. Il n'a écrit ni ce lot, ni sa fiche, ni l'avis avant code, ni la première relecture. Lecture seule : rien n'a été commité ni poussé dans /tmp/l326.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : 3bc9a3dd749b53471c6394ed255f23a77499d14b (dernier code : e1287ed2d5f5a6534924272f006010f8557a0ab0 ; 3bc9a3dd ne touche que docs/essais/LOT-FCI-32-6.json)
Lu : CLAUDE.md (consigne 24, lot 15a), docs/lancements/LOT-FCI-32-6.json, /tmp/l326-relecture.md, tout `git diff base..relu`, avec un regard plus poussé sur af2d5663, 9c2205ff et e1287ed2.

## Ce qui a tourné
- `node --test tests/fci-32-6.test.js tests/fci32-1-ca3.test.js` : 68 tests, 68 réussis, 0 échec.
- Les 13 autres fichiers de tests touchés par le lot, plus fci-72a, 72b et 72c : 174 tests, 174 réussis, 0 échec.
- Série plus large (tests/fci*, classement*, ca3*, fec*, d72-2025-bloquant, chelsy-c2-2c7, frais-motif) sur une copie détachée de 3bc9a3dd : 757 tests, 747 réussis, 0 échec, 10 sautés. `npm test` complet n'a pas pu finir dans le temps de la session (arrêté au bout de 580 s, aucun échec vu avant l'arrêt). La recette le refera.
- `node scripts/controle-lot.mjs` : une seule erreur, celle attendue (« code changé (7 commit(s)) sans docs/lots/LOT-<n>.json »).
- `git diff base..relu -- api/_compta_liasse_entite.js` : vide.

## Versions et fusion avec main
- `git fetch origin main` : la pointe est b6960278b16bf073705d566dd7a93bce92300698. Sur origin/main, on trouve VERSION_CA3 = 'ca3-entite-6' et VERSION_BANQUE_ENTITE = 'banque-entite-13'. Les textes « ca3-entite-7 » et « banque-entite-14 » n'apparaissent nulle part sur main : les deux versions sont libres.
- `git merge-tree --write-tree HEAD origin/main` : arbre 9d1bf45b, code de sortie 0, aucun conflit. Fusion faite à blanc dans une copie détachée d'origin/main (`git merge --no-commit`) : fusion automatique sans conflit, et les tests du lot passent sur l'arbre fusionné (142 tests, 0 échec). Copie supprimée ensuite, rien n'a été poussé.

## Pannes essayées (copie détachée de 3bc9a3dd, supprimée ensuite)
| Panne | Résultat |
|---|---|
| M1 : `libre` limité à nouveau à la famille 12 (ventes-entite.js:194) | le test G1c tombe |
| M2 : lignes « pris » (virement interne apparié) comptées comme concurrentes | le test G1c tombe |
| M3 : `okD` remplacé par `ok` (ca3-entite.js:283) | les tests G2 et FCI32-1-3 tombent |
| M4 : retour à l'ancienne cause « OD hors liquidation » quand le grand livre n'est pas lu (ca3-entite.js:309) | les tests R4 et G3 tombent |
| M5 : garde sur le nombre de lignes du FEC N-1 retirée (_compta_faits_releves.js:176) | le test R6 tombe |
| M6 : contrôle des restes dus retiré (ventes-entite.js:207) | le test R1 tombe |
| PA : ligne reliée par l'étape B à une autre facture, alors qu'elle pouvait aussi payer la facture candidate de l'étape C | lien C fait. Voir MOYEN 1. |
| PB : autre ligne au même montant qui imprime le nom d'un autre client | lien à confirmer (« … sans le nom du client »). Prudent, sans risque. |
| PC : concurrente de famille 9 (annulation) placée dans « pris » | exclue, lien fait. Voir FAIBLE 1. |
| PD : concurrente datée de l'exercice suivant | comptée, aucun lien. Bon. |
| PE : deux factures du client au même TTC et deux encaissements | « plusieurs factures », aucun lien. Bon. |

## Points demandés

### 1. Étape C (compta/faits/ventes-entite.js) : GRAVE 1 de la première relecture corrigé
- ventes-entite.js:194 et :212. Une concurrente est désormais toute ligne de crédit (`montant > 0`) au même montant, dans toute famille et toute année, qu'elle porte le nom du client, un n° ou rien. Seules en sont exclues les lignes reliées par A ou B (`avantC`) et les lignes « pris » (annulations, virements internes 8, jambes en face 6/10/11, famille 2, familles 13, 4, 14 et 1 reliées). Les pannes P1 et P1b de la première relecture (tests G1, G1b) et une ligne sans n°, d'une autre famille ou hors exercice (G1c) donnent « lien à confirmer ». Un débit au même montant et une ligne reliée par A à une autre facture restent sans effet.
- Un exemple de lien faux encore possible est décrit au MOYEN 1. Il découle de la règle « état après A et B » écrite dans la fiche.

### 2. TVA (compta/faits/ca3-entite.js) : GRAVE 2 corrigé, aucun autre chemin vers « prouvee »
- ca3-entite.js:283. La déductible est bornée à « a-comparer », avec la raison `deductibleNonComparee`.
- Toutes les cases ont été passées en revue : collectée et base HT (okC, :250), paiement (`pire([plafond,'a-comparer'])`, :206), nette due et crédit à reporter (pire avec la collectée, donc au moins « a-comparer »), crédit reporté (l'appelant réel ne passe jamais `creditInitial`, donc « a-prouver »), totaux (pire des trimestres), contrôle annuel (pire des entrées, dont la collectée et la déductible). Aucune ne peut sortir « prouvee ». Seule la périodicité garde « prouvee » quand elle est lue avec sa source, ce qui est voulu.
- Le test FCI32-1-3 a été modifié (tests/fci32-1-ca3.test.js:42) : il attendait « prouvee » pour la déductible, il attend maintenant « a-comparer ». La fiche l'exige (« jamais prouvée »).

### 3. FEC N-1, cause « grand livre non lu », « // inventé »
- api/_compta_faits_releves.js:176. Le FEC N-1 est déclaré non lu quand le champ `lignes` n'est pas un entier ou diffère du nombre de faits lus. C'est la même garde que api/_compta_journal_entite.js:99. Le champ `lignes` est bien écrit par compta/faits/fec.js:86. La panne M5 fait tomber R6.
- ca3-entite.js:309. Quand le grand livre n'est pas lu, la cause écrite est `causeGlNonLu`, jamais « OD hors liquidation ».
- tests/fci-32-6.test.js : aucune ligne ne porte de texte après « // inventé », et aucun montant décimal n'est sans marque.

### 4. Contre-lecture du reste
- Achats (achats-entite.js) : les noms à voir sont jugés fournisseur par fournisseur. Un nom sans tiers unique, une liste de noms illisible ou un ancien jeu sans les noms bloquent toute la famille. Le code est inchangé depuis la première relecture et je ne trouve rien de neuf.
- liasse-lue.js : sa règle est la même que `lue` et `lue1`. api/_compta_liasse_entite.js n'est pas touché.
- Aucun 0 créé : une case de liasse illisible garde sa raison et le FEC illisible est déclaré non lu. Aucune valeur déduite.
- Données réelles : on trouve seulement le motif d'un tiers dans config (config/classement-entites.json:659), de la même forme que les fournisseurs déjà présents.

### 5. Essais
- docs/essais/LOT-FCI-32-6.json : `code` = e1287ed2d5f5a6534924272f006010f8557a0ab0. Les 40 cas sont comparés par programme aux 40 `cas_reels` de la fiche : 0 manquant, 0 en trop, recopiés mot pour mot. Les 40 sont `conforme: true`.

## GRAVE (0)
Aucun.

## MOYEN (1)

### MOYEN 1 : l'étape C s'appuie sur un lien B qui pouvait aussi viser la facture candidate
Fichier : compta/faits/ventes-entite.js:207 et :212 (avec :164 pour l'étape B).
- Panne PA (données inventées) : client Alpha. Facture g de 1 000 €, datée du 10/06, payée 600 € par A le 12/06 avec son n°. Facture f de 400 €, datée du 01/05, sans aucun paiement. Z de 400 € le 20/06, au nom d'Alpha, sans n°. X de 400 € le 20/05, au nom d'Alpha, sans n°. <!-- inventé -->
- Ce que fait le code : B relie Z au reste dû de g. C ne voit ni Z (exclue parce que reliée par B) ni le reste de g (ramené à 0 par Z), et relie donc X à f.
- Le problème : le partage inverse est possible. Z (daté après f) paie f, et X est un acompte sur g. La règle des restes de la première relecture admet justement l'acompte avant facture (R1, « quelle que soit sa date »). Sans Z, le reste de g bloquerait X ; avec Z en plus, le lien se fait. Le résultat devient donc plus sûr avec une pièce de plus, ce qui est le signe d'un défaut.
- Effet possible : la collectée de f et de g peut tomber dans un autre trimestre (TVA exigible à l'encaissement). Le total de l'année ne change pas si les deux factures ont le même taux.
- Pourquoi MOYEN et pas GRAVE : la fiche et la demande disent « jugée sur l'état après A et B seulement » et « lignes reliées par A ou B exclues ». Le code fait ce qui est écrit. Le cas demande un acompte daté avant sa facture et égal au TTC d'une autre facture : c'est rare. Le lien B à l'origine (Z vers g, sans regarder f) existe déjà dans la base.
- Correction proposée pour le lot suivant : dans C, compter aussi comme concurrente toute ligne reliée par B du même client, au même montant et datée au plus tôt le jour de la facture candidate, ou ne pas faire C quand une facture du client avait, avant B, un reste dû égal au montant.

## FAIBLE (2)
1. compta/faits/banque-entite.js:192 et :220. Les lignes des groupes d'annulation ambigus (famille 9) et les jambes en face 6/10/11 sont dans « pris », donc jamais concurrentes. Elles ne sont pas « reliées sans ambiguïté » au sens strict. Leur nature (annulation, virement entre comptes suivis) exclut pourtant un paiement de client. C'est sans risque concret, mais le commentaire de ventes-entite.js:192-193 pourrait le dire.
2. `npm test` complet n'a pas pu être relancé ici. La recette le fera, et 757 tests ciblés passent.

## Conclusion
Les deux GRAVE de la première relecture sont corrigés, et chacun a des tests qui tombent quand on retire la correction (pannes M1 à M6). Il ne reste aucun chemin vers « prouvee » pour la TVA. La garde du FEC N-1 est la même que celle du journal. Les versions ca3-entite-7 et banque-entite-14 sont libres sur origin/main (b6960278), et la fusion avec main se fait sans conflit. Un défaut MOYEN reste, conforme à la fiche : il est à reprendre dans un lot suivant.

Verdict : pro (0 GRAVE, 1 MOYEN, 2 FAIBLE).
