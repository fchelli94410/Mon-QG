Verdict : pro

Lot 37 : rôle d'expert-comptable senior dans le tableau « travail pro » (demande de Franck du 21/12/2026) : métrique 15 (journal des choix comptables config/decisions-compta.json, source officielle avec article, verdict « pro » d'un expert-comptable indépendant prouvé par une ligne « Choix <id> : pro (expert-comptable, <relecteur>) » dans un rapport du dépôt) et métrique 16 (0 question comptable à Franck, config/questions-franck.json, journal abîmé jamais vert). Aussi : métrique 1 recalculée avec les dates des blocs B, C, D ; « Prévu » placé après « Fini quand … : » n'est plus un critère.

- base : 6f720c509b60808c2dfaabccbf9e2d904c3b8e75
- relu : d51bd757b6bc367c8cef539b4a30d72a52e22a93
- relecteurs indépendants : a2ae99b6c0ff797f5 (non : 3 sources fausses ou mal appliquées), a3b2284c11dd0f59b (non : indépendance non contrôlée), a88df0f0c52de4014 (non : PCG art. 122-5 au lieu de 122-6), abd56b9b47a0d9fa1 (pro jusqu'à ef945f19), a72b3051c1f138b81 (non : faux vert de l'action 31), ac4f47566b654c824 (pro jusqu'à d51bd757).

Sources vérifiées par les relecteurs : PCG art. 112-2 et 122-6 (PCG ANC au 1er janvier 2026), CGI art. 269-2-c (BOFiP TVA), CGI art. 38-4 bis et BOI-BIC-BASE-40-20-10, LPF L169, L190, R*196-1. Quatre choix sans source restent « à écrire » : métrique 15 rouge avec sa raison.

Tests : 19 sur 19 (tableau-pro, cartographie, garde-fous), controle-lot --montants 0 erreur. 0 GRAVE.

MOYEN non bloquants (lot suivant) : décisions de config/decisions-ecarts.json non reportées dans le journal ; journal des questions tenu à la main par le coordinateur ; métrique 2 ne vérifie pas que la relecture du plan est postérieure à sa dernière modification ; exception capitaux propres de l'art. 122-6 non écrite dans le choix.
