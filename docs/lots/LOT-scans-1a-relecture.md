Verdict : pro

Base : a0a18c728adee868f1c299f5a6c60c322e47baa7
Relu : 8e74a0cef9b10df328da07dcf736039443df3d4f (relecture complète à 1ee705fc1f6c83a3845254a2ba624c2caa19affc, puis relecture de la seule différence par un autre agent indépendant : « pro », commentaires et mise en forme, mêmes 20 paquets et mêmes empreintes)

Relecteur : agent indépendant Sonnet, lecture seule, exemples inventés et exécutés. 0 GRAVE, 4 MOYEN, 6 FAIBLE.
Historique : le lot « scans-1 » (choix automatique du total et de la date) a reçu deux « non » ; il a été découpé. Celui-ci ne choisit rien : il retrouve, ou non, une pièce déjà notée.

MOYEN (reportés au lot suivant)
- M1 : scan penché de 1,5° ou plus : lignes décalées, le montant des espèces données ou rendues peut tomber sur la ligne du total (lignesDesMots).
- M2 : libellés encore acceptés comme lignes de total : TVA écrite avant « montant », « remise totale », « HTVA », ancien ou nouveau solde, carte cadeau, montant donné, total de litres, prix au litre ; total négatif ; quantité collée au montant.
- M3 : dates encore acceptées : exigibilité, « payable le », « à régler pour le », « sera débité le », facture précédente, « expédié le ».
- M4 : le branchement dans classement.mjs et pieces-classement.mjs, l'empreinte à la relecture et le recalcul des liens ne sont pas couverts par un test (corrects à la lecture).
Aucun de ces cas ne donne une preuve fausse sans que la première lecture se soit d'abord trompée de la même façon ; la règle déjà en place (montant et date n'importe où dans le texte) les accepte aussi ; la banque juge ensuite le paiement.

FAIBLE : page illisible rangée sans nouvel essai avant la prochaine version ; second lecteur absent = pas de rejugement ce jour-là ; index à jour (corrigé avec ce rapport) ; version trop large ; prudence sur « dont » et « échange » ; course très étroite avec noter_pieces.

Contrôlé : 24 tests sur 24 ; installation des paquets par empreinte ; bout en bout sur PDF inventés ; environ 4 s par page ; texte-piece jamais réécrit ; schéma fermé et op réservée au robot ; secrets masqués ; journal sans montant ni nom ; aucune variable du robot transmise à Python.
Non contrôlé : mesure sur les vrais scans, durée sur le robot réel, production.
