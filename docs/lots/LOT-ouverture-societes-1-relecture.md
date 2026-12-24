Verdict : pro

Base : 34daa2026776c0eaf02c0f782b2219f669742b9a
Relu : 9e63187cc899f747603e8bbc20a0e57b282546b3

Trois relectures par des agents neufs, aucun n'est l'auteur. Montants cités : inventés.

## 1. Premier relecteur : « non » (un grave)
- G1 : une facture de l'an dernier n'est pas écrite (408 sans fournisseur) ; un paiement du même montant était relié à une autre facture de l'exercice, « prouvé » à tort. Corrigé : `reglementAmbigu` (compta/faits/ouverture-journal.js), avec son test.
- M1 : cause « an-solde-nul » donnée sur un FEC qui n'est pas celui de l'ouverture. Corrigé et testé.
- M2 : champs de `sources.ouverture` inconnus de config/forme-journaux.json. Corrigé et testé.
- M3 : un compte de bilan absent de l'ouverture part de zéro sans être marqué. Limite écrite au plan, lot 66d.
- F1 : 408 débité sous un autre tiers que l'à-nouveau. Corrigé et testé.

## 2. Deuxième relecteur, jusqu'à bbc4e2307ff49b0916c3069f971e1c63386e893b : « pro », 0 grave
- Points du premier relecteur contrôlés un par un : corrigés, ou limite dite.
- 20 000 journaux au hasard sans ouverture reçue : ancien et nouveau programme identiques. Les mêmes avec ouverture : aucun déséquilibre, aucun à-nouveau, extourne ou 408 soldé « prouvé ».
- Moyen 1 : empreinte figée de tests/forme-journaux.test.js à changer. Fait.
- Moyen 2, identique avec le FEC avant ce lot, renvoyé au lot 66d : facture datée de l'an dernier sautée sans statut ; facture illisible ; facture mêlée avec un 408 reconnu ; dette d'ouverture sous un ancien code du même fournisseur.
- Faibles : dettes d'ouverture comparées ligne à ligne, jamais additionnées ; raison « fiche remplie par IA » remplacée sur un statut resté « à prouver » ; sept champs admis sous toute source ; société inconnue refusée aussi avant 2026 (aucune aujourd'hui, un test le garde).

## 3. Visa des derniers changements, jusqu'au commit relu : « pro », 0 grave
- Empreinte : une ligne, valeur recalculée par le test.
- Fusion de la recette : automatique, écart vide ; un seul lot apporté, sans fichier commun avec le journal des sociétés.
- Essais : 36 réussis, 0 échec.

Non refait par les relecteurs : la suite entière et l'essai sur les vraies ouvertures (faits par l'auteur, docs/essais/LOT-ouverture-societes-1.json).
