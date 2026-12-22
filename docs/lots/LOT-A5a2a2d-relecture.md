Verdict : pro

Lot A-5a-2a2d (acquisitions LMNP 2025, action 23 : preuve « facture + paiement au centime » ; issu des découpes des lots A-5a-2a2, 2a2b, 2a2c après relectures « non » ; module compta/preuves/acquisitions.js non branché).
Base : 4ce894910cfcc30d9e56e955b39da58b660cf0ac
Relu : e287384c1c5265255a1f3369937434a9d555527a
Relecteur indépendant : agent a73251d8ed69fbe70 (Sonnet), lecture seule, 1re relecture du lot découpé, sur tout le chemin de preuve (7 commits). Relectures « non » antérieures de la famille : abf25a623daab704e, a17e7874133844e9a, acd9f4078161ec00e, a05d9382ba6ee2517, acb76dfd7f2242d7d, a6849c42fd5f90418.

GRAVE : 0. La famille « remboursement / annulation » est fermée par une règle générale (mouvementsInverses) : tout mouvement inverse de la facture − 60 j au 31/12 + 60 j bloque, sauf preuve qu'il n'est pas lié ; exception loyer limitée au 706 du même bien, motif de plateforme ou de location, montant différent, sans mot d'annulation. Contrôlé sans défaut : facture de janvier payée fin décembre dans la fenêtre ; crédit d'un autre bien en 218 bloque ; crédit FEC 609 au nom du vendeur bloque ; avoir en texte bloque ; liste fermée config ↔ code ; joindre.js inchangé, ecarts.js extraction à logique identique ; acquisitions.js 656 lignes ; aucune donnée réelle repérée.
MOYEN à fermer AVANT le branchement : mots d'annulation à compléter (remb, refund, restitution, trop percu, ristourne) et motifs de loyer en mots entiers ; ligne de paiement classée en charge ne doit pas prouver ; complétude des relevés et comptes rendus jusqu'au 31/12 + 60 j à exiger ; crédits FEC 758/775 au nom du vendeur ; mesurer sur la base le nombre d'achats prouvés avant d'annoncer un chiffre (risque 0/12).
FAIBLE : repère « plateforme » pris dans un texte de config (préférer un champ) ; lien venu d'ailleurs sur un retrait ; nom de bien collé ; historique de config citant creditLieAuVendeur.
Tests : relecteur 216/216 ; auteur npm test 5956 réussis, 0 échec ; controle-lot --montants 0 erreur.
