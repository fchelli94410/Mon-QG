Verdict : pro

Lot FCI-71g (étape 71, 24/12/2026) : date de lettrage du FEC définitif, moteur commun. compta/faits/lettrage-dates.js (datesLettrage, sans dépendance, réexportée par compta/faits/journal.js) ; api/_fec.js › genererFEC trie d'abord les lignes écrites puis écrit code + DateLet (date d'écriture la plus tardive du groupe compte|tiers|code soldé) ou vide le code d'un groupe non soldé ; brouillard inchangé.

Base : 177b149e72aa2065d18c0f0167f39d53ca4d1d67
Relu : 602a7363fb50d4175b70d9e7636de3e95b4c9b6c

Avis avant code : agent a533a60b9fe37a7b3, « pro » (MOYEN portés dans la fiche).
Relecture du code : agent a593a5595190b92e7, indépendant, lecture seule : 0 GRAVE.
- FEC sans code (location meublée, ancien moteur, pièces LMNP) identique octet pour octet ; ordre des lignes et des erreurs inchangé.
- Conformité : code et date ensemble, DateLet ≥ date d'écriture, lettres équilibrées par compte.
- Convention écrite dans docs/PLAN-RECONSTRUCTION.md et l'en-tête du module ; dates lues du journal seulement, jamais la date d'export.
- MOYEN gardé pour le lot suivant : un code non soldé vidé dans le FEC définitif n'est compté nulle part (charges à payer, od-fin) ; à compter.
- FAIBLE : commentaire « même règle que forme-fec.js » inexact (datesLettrage plus stricte : 2 lignes non nulles) ; texte attendu du cas 5 écrit à la main ; cas « ligne à zéro » ne montre pas cet écart.

Essais : docs/essais/LOT-FCI-71g.json. Tests : 11 du lot ; 3790 tests liés verts ; eslint et tsc à 0.

Correctif après envoi (la recette refusait : tests/inventaire.test.js, action 67) : commit 33832be99dd24e5324d56f935ccf3330779c51ca inscrit compta/faits/lettrage-dates.js en « moteur » dans config/inventaire.json (une ligne), essais refaits (602a7363). Relu à part par l'agent a6b3a87a62a4f4ccd, lecture seule : « pro », même catégorie que compta/faits/journal.js, rien d'autre ne change, tests inventaire et 71g verts (29/29). Suite complète npm test relancée avant l'envoi.
