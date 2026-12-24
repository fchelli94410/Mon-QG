Verdict : pro

Relecteur : agent ab9e00ec60fa25b74
Base : 98a2f6d3cdf9f71a8c17d44920b065c016bdb39c
Relu : fed9c1452ae51e9556c6a334b3deeeec8a12db8b

GRAVE : 0. MOYEN : 0.

FAIBLE
1. `compta/preuves/journal-plateformes.js:22` et `journal-tva-commissions.js:18` : versions bien montées, mais aucun essai ne les fige. Remises à -4 et -1, les 6 essais du lot restent verts.
2. `journal-plateformes.js:38-39` : déclarer `airbnb-v1` ou `abritel-v1` n'est vu par aucun essai du lot. Le code est juste, mais `docs/essais/LOT-booking-relecture-1.json` (cas 6) cite un essai qui ne couvre que les lecteurs de factures. Le refus d'une version étrangère est couvert par A77h.
3. `tests/compta-lot-booking-relecture-1.test.js:71` : l'empreinte fige les étiquettes, pas `montant()` ni les règles de `jeuFacture`.
4. `compta/faits/validation.js` (non branché) compare par source, et celle-ci contient la version : le passage v1 vers v2 y sortira « disparue + nouvelle ». À prévoir au branchement (V3).

Vérifié
- Lecture v1/v2 : mêmes étiquettes obligatoires, aides de lecture inchangées ; bloc Booking v1 identique dans tout l'historique visible.
- Avis avant code : les 5 points sont respectés. Reste, après mise en ligne : factures, taxe-tva, journal, puis comparer les statuts.
- Autres endroits : aucun autre refus d'un jeu booking-v1 pour loyers et commissions ; le robot des factures le relit entièrement.
- Double compte : un seul jeu actif, journal recalculé en entier.

Lancé (TZ=Europe/Paris)
- 7 vraies factures, hors dépôt : 7 écritures des deux côtés, identiques ; TVA 0 (« à relire ») contre 7.
- 3 000 jeux tirés de ces factures, abîmés au hasard : 0 différence (lignes et « à prouver »).
- 29 fichiers d'essais touchés : 561 réussis, 0 échec, 0 sauté. ESLint propre sur les 4 fichiers.
- 13 pannes dans une copie : 10 attrapées par l'essai attendu ; 3 passées (points 1 et 2).

Limites
- Vrai journal en base non relu : l'égalité annoncée par l'auteur n'est pas revérifiée.
- Suite complète, tsc et essais d'écran non lancés.
- Copie hors dépôt : 3 essais A26j/A77h y échouent aussi, quelle que soit la panne ; ils passent dans le dépôt.
