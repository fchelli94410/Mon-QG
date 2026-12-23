Verdict : pro

Lot A51n : mise en service déclarée dans l'exercice pour un bien déjà au tableau l'an d'avant = « a-prouver », sans dotation (aucune écriture proposée), jamais « egal-cabinet » ; déclaration douteuse = « a-prouver », dotation gardée.

Base : 460a6b57d2f104f632d0d82496c986a86f4dc491
Relu : 06dbca1fa7f8f55d4d033afc5c586125a6cbceba (fiche de lancement 6cdf70b8ad102f21546a42cbe8628de73376a397)
Relecteur : agent afdcdb2d7df4c740f (indépendant de l'auteur aa2591d0490c0b95c, lecture seule).

GRAVE : aucun. MOYEN : aucun.

FAIBLE (reportés) :
1. compta/preuves/liasse-natures.js:225-228 : total null fait disparaître sans message la raison « dotations recalculées » de la case 254 ; les motifs ignorent la nouvelle raison (comportement déjà vrai pour une ligne illisible).
2. Seul mises_en_service[an] est lu : la note de config doit dire sous quelle année ranger une déclaration (liste vide aujourd'hui).
3. Ligne ancienne à déclaration douteuse : l'écriture de fin d'année perd la réserve « base reprise du cabinet ».
4. Déclaration sans source datée d'avant l'exercice : « a-prouver », dotation gardée (conforme à la décision, non testé, vérifié à la main).
5. Entrée au tableau N-2 et mise en service sourcée N-1 : reste egal-cabinet (cumul déposé gardé, conforme au cas 5).

Vérifié : 5 cas réels et pannes testés ; sommes et journal de fin d'année justes avec dotation null ; aucun consommateur ne casse sur debut_retenu null ou mise_en_service ; mutation « déclaration ignorée » : 5 tests sur 7 échouent ; trois autres mutations détectées ; eslint et tsc verts ; données inventées.

## Complément : commentaire de test marqué « inventé »

Verdict de cette relecture : pro. Relecteur : agent a1fe9ee69ec21e82e (indépendant, lecture seule).
Base : 460a6b57d2f104f632d0d82496c986a86f4dc491
Relu : f074b1e60611f7caa35d0155e0376e232d2acec9 (depuis 06dbca1fa7f8f55d4d033afc5c586125a6cbceba)
Seul changement de code : un commentaire de tests/compta-lotA51n.test.js, marqueur « // inventé » déplacé en fin de ligne ; aucun code exécuté changé ; tests du lot 7/7.
