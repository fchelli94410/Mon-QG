Verdict : pro

Lot FCI-B3-33-1d-2 (22/12/2026) : cause « an-solde-nul » (option ouverture.an_solde_nul, FCI seulement) pour un compte de bilan (classes 1 à 5) absent de l'appli dont le grand livre n'a que des à-nouveaux détaillés du 1er jour de l'exercice, au journal d'ouverture réglé, de solde nul, débit > 0, Σ des écritures = total imprimé (compte « égal » du jeu du grand livre), FEC N-1 rangé et aucun à-nouveau de l'appli. Écritures du grand livre chargées par ecrituresGlDe (texte en vigueur, refus exclus). Statut et égalité inchangés.

Base : 004d0a6752c757333b03e8aaced6252091cede67
Relu : d0f4ba9e460ca7f8c95a4a68e5d4a1984f717ad8

Liste des cas réels relue « pro » avant code (agent ab357a280c722d134 ; seul cas réel trouvé sur les 100 comptes). Relecture du code (agent a6e2018e4ef0b64aa) : aucun GRAVE ni MOYEN. FAIBLE reportés : comptes_a_prouver n'alimente pas aProuver pour un compte absent de l'appli (antérieur, sans effet sur FCI) ; câblage journalEntite → comparer non testé de bout en bout. npm test : 6 414 réussis, 0 échec. Verdict : pro.
