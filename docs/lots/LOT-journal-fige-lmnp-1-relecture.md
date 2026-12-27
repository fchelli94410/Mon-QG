Verdict : pro

Lot journal-fige-lmnp-1 : un journal validé de la location meublée ne se réécrit plus. Mêmes écritures : rangement habituel ; écritures différentes : refus, rien d'écrit ; journal vivant changé : remis depuis la copie. Sans fiche de validation, rien ne change. Base 8f020bac37a0fff10e32349dd742284ae010ef30, relu a52b8a75333200adeec8c1c73a2fb7165d96b03d. Relecteur final indépendant (agent a4d81b12e2100161b), lecture seule.

Première relecture du code (agent a598c4b625fdfaf47) : docs/essais disait que l’écran des cases passe « à recalculer » après tout refus, ce qui est faux pour la banque et le classement. Le cas est maintenant dit pas conforme ; deux essais ajoutés (remise coupée, copie aux cases changées).

Vu par les relecteurs : mêmes réponses et mêmes valeurs qu'avant sans fiche ; pannes à chaque lecture et écriture, validation à chaque instant, deux passages en même temps : aucun journal validé perdu, aucun faux « remis » ; parties du code retirées une à une : un essai rougit à chaque fois ; aucun montant, compte ni nom dit par le robot.

Défauts gardés, pour le lot du bouton de validation (aucune fiche de validation n'existe avant lui) :
- MOYEN : après un refus, le grand livre reste « à recalculer » au lieu de montrer le journal validé (api/_compta_grand_livre.js).
- MOYEN : après un refus sans changement de liasse, de version ni de choix (banque, classement, relevés, pièces, plateformes), les cases restent dites « à jour » ; leurs montants sont ceux du journal validé (api/_compta_cases_lmnp.js).
- FAIBLE : docs/essais ne cite que la banque et le classement pour ce point.
- FAIBLE : validation arrivée pendant le calcul : le refus ne contrôle pas le journal vivant ; le passage suivant le fait.
- FAIBLE : « journal-valide-remis » n'est dit qu'une fois.
- FAIBLE : la rubrique « biens » qui change seule bloque tout nouveau journal après validation ; à traiter au lot du bouton.
- FAIBLE : un journal validé avant l'arrivée de « biens » n'a pas cette rubrique dans sa copie.
