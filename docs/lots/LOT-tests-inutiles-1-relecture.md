Verdict : pro

Lot tests-inutiles-1. Base : aa8f236817e46f20b0e16146eb577ca75a65958a. Relu : cff34ece7cb0b15db756e81c8c58003f9a4e7035.

Première relecture (agent neuf, sur 6c30ac75) : « non », 2 GRAVE. Stryker n'enlève pas un mot ou un chiffre dans une expression régulière ; 240 variantes ajoutées à la main ont montré que deux règles comptables n'étaient plus protégées : comptes 512 et 58 dans les à-nouveaux (compta-lotA77b), TVA sur titres et prêts (tva-ventes). Autres remises demandées : attestation d'assurance, impression et CSV d'Abritel, Urssaf, relevés de versement, double envoi, lecture gardée.
Correction : 26 essais remis, 247 retirés au lieu de 273. Pour les 76 variantes que les fichiers gardés ne voyaient plus, au moins un essai qui les attrapait est revenu.

Deuxième relecture (autre agent neuf, sur 5db5f62a) : « pro », 0 GRAVE.
- Les 26 essais remis sont identiques mot pour mot à la version d'avant.
- Les 247 essais retirés sont exactement ceux de docs/essais/tests-inutiles-1.json ; aucun essai gardé n'a changé ; aucun code de l'appli touché.
- 0 erreur perdue sur 81 683 attrapées avant ; les 382 remplaçants cités existent tous.
- 76 variantes sur 76 couvertes, par croisement des listes (variantes non rejouées).
- MOYEN : la version mesurée était mal nommée (256089fb au lieu de 9c1ddfd06), sans effet ; corrigé dans docs/essais, la fiche de lancement restant figée.
- FAIBLE : 12 échecs du poste dans la mesure d'avant, maintenant écrits ; tests/matrice.test.js encore cité dans quatre documents compta abandonnés ; un import compté en plus ou en moins.

Limites : une partie seulement des erreurs possibles a été essayée ; des essais nommés comme preuve dans d'anciens lots sont retirés, l'historique les garde.

Après le « pro » : deux changements de docs/essais seulement (version mesurée ; centimes des montants inventés masqués et parts arrondies), aucun essai ni code touché ; contrôlés par l'auteur, pas relus par un agent.
