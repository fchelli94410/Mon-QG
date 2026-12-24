Verdict : pro

Lot chelsy-cause-case-2, relecture indépendante du code (agent a573a7152a3dede8e, neuf : n'a écrit ni le lot, ni la fiche, ni l'avis avant code).
Base : 7d43366daf12fa1d2bb076eae6394d44ab861de2
Relu : 467c69deb1a7b2240066ed01e933fa0eb96247ae

causeEcartCase (compta/faits/liasse-entite.js) reprend toutes les conditions de comparer pour la cause d'une ligne (si_od, gl_nul, garde_exacte, solde_imprime, prouve_comptes) et les rend plus strictes : montants entiers, si_od vide ou null refusé, cause sans od bornée par la garde ou par le solde imprimé avec gl_nul, un même montant lu pour une seule ligne de la case. Jamais d'exception (rend null). Signes, préfixes d'OD sans double comptage, compte appli vide : sans défaut. node --test sur tests/chelsy-cause-case-2.test.js et tests/chelsy-cause-case.test.js : 23 réussis, 0 échec, aucune régression. Aucune valeur réelle.

GRAVE : aucun.
MOYEN (reporté à un lot suivant) : les pièges passent par comparer, qui refuse déjà ; sept mutations des contrôles propres à la liasse (égalité et nullité de la garde, solde_imprime, prouve_comptes, autre statut du notaire à prouver, gl_nul, écart de la ligne) laissent les tests verts ; vérifié à la main que la liasse refuse seule (garde fausse, 678 à prouver). Ajouter des tests qui isolent ces contrôles (comparaison rangée à la main). solde_imprime jamais testé dans un cas avec cause.
FAIBLE : notaireLu prend le premier statut aux montants entiers (comparer : le premier prouvé) ; sans effet, la ligne rangée « explique » est exigée. Cinq tests de version changés (et non trois) : nommés dans la fiche de fin.
