Verdict : pro
Base : 3d028336fc299af21b554485418fc49892021052
Relu : ae28a42fd2fcabca06ec2fbf361261ccac9d2151

Relecture indépendante (agent ab2607a0394fde012, lecture seule) du lot FCI-30 : relevés de la société FCI rangés dans le journal de banque et en faits, avec entité par compte, racine propre, OCR des relevés scannés et numéros de relevé consécutifs, sans changement pour LMNP.

Contrôles : tests ciblés 80/80 ; tests compta élargis 809 réussis, 0 échec ; tsc 0 ; eslint 0 sur les fichiers changés ; controle-lot --montants 0 erreur. Clé du jeu « releves » LMNP identique avant et après sur un relevé fictif ; branche « un seul total » ne s'applique qu'aux relevés refusés avant ; VERSION_LECTEUR inchangée acceptée (numero et origine retirés avant op=charger).

GRAVE : aucun.

MOYEN (lot suivant) :
- M1 compta/faits/releves.js:76-79 : fait « numero » ajouté sans changer releves-faits-v2 ; un jeu LMNP reconstruit de zéro aurait une autre clé (valeurs identiques). Correction : passer à v3 ou figer l'exception par un test.
- M2 OCR : une date mal lue dans la période ou deux erreurs qui se compensent ne sont pas vues ; origine OCR non portée par compta_lignes. Correction : dates croissantes exigées pour l'OCR et origine dite dans le jeu, avant tout usage des dates FCI pour une coupure.

FAIBLE : F1 entité invalide retombe sur LMNP sans erreur (charger.mjs:20) ; F2 domaine perso/chelsy dans soldes : note trompeuse ; F3 règle du jeu sans phrase sur total unique et numéros ; F4 cron de nuit LMNP seulement ; F5 raison « numéros différents » non transmise ; F6 pas de seuil de confiance OCR sur les libellés ; F7 retour à 1 des numéros selon l'année de fin, à vérifier sur début 2026.
