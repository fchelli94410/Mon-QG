Verdict : pro

Lot Chelsy-C2-2c5, relecture indépendante (agent Sonnet), base 831f26e428528fc9ecb347f3ac554522f4a54c8f, relu 62a7816862ea228944f0abda01622a57e0755e5d.

Relecture 1 (base..2db2aa25) : « pro », 0 GRAVE, 1 MOYEN. Le statut « intérêts courus du DAT » à prouver n'avait pas de champ comptes : avec l'ICNE du compte rémunéré prouvé, 518800 et 768000 pouvaient sortir « prouvé » sans les courus du DAT. Corrigé dans le commit 62a7816862ea228944f0abda01622a57e0755e5d (comptes ajoutés) et devenu le test 2c5-6, qui échoue sans la correction.

Relecture 2 (base..relu complet) : « pro », 0 GRAVE, 0 MOYEN. La correction ferme le trou ; rien ne change quand les courus du DAT sont imprimés ; l'ICNE vient du montant et de la date imprimés sur un relevé contrôlé et unique pour l'année, sinon repli « à prouver » ; aucune donnée réelle dans le code ni les tests. tsc propre ; tests chelsy-c*, fci31b2-annuels, fci-b21b1-icne : 0 échec ; npm test complet (relecture 1) : 0 échec.

FAIBLE reportés : effet sur la liasse sans test dédié (seules les cases nourries par 518800 ou 768000 passent à prouver) ; rattachement du relevé au compte par le nom du fichier et la config, sans recoupement avec le solde au 31/12 ; lecteur épargne v2 : les jeux v1 (FCI compris) sont ignorés jusqu'au prochain passage du robot Journal de banque, à relancer ; la pièce de l'OD ne porte pas la référence du document (trace par sources.epargne) ; motif du compte plus strict sur les espaces (risque seulement « à prouver »).
