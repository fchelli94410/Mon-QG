Verdict : pro

Lot conciergerie-annuelle-1 (28/12/2026). Base 77fe4f2e67cf39ef3f97088f505535bf953a0fea, relu 79ec0ba9faccab4ecb3083175e7757f4197fe6da.

Fiche de lancement : 1er avis « non » (agent aec853b696f234245 : flux des loyers et du net non dits, réserve 401 fausse, motif « concierg » trop large, emissionDe qui plante, dates annuelles), corrigée ; 2e avis « pro » (agent afe100817f63d4ae8), MOYEN intégrés avant le commit de la fiche.

Relecture du code 1 (agent a4ac3258cfee54c69, base..e17b91fe) : « pro », 0 GRAVE. MOYEN corrigés dans le lot (commit 025a3852) : motif au nom par mots entiers (« CHARLES ISNARD », « DGFIP ARLES IMPOTS » ne sont plus reconnus) ; nom sans mot distinctif de 6 lettres : famille refusée ; libellé de pièce « Facture annuelle de la conciergerie, année AAAA, <bien> ». Essais refaits (79ec0ba9).

Relecture du code 2 (agent aa227a0c90d2cb4e2, base..relu entier) : « pro », 0 GRAVE, 0 MOYEN. Vérifié : 11 tests du lot verts ; A77L, A77h, A77lg, A77n, listes-fixes-1, A26j5 sans échec ; 51e sans échec sur la conciergerie (15 échecs locaux connus, identiques sur la base) ; 14 pannes de la règle appliquées une à une, chacune fait échouer son test ; Cleerz identique en JSON avec et sans la facture annuelle ; attendu null et egal null, reste non compté en inattendu, famille et reste du nouveau 467 trouvés par le juge ; aucun nom réel dans le code ; motifSource et refus purs.
FAIBLE gardés (dans « reste ») : libellé de banque tronqué à moins de 6 lettres ou collé non reconnu ; un autre commerce « L'Arlésienne » reconnu (défaut sûr : famille refusée ou incomplète) ; refus exporté sans motif plante ; texte de la raison du crédit différent de la fiche (même sens) ; en-tête du test « noms inventés » alors que bien et conciergerie sont ceux du réglage.
