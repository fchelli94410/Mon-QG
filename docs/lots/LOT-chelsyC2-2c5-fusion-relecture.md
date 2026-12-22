Verdict : pro

Fusion de origin/main (lot FCI-B3-78a-2a-1, inventaire) dans le lot Chelsy-C2-2c5 (épargne). Base ad653c43365e14bbf9790cdfa743e0d2801aa0be, relu 824e93ec28d4529a3ce4f04e67495868da4fb2e1. Relecture indépendante (agent Sonnet).

Seul fichier différent de la fusion automatique : api/_compta_journal_entite.js. Rien n'est perdu : l'appel à journalEntite et sources portent epargne et inventaire. compta/faits/journal-entite.js est identique à la fusion automatique ; CHELSY a interets_suivants.annuel sans od.inventaire, FCI l'inverse : aucune double OD d'ICNE possible. tsc code 0 ; tests chelsy-c*, fci-b3-78a*, fci31b2-annuels, fci-b21b1-icne, chelsy37e-notaire : 0 échec.

GRAVE : aucun. MOYEN : aucun. FAIBLE : aucun test ne vérifie que rangerJournalEntite transmet inventaire ; pas de garde si une entité recevait à la fois od.inventaire et interets_suivants.annuel ; sources de CHELSY gagne la clé inventaire (nouveau jeu rangé au prochain passage, sans effet sur les écritures).
