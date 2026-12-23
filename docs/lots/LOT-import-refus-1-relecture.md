Verdict : pro

Lot import-refus-1 (l'import de l'ancien Word n'efface plus les refus), relu de c6600e9135a1970d9e7099b956acbdc15c98d69e à f2aa1a5ca1fa8ea48d4c652c974f6ef5c82c2d4f.
Relecteur : agent indépendant (sonnet), en lecture seule, aucun mot de passe lu, aucun site ouvert. Quatre relectures :
1. 5ea82ee1, « pro » : 0 GRAVE, 2 MOYEN (fichiers du Bureau qui lancent encore l'ancien import ; test qui ne voyait pas l'ancien défaut), 4 FAIBLE.
2. 7acc03fb, « non » : 1 GRAVE (D481 disait les fichiers du Bureau corrigés, faux : ce sont d'anciennes copies), 1 MOYEN (trois autres fichiers à double-cliquer ne trouvaient plus le dossier).
3. 6a28a8ca, « pro » : corrigés ; 1 MOYEN (installeur du veilleur).
4. f2aa1a5c, « pro » : corrigé.

Exécuté par le relecteur : tests du lot ; script d'import avec un coffre factice (une ligne, mélange, à la main, case pas lue) ; test relancé avec l'ancien effacement remis, il échoue ; fichiers du Bureau et tâches Windows lus.
Seulement lu par lui : la lecture d'une case sur une vraie erreur de Windows.

GRAVE : aucun. MOYEN : aucun.
FAIBLE, restants et connus :
- sur un ordinateur sans Windows (recette GitHub), la partie « vrai coffre » du test est sautée ; elle a tourné sur le PC ;
- le test des fichiers à double-cliquer lit le dépôt, pas le Bureau : les anciennes copies du Bureau restent à remplacer après la mise en ligne, copie des robots à jour d'abord, avec l'accord de Franck.
