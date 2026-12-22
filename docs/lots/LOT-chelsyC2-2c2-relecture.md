Verdict : pro

Lot chelsyC2-2c2 : cadres 2033-C III (plus et moins-values, 17 cases) et 2033-D I-B (amortissements dérogatoires, 18 cases) prouvés à zéro seulement par l'absence d'opération dans le journal de l'entité, sa config et ses statuts (config/liasse_is.json › zero_prouve ; aucun montant calculé). Signes d'opération qui rendent le cadre à prouver : comptes de cession, de régularisation et de provisions réglementées (675, 775, 657, 757, 667, 767, 672, 772, 778, 758, 462, 29, 105, 145, 146, 687, 787, 612), crédit sur une immobilisation ou débit sur un amortissement dans l'année, compte crédité dont l'alternative est de classe 2, écritures absentes, titres 27 avec produits 76. Sources : notice 2033-NOT-SD millésime 2026, PCG 2025.

Base : ec0e79fdd45ca512bb422b635e52f6f296054f63
Relu : d96c71d52e720f8cbf1a11c6957efe627c8d8d78

Plan : refaire-zero/chelsy/plan-c2-2c2.md v2 (relecture 1 « non » : comptes 667 / 767 et classe 2 sans ligne ; relecture 2 « pro »).

Relecture 1 du code (sur 15054bda) : pro, un MOYEN corrigé (écritures absentes et alternative de classe 2). Relecture 2 (lot entier jusqu'à d96c71d5) : pro, 0 GRAVE, 0 MOYEN ; FAIBLE reportés : statut à prouver sur un compte 2xx sans crédit ne marque pas le cadre III ; cession passée hors des comptes listés invisible (limite écrite au plan). npm test complet : 0 échec.
