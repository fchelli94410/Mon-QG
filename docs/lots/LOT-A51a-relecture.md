Verdict : pro

# Relecture indépendante du lot A51a (un test par règle de classement)

- Base : 7970d09d887f688ae1e60e8b56c77f3e1b07c78b
- Relu : ed3fbd50d6ee97318db8d05b5e37a19fd57abe3a
- Avis avant le code : agent adbc982f6eaf8a0e2 « non » (2 GRAVE), fiche complétée, puis agent a90b116e29939eb76 « pro ».
- Relecture 1 : agent af9e31574128aa148, sur 061e6e80 : « pro », 0 GRAVE, 3 MOYEN, 4 FAIBLE.
- Relecture 2 : agent ac061b2fba3703881, sur le SHA relu : « pro », 0 GRAVE, 0 MOYEN, 2 FAIBLE.

## Relecture 1, points corrigés dans le lot
- MOYEN 1 : l'effet rendu par classer() (compte, type, prêt, source, jambe) est comparé au tableau dans chaque sens et sur chaque banque.
- MOYEN 2 : banques écrites autrement qu'en liste, ou sens autre que débit ou crédit = échec.
- MOYEN 3 : un motif illisible est dit par l'identifiant de sa règle, jamais recopié.
- FAIBLE 4 : trois montants essayés par sens.

## Relecture 2
Sept pannes d'effet posées dans classer() : sept vues. Banques et sens mal écrits : vus. Motifs illisibles : texte jamais affiché. Aucun contrôle retiré.

## Limites gardées
- La fiche de lancement annonçait 414 exemples environ ; le tableau en compte 460 (chaque accent d'un choix d'accents est essayé).
- Test cité pour un juge : présence, titre et identifiant contrôlés ; un test vidé de son sens reste au relecteur.
- La raison (texte libre) d'une catégorie n'est pas figée.
- Restent pour l'action 51 : choix comptables reliés à leur test (A51b), compteur 2025 gelé (A51c). L'action n'est pas cochée.

## Surprises des règles actuelles, figées telles quelles, à corriger dans un autre lot
Vérifié en base le 23/12/2026 (lecture seule, nombres de lignes) : les surprises 1 et 2 ne touchent aucune ligne de 2025.
1. « loyer » écrit avant le nom de la société : societe (perso) au lieu de loyer-fci ; une recette sortirait du résultat.
2. « Prlv SFR DIGITAL MOBI » et « Prlv SFR paiement » : sfr-box, charge d'Arles sans pièce demandée.
3. edf-ca : tout prélèvement « Electricité De France » du compte CA est une charge, sans bien ni pièce demandée.
4. boulangerie, abricot, Allainville : bricolage (pièce attendue), faute de limite de mot.
5. « Café » avec accent et « Restaurant » : aucune règle ; CAFE, Cafés et RESTAU : vie-cartes.
6. « Amazon Prime » : vie-cartes ; « AMZN Prime » ou deux espaces : amazon.
7. « Basic Fit » : vie-cartes au débit, abonnements au crédit.
8. « Rejet Prlv SFR » au crédit : aucune règle ; « Rejet Prlv SFR DIGITAL MOBI » : carte-a-piece.
9. eau-lh prend tout chèque daté du compte CA (pièce attendue).
10. Doublons entre vie-cartes et vie-cartes-2, et entre epargne et epargne-virement.
11. Montant nul lu comme un crédit.
