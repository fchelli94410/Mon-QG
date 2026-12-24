Verdict : pro

Choix lmnp-extourne-charges-a-payer : pro (expert-comptable, agent adf8456f9aa027c2c (expert-comptable))

Relecture de la règle comptable du lot A77g1 par un agent distinct de l'auteur et des relecteurs de la fiche (24/12/2026).

- Choix : Au 1er janvier de l'exercice, les charges à payer de l'exercice précédent inscrites au compte 408 « Fournisseurs - Factures non parvenues » sont reprises en sens inverse (extourne) : 408 au débit, compte de charge d'origine au crédit, mêmes montants, journal des opérations diverses ; quand la facture arrive, la charge est passée normalement et son paiement solde la dette. Application de la règle lmnp-dette-facture-cloture (rattachements de fin d'année repris en sens inverse au 1er janvier suivant, moyen technique qui évite de compter deux fois la même charge ; aucun texte lu n'impose l'extourne). L'écriture d'origine est lue dans le FEC de l'exercice précédent (écriture datée du dernier jour, hors journaux d'ouverture, dont toutes les autres lignes sont des charges de classe 6) ; elle n'est reprise que si, par compte et tiers, sa somme égale le solde d'ouverture du 408 au centime ; sinon rien n'est écrit et la dette reste ouverte. L'extourne reste « à prouver » (montant du cabinet, règlement non vérifié) ; tant qu'elle l'est, toute dépense de l'exercice classée sur une charge qu'elle crédite reste à prouver. Les comptes 401, 1648, 1688, 418 et 486 ne sont pas traités par cette règle.
- Source : BOI-BIC-DECLA-30-20-20 § 110 et 420 (06/10/2014) ; plan de comptes du PCG 2025 (règlement ANC n° 2014-03, art. 1121-1), intitulé lu : 408 « Fournisseurs - Factures non parvenues » ; PCG art. 112-3 (charges rattachées à l'exercice sans tenir compte de la date de paiement)
- Passage : (§ 110) « peuvent n'enregistrer les créances et les dettes qu'à la clôture de l'exercice » ; (§ 420) « l'exploitant ne peut se limiter à tenir une comptabilité de trésorerie en faisant abstraction des créances et des dettes existant à la clôture de l'exercice »
- Version du texte lue : BOI-BIC-DECLA-30-20-20 du 06/10/2014 ; recueil du PCG de l'ANC au 1er janvier 2026 (art. 112-1 à 112-4)
- Première année : 2025

Ce que l'expert a lu : l'entrée du choix et la règle voisine lmnp-dette-facture-cloture (rapport docs/lots/LOT-A77g-regle.md), la fiche docs/lancements/LOT-A77g1.json, le projet de module compta/preuves/extournes-ouverture.js ; les § 110 et 420 du BOI-BIC-DECLA-30-20-20 (passages et résumé des § 100 à 130 et 400 à 430) ; le PCG, art. 112-1 à 112-4.
Non lus : l'art. 1121-1 (intitulé du 408, repris sur la foi de la règle voisine), un texte qui impose l'extourne (aucun trouvé : moyen technique), l'art. L123-25 du Code de commerce.

Analyse (résumé fidèle) :
1. Méthode correcte, sans double comptage : l'extourne 408 au débit / charge au crédit au 1/1 annule l'effet de la charge déjà déduite en N-1 ; la facture ou le paiement de N repasse la charge ; un écart d'estimation tombe en N. Se limiter au 408 et exiger l'égalité au centime est prudent (jamais d'extourne partielle) ; en cas de refus la dette reste ouverte et les lignes classées en classes 2, 6, 7 restent à prouver.
2. Conditions suffisantes et prudentes (31/12, hors journaux d'ouverture, contreparties en classe 6, écriture équilibrée). TVA en franchise : charge TTC en classe 6 ; une ligne 4458x ferait refuser l'extourne, sans chiffre faux.
3. Statut « à prouver » juste (montant du seul FEC du cabinet, ni facture ni règlement vérifiés).
4. Sources exactes pour ce qui a été lu ; aucune à retirer.

Remarques non bloquantes, reportées (aucune GRAVE) :
- MOYEN : la règle ne dit rien de la clôture de N : une charge extournée dont la facture n'est ni passée ni payée au 31/12/N laisse un solde créditeur de charge. Hors de ce lot (clôture de N) : à traiter par un lot de fin d'année ; d'ici là l'extourne et ses lignes restent « à prouver ».
- FAIBLE : la classe 6 comprend 68 et 69 (dotations jamais extournées selon la règle voisine) ; FAIBLE : débits du 408 en cours de N-1 non examinés (l'égalité au solde couvre l'essentiel) ; FAIBLE : comparaison au compte exact (un paiement sur un autre sous-compte de 622 ne garde pas la raison) ; FAIBLE : seules les lignes de banque classées reçoivent la raison, pas les écritures des intermédiaires ; FAIBLE : préciser que le § 420 vise la comptabilité super-simplifiée ; FAIBLE : § 430 (frais généraux à échéance régulière) sans objet ici.
- Procédure : l'expert a relevé que le projet de module existait déjà dans l'arbre de travail quand il a jugé la règle (non commité) ; la règle et ce rapport sont commités avant le code.

pro agent adf8456f9aa027c2c
