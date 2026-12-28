Verdict : pro

Base : 7b3e166ce3ef4932c18a5d580c5ed31a995d8442
Relu : d097d80f5c3f6a93aa6fb52ad5cd31d1293dc7f1

Quatre relectures de tout le lot, par quatre agents neufs qui n'ont pas écrit le code.

1. Agent a94984e5625fe3f5e, sur 3b69fff596d64a72b1df6c0d2c95f79be9f521e8 : « non », 1 grave (débit au compte d'attente ou rendu qui prouvait un 408), 4 moyens, 3 faibles. Corrigés, avec un essai pour le grave et pour les moyens.
2. Agent a7df85d6be4db7946, sur 13d550037d3492a1815903b5e57c7337955a5e2d : « non », 2 graves (un 408 répondait à plusieurs dettes ; facture reportée ou achat de carte ancien qui prouvait encore un 408), 1 moyen, 2 faibles. Graves et faibles corrigés ; le moyen est dit plus bas.
3. Agent ad3d2543f4adb94f8, sur 81109b38887cbe5fab33a7db15e537defcfb8a3b : « non », 1 grave (une dette au paiement non sûr prenait la place d'une dette payée face aux 408), 1 faible. Grave corrigé, avec un essai.
4. Agent ab4253ececfdbaaa5, sur le commit relu : « pro », 0 grave, 1 moyen, 2 faibles.

Vérifié par la quatrième : tirage au hasard de vingt mille mondes inventés sur le vrai code, jamais plus de dettes à départager que le total des 408, jamais une dette payée évincée, jamais une ligne dite prouvée ; pannes de la fiche ; règle comptable inchangée ; aucune donnée personnelle. Vraies lignes rejouées hors ligne par l'auteur, pas par les relecteurs : une seule ligne change l'année suivante, aucune l'année fermée.

Restent, dits :
- moyen : 408 dont le journal refuse l'extourne (à-nouveaux refusés) et paiement non sûr : la ligne reste en charge, « à prouver », au lieu du compte d'attente ; le journal ne peut pas être validé dans ce cas ; à corriger au prochain lot ;
- 408 payé par une ligne reliée à une pièce : reste « à départager », repli prudent ;
- deux dettes non sûres du même montant pour un seul 408 : les deux lignes au compte d'attente, la liste en dit une « à départager » ;
- trois garde-fous sans essai propre (ordre par montant égal, exclusion des paiements, filtre final) ;
- débit dont la ligne de banque est illisible : prouve encore un 408 ; le journal le signale déjà et n'est pas validable.
