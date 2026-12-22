Verdict : pro

Lot FCI-B2-3-4a (22/12/2026) : relevé annuel des cessions de valeurs mobilières lu en faits (compta/faits/releve-cessions.js, lecteur releve-cessions-ca-v1), entrée de documents « cessions » de l'entité, lecteur dans api/_compta_faits_documents.js, tests tests/fci-b234a-releve-cessions.test.js.

Base : b00add8fa18d45c10aa416a36f5db1aa8c6a0315
Relu : 3af07e9d87cc8b56bf46574223ab1527450e7150

Plan : /mnt/project-files/refaire-zero/fci/plan-B2-3-4.md v2.1 (1re relecture « non », 2e « pro »).

Relecture 1 (agent aea47982269900470, Sonnet) : « non ». GRAVE : désignation prise sur n'importe quelle ligne précédente (un n° de compte pouvait être rangé en fait). MOYEN : date impossible acceptée ; ISIN coupé avec gain nul disparu en silence. FAIBLE : taux mal lu, brut sans contrôle interne. Tout corrigé au commit relu (ligne de nom après la date précédente ou la fin d'en-tête, date réelle, ligne « % montant montant » non comprise → à prouver, taux en liste fermée, brut utilisé seulement avec le contrôle brut = net + frais du lot b), avec tests.

Relecture 2 (agent a063bebb0442e3801, Sonnet) : « pro », 0 GRAVE. Reportés au lot B2-3-4b : MOYEN, une dernière cession à gain nul avec un caractère parasite après le gain peut disparaître (la correspondance un pour un vente ↔ cession du lot b la verra) ; FAIBLE, n° espacé pris pour une désignation.

Tests : npm test complet 6010 réussis, 0 échec (avant la correction) ; après correction, tests du lot et voisins 30/0, tsc 0 erreur. Texte OCR réel du relevé 2025 : 0 à prouver (essai local, valeurs non recopiées).
