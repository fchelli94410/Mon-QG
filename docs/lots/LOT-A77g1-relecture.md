Verdict : pro

Relecture indépendante du lot A77g1 (extourne au 1er janvier des charges à payer 408 de l'exercice précédent, journal LMNP), 24/12/2026.

- Base : 79a5ba25d784aeaaf70c6a3e2fb0e98ad84454b3 (commit d'avant la fiche ; la fiche seule est c2d1f6817f1c0fee86906e291f227c21e8e04b8b, relue de c2d1f681 à relu)
- SHA relu : 207bd70ec040c310ba09ff0519830d5c76bd65a7
- Relecteurs du code : agent a70cc754a81e91e3e (sur 9adff37e42ebe7581c68920c5bab4054f2eb3b83), puis agent neuf ad91b449a9654a764 (lot entier jusqu'à 207bd70ec040c310ba09ff0519830d5c76bd65a7), distincts de l'auteur et de l'expert de la règle (adf8456f9aa027c2c).

Premier passage : non. GRAVE : une extourne était gardée et la dette 408 soldée alors que la garde du moteur (compta/faits/journal.js) refusait l'écriture d'à-nouveaux déséquilibrée. MOYEN : chemin « pièce reliée » non testé ; journaux d'ouverture dans config_sha non testés ; raison absente hors contrepartie(). FAIBLE : auxiliaire côté journal non testé, panne du module sans trace, /^408/ en dur. Corrigé dans 207bd70e : contrôle des à-nouveaux comme la garde du moteur avant toute extourne (test « relecture 1, GRAVE »), tests du chemin pièce, de l'auxiliaire et de l'empreinte (tests/compta-lotA77g1-pieces.test.js et tests/compta-lotA77g1.test.js), cause « extourne-illisible » quand le module est en panne, préfixes lus dans la config. Quatre mutations vérifiées par l'auteur, toutes vues.

Deuxième passage (relecteur neuf) : pro, aucun GRAVE, aucun MOYEN ; 79 tests sur 79 ; 32 mutations, 27 vues, 5 survivantes redondantes ou équivalentes. FAIBLE reportés : raison « charge de l'an dernier extournée » absente des dépenses sans justificatif (restent à prouver), des intérêts de prêt et des intermédiaires ; phrase du hors_lot inexacte pour les plateformes (comptes 411, 418, 467 seulement) ; CONFIG_EXTOURNES dans config_sha sans test dédié ; contrôle « source unique » rattrapé par l'égalité au centime ; A77d:229 (11 → 12 versions) second changement de test, mécanique ; cause « extourne-illisible » d'un module en panne même une année sans 408.
