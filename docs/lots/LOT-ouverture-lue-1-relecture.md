Verdict : pro

# Relecture du lot ouverture-lue-1 (étape 66a)

Relecteur : agent ada2cb24772452e68, indépendant de l'auteur, lecture seule, 24/12/2026.
Base : 8a0f08988aaf667df350a81ed2909e220cb707af
Relu : fd34485d5109ca4363c345089efc16529146c8d9

GRAVE : aucun.

MOYEN
1. La fiche de lancement promettait un essai du lecteur sur les trois vraies ouvertures. Leurs lignes ont été contrôlées dans la base, mais leur empreinte n'a pas été recalculée : le lecteur n'a pas encore lu une vraie clé. À écrire « fait : false » dans la fiche de fin, et à faire avant 66b et 66c.

FAIBLE
1. Réglages « journaux » ou « tiers » absents : une exception sort au lieu de « reglage-illisible » (seulement si la config du dépôt est cassée).
2. « egal-depose » avec une raison dans la clé rend « repris du bilan déposé » ; le programme d'écriture ne produit pas ce cas.
3. Toute version du bon programme est acceptée, même future.
4. « non-controle » : les codes sont rendus dans « raisons », pas dans la raison des lignes.
5. Test « déséquilibrée » : il manque le cas « crédit des lignes faux, deux totaux rangés égaux au débit ». Le code est juste.
6. Pour 66c : l'extourne des intérêts courus est posée « prouve » en dur dans journal-entite.js ; « auxLib » sera vide.

Essayé : 19 tests sur 19 sur une copie ; 17 clés ou appels piégés, jamais « prouve », jamais de retour au FEC à partir de 2026, aucune ligne sur un arrêt ; 12 altérations du code, 11 vues par les tests ; empreintes, clés, versions et statuts identiques aux deux programmes d'écriture ; table « reprise » appliquée comme dans le journal des sociétés ; sortie compatible avec construireJournal.

« Aucune règle comptable changée » : vrai, aucun code n'importe le lecteur sauf son test. Aucune donnée réelle dans le diff. Non vérifié par le relecteur : les nombres de lignes annoncés sur les vraies clés.
