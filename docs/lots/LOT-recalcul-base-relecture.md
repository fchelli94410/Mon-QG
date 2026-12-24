Verdict : pro

Lot recalcul-base, 2e relecture indépendante (agent aafa9c530eb32af60), 24/12/2026. Base ad5089ce08944534ba7d422aa4b8402589524072, relu c0a760c3318dd6cd975af8abc95fdb843761b85b (dernier code ceac0c6234b08e481edc9a87f0124b3ad569a50b, puis essais seulement). 0 GRAVE, 0 MOYEN, 2 FAIBLE. Tests demandés : 34 sur 34 verts.

Ajouts relus ensuite : jusqu'à d654212ea2a3733a6334858456e94eebf07023b1 (agent a32b1f2531f1ee27d, « pro », 39 sur 39 : nom du passage, phrase d'échec, essai de l'attente mis au nouveau texte), puis jusqu'à 2c4869fd1676c1b5fccb469b4e6e55cf63674ab8 (agent a849eb65be1b172a6, « pro », 56 sur 56 : ordre d'une liste, même effet), puis jusqu'à 033235dc8985afcddea92788b8797e4a87e41f50 (agent a0bcc6e62d609994b, « pro », 31 sur 31 : inventaire), puis jusqu'à c0a760c3318dd6cd975af8abc95fdb843761b85b (agent ac919a17c9f458d7a, « pro », 25 sur 25 : adresse du secours posée sur la seule étape « depuis la base »). 0 GRAVE, 0 MOYEN, 0 FAIBLE.

1re relecture (agent a3d25109eb8869ce0) : « non ». Points et corrections vérifiées :
- GRAVE, l'empreinte du code oubliait des modules qui décident d'un chiffre : corrigé. Elle couvre 700 fichiers ; les fichiers réellement chargés ont été suivis (556), hors empreinte seulement les réglages privés générés et package.json. Identique sur un clone frais et sur un serveur installé.
- MOYEN, quatre cas pas prouvés (marque « liste reprise », faits des pièces repris, texte « non relus », compte des exceptions) : corrigés, 22 mutations sur 22 détectées par tests/recalcul-base.test.js.
- FAIBLE, relevés de taxe des plateformes pas nommés au journal : corrigé.

Cherché sans trouver : écriture malgré une donnée manquante (tous les refus précèdent l'écriture), chemin normal changé (seuls ajouts : releves_lus_le, journallmnp traité avant la demande de jeton), montant au journal public.

FAIBLE, corrigés depuis (premier ajout) :
1. compta-classement.yml:7 : « sans_cache » et « depuis_la_base » choisis ensemble donnent le nom « complet · depuis la base » ; le journal, lui, dit « incomplet ».
2. compta/preuves/classement-base.mjs:29 : banque rangée mais liens en échec = « base non recalculée (banque rangée, liens non calculés) », formule qui se contredit ; le robot reste rouge.

Non vérifié : vraie base, vrai serveur, vrai lancement GitHub.
