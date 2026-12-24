Verdict : pro

Base : 7d43366daf12fa1d2bb076eae6394d44ab861de2
Relu : 9c5e984d77ce2418ad8437d861eb096ec595580b

Quatre lectures, par quatre agents qui n'ont pas écrit le code :
1. agent ac58f124401b50a35, première version (6ad8e1a8) : non, 1 grave, 2 moyens, 4 faibles. Grave : une ligne de l'autre profil sans date de fin lisible était oubliée en silence. Moyens : une donnée abîmée d'une plateforme effaçait les écritures Booking ; deux factures de même numéro et même total étaient fondues en une. Tous corrigés, les faibles aussi, chacun avec son essai.
2. agent ab4d7ccee62d45ef8, version corrigée : pro, 0 grave, 0 moyen, 5 faibles. Corrections vérifiées ; écritures Booking identiques sur 150 combinaisons inventées, comparées au module de la base ; cas recopiés mot pour mot ; aucune donnée personnelle trouvée ; conflit de fusion bien réglé.
3. agent add1aa43b7f5791bf, réunion avec le lot ouverture-lmnp-1 (deux conflits de version réglés à la main) : pro, 0 grave ; code du lot identique à celui relu, seule la version du branchement change (30).
4. agent a5e7c4be4ef2e6c4c, réunion avec les lots A77n3, ouverture-lmnp-2 et prets-credit-tiers-1 : pro, 0 grave, 0 moyen ; rien de perdu, versions 32 (branchement) et 9 (plateformes).

Faibles, laissés :
- autre profil, type de ligne qui n'imprime jamais de frais, avec des frais illisibles : ignoré ;
- réservation à 0 de frais dans l'export mais facture avec TVA rangée : ignorée, la TVA étant facturée ;
- nom du loueur cherché à l'intérieur du nom imprimé (règle d'avant le lot) ;
- texte revenu vide de la base : pas compté, la réservation reste « à fournir » ;
- jeu des nuits : séjour sans dates, ou parti le 1er janvier, absent du jeu (règle d'avant le lot).

Non vérifié par les relecteurs : les vraies données (contrôle de l'auteur, hors dépôt), la suite complète (lancée par l'auteur), la durée de lecture en base, le résultat en ligne.
