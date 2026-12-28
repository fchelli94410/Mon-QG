Verdict : pro

Lot attente-raisons-1 (étape 77, point 1) : raisons du compte d'attente coupées selon la cause rangée de chaque ligne.
Plage relue : 217a96800f43ccd88eca2c0b0199b7b2195dd545..57eebb1e98cb03a783776f620d52af703eea1a05 (base 217a96800f43ccd88eca2c0b0199b7b2195dd545, relu 57eebb1e98cb03a783776f620d52af703eea1a05). Relecteur : agent a5bd29d5e8c868153, neuf, lecture seule. Relu final : 2d2e15ef9a0832b04acf0ac6069004924b99a2b5 (base 217a96800f43ccd88eca2c0b0199b7b2195dd545) : après 57eebb1e, seuls docs/essais (cas ramenés aux 16 de la fiche, mot pour mot) et docs/lots changent ; vérifié « pro » par l'agent ac1b7a2e379280058 (aucun fichier de code changé, essais vrais, 108 tests réussis).

Avant lui, l'agent a61d0160d84a695f6 avait relu la plage jusqu'à 775b4a147d3466ae782260782ccbd9ddd0a6e9a6 : « pro », 0 GRAVE, 1 MOYEN (ordre : le choix passait avant la source hors banque, les causes papier mêlées et les juges contradictoires, contre le point 1 de la fiche). Corrigé par deux commits (essai vu en échec, puis code), essais refaits, puis relecture neuve de toute la plage ci-dessous.

Vérifications du relecteur a5bd29d5e8c868153 :
- Tests attente-raisons-1, journal-corrections, journal-validable, lmnp-attente-en-face-1, intermediaires-papier-1 : 108 réussis, 0 échec. Voisins : aucun échec nouveau (les 23 échecs vus existent à l'identique sur la base : compta-lotA77g1, ouverture-source-branche, chelsy-c2-2b2b-chercher, compta-forme-chelsy-c2, réglages privés absents du poste).
- eslint sans erreur ; journal-validable.js 266 lignes, journal-corrections.js 298 (limite 700).
- Fusion 4e57fa39 avec intermediaires-papier-1 : arbre égal à la fusion automatique (git merge-tree) ; les deux lots touchent jugerJournal à des endroits indépendants et restent justes ensemble.
- 321 combinaisons de valeurs abîmées (recherche, causes, débit, source, journal) : aucune exception, validable jamais vrai, jamais une ligne en attente.
- Ordre conforme à la fiche : code (statut, causes, liste fermée, montant illisible, source hors banque, causes papier mêlées, juges contradictoires) puis choix, recherche, papier. Listes fermées égales aux 19 codes de config/causes.json (testé). « Recherche faite » stricte et cohérente avec le robot (pieces-classement.mjs:184). Lien source / « source# » juste. validable faux dès qu'une ligne est en attente ; pret seulement sans raison et avec des lignes en attente. Société inchangée. journal-corrections transmet en_attente et pret. Tests changés non affaiblis. Essais vrais. Aucune valeur réelle ni déduite.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : commentaire journal-validable.js:19 imprécis (« absent des listes choix et papier ») ; recherche illisible testée sous une seule forme ; fiche de fin : écrire les limites (année non portée par la recherche, empreinte de ligne non comparée, juge non branché) et dire si une règle comptable est en jeu.
