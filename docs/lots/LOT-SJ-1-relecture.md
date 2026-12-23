Verdict : pro

Base : d297d5d497aa8e577de523c7b37d2a690b8e3996
Relu : 054c6d28ad7dc7383c7110eec472eae9cfb6850e

# Relecture du lot SJ-1 (dépense sans justificatif validée par l'utilisateur : calcul)

Deux relectures par deux agents indépendants, lecture seule : abdf21b1c9948eb87 sur d573199 (« pro », 2 MOYEN, 4 FAIBLE), puis a15a2310c61248aed sur 054c6d2 et tout le lot (« pro », 0 GRAVE, 0 MOYEN).

## Première relecture
- 4 000 journaux inventés au hasard (cartes, cartes à zéro, doublons, à-nouveaux absents ou avec dette, verdicts périmés), code d'avant contre code d'après : sans décision, tout est identique sauf la version et les deux champs nouveaux.
- Les mêmes avec des décisions au hasard : seules les lignes acceptées bougent, toujours depuis le compte d'attente, et restent « à prouver » ; le total égale les charges écrites ; chaque décision apparaît une fois au bilan.
- Double compte, année d'avant, ligne changée, décision changée pendant le calcul, carte à prélèvement zéro : aucun chiffre faux.
- 24 changements volontaires du code : 21 vus par les tests, 3 non ; tests ajoutés.
- Règle comptable identique, caractère pour caractère, entre LOT-SJ-1-regle.md et config/decisions-compta.json.
- MOYEN 1 : mots d'impôt et de prêt manquants dans mots_refuses : ajoutés, avec un test chacun. MOYEN 2 : le test de comparaison au FEC lisait un champ absent : réécrit, avec une cause citée et sa pièce.

## Seconde relecture
- Remarques réglées ; 605 tests liés, 0 échec ; aucun défaut nouveau.
- FAIBLE, laissé : « echeance de pret », « C.F.E. » ou « S.I.E » écrits autrement passent les mots refusés ; les prêts connus restent arrêtés par leur règle, et il faut une validation volontaire.
- FAIBLE, laissé : achat de carte de fin septembre prélevé avant le 3 octobre : la réserve de remboursement après le 31/12 n'est pas écrite ; pas de test sur cette réserve de date de prélèvement.
