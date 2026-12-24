Verdict : pro

Lot causes-chiffrees-1. Base : d1a8665729a16c5590cf3382cf52e6e08551b04d. Relu : 2744ced22a5bc56ae8a866bdfd2c3675952d7d75. Relecteurs du code : agents indépendants aeb6416efb75701ce (premier commit), puis a4e747139869246e7 (lot entier), Claude Sonnet, lecture seule, différents de l'auteur. Avis avant le code : « pro » (a1952e9cf3ea928da), après trois refus des versions qui triaient les réponses en échec.

Première relecture : « non », 2 GRAVE. Deux essais du dépôt cassés par le lot (durée du job de surveillance lue par tests/garde.test.js, faux jeton écrit en clair dans le nouveau test), corrigés dans le second commit avec 3 FAIBLE. 23 fuites ou oublis ajoutés exprès : 22 vus, le dernier est vu depuis. Aucune fuite trouvée ; réponse rendue aux robots identique à l'octet, 15 à 200 ms de plus par appel.
Relecture finale : aucun GRAVE, aucun MOYEN ; 191 tests, 0 échec.

Restes dits : aucun passage réel sur GitHub encore joué ; la preuve de fin (ouvrir sur le PC, avec la clé privée, l'archive d'un passage réel) attend le premier robot rallumé. FAIBLE d'avant ce lot : pour les workflows, le contrôle « chiffré avant envoi » se contente du nom du script, même dans un commentaire.
