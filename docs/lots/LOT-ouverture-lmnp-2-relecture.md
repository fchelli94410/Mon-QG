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
