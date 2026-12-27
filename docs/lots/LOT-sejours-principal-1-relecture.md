Verdict : pro

Relecture indépendante du lot sejours-principal-1, code compris, agent a613eb242568da89f (ni auteur, ni expert-comptable, ni agent d'un avis avant code), après un premier refus de l'agent ab571f298170d3cfe.
base : cce05063940b493ddc6760527b469569871d24d1
relu : f62d60fac2edcc4b3a2d848b7f54854c3e62ba1e

Premier refus, corrigé : quand le versement imprimé est daté d'avant l'exercice, la raison affirmait que la part de l'exercice restait au compte de la plateforme ; faux si l'argent arrive en banque en janvier. Montants justes. La raison dit maintenant que cela dépend de la date du crédit en banque ; un essai joue les deux cas. La fiche de lancement, figée, garde la phrase d'origine.

GRAVE : aucun.

MOYEN (défaut d'avant ce lot)
1. compta/preuves/journal-autre-profil.js : l'autre profil dit toujours « la part des nuits d'avant reste », faux si le crédit arrive avant le 1er janvier. Montants justes, lignes « à prouver ». Prochain lot de ce fichier.

FAIBLE
2. config/decisions-compta.json, lmnp-sejours-a-cheval : « versé avant le 1er janvier » est juste au sens d'arrivé en banque, sans le préciser.
3. compta/preuves/journal-plateformes.js : part nette de l'exercice nulle : la ligne du compte de la plateforme disparaît ; l'écriture est « à prouver », la famille dit pourquoi.
4. Abritel : une autre ligne du même numéro rangée dans les lignes à prouver du jeu n'empêche pas le partage ; tout reste « à prouver ».

Essayé : premier relecteur, 40 000 jeux inventés, ancien code contre nouveau : 9 272 séjours partagés justes, 55 125 écritures non partagées identiques, 21 pannes vues ; second relecteur, 25 scénarios et 17 pannes, toutes vues ; aucun essai affaibli, aucune donnée privée ni année en dur vue.
Non vérifié : npm test complet (lancé par l'auteur), données réelles, effet en ligne, textes fiscaux à la source (lus par l'expert).
