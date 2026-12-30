Verdict : pro

Lot ecarts-passage-1 : cause calculée « passage » pour un compte de tiers ou de passage (liste fermée 401, 411, 467, 471 à 473, 1648, 1688) présent d'un seul côté, toutes lignes seules, non citées, sans à-nouveau, somme nulle ; statut « à prouver » ; fec-comptes-8.

Base : c3118b77ffd1958d8c4dfd4fe9b2c9132023d1aa
Relu : cf906ea80c7fb63868c6a67b3980725d2694e1e0

Relecture 1 (agent a36fa1a65f08505c4) : « non », 1 GRAVE : à-nouveau du cabinet deviné par la présence d'un compte 10, 11 ou 12 au lieu du code journal. Corrigé au commit d6bbbe91d7cf96d00e017113aa3ee245efc4656a : journal lu dans config/liasse_is.json › journauxOuverture (liste vide = aucune cause côté cabinet) ; cause « passage » reçue qui ne cite qu'une partie du compte refusée ; essai 5 marqué non conforme (le 58 permis par la fiche n'est pas pris, par prudence) ; essais rejoués (cf906ea8).

Relecture 2 (agent aa938ee18f5093973, lecture seule) : « pro », 0 GRAVE. Tests lancés : ecarts-passage-1, compta-lotA63d, compta-lotA63f, compta-lotA63f2, causes-pret-expliquees-1, compta-lot51e : 79/79. Clé écriture du cabinet = journal|numéro (fec-comptes.js:59) vérifiée ; journal en minuscules essayé : aucune cause ; aucune ligne citée deux fois.

Restes :
- MOYEN fec-comptes.js:148-149 : une cause « passage » reçue d'une personne n'est pas contrôlée contre les à-nouveaux (le type n'est pas admis par fec-causes-ecrites.js:12, donc sans effet aujourd'hui) ; à fermer au lot suivant.
- MOYEN : cas 7 et 10 de la fiche sans essai propre (« par construction »).
- FAIBLE fec-causes.js:166 : l'ancienne détection 10/11/12 reste en « ou » côté cabinet ; elle ne peut qu'empêcher une cause.
