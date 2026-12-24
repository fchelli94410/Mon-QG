Verdict : pro

Lot FCI-71d (étape 71, 24/12/2026) : le journal rangé n'a pas de date de lettrage ; le FEC brouillard n'écrit aucun code de lettrage (jamais de DateLet déduite) ; chaque code retiré d'une ligne écrite = alerte « lettrage-retire-sans-date », chaque groupe compte|tiers|code non soldé = alerte « lettrage-non-solde » ; erreurs lettrage-sans-date et lettrage-desequilibre supprimées ; version forme-fec-5.

Base : 921d11cdee1bd8dab5efbc846091ff977a4c14bd
Relu : a4b8ac3328a9b2dfdebae5b4f286d9a759509c8a

Relecteur : agent a062a189ba5497e0e, indépendant de l'auteur et des deux avis sur la fiche (adf8a7fafa09a8715 « non » sur la v1, ad3eb6341aca1405f « pro » sur la v2).

GRAVE : aucun. MOYEN : aucun.
Vérifié : 64 tests verts, eslint et tsc propres ; 6 mutations sur 7 font échouer un test ; colonne EcritureLet vide prouvée par le contrôle commun (lettrage retiré de dejaDits) ; ligne du journal intacte (copie) ; condition « écriture écrite » identique à api/_fec.js pour tout journal réaliste ; api/_fec.js et autres exports inchangés ; aucune date ni valeur déduite ; données de test inventées.
FAIBLE gardés : g.n < 2 presque inutile ; écart théorique avec api/_fec.js si an vide ou date non texte (nombre d'alertes seulement) ; cas « date illisible » non testé à part ; titre du test 7-8 plus large que ce qu'il vérifie.

Essais : docs/essais/LOT-FCI-71d.json (code 6bec9f9f3b432e752a1e7875f961999f70be7077). Tests : tests/fci-71d-lettrage.test.js, 980 tests liés verts.
