Verdict : pro

Base : 6d1659f561ae0db8ec7e862d0b2862be4f5bbbb8
Relu : c5a656725ec0f9042070e0227c8aff57002a1778

Trois relectures indépendantes du code (aaf5b2b4fca21d8d0, ae56f9d46ebd50410, a52c17c9c7d1e497b), toutes « pro », 0 grave.

- 1re (jusqu'à a48bab84) : environ 98 000 noms bizarres essayés sur un PostgreSQL jetable, 22 mutations. Remarques corrigées : une condition par nom vérifiée par un test, demi-caractère isolé dans un nom (arrêtait tout l'import, défaut antérieur), petits mots et entités, mots en « ~ », compteur « pas_cherches » au journal.
- 2e (jusqu'à e790936b) : environ 25 500 noms, 0 condition vide, 0 nom manqué par sa propre condition ; 19 mutations attrapées sur 20. La 20e (garde du demi-caractère) est maintenant attrapée.
- 3e (dernier commit, tests seulement) : garde retirée = 2 tests en échec ; 21 tests, 0 échec.

Non vérifié avant la mise en ligne : l'adresse exacte sur la vraie API et la durée sur les vrais lots ; c'est le contrôle en ligne. Un refus laisserait les textes gardés, aucun perdu.
Faible : la fiche de lancement n'annonçait pas .github/workflows/memoire.yml (un compteur ajouté au journal, un nombre seulement).
