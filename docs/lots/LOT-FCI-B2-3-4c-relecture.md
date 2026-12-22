Verdict : pro

Lot FCI-B2-3-4c, 2e relecture par l'agent ad717f869d124c5bf (Sonnet), lecture seule.
Base : 9872bf0a33e2f5f75e83d775bc7f9120e78ac33f
Relu : da65de55764af54452f63c5586950fec193d7b4a

1re relecture (agent af632c41c5bdf45b1) : « non », 1 GRAVE : le compte titres était prouvé soldé par le seul produit de cession, alors qu'une position détenue sans achat ni vente dans l'exercice est invisible à l'historique du compte-titres. Correction (commit da65de5) : cette preuve est retirée, le compte titres reste « à prouver » (relevé de portefeuille au 31/12 nécessaire).

Contenu du lot : refactor de soldesEntite (solde retenu par soldeDe, preuve du produit de cession calculée une fois) sans changement de statut, de raison ni d'ordre ; quantité vide refusée à l'appariement achat/vente ; tests des gardes « opération citée par une pièce prouvée », « ventes = cessions », quantité vide (chacune vérifiée par mutation) ; inventaire-entite-11.

Tests : fci-b2* et fci3* 207/207 ; npm test complet de c6885b6 : 6030 réussis, 0 échec.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : la raison du compte titres ne dit pas la pièce à fournir (relevé de portefeuille au 31/12), antérieur au lot ; l'assertion B34c-1 ne contrôle pas le texte de la raison.
