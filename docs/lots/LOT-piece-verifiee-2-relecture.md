Verdict : pro

Base : c9ea2da49f0576ff8a646611922ecac20907f0b8
Relu : 4ef6cf484482e77b05ed985f35c2634e3ca2e4d0

Deux lectures, par deux agents neufs qui n'ont pas écrit le code, 0 grave et 0 moyen à chaque fois :
- agent ac1b0b295fd6aa0b3, « pro » sur la version d5adbc9d ;
- agent a74935fa860b76212, « pro » sur la version relue ci-dessus, après la remise de liasse.js comme avant et la fusion de la recette.

Pourquoi une deuxième : la suite complète a montré que toucher liasse.js change la version du juge des liasses. Le fichier est remis tel quel, avec une exception écrite.

Vérifié : équivalences relues une à une (null, types, ordre, courts-circuits) ; fusions égales à la fusion automatique ; aucun import circulaire ; aucun endroit oublié, raisons des exceptions justes ; journaux de la comparaison recomptés, 0 différence une fois triés, les 20 erreurs volontaires vues ; les trois pannes adaptées de tests/regles-choix.json rejouées.

Faibles, laissés :
- 20 endroits branchés : 19 dans la table des combinaisons, plus classement-verdicts.js essayé à part ; la fiche d'essais dit 19 ;
- la comparaison rejoue au plus 400 appels par fonction et par fichier d'essais, et l'écriture d'une réponse de l'utilisateur est comparée sur les appels réels seulement ;
- l'essai anti-copie serait trompé par un nom de champ composé de morceaux ; aucun cas aujourd'hui.

Non vérifié par les relecteurs : la suite complète (lancée par l'auteur, 0 échec), le résultat en ligne.
