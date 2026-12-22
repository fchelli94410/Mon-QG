Verdict : pro

Lot FCI-B3-33-1e (22/12/2026) : lecteur du grand livre gl-entite-v4. Un total de compte imprimé avec 2 montants, dont les colonnes ne décident pas (aucune ligne Total à 3 montants de même retrait, ou page aux colonnes décalées), est lu par le signe imprimé du solde, seulement si les écritures du compte lues par le solde progressif (au moins une, aucune refusée) ont le même débit et le même crédit au centime ; 1er montant > 0 ; jamais si les colonnes ont décidé ni si le 2e montant est en colonne crédit.

Base : 24ab76d2d15e93b0e570020afc6f0adfcc4dad2c
Relu : 99193554be345ce7d2cf8dea7bca995e903d15c5

Liste des cas réels relue « pro » avant code (agent a5d107216db60dbf5). Relecture du code (agent a852f57bf9282353a) : aucun GRAVE ni MOYEN ; essai sur le vrai grand livre hors dépôt : 100 comptes, 0 refus (avant 95 et 5 refus) ; les 95 totaux déjà lus identiques. FAIBLE reportés : pas de test « écriture refusée avec sommes égales » ni « 2e montant en colonne crédit » ; _source de config/lecteurs.json ; titre de test « v3 ». npm test : 6 390 réussis, 0 échec. Verdict : pro.
