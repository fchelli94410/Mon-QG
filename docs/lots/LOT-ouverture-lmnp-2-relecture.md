Verdict : pro

Lot ouverture-lmnp-2 (étape 66, 24/12/2026) : ligne du résultat de N marquée dans la clé d'ouverture LMNP, reprise par l'affectation du journal.

Base : 52f360477bbbf798500847334fb5b14c2ed85ba8
Relu : 1166de7e2268b463c122cbce2629abd7a880d049

Relecture indépendante (agent sonnet neuf a308ffa1e86d916b8, lecture seule), rapport recopié tel quel :

Verdict : pro
base : 52f360477bbbf798500847334fb5b14c2ed85ba8
relu : 1166de7e2268b463c122cbce2629abd7a880d049

GRAVE : aucun.
- La marque vient seulement de `resultat_n1` d'aNouveauxDuFec (compta/preuves/ouverture-suivante.js:47-48), jamais du numéro de compte. Le journal la traduit sans rien déduire (api/_compta_journal_lmnp.js:130).
- Ancienne clé : la version entre dans `sources`, donc l'empreinte change et la clé est récrite, sans fausse « ouverture-retouchee ». Les contrôles avant et après écriture comparent la marque.
- Sociétés : ouverture-entite et ouverture-lue inchangés, et ils n'utilisent pas controlerOuverture.
- 2025 : le chemin FEC est inchangé ; seul le numéro de version force un recalcul.

MOYEN
1. docs/essais/LOT-ouverture-lmnp-2.json:7-8 : le cas 1 dit « conforme » sur la vraie clé, mais la marque y a été posée à la main sur le 129000. Le nouveau programme n'a pas tourné sur le vrai FEC. La `preuve_de_fin` (fiche, point 2 : « clé recopiée passée au nouveau programme ») n'est donc pas remplie. « La ligne que le nouveau programme marque » est une inférence : si le FEC avait déjà soldé les classes 6 et 7, aucune marque ne sortirait (sans risque de chiffre faux, mais sans affectation). Dans `fin`, ce point doit rester non prouvé jusqu'au contrôle en ligne : marque présente sur le seul 129000, mêmes lignes et mêmes montants.

FAIBLE
- tests/compta-lotA77d.test.js:660 : « marque sur un 213 » garde aussi un 129 non marqué. Le refus peut venir de cet « autre 12 », donc ce cas ne prouve pas le refus d'un mauvais compte. Le refus lui-même est prouvé par les tests A77t (vérifié par mutations).
- Essais, cas « clé retouchée » : « avec tiers » et « deux marques » ne sont pas testés par ce lot, seulement par A77t. Je les ai rejoués : refusés.
- Le bénéfice n'est jamais passé de bout en bout par la clé jusqu'à l'affectation : il est testé séparément (marque, puis A77t).
- compta/preuves/affectation.js:23 : la raison dit « FEC de l'an dernier » même quand la ligne vient de la clé d'ouverture.
- tests/compta-ouverture-suivante.test.js:206 : le FEC « résultat nul » est construit de façon tortueuse (lignes ajoutées puis aussitôt filtrées).

Vérifications
- Les 5 fichiers de tests demandés : 130 réussis, 0 échec.
- Mutations sur une copie dans /tmp : retirer la marque de controlerOuverture, ou les gardes compte/sens, tiers ou double marque d'odAffectation, fait chaque fois échouer un test.
- Fiche de lancement : « complète » selon `controle-lot.mjs --fiche`.
- Non fait : `npm test` complet, et aucune lecture en base. Rien n'a été modifié dans le dépôt.

## Réponse de l'auteur au MOYEN 1 (sans changer le code)

Lecture seule en base (SQL agrégé, 24/12) du FEC 2025 rangé (jeu fec 2025, celui de la clé) : 751 faits sur 751 lignes ; somme des classes 6 et 7 = la perte, égale au centime au débit du 129000 de la clé ; deux lignes en 12, toutes deux sur 120000 (journaux AN et DK), de solde nul : elles disparaissent de la clôture. Le FEC n'a donc pas soldé les classes 6 et 7, et la seule ligne 12 de la clôture est celle du résultat, marquée par aNouveauxDuFec. La clé récrite reste à voir en ligne (controle_en_ligne, fait: false).

## Relecture de la fusion de la recette (24/12, agent sonnet neuf abb113d1cb97cf8d9, lecture seule), rapport recopié tel quel

Verdict : pro
base : 52f360477bbbf798500847334fb5b14c2ed85ba8
relu : ef25da696908e5e2758f6ea221164b378777ef2a

Relecture de la fusion seule (9ff312061e8337853759ecf58500d06a0bac8692, recette c9ea2da4) et du commit d'essais ef25da69. Le code d01040df, déjà relu « pro », n'est pas rejugé.

GRAVE : aucun.

MOYEN : aucun.

FAIBLE
- docs/lots/LOT-ouverture-lmnp-2.json (champs « relu », « rapport_sha256 », « tests_retires ») : la fiche porte encore relu 1166de7e, et « tests_retires » dit « base-29 → base-30 » alors que la version est maintenant base-31. À élargir avant de pousser sur recette (même nom, même base, relu = ef25da69, rapport et empreinte refaits). La fusion a été réglée à la main, donc scripts/controle-lot.mjs compte ces fichiers comme du code à couvrir par base..relu.

Ce qui est vérifié
- Fusion : la fusion automatique de d000f05d et c9ea2da4 donne deux conflits, dans api/_compta_journal_lmnp.js et tests/compta-lotA77g1.test.js. L'écart entre cette fusion automatique et 9ff31206 tient en 3 fichiers : ces deux-là et tests/compta-lotA77n.test.js:93.
- Écart avec la recette (api, compta, config, tests) : il ne contient que le code du lot (marque resultat_exercice, sa traduction en resultat_n1, les tests ajoutés) et la version base-31. Hors docs, rien d'autre ne diffère.
- Rien de perdu côté recette : config/journal-entites.json (reserves_regles) et compta/preuves/journal-lmnp.js (contrepartie, journal PG, liste fermée des journaux) sont identiques à c9ea2da4.
- Versions : api/_compta_journal_lmnp.js:61 et les deux tests (compta-lotA77g1.test.js:74, compta-lotA77n.test.js:93) portent base-31. La recherche dans api, compta, config, tests, public, pc, scripts et .github ne trouve aucun 'journal-lmnp-base-30' restant.
- ef25da69 : il ne touche que docs/essais/LOT-ouverture-lmnp-2.json. Le champ « code » passe à 9ff31206 et une note « fusion » est ajoutée.
- Valeurs et données : la résolution à la main et ef25da69 n'ajoutent aucune valeur déduite, aucun montant, nom ou numéro de compte bancaire.

Ce qui a été lancé
- Les 7 fichiers de tests demandés : 140 tests, 140 réussis, 0 échec, 0 sauté.
- Avec ouverture-lue, forme-journaux et lotA77n-branchement : 142 réussis, 0 échec.
- npx tsc --noEmit -p . : code retour 0. Rien n'a été modifié, commité ni poussé.
