Verdict : pro

Lot chelsyC2-2b1a : api/_liasse_is.js › centimesIS, source unique des montants des cases IS en centimes (comptes classés bilan, résultat, « dont » ; totaux 2033-A et 2033-B cadre A ; 136 = comptes 12 + 310), appelée par liasseIS dont les sorties restent identiques.
Base : c920c7a300aae15f1469f028d31b7a971d287ab7
Relu : 129694659c06f8c28272332932599d51e1e0cd3b

Origine : le plan 2b1 a reçu 2 relectures « non » (plan-c2-2b1-v1.md, -v2.md) ; découpé en 2b1a (ce lot) et 2b1b (statuts R1).
Relecture 1 (agent a809e73b7c8ce4bcc, sur 0f54537114272042a71954364564598c68f11f26) : « non », 0 GRAVE, 1 MOYEN : le cas « nonClasse » n'avait aucun compte réellement sans case (classe 9 écartée par classer), le mutant « nonClasses vides » survivait. Corrigé : comptes inventés de bilan et de charge sans case, instantané refait avec l'ancien code, test C2-2b1a-4 ; FAIBLE repris (JSDoc, alias).
Relecture 2 (agent a555f38d41602c6cc, base..relu entier) : « pro », 0 GRAVE, 0 MOYEN. Instantané = sortie de l'ancien code ; ancien et nouveau liasseIS identiques sur 20 000 balances aléatoires (JSON, ordre des clés compris) ; centimes entiers sans arrondi ; 12 mutants tués ; aucune valeur réelle.
FAIBLE gardés : listes PROD et CHEX écrites deux fois (centimesIS et liasseIS) ; alias bil/res/dont dans liasseIS.
