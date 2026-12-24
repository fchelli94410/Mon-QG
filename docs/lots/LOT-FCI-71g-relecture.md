Verdict : pro

Lot FCI-71g (étape 71, 24/12/2026) : date de lettrage du FEC définitif, moteur commun. compta/faits/lettrage-dates.js (datesLettrage, sans dépendance, réexportée par compta/faits/journal.js) ; api/_fec.js › genererFEC trie d'abord les lignes écrites puis écrit code + DateLet (date d'écriture la plus tardive du groupe compte|tiers|code soldé) ou vide le code d'un groupe non soldé ; brouillard inchangé.

Base : 177b149e72aa2065d18c0f0167f39d53ca4d1d67
Relu : b1bcca295ce3c79a7c241a0800ec1bae6e7990d0

Avis avant code : agent a533a60b9fe37a7b3, « pro » (MOYEN portés dans la fiche).
Relecture du code : agent a593a5595190b92e7, indépendant, lecture seule : 0 GRAVE.
- FEC sans code (location meublée, ancien moteur, pièces LMNP) identique octet pour octet ; ordre des lignes et des erreurs inchangé.
- Conformité : code et date ensemble, DateLet ≥ date d'écriture, lettres équilibrées par compte.
- Convention écrite dans docs/PLAN-RECONSTRUCTION.md et l'en-tête du module ; dates lues du journal seulement, jamais la date d'export.
- MOYEN gardé pour le lot suivant : un code non soldé vidé dans le FEC définitif n'est compté nulle part (charges à payer, od-fin) ; à compter.
- FAIBLE : commentaire « même règle que forme-fec.js » inexact (datesLettrage plus stricte : 2 lignes non nulles) ; texte attendu du cas 5 écrit à la main ; cas « ligne à zéro » ne montre pas cet écart.

Essais : docs/essais/LOT-FCI-71g.json. Tests : 11 du lot ; 3790 tests liés verts ; eslint et tsc à 0.
