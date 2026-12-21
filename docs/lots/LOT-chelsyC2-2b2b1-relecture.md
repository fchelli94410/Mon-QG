Verdict : pro

Base : a068ca7612e767eed6c5be470e1b1daab10a570c
Relu : 619cf7ca89b30b98798d3ea0048d89ad258637c6

Lot Chelsy C2-2b2b-1, relu par l'agent indépendant a595355bf940299cd. Plan refaire-zero/chelsy/plan-c2-2b2b-1.md (v2, relu « pro »). Le plan 2b2b a eu 2 relectures « non » et a été découpé en 2b2b-1 (lecture serveur) et 2b2b-2 (schéma de l'outil).
Le lot permet à chercher_base de lire, pour la table liasse d'une entité, les cases du jeu liasse-appli-<e>.
GRAVE : aucun. 26 mutations faites, toutes détectées par les tests.
Vérifié :
- api/_compta_base.js fait 700 lignes ; lmnp, perso et l'absence de domaine vont toujours à la branche 2033-B.
- Le texte « coupe » des autres tables ne change pas.
- Les sommes valent null, y compris quand le jeu est absent ; la coupe se compare au max effectif.
- Aucun calcul de montant ; aucune valeur propre à l'utilisateur.
MOYEN, traité dans le sous-lot 2b2b-1b (fiche LOT-chelsyC2-2b2b1b, relu à part) : le filtre q cherchait une suite exacte de mots, alors que les autres tables acceptent tous les mots dans n'importe quel ordre.
FAIBLE :
- Limites de fraîcheur à compléter (journal refusé), fait en 2b2b-1b.
- Schéma de l'outil renvoyé à 2b2b-2.
