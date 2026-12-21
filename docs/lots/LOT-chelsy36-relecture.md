Verdict : pro

Relecture indépendante du lot Chelsy-36 (feuille de route action 36 : chaque ligne de banque Chelsy 2025 a un statut fermé), par un agent relecteur en lecture seule (a226d3295dfc85454), sur le diff rebasé sur le moteur commun FCI-31a.
- base : 3ffad7bad24052c06dd2637d13e7d2dff013e220
- relu : 9e30148c79ec11270b54eb61b5020c0d5c9075bc

Une première relecture (agent a5fa94298460250c5, ancienne base 207c162931b1afde462a3401e6cc5049cc8b2158..8128371ad19a6962e61e9e06fb40ca2bdcebd73a) avait donné « pro », 0 GRAVE, 0 MOYEN ; ses remarques FAIBLE 1, 3 et 4 sont corrigées dans le relu (motif ddfip limité au virement web en tête de libellé, source de la règle notaire sans donnée réelle, commentaire du test).

Résultat : 0 GRAVE, 0 MOYEN. Le lot touche config/classement-entites.json (entites.CHELSY, 8 règles), RAISONS[16] dans compta/faits/banque-entite.js et tests/chelsy36-classement.test.js ; aucune ligne du moteur FCI ni du bloc entites.FCI ne change. Seule la famille 8 donne « reliee », avec deux jambes au centime sur deux comptes Chelsy. Tests chelsy36 + fci31a + raisons : 23 réussis, 0 échec ; eslint 0 erreur.

FAIBLE à reprendre : (1) mots interdits du test écrits en clair (déjà présents dans le dépôt) ; (2) motif « facture » des fournisseurs non ancré, comme FCI ; (3) le « 0 sans règle » réel se lit sur le compteur sans_regle du jeu « classement-chelsy » après le passage du robot (dépôt public : test sur formes inventées) ; mouvements propres au compte DAT sans règle (aucun en 2025).
