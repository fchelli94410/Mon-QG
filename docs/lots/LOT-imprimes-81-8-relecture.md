Verdict : pro

Lot imprimes-81-8 : relecture indépendante (développeur, neuf sur le lot), en lecture seule.
base : 217a96800f43ccd88eca2c0b0199b7b2195dd545
relu : 0d8df504b78b41ab16d469b60a5da9ffd3cb4780
Plage lue : `git diff 217a96800f43ccd88eca2c0b0199b7b2195dd545..0d8df504b78b41ab16d469b60a5da9ffd3cb4780` (api/_avant_depot.js, api/_config.js, api/_feuille.js, api/_perso.js, config/imprimes-2026.json, tests/imprimes-81-8.test.js, tests/imprimes-81.test.js, tests/vercel-embarque.test.js), avec la fiche docs/lancements/LOT-imprimes-81-8.json et les essais docs/essais/LOT-imprimes-81-8.json.

## Essais faits
- Tests touchés, `node --test` (avant-depot, declaration-controles, feuille-societes, feuille, imprimes-2026, imprimes-81-8, imprimes-81, independance, plan-b, valeurs-en-dur, vercel-embarque) : 82 réussis, 0 échec, 6 sautés (clé des vraies données absente sur ce poste, ils tournent en recette).
- Suite complète `node --test tests/*.test.js` sur une copie dans /tmp : 11 036 réussis, 0 échec, 252 sautés (même raison).
- Embarquement vérifié avec @vercel/nft 1.11.23 (installé dans /tmp, hors dépôt) : à `relu`, api/home.js, api/mcp.js et api/compta.js embarquent les 77 fichiers de config/, dont imprimes-2026.json et mesures-2026.json ; à `base` : 63, 57 et 58 fichiers, sans ces deux-là.
- 16 pannes injectées sur des copies sous /tmp (jamais dans /tmp/i818). 14 sont vues par au moins un test : retirer `imp.length === 0` de signable ; « avant/erreur/hors » qui ne bloquent plus ; « paru… » qui débloque ; écran qui rend null sur une config absente ; route _perso.js sans `imprimes` ; etatDeLAnnee retiré ; lecture illisible prise pour un objet vide ; 403 qui reconnaît aussi 4030 ; `<=` au lieu de `<` sur l'année ; contrôle du millésime retiré ; contrôle « illisible » retiré ; listes_etape_81 retiré du foyer ; points passés en orange. Deux ne sont pas vues (MOYEN 1 et 2 ci-dessous).

## Points jugés
1. Feuille 2026 signable avec un imprimé non « paru, relu » ? Non. construireFeuille (api/_feuille.js:100) lit la config par défaut (`imprimes = imprimesLus(an)`) ; les 4 appelants (api/_signature.js:30 perso déposée, :50 perso préparée, api/_lmnp.js:884, api/_liasse_is.js:350) ne passent pas `imprimes`, donc la règle s'applique toujours. Un `undefined` passé de façon explicite reprend aussi la lecture par défaut ; `null` bloque. signerDeclaration recalcule la feuille côté serveur, et signer() refuse si signable est faux. Les deux perso passent par le test en vrai ; LMNP et IS sont contrôlés en lisant le code de l'appel (test IMP81-9). Année en texte, NaN ou au-delà de 2026 : bloque (« hors »).
2. Config absente ou illisible et feu vert ? Non. lireProtege donne absente ou illisible, imprimesDuFoyer et raisonsImprimes renvoient un point rouge et la feuille est bloquée. La seule voie sans bloc est `e.imprimes === undefined`. Elle n'existe que dans les anciens essais : le seul appelant de avantDepot (api/_perso.js:201) fournit toujours l'état, et la mutation qui l'enlève est vue.
3. Gabarit au lieu du chemin entier : acceptable. Le millésime écrit en dur serait refusé par T13 et IND1. L'embarquement est prouvé (nft). Le poids passe à 1,7 Mo pour tout config/, loin de la limite. Aucun fichier secret dans config/ : dépôt public, et les valeurs privées vont dans api/_prive_genere.json, hors config/. Aucun fichier lu (imprimes, mesures) n'est dans config/prives.json, donc la lecture directe ne contourne pas poser(). L'écart est écrit dans les essais.
4. api/_perso.js hors de la liste : une ligne, demandée par le point 3 de l'avis avant code, écrite dans les essais. Accepté.
5. Données réelles : aucune. Les raisons et dates recopiées viennent de la config déjà publique. Valeur déduite : aucune. Le libellé vient de la raison lue (« accès refusé » ou « 403 »), sinon « parution inconnue ».

## Remarques
GRAVE : aucune.

MOYEN 1 : tests/imprimes-81-8.test.js:163. Remplacer, à api/_feuille.js:58, `: null` par `: f` (le nom de la feuille pris tel quel quand la table n'a pas d'entrée) n'est vu par aucun test. L'essai retire « 2572 », qui n'existe pas tel quel dans la liste. Le code actuel est juste ; il manque un essai qui retire une entrée identique (par ex. « 2065 » → « 2065 ») et attend « non trouvé dans la liste ».

MOYEN 2 : api/_feuille.js:29. Remplacer le texte « absent de la liste de parution » par null n'est vu par aucun test : un imprimé du foyer absent de millesime2027 disparaîtrait alors de l'écran perso sans rien dire. La feuille resterait bloquée par raisonsImprimes. L'essai erreursEcran ne tourne que sur la vraie config, où les 9 imprimés sont présents. Il manque un essai qui retire un imprimé du foyer de la liste de parution.

FAIBLE 1 : tests/vercel-embarque.test.js:37. L'exception porte sur la ligne entière : une ligne qui contient le gabarit admis et une autre lecture readFileSync d'un config/*.json passerait. Le readdirSync de config/ n'est pas surveillé ; il ne l'était pas avant non plus.

FAIBLE 2 : api/_config.js:67. Si la liste du dossier config/ échoue en ligne, toutes les années sont bloquées, 2025 comprise. C'est sûr mais gênant. La preuve nft rend ce cas peu probable.

FAIBLE 3 : api/_feuille.js:100. Chaque construireFeuille, et chaque etatPerso (deux fois), relit le dossier et environ 228 Ko de JSON de façon synchrone : quelques ms par appel, sans mémoire. À surveiller si l'écran perso ralentit.

FAIBLE 4 : api/_feuille.js:116. L'empreinte ne tient pas compte des imprimés : une feuille 2026 déjà signée avant le lot resterait « signée ». C'est peu probable (année 2026 pas close), à vérifier pendant le contrôle en ligne.

FAIBLE 5 : une année décimale (Number(b.an) = 2025.5) passe « avant » sans blocage. Elle ne mène à aucune feuille 2026 : perso donne null, IS est rejeté par anValide.

## Relecture complémentaire (essais)

Verdict des essais : pro (aucun défaut GRAVE).

Relu en lecture seule par un agent indépendant, qui n'a écrit ni le code ni les essais.
- code essayé : 0d8df504b78b41ab16d469b60a5da9ffd3cb4780
- commit des essais : ed8d6cf8edb7d18e53e65167b016fc123efac777

Vérifié :
1) `git diff 0d8df504b78b41ab16d469b60a5da9ffd3cb4780..ed8d6cf8edb7d18e53e65167b016fc123efac777` touche un seul fichier, docs/essais/LOT-imprimes-81-8.json (82 lignes ajoutées, un commit, aucun code).
2) Le champ « code » vaut 0d8df504b78b41ab16d469b60a5da9ffd3cb4780.
3) Les 13 cas recopient mot pour mot, dans le même ordre, les 13 cas_reels de docs/lancements/LOT-imprimes-81-8.json (comparaison stricte des chaînes). Tous sont marqués conforme = true. defautsEssais de scripts/controle-lot.mjs ne renvoie aucun défaut.
4) `node --test tests/imprimes-81-8.test.js` : 18 tests, 18 réussis, 0 échec. Chaque résultat cite un test qui existe (IMP81-8, IMP81-9, cas 1, cas 2, cas 3 et 4, cas 5, un test par piège, pannes illisible et absente), et ce test vérifie bien ce qui est écrit. Contrôles sur la config : 24 statuts « en attente : parution inconnue (accès refusé) » et 5 « paru, relu » ; la table correspondance_feuilles.noms donne « 2572 » → « 2572-SD ».
5) Rien de réel : aucun montant, aucun n° ni aucune donnée personnelle. Seuls figurent des noms d'entités déjà présents dans la fiche de lancement publique.

Remarque (FAIBLE) : le cas 3 dit que la feuille IS « de bout en bout » n'a pas été jouée. Les écarts à la fiche sont écrits et cohérents avec la relecture du code.
