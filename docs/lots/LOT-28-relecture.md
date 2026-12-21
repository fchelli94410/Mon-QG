Verdict : pro

Lot 28 (liasse 2033-B depuis le journal, jugée sur la liasse déposée), relu par des agents indépendants de l'auteur.
Base : 6bb30e7e41d3a8fce66fb533cdc366ed786f0d72
Relu : 75d60947572307515d23cc5c9933ff6292baa0c1

Méthode : 3 relectures (a9c25d2568fca8c7c non, a7f0be3b491d48142 non, ae2c5286bbb9a5a32 pro) ; texte dans /mnt/project-files/cause-profonde/etape-6/methode-liasse-lot28.md.
Code : relecture 1 ab376876311a113d6 « non » (2 GRAVE : source de l'étape 3 prouvée sans jeu complet égal au FEC ; juge sans accusé de dépôt sans effet sur le statut ; MOYEN : plaquette plus récente, périmé sans juge, cases fiscales hors FEC calculées, lecture de colonnes) ; tout corrigé au commit 75d60947 avec un test chacun.
Relecture 2 a5086c8c9ce8b411a « pro », 0 GRAVE. MOYEN restants, pour le lot suivant (aucun ne rend « prouvée » une case qui ne l'est pas : ils laissent des cases « à prouver » ou « juge-a-verifier ») :
1. gérants sans champ « comparaison » : jamais prouvés, raison à corriger (réutiliser complet de lignesGerant / lignesPlateforme) ;
2. calcul de etatSources sans test de câblage dédié ;
3. jeux des sources non gardés dans base-liasse ni contrôlés pour la péremption ;
4. accusé de dépôt : à lire comme pièce (chemin + empreinte) plutôt qu'une chaîne de config.
MINEUR : case de 2e colonne vide prend un nombre N-1 ; commentaire d'en-tête ; cause « différence » sous juge-a-verifier ; chemin du juge contient un nom (déjà présent dans config/lmnp.json).
Tests : tests/compta-lot28.test.js (23), compta-base, compta-intermediaires, cartographie ; npm test complet sur 75d60947 : 5 138 tests, 0 échec (04:55 → 05:02 UTC).
