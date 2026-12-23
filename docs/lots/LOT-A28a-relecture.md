Verdict : pro

Relecture indépendante du lot A28a (dotations en jours réels), base dbd6e240e2a03f3ab940b3be37ce9e63e20a7e07, relu ae97b22496350c47bfae4c3d7b44692548142bbc.

1. Première relecture (agent a661ed32bec8e9180, sur bf4e781a) : « pro », 0 grave, 3 moyens : cumul déjà amorti accepté pour un bien de l'exercice ; année bissextile mal protégée par les tests ; unicité du rapprochement testée d'un seul côté. Corrigés avec leurs tests, ainsi que quatre remarques faibles (achat en trop listé, option inutile retirée, tableau exigé au 31/12, terrain refusé dans les biens amortis), la lecture par chercher_base testée et la limite « prouvé = 0 » dite.
   Calcul en 360 jours : ancien et nouveau code comparés sur 93 lignes × 45 ans et 200 000 cas tirés au sort, 0 différence. Jours réels : 200 000 cas contre un recalcul indépendant, 0 différence.
2. Seconde relecture (agent a9331f9aadefc4c6c, sur 1bcebc608330d97b4baa8b8b0741d7c379af304e) : « pro », 0 grave, 0 moyen. Les mutations qui survivaient échouent toutes ; 49 tests ciblés réussis ; vraies données : 93 lignes, 81 égales au cabinet, 12 à prouver, prouvé = 0, aucun écart inexpliqué.

3. Troisième relecture (agent a9cb8ef9e591f09fb, sur ae97b22496350c47bfae4c3d7b44692548142bbc) : « pro ». Une seule ligne changée après la seconde : la config est lue par un « require » nommé, que Vercel sait embarquer ; l'ancienne forme remise fait échouer tests/vercel-embarque.test.js.

Faibles laissés, sans chiffre faux : une ligne du tableau en trop (deux lignes identiques pour un achat) reste « à prouver » mais n'est pas dans les anomalies ; la borne du 1er janvier du refus de cumul et la phrase de limite n'ont pas de test propre.
Non vérifié par les relecteurs du code : textes officiels (voir LOT-A28a-regle.md), pièces, résultat en ligne.
