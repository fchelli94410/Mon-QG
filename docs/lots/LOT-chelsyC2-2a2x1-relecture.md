Verdict : pro

Lot chelsyC2-2a2x1 (juge de la liasse IS : 2033-C cadre III, plus et moins-values, 17 cases ; montant collé au code avec renvoi « (n) » jamais montant ; tests tuant les mutants survivants du lot C2-2a1 ; feuille de route actions 38 et 79, lot C2).
Base : 37d4bb91fc90289bd01ccb9cc40c7a7af78ecd0e
Relu : ba06efc38b14ecabfeb82e380d749e1dbd377d41

Relecture 1 (agent a280b5f999161a9c3, sur 37d4bb91..4975b624) : « pro », 0 GRAVE. Sur le texte réel de la plaquette 2025 (hors dépôt) : 249 cases de 2a1 identiques (état, valeur, raison), 17 cases du cadre III vides ancrées, 0 contrôle faux ; lecteurs LMNP inchangés ; aucune valeur non lue ne sort 0. MOYEN : 4 mutants survivants (unicité de l'ancre, ordre ancre/578/596, renvoi dans la garde des montants hors ligne de code, colonne du numéro de détail). FAIBLE : montantsApres n'applique le montant collé qu'aux codes d'arrêt (sûr : illisible), taux « 12,80 % » sans marque (pas un montant).
Relecture 2 (agent a16c952bcaeee9e32, sur 4975b624..ba06efc3, tests seuls) : « pro » : chaque mutant signalé casse un test ; seul survivant équivalent (« <= » → « < » sur la ligne d'ancre, impossible sur la mise en page réelle).
Tests : npm test complet sur le commit relu, eslint et tsc propres ; tests du lot 9/9 et 2a1 15/15.
