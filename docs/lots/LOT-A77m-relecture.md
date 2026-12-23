Verdict : pro

Lot A77m : partage des échéances des prêts reportés, rendus ou payés en plusieurs débits (journal LMNP).
Base : 46bd21d21389a9ae04d5cc695a05cbb308efd488
Relu : 402cb8856f9c790d5b7a3f25eca13f15b7076222

Trois relectures indépendantes, en lecture seule, par des agents distincts de l'auteur du code :
1. agent a7fa415a8fa97901a sur base..eb7d9607d421c648c5ba85809cb50aefd0755e80 : « pro », 0 GRAVE, 3 MOYEN (différé d'un mois mixte non débité oublié ; avis d'expert-comptable à refaire sur le texte changé ; comparaison 1648 de config/fin-lmnp.json sans le sous-compte du prêt, sans effet tant que son solde est nul, reporté) et des FAIBLE (débit tardif citant une autre échéance, commentaires de configuration à neutraliser, texte de la paire neutre, fichier de référence de plus de 700 lignes) ; 336 tests ciblés à 0 échec.
2. agent ac974fd7c5b973966 sur eb7d9607d421c648c5ba85809cb50aefd0755e80..e53f46e00b1f1611721a6984a37cafddb097ba9f (corrections et fusion automatique de origin/recette, vérifiée par git merge-tree) : « pro », 0 GRAVE ; le MOYEN restant (avis de l'expert sur le texte actuel) est réglé par le commit suivant ; FAIBLE : plage « ECHE date A autre date » d'un exercice antérieur non refusée dans la fenêtre de retard (somme au centime toujours exigée).
3. agent a2c9b33afba656912 sur e53f46e00b1f1611721a6984a37cafddb097ba9f..402cb8856f9c790d5b7a3f25eca13f15b7076222 : « pro », 0 GRAVE, 0 MOYEN ; seuls relecteur et rapport de la règle changent, le rapport recopie la règle au caractère près.

Avis d'expert-comptable sur la règle lmnp-echeance-pret : agent aceda91800c91b70a, « pro » avec réserves (docs/lots/LOT-A77m-regle.md).

Corrigé pendant la relecture : différé hors du restant dû écrit au sous-compte 1648 du prêt dès qu'il augmente, même si l'échéance n'est pas débitée ; débit de la fenêtre de retard qui cite une autre échéance refusé ; textes de configuration neutres ; conditions de la paire neutre écrites dans la règle ; fichier de référence compacté.

Suite complète TZ=Europe/Paris npm test après fusion : 8425 tests, 4 échecs, tous d'environnement et présents aussi sur la base (polices et pdfjs absents du conteneur : compta-a-valider.test.js 3 tests, places-tickets.test.js 1 test). Dépôt public : montants de test inventés en centimes, aucune ville, aucun numéro de prêt ajouté au code ni aux tests.
