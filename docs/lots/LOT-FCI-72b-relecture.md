Verdict : pro

Lot FCI-72b (écart n° 2, suite du lot 72a, 24/12/2026) : une version datée d'un n° de facture émise dont une autre version, dans toute entrée « facture-emise » de l'entité, n'a pas de date certaine reçoit la raison distincte RAISONS_FACTURES.sansDate (« autre version du même n° sans date certaine »). Une seule fonction, compta/faits/facture-emise.js › marquerSansDate, est appelée par ventesDuJeu (journal) et ventesControlees (classement) dans api/_compta_faits_documents.js, après le calcul de l'ensemble des n° sans date sur toutes les entrées. La raison s'ajoute à raisons et à aProuver (gardé s'il est déjà posé). Elle n'est pas une raison de version (lot 72a) : la version n'est jamais désignée par un encaissement, jamais listée en créance au 31/12, jamais écrite. Aucune date n'est choisie.

Base : 1e4dde0201b64c411588045e47a86177309be7a2
Relu : 0cbac329ef631cc5f721fac72a2aac270d1dd684

Le relecteur a lu base..2b7e19d092da6ca35c37603ca19e8d085a15a918. Le commit 411d7391b1d6dea524245b8632372a0e4cae6057 change seulement docs/essais/LOT-FCI-72b.json (cas recopiés de la fiche de lancement, aucun code).

Avis avant code : a55d647e5abf5adbf « non » (étape C, lien sans n° par client et montant : retirée), puis a965645a20cda0677 « pro », 0 GRAVE, MOYEN pris.
Relecture du code : agent ad2066efab2b39d35, « pro », 0 GRAVE, 0 MOYEN. Essais de mutation : sans le code, 72b-1, 72b-2, 72b-3, 78a-3a-9 et ventes-portee-1 échouent.
FAIBLE gardés pour un lot suivant :
1. ventesControlees saute un jeu d'ancienne version (continue) alors que ventesDuJeu rend lu:false ; sans effet aujourd'hui (une seule entrée « facture-emise »), comportement d'avant le lot.
2. Le test 72b-4 donne la raison directement au journal (passe sans le code) ; la preuve côté journal est 72b-1 et ventes-portee-1.
3. L'assertion sur la version ambiguë du test 72b-1 est sous condition.
4. Pas de test dédié pour une version sans date dans une autre entrée, ni pour deux versions ambiguës de TTC différents (la logique les couvre).
5. VERSION_BANQUE_ENTITE inchangée (même pratique qu'au lot 72a ; le n° du jeu change par son contenu).
6. Les comptes de l'essai réel viennent d'un script hors du dépôt (public).

Complément (fusion avec la recette) : le commit 4f55ce3d0f9704b83257404365abd5190d1314a5 met l'import de marquerSansDate sur sa propre ligne pour que la fusion soit automatique ; essais refaits (0cbac329ef631cc5f721fac72a2aac270d1dd684). Relecture à part de e58c844ebf7705234ce21f78cc8ff5311b7146d3..0cbac329ef631cc5f721fac72a2aac270d1dd684 : agent a4972023f3fb77ea7, « pro », 0 GRAVE, 0 MOYEN ; aucun changement de comportement.
