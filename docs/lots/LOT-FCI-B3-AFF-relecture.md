Verdict : pro

Lot FCI-B3-AFF (22/12/2026) : affectation du résultat de N-1 de l'entité FCI prouvée par le PV des décisions de l'associé unique, lu par le lecteur existant (modèle « decisions », lot C2-AFF2) ; réglages seuls (config/journal-entites.json › pieces.FCI.jur et entites.FCI.od.affectation) et test bloquant tests/fci-b3-aff.test.js ; tests/fci-b20-gl.test.js mis à jour (clé jur).

Base : ddd1e234a12123f6c122d1222a80c36f8842b89d
Relu : ba0f76feea105a5af88f77597a508567ba961858

Relecteur indépendant a82a9ab4b7fe79b9d (Sonnet) : GRAVE 0, MOYEN 0. Vérifié : clés lues par le code, motif et SIREN cohérents, 106800 = autres réserves de FCI (config/fci.json), CHELSY inchangé, aucune donnée réelle dans les tests, npm test 0 échec.
FAIBLE reportés : attestation et statuts non configurés ajoutent deux « non rangé » au jeu jur (bruit, sans effet sur journal ni IS) ; décision d'affectation 2026 nommée autrement que le motif (exercice suivant restera « à prouver ») ; pas de test jeuJur + affectationN1 avec les réglages FCI (code commun couvert par les tests du lot C2-AFF).
Lecture du PV réel (hors dépôt) par lirePvDecisions : aucun refus, une ligne « en totalité » ; signature Docusign vue à l'image (page 4).
