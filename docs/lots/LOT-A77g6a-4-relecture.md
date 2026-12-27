Verdict : pro

Lot A77g6a-4 (étape 77, morceau g6a, côté calcul) : preuve de la recherche des dettes fournisseurs au 31/12 (LMNP), version recherche-dettes-2, reprise durcie de A77g6a-3 ; toute entrée mal formée rend la recherche non close.

Base : dc0d195781281d1714e8daef46ccf61a678c7a12
Relu : 331a6b3172df1eda85340927a2b4092ca2b2f16e

Relecteur : agent a29b6c09651941b3c, neuf, qui n'a pas écrit le code, en lecture seule. Avis avant code « pro » par l'agent a99c78fd18c4625cf après cinq avis « non » repris en cas 46 à 67.

Rapport du relecteur : relecture indépendante du lot A77g6a-4, de dc0d195781281d1714e8daef46ccf61a678c7a12 à 331a6b3172df1eda85340927a2b4092ca2b2f16e. Fichiers lus : compta/preuves/recherche-dettes.js (version recherche-dettes-2), api/_compta_pieces_suivantes.js, le branchement de compta/preuves/fin-lmnp.js, et le garde-fou de compta/preuves/dettes-cloture.js (dettes-cloture-4). Les 67 cas de la fiche et les essais rejoués en lecture seule, puis une vingtaine d'entrées piégées essayées hors dépôt (prototype dans les identifiants, ISO avec décalage horaire, dossiers racine, identifiants numériques, domaines absents, relevés au futur, comptes tous fermés). Aucune entrée mal formée ne donne « close ». Le garde-fou du 401 tient par construction et par un test, vérifié par mutation. Aucune valeur réelle ni déduite. Tests : 56/56 pour les deux fichiers g6a ; 922 tests des 58 fichiers qui touchent dettes-cloture, fin-lmnp ou recherche-dettes, 0 échec.

GRAVE : aucune.

MOYEN (pour un lot suivant, la fiche ne le promettait pas) : course entre deux lectures de la base (pièces passées au calcul et fichiers rangés) ; un fichier relu entre les deux avec le même rang peut être jugé sur son ancien contenu. Correction proposée : comparer l'empreinte de chaque pièce à celle du fichier rangé, ou tirer les pièces de N+1 de la même lecture. Pour N, la file relance le calcul après le rangement.

FAIBLE : aucun compte attendu (tous fermés) ne donne pas de cause ; pièce de N+1 d'un type non cherché à la date illisible non comptée en limite ; libellé « débit partagé » par défaut (inatteignable) ; rechercheDettes exporté saute les relevés si releves est undefined (le vrai chemin force null, testé) ; renvois aux tests abrégés dans les essais.

Fiche élargie (fusion de main après le lot groupé de l'étape 77) : même base dc0d195781281d1714e8daef46ccf61a678c7a12, nouveau relu 7b54f8fe92e88b64401300f46244979cd319f02d (fusion de 0e4046485aaa80dd0e630e60e67f0f076d14153f et de main 256089fb). Relecteur de la fusion : agent a9464790c7daa0de7, neuf, lecture seule, verdict « pro », 0 GRAVE, 0 MOYEN. La fusion ne diffère de la fusion automatique que par le conflit de sources() dans compta/preuves/fin-lmnp.js (version de main, clé rapports_abritel, plus VERSION_RECHERCHE_DETTES) et l'assertion alignée de tests/g6a-recherche-dettes-1.test.js:233. 144 tests ciblés passent. FAIBLE : commentaire fin-lmnp.js:50 et titre du test encore à l'ancien nom (cosmétique). npm test complet sur 7b54f8fe : 0 échec.

Essais rattachés au code fusionné (champ code = 7b54f8fe92e88b64401300f46244979cd319f02d), sans autre changement : relu = commit des essais bb636c7237cfaa743b5ecf744a55ff670aceaffb.
