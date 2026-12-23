Verdict : pro

Relecture indépendante du lot A63d (causes calculées des écarts avec le FEC du cabinet : dotations, prêts entièrement partagés, intérêts courus), 23/12/2026.

- Base : 05ebc6f26e188ab1a7e5137530064db7587effd6
- SHA relu : e3e54933bca3f55c94242f3eb1a77a5ab7e49966
- Relecteurs du code : agents abbee0ebd632f613e (7e40893a16cc804146d36ad858622714acc7d503) puis af090d9f76e719a67 (lot entier jusqu'au SHA relu), distincts de l'auteur. Avis avant le code : agents a6ed60ce30922f450 et a91e6ed732147a103 (« non »), puis a62158deecda44278 (« pro »).

Premier passage : non, un GRAVE. Un numéro d'immobilisation porté par deux lignes du tableau ne bloquait qu'un des deux comptes d'amortissement : un défaut de l'appli était expliqué comme un écart du cabinet. Corrigé avec son test. Corrigés aussi : cause de dotation ne gardant qu'un seul côté, un test par garde, correspondance de comptes, ordre des causes refusées, extourne au 31/12.

Deuxième passage : pro, aucun GRAVE. 36 altérations du code, 32 vues par un test ; environ 20 000 comparaisons tirées au hasard, refaites avec les entrées mélangées : aucun chiffre changé, aucune cause refusée, aucune ligne citée deux fois, aucune exception, aucun compte des trois familles sans raison dite.

Restes notés, non bloquants, à reprendre dans le lot suivant :
- prêt dont il ne reste des lignes que d'un seul côté (échéance oubliée par le cabinet) : la cause dit « montants différents » ; un motif « lignes d'un seul côté » serait plus exact ;
- écriture mêlant deux prêts : la contrepartie de même montant peut être celle de l'autre prêt ; totaux inchangés ;
- contrepartie déjà prise par un autre prêt : garde présente, essai à ajouter ;
- dotation calculée à zéro par l'appli avec une réserve : ne bloque pas la cause, dont le motif reste vrai ;
- immobilisation absente chez le cabinet dans un total regroupé : non décelable par règle, l'effet est affiché ;
- à-nouveau du cabinet au 1688 : bloque la cause des intérêts courus, par prudence, avec sa raison.

Non vérifié par les relecteurs : le résultat sur les vraies données, à constater en ligne (voir controle_en_ligne).
