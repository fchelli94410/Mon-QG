Verdict : pro

Lot fin-annee-familles-1 (30/12/2026) : relecture indépendante, en lecture seule, par l'agent ab5b2f36f4ba66fed (expert-comptable et développeur), qui n'a pas écrit le code.

- base : c3118b77ffd1958d8c4dfd4fe9b2c9132023d1aa
- relu : 52c28dfbfe88dc1b4255a197029ff7e0628893de

Objet : la raison « exports-non-cites-non-lus » des familles produits-constates-avance et versements-en-transit ne se lève que si exportsDesSejours (compta/preuves/sejours-a-recevoir.js) rend { lu: true, non_cites: [] } : documents des jeux d'export nommés par le jeu « nuits » tous lus et cités par ses séjours.

Lancé par le relecteur :
- 98 fichiers de tests qui importent journal-fin-annee, sejours-a-recevoir, fin-lmnp, journal-validable ou forme-journaux : 1 600 réussis, 0 échec (72c-7 sauté : vrai jeu absent du poste, sans lien avec le lot).
- compta-lotA24b et fin-annee-familles-1 : 29 réussis, 0 échec.
- controle-lot --fiche : fiche complète, commitée seule (cc3f3ec85), inchangée ensuite.
- Essais : les 12 cas recopiés mot pour mot (cas et attendu, comparés par script).
- Mutations dans une copie à part (garde « plateforme sans jeu », garde « document sans clé », non_cites vide, lu === true, document non cité jamais ajouté) : chacune fait échouer au moins un test.

Points vérifiés :
1. Chaque cas de la fiche a son test ; la raison a des cas où elle bloque (2, 3, 4, 7, 9) et où elle se lève (1, 5, 6).
2. Levée sûre : documents cités et lus tirés de la même fonction (docsCites) ; faitsDuDoc lève une erreur au plafond, jamais de lecture partielle ; lignesDe et versementsRecents parcourent toutes les lignes d'un document lu ; les cas limites (doublon, export abritel suivant, autre version de lecteur) gardent la raison.
3. Comportement d'avant gardé : refactor de lireFaitsSejours équivalent, compta-lotA24b vert.
4. Fraîcheur : clé du jeu « nuits » = empreinte de son contenu, entrees compris ; version sejours-a-recevoir dans sources.versions ; panne = nuits_jeu « non-lu » (cas 11).
5. Aucune valeur déduite : documents non cités nommés, montant null.
6. Aucun effet sur journal-validable ni forme-journaux ; seules les versions montent (journal-fin-annee-11, sejours-a-recevoir-4).
7. Aucune valeur réelle dans le diff.

Remarques : aucune GRAVE.
- MOYEN : le jeu « nuits » ne lit que le premier document airbnb, et deux exports abritel distinct peuvent n'être cités qu'en partie : la raison peut rester posée sur les vraies données. Sûr ; à regarder au contrôle en ligne.
- FAIBLE : entrees.airbnb absent (undefined) non testé à part.
- FAIBLE : jeu « nuits » sans aucun bien et jeux vides = raison levée (aucun export attendu).
- FAIBLE : élément de non_cites non objet nommé « ? ».
