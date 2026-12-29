Verdict : pro

Base : 65c677cf7bca908f4b1181ca32d2af2e9b202c3e
Relu : 5fc76ad2e49dc25cf740c7f543f862635170e4bc

Trois relectures par trois agents neufs qui n'ont pas écrit le code, « pro » à chaque fois, 0 grave. Les moyens des deux premières sont corrigés avant l'envoi :
- première (a93adebcf9484da70), jusqu'à 17389140eba3370a68a315154d3c04d430cc100e : 3 moyens (exceptions trop larges quand une autre dépense du même montant précède le crédit ; délai et refus en chaîne sans essai), corrigés ;
- deuxième (a07a1e1196299a5a8), jusqu'à ddb72dc4b8fb59a54c0667fa697a36916f1087b2 : 1 moyen (une dépense de banque sans classement n'arrêtait pas la paire), corrigé avec son essai ;
- troisième (a465a66f7940d6a6b), sur le code final : 1 moyen et 3 faibles, dits ci-dessous.

Vérifié par les relecteurs : environ quinze mille journaux inventés au hasard identiques hors paires voulues ; et presque autant avec lignes reliées, jamais une charge en trop, une ligne perdue ni une jambe seule ; sans liste, journal identique à celui de la base hors numéro de version ; plus de 80 changements volontaires du code, presque tous vus par les essais ; règle identique au texte relu ; aucune donnée réelle.

Restent, dits :
- moyen : un achat par carte sans date d'achat lisible, prélevé après le crédit, n'arrête pas une paire. Rien n'est déduit, la paire reste à prouver. Contrôlé par l'auteur sur la banque de 2025 : aucun autre débit du montant des crédits listés. À refuser par le code au prochain lot ;
- faible : une ligne de banque illisible, ou l'achat d'une carte au détail incohérent, n'arrête pas une paire ; le journal le signale déjà par une raison bloquante ;
- faible : le code excepte toute ligne de type interne, le texte dit « virements entre comptes suivis » ; sans effet sur les charges ;
- faible : dépense de l'exercice précédent remboursée en janvier et période imprimée sur la pièce non vues ; refus lus dans le journal rangé, pas à l'écran ;
- faible : la fiche de lancement dit 24 factures ; il y en a 23, pour 19 dépenses (erreur de compte dans la fiche, figée).
Non vérifié par les relecteurs : la liste en base et les papiers réels, lus par l'auteur ; la suite complète, lancée par l'auteur.
