Verdict : pro

Base : 9d24002b8d65d7dc0bd938605dbebc87b5e3b2fb
Relu : 76d5a3ff8c97ad965120e5eafee1edac6ce232e8

Trois relectures par des agents neufs qui n'ont pas écrit le code.

1. Agent ab8f861c84d03b13b, sur f1b4805cf7f869aa2089b057fa505891dc135ac7 : « non », 1 grave (nom court du vendeur retiré), 6 moyens (nom dans le motif, copies aux vendeurs différents, rejet dit remboursé, remboursement partiel, deux pièces pour un débit, pièce qui contredit). Corrigés, avec un essai chacun.
2. Agent a960eaf74f41ec203, sur 63b31c4fef1e92c864909eb4e88aa4a576e72013, tout le lot : « pro », 0 grave, 2 moyens (motif écrit autrement, essais des papiers nommés). Corrigés.
3. Agent a928e34cef877b2bf, sur la suite seulement, jusqu'au commit relu : « pro », 0 grave, 1 moyen, 2 faibles.

Vérifié : dettes-cloture.js garde son comportement ; aucune écriture comptable ; vraies lignes rejouées hors ligne sur le code relu : 192 factures listées, 124 payées, 3 payées l'année suivante, 0 non payée, 65 à prouver, chacune avec son papier ; aucune facture payée n'a changé d'état.

Restent, dits :
- nom du vendeur seulement dans un motif écrit d'une autre façon (« OBJET: », motif sans deux-points ou sans séparateur) : pris pour le bénéficiaire ; aucune des trois factures payées l'année suivante n'est dans ce cas ;
- remise ou acompte dit en toutes lettres sur la pièce sans mot connu : non vu ;
- remboursement partiel sans mot de remboursement : non vu ;
- commission retenue par une plateforme : « à prouver » avec son papier, l'état « retenue » est mis de côté après deux refus.
