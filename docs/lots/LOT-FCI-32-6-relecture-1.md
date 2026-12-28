Verdict : non

Relecture indépendante du code du lot FCI-32-6 (reprise de FCI-32-5), faite le 28/12/2026.
Relecteur : agent neuf, expert-comptable et développeur. Il n'a écrit ni ce lot, ni sa fiche, ni l'avis avant code, ni le lot FCI-32-5. Lecture seule : rien n'a été commité dans /tmp/l326.
Base : 16a252a5a2da9c2da329507c24db2768cd7a79c0
Relu : bf1707912a722e0651bbf2ca4fb9d6ec8f243bde (code 5a16b5cb et a8e2a4c80fb88060f8444e1e12ddbfbc0579390d, puis les essais bf170791, qui ne touchent que docs/essais/LOT-FCI-32-6.json)
Lu : CLAUDE.md (consigne 24, lot 15a), docs/lancements/LOT-FCI-32-6.json avec son avis avant code, /tmp/l325-relecture.md, -relecture2.md et -relecture3.md, et tout le diff base..relu.

## Ce qui a tourné
- `node --test tests/fci-32-6.test.js` : 44 sur 44 verts.
- Les 13 fichiers de tests changés par le lot, plus fci-72a, 72b et 72c : tous verts (195 tests).
- `node scripts/controle-lot.mjs` : une seule erreur, celle attendue (« code changé (3 commits) sans docs/lots/LOT-<n>.json »).
- `npm test` complet sur bf170791 : 11 496 tests, 11 244 réussis, 0 échec, 252 sautés (code de sortie 0).
- `git diff base..relu -- api/_compta_liasse_entite.js` : vide. La liasse IS n'est pas touchée.
- Essais : `code` = a8e2a4c80fb88060f8444e1e12ddbfbc0579390d. Les 40 cas sont recopiés mot pour mot, comparés par programme aux 40 `cas_reels` de la fiche (0 manquant, 0 en trop).

## Pannes essayées
Copie détachée /tmp/l326p (bf170791) et copie de la base /tmp/l326b (16a252a5). Les deux sont supprimées après la relecture.

| Panne | Résultat |
|---|---|
| P1, étape C : encaissement Y qui imprime le n° 901 sans le nom du client, au TTC de 901 ; encaissement X sans n° avec le nom du client, même montant | **X relié à 901 par l'étape C** ; Y reste « client du libellé ≠ client de la facture ». Voir GRAVE 1. |
| P1b : même cas avec 901 « n° en double » (l'autre porteur est un autre client) | **X relié à 901a**. GRAVE 1. |
| P2, 416/4191 : 411 du client soldé ; 4191 ouvert sur un autre compte auxiliaire, libellé « Client Alpha SARL » | relié : le libellé n'est pas égal mot pour mot. Voir FAIBLE 2. |
| P2b : contrôle `ouverts` retiré (ventes-entite.js:217) | M2 tombe. Bon. |
| P2c : ligne 467 sans compte auxiliaire | sans effet (hors classe 41). Bon. |
| P2d : 411 sans aux_lib | « pièces de l'exercice précédent du client non lues ». Bon. |
| P3 : `ventesC` retiré de rangerClassementEntite (_compta_faits_releves.js) | R6 tombe. Bon. |
| P3b : contrôle des restes dus retiré (ventes-entite.js) | R1 tombe. Bon. |
| P4, achats : blocage du fournisseur cité dans un nom à voir retiré (achats-entite.js) | A3 tombe. Bon. |
| P5, TVA : `odLiasse` toujours vrai (ca3-entite.js:304) | R4 tombe. Bon. |
| P6, TVA : périodicité lue avec sa source (forme de config/fci.json pour 2026 et 2027), grand livre lu | **déductible « prouvee »** au T1 (et au T1 avec une OD au T4). À la base, le même cas donne « a-prouver ». Voir GRAVE 2. |

## GRAVE (2)

### GRAVE 1 : étape C, un encaissement qui cite le n° de la facture n'est pas compté comme concurrent
Fichier : compta/faits/ventes-entite.js:209 (et :191, `libre`).
- Le défaut : l'unicité côté encaissements ne retient que les lignes qui impriment le **nom** du client (`contient(mots(net(y.libelle)), cl)`). Une ligne qui imprime le **n°** de la facture candidate, au même montant, mais que l'étape A a refusée (client non imprimé, n° en double…), n'est pas vue.
- Panne P1 (données inventées) : facture 901 « CLIENT ALPHA », TTC 900 € ; X « Virement Client Alpha » 900 € sans n° ; Y « VIR FACT 901 » 900 €. Résultat : X est relié à 901 par l'étape C, et Y reste à prouver alors qu'il désigne 901 par son n°. P1b donne le même résultat avec une facture « n° en double ». <!-- inventé -->
- Pourquoi GRAVE : la demande et la fiche disent « lien seulement si client, TTC et candidat sont uniques des deux côtés ». Ici, la facture a deux encaissements candidats, et le plus probable des deux (celui qui cite son n°) est écarté. Le lien peut donc être faux. La TVA collectée peut alors tomber dans le mauvais trimestre (exigibilité à l'encaissement), et la créance au 31/12 peut être fausse. La forme est réaliste : la règle fci-ventes classe en famille 12 les libellés « Virement Fact Numero … », dont le nom du payeur peut ne pas être celui de la facture.
- Correction attendue : compter comme concurrente toute ligne libre de la famille 12 au même montant qui imprime le n° d'une candidate (ou de tout n° porté par le client), même sans nom. Ajouter un test vu en échec avec P1 et P1b.

### GRAVE 2 : la déductible peut devenir « prouvée », contre la fiche
Fichier : compta/faits/ca3-entite.js:279-280 (avec :246 et :175).
- Le défaut : le lot retire la raison « sansRegul ». Un trimestre sans OD hors liquidation, sans autre manque, prend alors `ok(td, pd)`, dont le statut est `plafond`. Or `plafond` vaut « prouvee » dès que la périodicité est lue avec sa source.
- Panne P6 : `societe.tva.periodiciteLue[an] = { valeur: 'trimestrielle', source }`, grand livre lu. La déductible du T1 sort « prouvee » (raisons []). À la base, le même cas sort « a-prouver ». La collectée reste bornée à « a-comparer » par `okC`, la déductible non.
- Effet réel : config/fci.json porte une périodicité avec sa source pour 2026 et 2027. Le classement définitif de FCI 2026, et donc son jeu tva-fci, sera calculé dès la clôture. Pour 2025 (sans source), le défaut ne se voit pas, d'où le test OD1 vert.
- Pourquoi GRAVE : la fiche dit « statut au plus « a-comparer : CA3 introuvable », jamais « prouvée » » (cas « Déductible d'un trimestre où le grand livre… », risques, preuve de fin (4)). L'essai du même cas (docs/essais/LOT-FCI-32-6.json:148) écrit « jamais « prouvée » », ce qui n'est vrai que pour une année sans périodicité sourcée. C'est un statut relevé sans comparaison à la CA3, et une preuve d'essai inexacte (consigne 24).
- Correction attendue : borner la déductible à `pire([…, 'a-comparer'])`, comme `okC` pour la collectée (ou seulement quand `odActif`), et ajouter à OD1 un cas avec une périodicité sourcée.

## MOYEN (0)
Aucun.

## FAIBLE (4)
1. **Cause « OD du cabinet » quand le grand livre n'est pas lu.** compta/faits/ca3-entite.js:304. Si le grand livre n'est pas lu, la cause écrite est « OD de TVA du cabinet hors liquidation (comparaison_cabinet) ». La fiche demande de « dire comme tel » que le grand livre n'est pas lu. Il faudrait un texte propre, par exemple « grand livre du cabinet non lu : OD hors liquidation possibles ».
2. **Pièce ouverte au 416, 418 ou 4191 sous un autre compte auxiliaire et un libellé proche** (P2). compta/faits/ventes-entite.js:217. Seule l'égalité exacte des mots du libellé est vue. Une règle plus sûre serait : tout compte hors 411 ouvert qui ne se rattache pas à un seul compte 411 rend le FEC non lu pour tous. Je le classe FAIBLE parce que le code fait ce que dit la fiche (« même compte auxiliaire ou même client lu ») et que la limite des mots exacts est déjà renvoyée au lot suivant (relecture 3, MOYEN 2).
3. **FEC N-1 lu sans contrôle du nombre de lignes.** api/_compta_faits_releves.js:174. Les autres lecteurs (api/_compta_journal_entite.js:103-104) comparent le nombre de faits lus à `jeu.lignes`. Ici, des faits de deux versions d'un même document seraient additionnés. Pour le test « solde = 0 », c'est sans effet (k × 0 = 0), mais il vaut mieux garder la même garde.
4. **Dépôt public.**
   - tests/fci-32-6.test.js:418 : `tva = '200.00'`, montant décimal inventé, sans « // inventé » en fin de ligne. controle-lot ne le prend pas (forme non reconnue), donc la recette ne bloque pas. <!-- inventé -->
   - Plusieurs lignes finissent par « // inventé : … » (l. 165, 301, 316, 330, 357, 419). Elles n'ont que des centimes entiers, donc la règle du montant décimal ne s'applique pas. Mais la consigne « // inventé seul en fin de ligne » n'est pas suivie partout.
   - config/classement-entites.json:659 : le motif du tiers listé est le nom réel d'un commerçant, tiré des noms de fichiers de l'utilisateur. Ce n'est ni un montant ni une donnée nominative, et sa place est bien en config (règle T13). Mais l'information est réelle et le dépôt est public.

## Points vérifiés, conformes
- **Étape C, autres cas.** Unicité côté factures : toutes les factures comptent, même sans n° ou bloquées. Les restes dus sont comptés (R1). Les encaissements concurrents hors exercice comptent aussi (F4). Après un refus « candidats » de l'étape B : aucun lien (ventes-entite.js). Une version sans date (72b) passe par la même règle `raisonsLien`/`marquerSansDate` que ventesControlees. Une ligne 411 ou 41x sans aux_num rend le FEC non lu pour tous. Une pièce ouverte au 416/4191 au même compte auxiliaire ou au même libellé donne « non lues ». « n° en double » : lien seulement si l'autre porteur est d'un autre client. Plafond de lecture : `faitsDuDoc` lève une erreur au-delà de 200 000 lignes, donc aucune lecture partielle (api/_faits.js:155).
- **Achats.** Le blocage se fait fournisseur par fournisseur (jugerNomsAVoir). Un ancien jeu sans les noms, ou une liste illisible, bloque toute la famille. La liste `tiers_hors_fournisseurs` est en config avec sa source. Les autres manques du jeu bloquent toujours toute la famille. La famille 7 est inchangée (A9). Aucune facture non lue n'est cachée : `noms_a_voir` reste compté et les noms sont dits dans `achats_dits`.
- **TVA.** Les textes « lot suivant » et « décision » sont retirés de la config, de TEXTES_OD_DEFAUT et de la règle du jeu. La cause OD n'est écrite que si elle est vraie (hors FAIBLE 1). La liasse sert seulement à comparer : statut des totaux inchangé, aucune reprise. Une case illisible garde sa raison, jamais 0.
- **liasse-lue.js.** Condition équivalente à `lue` et `lue1`. Le test M1 passe par la vraie `rangerLiasseEntite` sur un stockage en mémoire : 4 formes de jeu, exercice et N-1.
- **Versions.** ca3-entite-7 et banque-entite-14. Pas de nouvelle version liasse-entite. compta/faits/liasse-lue.js est dans config/inventaire.json et dans docs/INDEX-FICHIERS.md.
- **Aucun 0 créé.** Les totaux par trimestre sont des parts lues, numériques. Les écarts ne sont calculés que sur une case lue.

## Conclusion
Le lot est solide sur la plupart des points repris de FCI-32-5, et chaque garde-fou essayé a son test. Deux défauts restent :
1. Le lien de l'étape C peut être faux quand un autre encaissement cite le n° de la facture (GRAVE 1).
2. La déductible peut devenir « prouvée » dès qu'une année a une périodicité sourcée, contre la fiche et contre l'essai écrit (GRAVE 2).

Verdict : non (2 GRAVE, 0 MOYEN, 4 FAIBLE).
