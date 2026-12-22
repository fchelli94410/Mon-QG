Verdict : pro

Lot A-5a-4b (preuve des acquisitions LMNP : contrepartie 108 sourcée limitée aux comptes 21, ouverture reconnue par son contenu, complétude lue sur les preuves), relecture indépendante en lecture seule, agent a050be6aaef17e4f1 (Sonnet).
Base : da6e8d42f411fc6aa41e9af1a487e3eff2c01def
Relu : c5a58edb72540374d1f9d45856d2202c66186646

Historique : lot A-5a-4, 1re relecture (a73806439dedbc0af) « non » (source 108 sur une charge, pas une immobilisation) ; corrigé (a0e518df tests, 98b7338e code). 2e relecture (ab1c2f9866da3e4bb) « non » sur un seul GRAVE de forme : taille d'un fichier de config au-delà de 700 lignes, critère mal écrit par l'auteur du fil (la règle du dépôt, tests/garde-fous.test.js, ne vise que le code) ; MOYEN : texte de règle en config contraire au code. Lot découpé : A-5a-4b ferme ce MOYEN (c5a58edb) et a reçu cette relecture neuve sur toute la plage.

GRAVE : 0. 108 : facture + lignes de banque au centime sur un compte de l'entité exigées ; compte 20, contrepartie mixte, 512, paiement par gérant restent à prouver. Ouverture : juges_par_case = 0 et tous compteurs à 0 exigés. Complétude recalculée depuis les preuves par le calcul et le contrôle ; jeu vide jamais complet ; « sans gérant » avec source et date. Sources web (6 pages) relues et conformes. Aucune vraie donnée ; tests avant le code vérifiés ; fichiers de code ≤ 700 lignes.

MOYEN : complétude des comptes rendus et des relevés inatteignable tant que seuls les jeux de l'exercice sont lus (lot suivant : lire les jeux N+1 jusqu'au 01/03).

FAIBLE : commentaires restés sur l'ancienne règle « sans gérant » (acquisitions.js, completude.js, fin-lmnp.js) ; ouverture_prouvee.regle trop affirmatif ; extension du seul exemple 2183 à tous les comptes 21 (assumée en config) ; dates toutes faites encore acceptées hors production ; paramètres de test de finLmnpBase ; acquisitions.js à 687 lignes.

Tests : relecteur tests/compta-lotA5a*.test.js + garde-fous 283/283 ; node --test tests/*.test.js 6184 tests, 6045 réussis, 0 échec, 139 sautés ; eslint 0 erreur ; tsc et syntaxe OK. Mesure réelle (auteur, hors dépôt) : 14 acquisitions, 0 prouvée.
