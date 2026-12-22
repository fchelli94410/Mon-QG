Verdict : pro

Lot chelsyC2-2b3b-2 : montant des cases 2033-B 330 (réintégrations diverses) et 350 (déductions diverses) = somme des lignes des corrections fiscales de la case, arrondie une fois à l'euro, seulement si toutes sont chiffrées (entiers positifs ou nuls), sans ligne de case inconnue ni motif non permis ; statut toujours à prouver ; comparaison avec la plaquette dite « à comparer, ne prouve rien ». Garde du journal : ligne « journal » sans case ni montant si le journal est absent ou calculé sur un autre jeu sci.

Base : 52c12ae03c7b67ead9438dcbdf3162f62ff047d8
Relu : 730805ab6384df3e037b35b86ac1863695dab1f1

Plan : refaire-zero/chelsy/plan-c2-2b3b2.md v2 (relecture 1 « non » : montant possible sans journal quand toutes les SCI ont un résultat N-1 nul, corrigé par la garde ; relecture 2 « pro »).

Relecture du code (agent Sonnet indépendant, lecture seule) : pro, 0 GRAVE, 0 MOYEN. Six mutations détectées (garde journal absent, autre jeu sci, ligne inconnue, négative, motif non permis, aucune ligne). Tests 2b3a / 2b3b1 modifiés : justifiés par le nouveau comportement, non affaiblis. FAIBLE reportés au lot suivant : casesEntite appelée directement avec journal nul et des lignes chiffrées rendrait un montant (seul appelant de production passe par la garde) ; test du compteur par_statut absent. Avancement ajouté avec cette fiche.
