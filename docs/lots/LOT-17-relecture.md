Verdict : pro

SHA de base : 7a5ad7db3d533473e135aa762423c66a797d79f3 ; SHA relu : ec45ea4dcccaa6f440b1fbde62bbc940186a3e46.

# Lot 17 : relectures indépendantes

Lot : liens pièce ↔ banque, règles « c bis » et « mensuel » (compta/preuves/joindre.js, joindre-3). 

## Relecture 1 (SHA f16c1aa) : verdict « non »
- GRAVE : c bis comptait la référence de paiement après avoir écarté les pièces lues par OCR seul : une pièce d'un paiement groupé pouvait être reliée seule. Corrigé (comptage sur toutes les pièces reçues) + test.
- MOYEN : « mensuel » appliqué quand un paiement manque (moins de lignes que de pièces). Corrigé : seulement s'il y a plus de lignes que de pièces + test.
- MOYEN : groupe d'une seule pièce non testé ; FAIBLE : avoirs non testés. Tests ajoutés.

## Relecture 2 (SHA ae3f38c) : verdict « pro », 1 MOYEN
- MOYEN : « mensuel » ne comptait pas les fenêtres des pièces écartées (OCR seul, signe, règle c) du même vendeur au même montant. Corrigé dans ec45ea4 + test.

## Relecture 3 (SHA ec45ea4dcccaa6f440b1fbde62bbc940186a3e46) : verdict « pro »
Aucun GRAVE, aucun MOYEN. Tests 61/61 (compta-lot17, compta-base, valeurs-en-dur). Essai au hasard de 200 000 jeux : le correctif ne fait que retirer des liens, aucune erreur. Vendeur toujours exigé dans le libellé, OCR seul jamais relié, ligne jamais prise deux fois.
FAIBLE (lot suivant) : 1. pièce écartée d'un vendeur voisin (mots différents) non comptée par « mensuel » ; 2. la règle « unique » (lot 13) ne compte pas une pièce OCR du même vendeur au même montant ; 3. cas « signe incohérent » et « règle c » vérifiés par script, pas par un test du dépôt.

Verdict final : pro. SHA relu : ec45ea4dcccaa6f440b1fbde62bbc940186a3e46.
