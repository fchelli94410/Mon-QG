Verdict : pro

Lot A-5a-2a2e (compta/preuves/acquisitions.js, acquisitions-13, module non branché), 2e et dernière relecture indépendante, en lecture seule, par l'agent a5e02910e912511ee (Sonnet).
Base : 8156a6bbd1607f0d17a7034a65aaaa3850fb5b19
Relu : 59770c20a67bfb49f38c0b182bf3da26eec0cd33

1re relecture (agent a2a75ec40d95daa91) : « non », 1 GRAVE : mots d'annulation comparés à partir d'un début de mot, des libellés collés (VIRREMBOURSEMENT, RESAANNULEE, TROPPERCU, PREREMB, EREFUND) devenaient « prouvee ». Corrigé par cba7fa75 (tests avant le code) et 59770c20 (sous-chaîne dans le libellé net sans espaces).

GRAVE : 0. Le GRAVE est fermé ; comparaison base / relu sur 60 000 libellés tirés au hasard (banque 706 et fait de gérant « recette ») : aucun libellé « prouvee » au relu n'était refusé par la base. Motifs de loyer en mots entiers, paiement-ligne-en-charge, 758/775 et complétude n'ajoutent que des refus. Champ plateforme: true = les mêmes trois sources. mouvementsInverses reste la seule règle de prudence. Aucune vraie donnée nouvelle. acquisitions.js : 637 lignes.

MOYEN : 0.

FAIBLE (reportés au lot de branchement) : paramètre debut de motsDans inutilisé (acquisitions.js:91-93) ; pluriels LOYERS/NUITEES bloquent (risque 0 achat prouvé, à mesurer) ; sous-chaîne bloque aussi des mots anodins (prudent) ; ANUL, RMB, CANCEL, REIMBURSEMENT, REVERSAL, CHARGEBACK, TROP VERSE, IMPAYE hors liste ; texte config:450 contradictoire sur les plateformes ; compte 757 non couvert (PCG à lire avant branchement) ; completude non figée (acquisitions.js:465) ; ligne sans pcg non vue comme charge.

Tests : relecteur tests/compta-lotA5a2*.test.js 151/151 ; tests avant le code vus en échec (273bb2a6 : 7/9, cba7fa75 : 1/9) ; auteur TZ=Europe/Paris npm test : 6125 tests, 5986 réussis, 0 échec, 139 sautés ; controle-lot --montants : 0 erreur.
