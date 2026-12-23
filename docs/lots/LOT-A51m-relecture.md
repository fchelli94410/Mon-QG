Verdict : pro

Lot A51m : à-nouveau du 1er janvier = bilan de clôture avant répartition (résultat en 120000/129000), puis écriture d'affectation séparée (journal OD, pièce AFF<N-1>, 01/01) = soldes après affectation moins avant ; branchée dans ecrituresLMNP et tenirAnnee ; rapprocher écarte l'AFF sans pendant au cabinet ; un bénéfice sans compte « reste » écrit donne une erreur au lieu d'un 106800 par défaut.

Base : 21635688de47afdcbd92c9f0cfff7c03493191d0
Relu : 96a0cecfe66e5a4a20e8958887f234f7a3bb8013

Relecteur : agent adb4211a9dc0d6b90 (indépendant, neuf, lecture seule). Deux relectures précédentes (agents af791aa68e1b49428 et a1cf28578d83d6953) avaient dit « non » pour un essai sur vraies données chacune (compte 129000 inconnu dans tests/lmnp-pieces.test.js ; essai Chelsy 2026 de tests/ecritures.test.js sans décision d'affectation) ; corrections vérifiées, sans affaiblissement d'essai.

0 GRAVE, 0 MOYEN, 3 FAIBLE :
1. api/_lmnp_pieces.js:320 : l'AFF est appariée par montant avant les lignes ordinaires ; non atteignable en LMNP aujourd'hui (108 jamais rapproché, 120/129 sans opérations courantes). Plus sûr : apparier les lignes ordinaires d'abord.
2. api/_ecritures.js:128 : société en bénéfice sans décision écrite = erreur dans comptaTenue ; non atteignable en 2026 ; avant 2027, en faire un point plutôt qu'une erreur (du 1er janvier à l'assemblée, rester au 120 est normal).
3. docs/PLAN-RECONSTRUCTION.md : ligne d'avancement à ajouter (faite dans le commit de documents).

Vérifié : AN + AFF = anciens soldes au centime (essais, balances FCI et Chelsy avec décisions lues dans un essai local) ; équilibre ; numérotation OD continue, PieceRef AFF<N-1>, dates au 01/01 ; liasse et soldes finaux inchangés ; mutations détectées (à-nouveau après affectation : 8/10 essais échouent ; appariement AFF retiré : 1 échec). Essais : 114, 77 verts, 37 sautés (clé absente), 0 échec. FEC LMNP réel rejoué en local par l'auteur : mêmes 7 échecs (jeu de réglages inventé) avant et après le lot. Non vérifié ici : essais sur relevés 2026 chiffrés et D72 (clé absente) ; par lecture du code, aucune nouvelle clé attendue dans les écarts figés.

Verdict de cette relecture : pro. Relecteur : agent adb4211a9dc0d6b90.
