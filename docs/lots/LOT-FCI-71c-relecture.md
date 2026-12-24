Verdict : pro

Lot FCI-71c (étape 71, 24/12/2026) : nom d'un tiers (CompAuxLib) absent des auxiliaires du journal et du FEC de N-1, lu au compte auxiliaire de même code (ou redirigé par aux_gl) du grand livre de l'exercice rangé, pour les seuls collectifs de comparer_aux et un code porté par un seul collectif ; doubles et deux noms en N-1 = « tiers-ambigu ».

Base : 7cf808ae099b82a15b91914f4a57a32b40c41d55
Relu : dd9ce44aa09e4d7c83cd6290d2d91550df4681c9

Relecteur : agent a630be7b2ebc87bfd, indépendant de l'auteur et du relecteur de la fiche (a56a4c4a24276f89d, avis « pro » avant le code).

GRAVE : aucun. MOYEN : aucun.
Vérifié : ordre des sources (journal, FEC N-1, grand livre) ; prototypes (Object.hasOwn, Map) ; valeurs vides et codes numériques ; « tiers-ambigu » ajouté au contrôle commun « obligatoires » ; cinq mutations du code font chacune échouer un test ; test existant changé seulement pour deux noms en N-1 ; branche LMNP inchangée (réécrite une fois pour la version forme-fec-4, mêmes nombres) ; rien d'écrit en panne ; forme rangée en codes et nombres ; noms et codes des tests inventés.
FAIBLE gardés : plusieurs codes de l'appli redirigés vers un même compte du cabinet par aux_gl recevraient le même nom (aucun aux_gl aujourd'hui) ; contrôle « un seul collectif » sur le code de l'appli ; texte du nom posé non vérifié par les tests (compteurs seulement) ; cas « grand livre lu deux fois » couvert par le même test que le compte imprimé deux fois.

Essais : docs/essais/LOT-FCI-71c.json (code 5e53d9e849ca8f20962036b91cdc69831186d20a). Tests : tests/fci-71c-tiers.test.js (14), 888 tests liés verts.
