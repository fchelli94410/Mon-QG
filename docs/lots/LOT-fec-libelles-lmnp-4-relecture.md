Verdict : pro

Lot fec-libelles-lmnp-4 (étape 71, partie 2025) : libellés des comptes du FEC N-1 de la location meublée rangés dans un jeu à part « fec-libelles » lié au doc fec-v1 du même contenu, lus par la forme ; compte non_rattache repris (libelle-a-verifier) ; PCG d'abord pour attente et virement interne. Sociétés inchangées.

Base : 54a8f097195606258d87b6ea10d27fe1983e0658
Relu : 962e037bb0862a5f3328e6d873c895913976e9a6

Relecture 1 (agent aa0263df12f603963, sur 54a8f097..7d6096406b9f18be08a0860fad1bfe7e134626cd) : « pro », 0 GRAVE.
- MOYEN : dit nommé libelles-autre-fichier alors que la précision (k) de la fiche dit libelles-autre-contenu ; la fiche se contredit (cas réel « autre-fichier »). Gardé : nom du cas réel, essais mot pour mot ; le code compare bien les docs (contenu). Renommage possible dans un lot suivant.
- FAIBLE corrigés dans 15ecf0ef40989600be83a7481ab874f5489755c9 : « FEC seul » sans entité n'écrit plus de libellés (test) ; jeu fec-libelles introuvable derrière sa fin ne bloque plus le FEC (test) ; commentaire JSDoc de texteBrut remis à sa place ; test de l'autre version du lecteur ajouté.

Relecture 2 (agent ad7cc1252a063bdc1, lot entier 54a8f097..962e037b) : « pro », 0 GRAVE, 0 MOYEN.
- FAIBLE : même nom de dit ; jeu fec-libelles mal formé mais de même doc et fichier jamais refait (base abîmée seulement, rien de faux affiché : libelles-illisibles) ; « sans cabinet » et « ambigu » sortent avant toute lecture des libellés, non testés dans ce fichier ; « contenu-different » retéléchargé à chaque passage (voulu par la fiche, fichier de quelques centaines de lignes).
- Vérifié : un seul ajouter, fins en dernier ; doc recalculé comparé avant rangement ; forme FCI et CHELSY rejouée sur la base 54a8f097 = résultat figé du test ; aucune valeur déduite ni réelle ; 17 cas des essais mot pour mot ceux de la fiche ; fichiers ≤ 257 lignes ; tests verts.
