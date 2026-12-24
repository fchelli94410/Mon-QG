Verdict : pro

Base : 03ac9e9ce3196f0f8706f801d799a9a52492ab0d
Relu : a6f948cae9f47af1bf1a1600fb93075fb86ad492

Relectures du code par des agents neufs : acda6b2e276886c5c (« pro », 0 grave, 2 moyens, 3 faibles, version d'avant) puis a3eb05e9ffa00e502 (« pro », 0 grave, 0 moyen, 3 faibles) ; la retouche finale de cinq lignes (préfixe des jeux écrit au seul module des faits, demandé par un essai de la suite complète) par a2f3d72db4bbd52e1 (« pro », même comportement). Avant le code, trois avis sur la fiche : deux « non » (trois graves : entrée renommée, entrée qui change un résultat, source de location meublée ajoutée avec sa règle), puis « pro » une fois le lot réduit aux deux sociétés.

## Essayé par les relecteurs
- Quatorze protections retirées une par une : un essai échoue à chaque fois.
- TVA de FCI rejouée sur 2025 avec et sans la pièce neuve : identique.
- Formes de tous les calculs rangés, dans le code actuel : la liste des jeux lus y est toujours, donc aucun faux refus trouvé.
- Aucune écriture avant un refus ; une panne de lecture arrête le passage.
- Location meublée et passage complet : aucun code touché, sauf une lecture ajoutée au module commun, que le passage complet n'appelle pas.

## Remarques reprises
- Une trace présente mais abîmée comptait comme « rien ne cite la pièce » : elle refuse maintenant, avec un essai par forme.
- L'essai disait la TVA et l'ouverture égales sans le prouver : phrase corrigée.
- Phrase du robot et commentaire inexacts : corrigés.

## Faibles qui restent
- Une liste vide des jeux lus passe encore pour une trace saine ; aucun écrivain actuel ne produit cette forme.
- Une ouverture ou une liasse abîmée fait refuser et nommer tous les absents : prudent, mais le nom dit peut être le mauvais.
- Une ouverture rangée avec une valeur nulle se confond avec « jamais calculée » ; aucun écrivain ne le fait.
- Limite écrite dans la fiche : si une pièce, sa marque et tous les calculs qui la citent étaient effacés ensemble, rien ne dirait qu'elle a existé.
