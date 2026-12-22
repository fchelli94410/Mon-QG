Verdict : pro

Lot onedrive-direct : les robots compta prennent leurs fichiers sur OneDrive par un lien temporaire.
Base : 8f9c10aec8724e5c650dce92f992718b239f957b
Relu : c6c409601b75b4251a5028489ec705e6838854d8

Relecture 1 (agent a2c55a30601008b7f, sur 08c77ee9c6441ade3e81237fd1833d1a7281eee5) : pro, 0 GRAVE, 1 MOYEN (le test du FEC par lien ne s'exécutait jamais), 4 FAIBLE. Tout corrigé, sauf : un document Office tronqué deux fois à l'identique serait accepté (peu probable, l'ancienne voie ne contrôlait rien).

Relecture 2 (agent ab0e7cf92a6c10351, sur le commit relu ci-dessus) : pro, 0 GRAVE, 0 MOYEN, 1 FAIBLE. En mode comparaison seulement, une coupure réseau de l'ancienne voie donne une erreur sans être comptée « non comparée » ; aucun octet accepté à tort. Reporté à la prochaine modification de ce fichier.

Cherché sans défaut : accès refusés avant la remise du lien, lien et hôte absents du journal public, taille et empreinte contrôlées, budget de 50 s sous les 60 s de l'appelant, même forme de réponse pour charger, intermediaires, classement et pieces-classement.
