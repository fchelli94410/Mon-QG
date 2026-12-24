Verdict : pro

Base : a1ef511c4219a52c839e02eb5c5ad901979d0545
Relu : deea5bdc2e3aec6b88f76a31869f969ad44036ef

Trois relectures du code par des agents neufs, aucun n'est l'auteur : « pro », puis « non » (une faute née d'une correction), puis « pro ». Montants cités : inventés. Avant le code, la liste des cas avait eu un « non », puis un « pro ».

## 1. Premier relecteur (jusqu'à 9aea8a5f7f4d155b2ed3168409abbb27361c83ad) : « pro », aucun grave
- M1 avoir citant une autre clôture qui annulait une facture de N-1 ; M2 résultat dépendant de l'ordre de la liste ; M3 paiement égal à la somme de plusieurs lignes du 408 encore relié ; M4 autre avoir écrit alors qu'une facture était annulée ou illisible ; M5 cause du détail absent souvent inexacte ; raisons, fournisseur pas réglé, essais manquants. Tous corrigés, avec un test.
- Essayé par lui : 90000 tirages contre le programme d'avant (ouverture par le FEC, sans 408, société sans réglage) : strictement identiques.

## 2. Second relecteur (jusqu'à 2cc806a7187ddee6a8a2703d37b1ebe622c87bb0) : « non », un grave
- G1 : un avoir mêlé (lignes de N-1 et de N), inverse exact d'une facture mêlée, ne l'annulait plus : charge trop forte. Corrigé, avec un test par forme d'avoir et un tirage au hasard « ajouter une facture et son avoir ».
- Faibles corrigés : avoir en attente face à une facture de N « prouvée » ; plus de 10 lignes au 408 ; deux tests ; cause « aucune écriture du 408 ».

## 3. Troisième relecteur (version relue) : « pro », aucun grave, aucun moyen
- Chaque correction défaite une à une : un test tombe à chaque fois. 120000 tirages : aucun plantage, 408 jamais débiteur, écritures équilibrées, ordre sans effet, aucune facture muette, 2025 et ouverture sans 408 identiques à la base. Fusion de la recette identique à la fusion automatique.

## Faibles, reportés
- Un avoir citant N-1 et N-2 peut annuler une autre facture du même T.T.C. : rien n'est prouvé, tout est dit, mais la raison affichée est inexacte.
- Au-delà de 10 lignes au 408, le total est comparé au paiement sans le centime de tolérance.
- Fiche d'essais : « ajouter une facture et son avoir ne change aucun solde » vaut pour une facture citant N-1, sans autre avoir ni autre facture du même T.T.C.
- Une fiche lue par une IA, négative, datée de N+1 et citant N, diminue encore la charge « à prouver » (déjà le cas avant ce lot).

## Choix comptables jugés
- Facture débitée au 408 qu'elle solde, surplus en charge : règle déjà notée « chelsy-fnp-408 », inchangée. Provision trop forte jamais reprise toute seule : prudent en cours d'année ; à la clôture, un 408 sans objet devra être repris, sinon dette et charge trop fortes. Détail pris seulement si la somme est exacte, tolérance d'un centime, part au prorata « à prouver » : bons choix.
