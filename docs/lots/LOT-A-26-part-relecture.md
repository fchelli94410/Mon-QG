Verdict : pro

Lot A-26-part (action 26, case 244) : part d'un lot dans un avis foncier commun à plusieurs lots, prouvée année par année.
Base : d735e5fe65e21d261fc81c2943efc94ed9e212c1
Relu : 3b159839f2224720239633630995bf14f69906c3

Trois relectures indépendantes, en lecture seule, chacune par un agent neuf qui n'a rien écrit du lot.

## 1re relecture (agent aafce704559d352a5, jusqu'à ff1f112cd297c1b7cd2f501d5ca8404a8a225593) : « pro », 0 GRAVE, 0 MOYEN, 5 FAIBLE
- Ancien et nouveau code comparés sur 60 000 entrées aléatoires sans bien à part : résultat identique. Avec bien à part, 60 000 autres : jamais deux parts la même année, montant toujours égal à l'avis × part, aucune ligne disparue.
- Règle identique au mot près entre config/decisions-compta.json et docs/lots/LOT-A-26-part-regle.md ; expert différent des relecteurs.
- Rejeu hors dépôt sur les avis de 2025 : égal à l'attendu écrit d'avance ; en 2026 le lot reste à prouver.
- FAIBLE corrigés ensuite : une entrée recopiée sous l'année suivante passait, car la date de lecture était dans la source ; texte de la source trop affirmatif ; détail trompeur quand deux avis existent.

## 2e relecture (agent a6cfc40b47aea28f9, commit 5cfc128105148c41d5e963c6061952cb96744189) : « pro », 0 GRAVE, 0 MOYEN, 5 FAIBLE gardés
- Tests du lot : 25 sur 25. Vraie entrée de 2025 acceptée ; recopiée sous 2026, refusée.
1. Bornes de l'expression qui lit les années : trois mutations survivent, code juste.
2. Une année écrite à deux chiffres dans la source n'est pas vue : la relecture de la configuration reste nécessaire.
3. « Loué les douze mois » n'était pas écrit dans la note relue ; preuve ajoutée ensuite à la note (12 loyers du gérant égaux à la banque), pas revue par le relecteur.
4. Une phrase de PLAN-RECONSTRUCTION.md, complétée ensuite.
5. Aucun test ne fige la fraction ; seul le rejeu hors dépôt la contrôle.
Gardé de la 1re relecture : un second avis foncier du même bien rangé dans un autre domaine n'est pas vu ici.

## 3e relecture (agent a943ca363b96a00c5, commit 3b159839f2224720239633630995bf14f69906c3) : « pro », 0 GRAVE, 0 MOYEN, 1 FAIBLE sans effet
- Un seul test change (avis payé en deux débits). L'ancien ne distinguait pas « part sur l'avis entier » de « part débit par débit » ; le nouveau échoue si le calcul se fait débit par débit (mutation essayée). 25 tests sur 25.

## Pas vérifié
Résultat en ligne (fin_lmnp.impots) : à lire après le prochain passage du robot Classement.
