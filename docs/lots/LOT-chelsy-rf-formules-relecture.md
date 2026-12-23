Verdict : pro

Lot chelsy-rf-formules : résultat fiscal du 2033-B cadre B (cases 312, 314, 352, 354, 370, 372) calculé par l'appli.

Base : 59f543a8d77e2ea3f731c6b387571d73f679a3ae
Relu : 0408444e4fc90708d34b58e43ff4c9aeae38050e

Relecteurs (agents Sonnet indépendants, ni auteurs ni expert du choix) :
- Relecture 1 (3d0d47c2) : « non ». GRAVE : les cases 346, 655 à 649 et 990 sont des « dont » de 350 (bloc « Dont divers » de l'imprimé ; notice 2033-NOT-SD, formule 692/693), déduites deux fois. Corrigé en 6335a159, avec un test par casesEntite.
- Relecture 2 (6335a159) : « non ». GRAVE : case 344 (investissements et souscriptions outre-mer) non classée. Fait nouveau : imprimé 2033-SD 2026 officiel rangé dans refaire-zero/imprimes-2026/ ; lu à l'image (page 2, cadre « B – RÉSULTAT FISCAL ») : 344 est dans la grille des exonérations totalisée en 342. Correction 0408444e : chaque case du cadre B classée (resultat_fiscal_classement), test qui échoue si une case n'est pas classée (vérifié en retirant 344).
- Relecture finale (0408444e) : « pro », 0 GRAVE, 0 MOYEN. Vérifié à l'image : chaque case classée, bon sens, sans double compte ; 370 = 352 − 360 et 372 = 354 − 356 conformes aux colonnes ; entrée manquante = null, jamais 0 ; statutImpot ne lit que « juste » ; repris_depose gardé ; aucun nom, année ni montant réel dans la logique.

FAIBLE reportés :
- La fiche de lancement (figée) cite dans « existant » l'ancienne formule qui déduisait 346 et 655 à 990 en plus de 350 : formule corrigée dans le code et la config, écrit dans « fin ».
- Cas « 2026 sans plaquette » : les entrées sont alors « illisible », les sorties restent « à prouver » et non « illisible » ; jamais « juste », sans danger.
- Le test de classement ne refuse pas une réintégration placée aussi dans « moins » ; la configuration actuelle est correcte.
- Les cases calculées ne reçoivent pas de « comptes » venus de leurs entrées.
