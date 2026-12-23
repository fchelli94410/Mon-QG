Verdict : pro

Lot e48-carte-3 (carte « cases prouvées » : liste d'abord, écritures d'une case au clic, cases à prouver dépliables, valeur sur la ligne, raisons sans empreinte).
Relecteur : agent sonnet indépendant ae7d454a48d677c50, lecture seule, différent de l'auteur.
Base : 75185b55effb15b4cc96eae4b731344f404e11a0
Relu : 5ced8b6cd51004cc263f6c393832e64936a1fd9b

`tests/e48-carte` + `e48-calc` : 18/18 (lancés par le relecteur). `npm test` et tests d'écran non lancés par le relecteur. Aucun fichier modifié ; `recette.yml` non touché ; aucune valeur réelle dans le code ni les tests.

GRAVE : aucun.

Vérifié à la lecture
- États et compteurs inchangés : seule la liste d'écritures des cases non justes est ajoutée (`preuve-case.js:76`).
- Pas de boucle au redessin ; réponse tardive rangée sous sa société, son année et son jeu.
- `faitsMemo` ne casse rien.
- Libellés et raisons échappés ; euros non divisés par 100.
- `compta.html ?v=` et `sw.js VERSION` montés.

MOYEN
1. `tests/e48-carte.test.js:97` : « jeu lu une fois » ne prouve rien : `liasseEntite` est factice (`:41`) et ne lit pas `faits` ; `lus` vaudrait 2 même sans `faitsMemo`. Ne pas citer cette preuve dans `fin` (à refaire avec le vrai `chercherLiasseEntite`).
2. `public/compta.js:120-131` : `lireCase` et l'écoute `toggle` testées seulement par expression régulière sur la source ; une seule lecture, pas de boucle, réponse tardive, 401 et réponse illisible non exécutés : l'écrire ainsi dans `fin`.
3. e) non prouvé : la réponse rétrécit et le journal n'est lu qu'une fois, mais toutes les fiches `doc:` sont encore lues (`_compta_cases_prouvees.js:124`), et à chaque clic. Ne pas dire « fini » avant la mesure en ligne sur FCI.

FAIBLE
- `_compta_cases_prouvees.js:40` : toute suite de 16 chiffres ou plus (référence, IBAN) devient « … » dans une raison.
- `:38` : un point final collé à un jeton `doc:` entre dans le nom du lecteur ; le nom du fichier ne serait alors pas trouvé.
- `compta.js:128-135` : à la réouverture après erreur, l'ancienne erreur reste affichée jusqu'à la réponse.
- Montant négatif (cas de la fiche) sans test.
- Maquette : sa ligne de case n'avait pas de montant ; l'ajout répond à c), même dessin sinon d'après le code (pas de capture d'écran faite).
