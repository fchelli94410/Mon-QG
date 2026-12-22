Verdict : pro

# Relecture du lot A-15 (22/12/2026)

- Base : abd190c40fb0e14ecbb1564bf1607cf10eafa380
- Relu : ddf387b5bca3afa894ead1e4f7ca3b14134d89a5
- Relecteur : agent indépendant a21da015392e2942e (lecture seule). Relectures précédentes : a95f1eedb771fc6b9 et a61158304fa575342, « non » toutes les deux sur la règle « ref_paiement_proche ». Cette règle a été retirée du lot et mise de côté « à prouver » (règle 22). Contrôle préalable de la liste des cas : a85a7d859ebad4548.

## GRAVE
Aucun.

## MOYEN (reporté)
1. `compta/preuves/joindre.js` › raisonFine : la raison « commission retenue par la plateforme » vient de la configuration, pas de la pièce. Correction possible : ne la donner que sans débit de la plateforme dans la fenêtre, ou la borner à l'année de la source. Aucun lien créé ; aucun débit contraire vu sur les données réelles.

## FAIBLE (reportés)
1. Les pièces « carte bancaire » d'un vendeur non configuré suivent les règles a/b et entrent donc en concurrence : des liens d'autres pièces du même vendeur peuvent devenir « ambigu ».
2. Vendeur configuré : deux tickets « carte bancaire » restent sommés ensemble, comme avant le lot.
3. « Fenêtre au-delà » est jugée pièce par pièce dans un groupe de même référence.
4. Un vendeur de `retenuesVersements` écrit en plusieurs mots ne correspondrait jamais.
5. `paiement-apres-fin-lignes` et `fenetre-au-dela-des-lignes` sont proches.
6. Un moyen de paiement absent de la liste reste traité comme une référence, comme avant.

## Vérifié
- Toutes les règles posées par joindre.js et gerants.js sont dans la liste fermée ; toutes les raisons ont leur code.
- Sept fichiers de tests : 111 réussis, 0 échec. Suite complète lancée par l'auteur : 0 échec.
- Ancien contre nouveau, 2 × 80 000 tirages inventés sans moyen de paiement : 0 différence de lien.
- Données réelles : mêmes liens et mêmes règles, seules des raisons changent, aucune erreur levée.
- Aucun montant réel, nom de personne ni compte ajouté au dépôt.
