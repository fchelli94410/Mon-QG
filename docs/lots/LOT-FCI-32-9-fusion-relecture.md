Verdict : pro

Relecture indépendante de la fusion du lot FCI-32-9 avec la recette (fil Chelsy), lecture seule, 29/12/2026.
Base du lot : 8de3354809badf684511429b7620573347e0295f
Relu : c9ac67feb895843440c1f6dbbece02d34f2e7684 (parents 8fc7247dba5792852e4ebb42c683ea67476a487d et 7934d88ae62e41b779c1e7ca46424030b7be7cbb)

1. Fusion = fusion automatique hors conflits. `git merge-tree --write-tree` des deux parents donne l'arbre fe8d179b0f avec 2 conflits seulement (docs/PLAN-RECONSTRUCTION-AVANCEMENT.md, tests/classement-provisoire.test.js) ; `git diff` de cet arbre avec la fusion ne touche que ces 2 fichiers. 2 parents exactement. Aucun marqueur de conflit restant.

2. Conflits.
- tests/classement-provisoire.test.js : empreintes recalculées par moi, hors du test, avec un script qui refait les deux appels jeuBanqueEntite (FCI 2026 et 2025, mêmes lignes inventées, même date). Le script redonne à l'identique les clés affirmées par chaque parent (cd0d…/2440… côté 32-9, 4c02…/6f26… côté recette), puis sur la fusion 9bb39e48…7855 et 836bd857…131e : égales à celles écrites. La version banque-entite-16 est gardée ; les commentaires des deux côtés sont gardés.
- docs/PLAN-RECONSTRUCTION-AVANCEMENT.md : seules les trois lignes de marqueurs sont retirées ; les entrées FCI-32-8, FCI-32-9 et celles de la recette (portefeuille-1, chelsy-cc-sci-3, chelsy-pv-sci3-4, etc.) sont toutes présentes.

3. Comportement.
- Essai de /tmp/l329-essai rejoué (lecture seule, base en mémoire) sur le parent 32-9 et sur la fusion : sorties identiques octet pour octet, et égales à apres.json. Par rapport à avant.json : 12 lignes de loyer (famille 6) changent seulement de raison (texte de l'avenant rangé), statut « à prouver », aucune preuve ; contrôle annuel, compteurs, totaux, trimestres, hors champ, comparaison CA3, nœuds et causes (montants et dates) inchangés.
- Essai CHELSY rejoué : jeu classement identique hors version entre la recette et la fusion, et entre le parent 32-9 et la fusion ; aucune lecture de base, aucun avenant.
- config/classement-entites.json fusionné automatiquement : entrée « loyer » de 32-9 et entrée « portefeuille » de la recette présentes.
- Tests lancés sur la fusion (fichiers chelsy, journal, liasse, portefeuille, 78, classement, fci, tva, ca3, valider, annee-en-cours, frais-motif) : 2017 tests, 1997 réussis, 0 échec, 20 sautés (vraies données chiffrées : clé absente sur ce poste). Arbre de travail resté propre.

4. controle-lot (version de origin/main, comme recette.yml) : 1 seule erreur, le commit de fusion c9ac67fe « jamais relu », attendue avant ce rapport.

5. Valeurs réelles : la résolution des conflits n'ajoute que deux empreintes de test calculées sur des données inventées et un commentaire. Rien d'autre n'entre par la fusion que le code déjà relu « pro » de 32-8/32-9 et celui de la recette.

GRAVE : aucun.
MOYEN : aucun.
FAIBLE 1 : les 20 tests sur vraies données chiffrées n'ont pas tourné ici (clé absente) ; ils tourneront en recette.
FAIBLE 2 : npm test complet (eslint, tsc, autres suites) non relancé ici, seulement les fichiers touchés ; la recette le fera.
