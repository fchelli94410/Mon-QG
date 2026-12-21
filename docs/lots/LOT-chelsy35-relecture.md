Verdict : pro

Relecture indépendante (agent add2ce9e23533d415, lecture seule) du lot « Chelsy-35 » (feuille de route, action 35) : relevés des 3 comptes Crédit Agricole de Chelsy Invest (courant, excédent, dépôt à terme) lus par le robot « Journal de banque » ; dossier unique sans sous-dossier d'année (config annees: false, année = date en tête du nom) ; relevé annuel du dépôt à terme lu comme un relevé sans opération (marqué « position ») ; copies et scans jamais chargés, prouvés doublons d'un relevé lu par une règle fixe (copieDe) ou comptés en écart.

SHA de base : ae28a42fd2fcabca06ec2fbf361261ccac9d2151
SHA relu : 43e2f070fcb7b4c6391158e76a9572e22e6f494f

GRAVE : aucun. MOYEN : aucun.

FAIBLE (lot suivant ; aucun ne fait passer une valeur fausse en silence) :
1. compta/preuves/releves.js : le lecteur du DAT est choisi sur la seule phrase « VALORISATION EN CAPITAL DE VOTRE DAT AU » ; exiger aussi le titre du relevé annuel.
2. lireDAT : ordre des deux dates non contrôlé (rattrapé ensuite : fin d'année non couverte) ; ajouter du < au.
3. lireDAT : même date imprimée deux fois avec deux montants : le lecteur garde la première (les faits la mettent à prouver) ; mettre NaN.
4. lireDAT : un mouvement écrit sans centimes ne serait pas vu (risque très faible).
5. charger.mjs : le compteur de scans compte aussi les copies lues par OCR.
6. charger.mjs : le journal imprime le nom (masqué) de la copie non prouvée ; imprimer son rang.
7. config : une copie nommée hors des motifs est ignorée sans le dire ; noms en NFD non vus (écart visible).
8. _compta_journal.js : le même dossier relu 3 fois (lenteur seulement).
9. Règle « DAT position » à consigner dans PLAN-RECONSTRUCTION (Avancement).
10. Tests : boucle des copies de main(), op=pdf&copie=1, dates inversées et conflit non testés (copieDe testée).

Vérifié : listerReleves annees:false (bornes d'année, copies disjointes des relevés, LMNP et FCI inchangés), telechargerReleve (copie seulement avec copie=1 sur un compte qui a des copies, dossier parent exact), op=charger ne peut jamais charger une copie, lireDAT (pages multiples, mouvement entre valorisations refusé), faits « position » (aucun total supposé hors de ce cas, clés LMNP/FCI identiques), copieDe (aucun faux positif réaliste, chaque échec = écart), config sans numéro complet, journal sans montant.

Lancé : tests chelsy35 + fci30 + compta-garde 32/32 ; eslint 0 erreur ; tsc OK ; suite complète 5 146 réussis, 0 échec, 139 sautés.
