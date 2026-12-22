Verdict : pro

Lot FCI-B3-78a-1a (22/12/2026) : options facultatives du moteur commun du journal d'une entité (compta/faits/journal-entite.js, compta/faits/journal.js › controlerConfigJournal, api/_compta_journal_entite.js › controlesOk), plan /mnt/project-files/refaire-zero/fci/plan-B3-78a1.md v3 § 8 (lot 78a-1 découpé après une 2e relecture « non » du plan).

Base : 831f26e428528fc9ecb347f3ac554522f4a54c8f
Relu : 037855ab6fb0cbfc156f6957c6bd8228e8f32f43

Relecteur : agent a88823848b854019d (Sonnet), relecture indépendante du diff base..relu, 1re relecture : « Verdict : pro », 0 GRAVE.
Vérifié conforme par le relecteur : annulation appliquée d'abord et exclusive ; marquerAProuver recalcule balance et controles.a_prouver sans perdre comptes_a_prouver (appliqué après) ; controlesOk strict identique à l'ancien, mode a-comparer conforme ; validation de config conforme ; Chelsy : sortie de journalEntite identique entre base et relu (script jetable, vraie config, données inventées) ; aucun montant réel, numéro de compte bancaire ni nom de personne.

MOYEN reportés au lot 78a-1b (avant d'activer les options pour FCI) :
1. verifier_gl compare par sous-chaîne : utiliser les mêmes bornes de nom entier que compte_libelle.
2. Tests de mutation à ajouter : aux et plan_comptes jamais appliqués aux lignes annulées, 580 soldé non marqué, a-comparer sans équilibre ou sans nombre de soldes, verifier_gl avec correspondance, compteur balance.a_prouver.
3. Libellé bancaire non désaccentué pour compte_libelle (erreur du côté sûr : 471 « à prouver ») ; le test 3 le fige, à revoir.
FAIBLE reportés : raison d'une jambe déjà « à prouver » non complétée ; extourne prouvée sauf si lignes_a_prouver couvre 518000 et 768000 (à assurer au 1b) ; paire annulée non contrôlée au solde ; notaire() peut repasser une ligne en « reliee » (sans effet Chelsy) ; instantané Chelsy avant/après à ajouter en test.

Tests : npm test complet (TZ=Europe/Paris) : 6218 tests, 6079 réussis, 0 échec ; npx tsc --noEmit sans erreur.
