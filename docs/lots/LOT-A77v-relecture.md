Verdict : pro

Lot A77v (étape 77, validation commune des journaux, premier morceau) : comparaison d'un journal validé et d'un journal recalculé.

- Base : 0c0d73d121511ab5b217b5a5db9fc841435c2924
- Relu : 4f7b4333dc76f2d23df745b56f861d76359808e3
- Relecteurs : agent a5e70ee471f469e48 (0c0d73d1..9c8f5656, module et test) ; agent a9d6a6fff45d54171 (9c8f5656..4b8dda7f, ligne d'inventaire) ; agent a3b6e258d95f9abda (4b8dda7f..4f7b4333, essais des cas réels), indépendants de l'auteur, lecture seule
- Fichiers relus : docs/lancements/LOT-A77v.json, compta/faits/validation.js, tests/compta-lotA77v.test.js, config/inventaire.json

Rapport du relecteur (recopié) :

Le code fait ce que dit la fiche. Les 19 tests du lot passent. `journal.js` et les autres fichiers existants sont intacts. Le module fait 117 lignes. Je n'ai vu ni donnée réelle ni valeur déduite. La sortie ne contient aucun montant.

GRAVE : aucune.

MOYEN
1. Preuve de fin incomplète (`docs/lancements/LOT-A77v.json`, `preuve_de_fin`) : le module n'a pas tourné sur les 24 paires, seulement sur une, plus une réplique SQL. Les totaux diffèrent aussi de la référence. Les écarts se compensent bien (16 et 127, « identique » contre « preuve seule ») et collent à la règle « absent = null », mais je ne les ai pas vérifiés en base. À écrire tel quel dans `fin`, avec ce point en `fait: false` ou avec sa limite, sans dire « retrouvé exactement ».

FAIBLE
- `compta/faits/validation.js:96-97` : pour les sociétés (aucun champ `an`), l'option `an` seule ne détecte rien. Deux contenus d'exercices différents sont comparés sans erreur. C'est à traiter en V3, par exemple en comparant `an` aux dates lues.
- `:58` : la date `2025-13-99` est acceptée (seul le format est contrôlé).
- `:61` : `Number.isInteger` accepte 1e20 et 1e20+1, ensuite jugés identiques. `Number.isSafeInteger` serait plus sûr.
- `:82` : si deux lignes égales échangent preuve ou lettrage, la classe « preuve » est juste, mais `classerEcriture` rend `champs: []`.
- `:94` : `comparerJournaux(a, b, null)` plante au lieu de rendre une erreur.
- Pour V2 : une preuve retirée (« prouvé » vers « à prouver ») compte 0 correction. C'est conforme à la fiche, mais à décider explicitement.

Essais tentés sans casser le classement : source en double, avec espace ou `__proto__` ; trous dans les tableaux ; champ inconnu ; compte en nombre au lieu de texte et `aux: ""` (classés « comptable », donc prudent) ; recalcul vide (tout « disparu »).

Suite donnée par l'auteur : le MOYEN est écrit tel quel dans la fiche de fin (point en `fait: false`, avec sa limite) ; les FAIBLE sont reportés au lot V3 (branchement), aucun code changé après la relecture.

Complément (commit 4b8dda7f, après la suite complète : tests/inventaire.test.js exige l'inscription de tout fichier) : une ligne ajoutée à config/inventaire.json, « compta/faits/validation.js » : « moteur ». Rapport du 2e relecteur (recopié) :

Verdict : pro. HEAD (4b8dda7f) ne modifie que config/inventaire.json:555, une ligne ajoutée. La raison « moteur » convient : le module compare des journaux. JSON valide, ligne en ordre alphabétique. inventaire.test.js et compta-lotA77v.test.js : 37 tests, 37 réussis. GRAVE : aucun. MOYEN : aucun. FAIBLE : « a-brancher » serait plus exact tant que rien n'appelle le module (non bloquant ; reporté à V3, qui le branche).

Essais des cas réels (commit 4f7b4333, docs/essais/LOT-A77v.json, version essayée 4b8dda7f) : rapport du 3e relecteur (recopié) :

Verdict : pro. 4f7b4333 ne touche que docs/essais/LOT-A77v.json ; « code » = 4b8dda7f (son parent) ; 22 cas sur 22, mot pour mot. Les résultats concordent avec les assertions et le code. Tests : 37/37. Ni montant réel ni nom ou compte de personne. Les chiffres réels sont présentés comme mesures SQL ou d'une seule paire, pas comme résultat du module sur les 24 paires. GRAVE : aucun. MOYEN (pour la fiche de fin) : preuve_de_fin exige les 24 paires dans la fonction ; à faire ou à déclarer non fait avec la raison. FAIBLE : cas 4, « champs [lignes] » testé seulement pour le montant (le compte vérifie la source) ; cas 3, lettrage posé sur une ligne 606300, pas 401.

Suite donnée : le point est déclaré non fait dans la fiche de fin, avec sa raison ; les deux FAIBLE sont des précisions d'essai, reportées à V3.
