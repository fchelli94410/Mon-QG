Verdict : pro

Lot e40-3 : retrait de la case 5NZ de l'action 40 (déclaration de revenus, jeu « cases40 »).
Base : ded9955b7559e1c3cefc21e4a72b06fbcc71c19e
Relu : 43bb80fb43965db6ecc751320c84aa92ddd7a295

Avis avant code : agent sonnet indépendant a4f53606679fd7790, « pro » (recopié dans docs/lancements/LOT-e40-3.json ; ses deux réserves sur la fiche, 5NY = déficit de l'exercice et compteur « à prouver » en baisse de 1, reprises avant le commit de la fiche).

Relecture du code : agent sonnet indépendant ad8d2d8a67748131f, lecture seule, « Verdict : pro », 0 GRAVE, 0 MOYEN, 3 FAIBLE. Vérifié par lui : absence de 5NZ sur les 2042, 2042 C, 2042 C PRO, 2042 RICI et la notice 2041-NOT des revenus 2025 (5NA revenus, 5NY déficits cas général) ; seule différence de config/perso.json = 5NZ retirée de papiersFiscaux.declaration.actions.40, valeur publique bien lue en ligne (config/prives.json ne la rend pas privée) ; jeuDeclaration classerait une 5NZ imprimée « à classer » ; version cases40-v3, textes et compteurs cohérents (attente29 de 3 à 2) ; IMP-5 échouerait si 5NZ revenait ; aucun montant réel ni nom ajouté, aucune valeur déduite.
FAIBLE (non corrigés, sans effet sur 2025) : 1) compta/faits/statut-bic.js:140 cite encore 5NZ (fichier du lot A-5c, non touché ; effet seulement sur une ancienne déclaration qui l'imprimerait) ; 2) E40-2 n'a pas d'essai avec 5NY imprimée (antérieur au lot ; ATTENTE_29 traité avant l'impression) ; 3) le passage de 21 à 20 cases du jeu 2025 est à constater en ligne, pas acquis.
Aucun montant affiché ne change : 5NZ n'a jamais été imprimée ni valorisée ; seules la liste des cases et les compteurs perdent une ligne.
