Verdict : pro

Lot FCI-B3-78a-2a-1 (22/12/2026), plan /mnt/project-files/refaire-zero/fci/plan-B3-78a2.md sections 6 et 7 (plan : 2 relectures, découpé).
Base : 47edabf81731ce6bdaf2fb3cca2cdb0dfa78ce3a
Relu : cce69fee692dc9c331043fffb2635c122f303734
Relecteur : agent indépendant ae9fd5e6cca8a70ca (Sonnet), 1re relecture du code, verdict « pro », 0 GRAVE.

Objet : écriture de l'appli des pièces d'inventaire ICNE prouvées, construite depuis les ICNE imprimés lus au 31/12 et les comptes de la config (jamais depuis les lignes du cabinet) ; option od.inventaire du moteur commun (FCI seul, Chelsy inchangé) ; pièces sans écriture de l'appli = statut « à prouver » avec leurs comptes ; jeu d'inventaire absent ou d'une autre version = « à prouver » ; extourne d'ouverture « à prouver » ; 518000 et 768000 sortis de lignes_a_prouver.

Réponses du relecteur : date et montants lus (icneAu = 31/12), pièce du cabinet servant seulement à sélectionner ; plusieurs contrats sur le compte unique de la rubrique ; aucun doublon avec courus_dat / courus_compte pour FCI ; aucun import circulaire ; aucune donnée réelle.

MOYEN reportés au lot 78a-2a-2 : preuve = jeu#document au lieu des clés des faits ICNE (c.cle) ; seul le numéro de version du jeu d'inventaire est contrôlé (jeu non recalculé si un relevé change après le grand livre).
FAIBLE reportés : comptes des ICNE dans le statut « jeu absent » ; validation de od.inventaire.journal et interdiction de le cumuler avec courus_dat ; assertion conditionnelle du test 2 ; cles d'icneDe et lecture du jeu par l'API non testées.
