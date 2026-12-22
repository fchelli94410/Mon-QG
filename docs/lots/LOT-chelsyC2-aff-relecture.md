Verdict : pro

Lot chelsyC2-aff (22/12/2026, plan refaire-zero/chelsy/plan-c2-aff-v3.md relu « pro » après deux plans « non » mis de côté) : affectation du résultat de N-1 prouvée par le PV d'AG lu par programme. Lecteur lirePvAffectation (compta/faits/juridique.js) : résolutions seules (rapport de gestion et feuille de présence coupés), titres reconnus, une formule d'adoption par résolution, approbation et affectation lues, somme des lignes = total = résultat, toute devise hors des montants lus refusée, mots de distribution refusés hors de la négation exacte. Jeu jur › pv_affectation (signature vue en config signes_pv, SIREN, date du nom = date de l'AG, tout PV daté de l'exercice refusé bloque). Écriture affectationN1 (compta/faits/affectation.js) contrôlée contre les à-nouveaux (report débiteur apuré d'abord, aucune jambe à zéro). Lecteur jur-entite-v3.

Base : a8562ebb78c0e82d955bcec05396fde2f433a158
Relu : d93e6a7ee623fe053e8d896da826bdaca42d6898

Relectures du code (agents Sonnet indépendants) :
1. « non » : GRAVE distribution cachée (montant en lettres, devise avant le chiffre, KEUR) ; MOYEN deux lignes de report ; FAIBLE résolution avant le premier titre, résultat nul. Corrigé (liste blanche des positions de devise, libellé en double refusé, résultat nul refusé), tests ajoutés.
2. « pro » : MOYEN mots de distribution contournables (répartit, mise en paiement, attribue, partage, rembourser ; M€, €uros) ; FAIBLE date impossible en exception, « adoptée » avant le premier titre. Corrigé dans le commit relu, tests ajoutés.
3. « pro » sur le correctif : 0 GRAVE, 0 MOYEN.

FAIBLE reportés (limites, refus prudents à étendre au besoin) : formes verbales non listées sans devise (« versera », « seront payées », « alloué », « percevront ») ; « Md€ » ; dateVraie de api/_faits.js lève encore une exception sur un jour impossible (hors lot) ; étape jur du robot en échec = ancien jeu actif gardé.

PV réel (pièce de l'utilisateur, hors dépôt) lu sans refus. Tests : tests/chelsy-c2-aff.test.js (7), FG1a1 et FG1a3 adaptés (version v3, trois faits par pièce).
