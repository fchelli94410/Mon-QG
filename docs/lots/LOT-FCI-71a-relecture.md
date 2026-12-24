Verdict : pro

Lot FCI-71a (étape 71, 24/12/2026) : date de pièce LUE des ventes (facture émise), des frais sur titres (historique du compte-titres) et des plus-values (relevé des cessions), gardée au rangement du jeu journal-<e> par ecrituresRangees et comptée « date-piece-lue » par la forme du FEC brouillard.

Base : 3821ab784faa9962b00e52005fc91ad5bda105ce
Relu : c6f204afaa71b7ae5478b59a6f14f29aff253fad

Relecteur indépendant (agent a9429c9004e958f62, lecture seule) : 0 GRAVE, 0 MOYEN.
- Dates lues, aucune déduite : plus-value = date de cession imprimée (releve-cessions.js), frais = date d'opération imprimée (historique-titres.js), vente = date de la facture ; facture sans date certaine = aucune écriture.
- Hors exercice refusé par journal.js ; rangement sans champ quand la date manque (clés inchangées) ; export définitif _fec.js identique ; Chelsy et location meublée inchangés ; données de test inventées.
- FAIBLE gardés : le test prouve le rangement, pas la provenance (pieceDate = date sur ces écritures) ; cas 4 et 5 rejouent un comportement existant ; chiffres réels à revoir en ligne ; chaîne vide retirée sans alerte (sans effet aujourd'hui).

Essais : docs/essais/LOT-FCI-71a.json (base réelle lue : 8 ventes/24 lignes, 10 titres/20, 5 plus-values/10). Tests liés : 1120 réussis, 0 échec.
