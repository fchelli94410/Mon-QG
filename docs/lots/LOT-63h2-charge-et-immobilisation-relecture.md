Verdict : pro

Lot 63h2 : achat compté par le cabinet en charge et en immobilisation. Base 4093204501972148e3b9036b35b2315546d3433f, relu 77541624011d66b9546ad59a134780da6f79e48f. Relecteurs indépendants, lecture seule.

1. Première relecture (agent a3b6a92b1013fd52e), sur ba132a65b3a2a6d51da6e59de152679f25f9907f : pro, 0 grave. MOYEN : la raison « charge et immobilisation dans l'appli » sortait à tort quand un autre achat du même montant est inscrit des deux côtés. Corrigé, essai ajouté (rouge avant, vert après).
2. Deuxième relecture (agent a21c4c440b1b6ec1c), sur 9268b7c68be6e806265985d9427967493a463783 : pro, 0 grave, 0 moyen. FAIBLE : si l'appli a le même achat en charge et en immobilisation, et que le cabinet a en plus une autre immobilisation du même montant absente de l'appli, la cause tient et l'erreur de l'appli n'est pas dite ; les comptes seuls ne départagent pas. Limite écrite dans le code et dans la fiche de fin.
3. Troisième relecture (agent a65710e9307049164), sur 77541624011d66b9546ad59a134780da6f79e48f, après la fusion de recette et avec les cas essayés : pro, aucun défaut de code. FAIBLE : « leurs lignes restent sans cause » est montré par l'essai des causes croisées, pas par celui de l'immobilisation partagée.

Vérifié : règle « double » inchangée ; une ligne de l'appli n'est ni citée ni jumelle ; aucun achat effacé des deux côtés dans les combinaisons essayées ; formes illisibles refusées sans exception ; anciennes causes lues comme avant ; essais existants non modifiés ; aucune valeur réelle dans le dépôt. Vraies lignes essayées par l'auteur, hors dépôt : non vues par les relecteurs.

4. Quatrième relecture (agent ad72dbdff8e92368e), sur d76634d0f7e9f7a9bd64820169b54c2fa4726dde, après le refus de la recette sur un numéro de compte d'essai pris pour une valeur privée : pro. Seul changement du lot depuis la troisième : « // inventé » en fin de ligne 402 de tests/compta-lotA63a.test.js (remède écrit en tête de tests/valeurs-privees.test.js) ; aucune assertion changée, fichiers du lot identiques après la fusion de recette.
