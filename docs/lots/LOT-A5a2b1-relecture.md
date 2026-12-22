Verdict : pro

Lot A-5a-2b1 (clôture LMNP 2025, action 24 : 418 produits à recevoir et 1688 intérêts courus ; module compta/preuves/regularisation.js non branché ; 401/408/486 non traités dans ce lot, jamais « egal »).
Base : 51fe2600675bcf111ee03f7816b6364ced757075
Relu : 0d51af25c87af78e2e2cff590e15fa014cde1c46
Relecteurs indépendants (Sonnet, lecture seule) : 1re relecture a09fd20c05684022a « non » (6 GRAVE, corrigés au commit 0d51af25) ; 2e et dernière relecture ab971bc683b668b2c « pro ».

GRAVE : 0 à la 2e relecture. Vérifié par cas inventés : dates limites du 418 (fini le 31/12 versé le 01/01 ; versé le 31/12 ; hors cas), entrées illisibles (chaîne, NaN, Proxy, objet hérité) avec cause, pause de prêt = echeance-31-12-absente, prêt soldé, deux prêts même référence = appariement-ambigu, FEC d'une autre année = ligne-hors-exercice et fec-vide, listes vides « egal » seulement avec complétude prouvée, 418 au débit, 1688 au crédit, aucun 2e moteur de journal.
MOYEN reportés avant le branchement : quote-part au nom inconnu de biens ignorée ; tableau de prêt contradictoire (crd 0 puis échéances) ; appariement 418 par un mot peu distinctif (studio, ville) ; 1688 presque jamais appariable (référence tout en chiffres) — prudent.
FAIBLE : controlerRegularisation(null) lève ; part-nulle sur prêt à taux 0 ; séjour annulé à net 0 bloque le 418 ; séjour à cheval écarté (conforme à la demande) ; quelques montants de test sans la marque « // inventé ».
Tests : relecteur 58/58 ; auteur npm test 5788 réussis, 0 échec ; controle-lot --montants 0 erreur.
