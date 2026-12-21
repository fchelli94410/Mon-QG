Verdict : pro

Lot robot-cache-2b : correctif de la recette 50868061211 (test SEC2 de tests/interdits.test.js). tests/compta-cache-robot-2.test.js:71-72 écrivaient la valeur inventée « inventé » en clair à côté du nom MICROSOFT_CLIENT_SECRET ; ce n'est pas un vrai secret, mais SEC2 refuse toute valeur écrite à côté d'un nom de secret hors liste blanche (qui ne peut que rétrécir). La valeur inventée passe par une variable, forme prévue par SEC2 (« le relevé voit les clés et valeurs écrites, pas les variables »).
Relu en lecture seule par l'agent indépendant adcb83e9d33586bbd (Sonnet). Base 64c1fda26edd2c2e5864f834fbe7bfc87d2a018e, relu f68f3857b71119f8662ee9e5b6db26b993b69920.
0 GRAVE : conforme à l'esprit de SEC2, liste blanche intacte, force du test conservée (clé de 32 octets, clés différentes pour secrets différents, null sans secret). Tests 27/27 ; npm test complet 5 442 réussis, 0 échec.
