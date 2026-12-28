Verdict : pro

Base : dfc096219ade02e27b150acf903713d3fd42fc71
Relu : 4969ee3ccb96c9e4cd148610296d814d532f1384

Deux relectures de tout le lot, puis une de sa réunion avec le lot causes-prets-1, par trois agents neufs qui n'ont pas écrit le code.

1. Agent a51016f2f5595d5fe, sur 7e1cf166744744a2d885bfc5fc00926dcf751523 : « pro », 0 grave, 3 moyens, des faibles. Moyens : papier sans nature caché par une copie datée d'une autre année ; code dû au calcul caché par un chèque au même montant, un appel de fonds ou une plateforme ; clé en double quand le même fichier est rangé dans les deux années. Tous corrigés, avec les contradictions acceptées par la validation et les essais manquants.
2. Agent afc67692df49529a2, sur b4f1ca3b5c7f7aa31fa450424b935516fa278ae9 : « pro », 0 grave, 1 moyen, 4 faibles. Quatorze mutations, toutes vues.
3. Agent afcc84381926e0310, sur le commit relu, pour la réunion (parents ef94f7ed6 et 5cc479c22) : « pro », 0 grave, 0 moyen, 5 faibles. Rien de perdu ; les causes de prêt s'ajoutent sans rien écraser ; les empreintes de causes-prets-1 repassent, le champ neuf « listes.factures » mis à part.

Vérifié : une facture impayée ou payée l'année suivante sans dette bloque ; liste ratée, trop longue ou qui lève, le journal s'écrit avec l'ancienne raison ; « déjà calculé » dépend du contenu, du délai et des versions, jamais de la date seule ; écritures et balance identiques avec et sans la liste ; calcul des paiements reportés identique à l'ancien ; aucun essai affaibli ; aucune donnée personnelle ni montant réel. Les vraies factures de l'année fermée ont été rejouées hors ligne par l'auteur, pas par les relecteurs.

Restent, dits, pour un prochain lot :
- moyen (règle de factures-etat-1, en ligne) : un prélèvement imprimé plus petit que la facture (mensualité) la dit « payée » ; le reste dû n'est pas demandé ; la ligne reliée part en attente dans le journal, sauf si une règle fixe la classe ;
- faible : copies différentes, date, devise ou montant non lus sont dits avant « sans lien » : à prouver au lieu de « non lues », la validation reste refusée ;
- faible : l'essai de l'op et celui des options de liens lisent le texte du code ;
- faible : à l'écran, la phrase « factures payées après le 31/12 » sert aussi pour les factures jamais payées ;
- faible : aucun essai ne croise une échéance de prêt et une dette du même montant (joué à la main par le relecteur, juste).

Après cette réunion, le journal porte la version journal-lmnp-29 : le contrôle en ligne de causes-prets-1, qui annonce 27, est à lire avec 29.
