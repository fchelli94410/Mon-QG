Verdict : pro

Lot FCI-B3-78a-3b (22/12/2026) : TVA des ventes virée de l'attente (445863) à la TVA collectée (445712) à chaque encaissement relié à une facture écrite (CGI art. 269-2-c), en cumul arrondi au centime ; statuts « à prouver » (a) encaissement non relié, (b) relié à une facture sans écriture de vente, (c) à-nouveau sur l'attente ou FEC précédent absent, (d) facture non soldée au 31/12, (e) encaissé supérieur au TTC.

Base : d902ad6d44dbf705b8bb034cfb46fe976ef79cf7
Relu : 72efee5fc7bd26df771d7294896689d93dee1998

Relecture 1 (agent afa08aa236dbba8c0, Sonnet) sur d902ad6d44dbf705b8bb034cfb46fe976ef79cf7..ecd2e49006d51b6b4c9fe43dd2e51d68bc630697 : pro, 0 GRAVE. MOYEN : test du cumul non discriminant (700 + 500), ligne annulée et jeu absent non testés. FAIBLE : 445712 absent du statut d'une facture à prouver, variable inutile.
Relecture 2 (agent a8f2fc69241af2528, Sonnet) sur ecd2e490..72efee5fc7bd26df771d7294896689d93dee1998 : pro, 0 GRAVE, 0 MOYEN ; corrections vérifiées (3 × 400 → 67, 66, 67 ; annulée ; jeu absent ; 445712). FAIBLE reportés : aucun test n'exige 445712 sur une facture à prouver ; commentaire « statut fixe » périmé.
Tests : node --test 3a + 3b 16/16, tsc sans erreur ; npm test complet avant recette.
