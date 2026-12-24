Verdict : pro

Lot A77se, somme due au 31/12 par Airbnb et Abritel. Trois relectures indépendantes, aucune par l'auteur ; réponses reprises sans changer leur sens.
Base : 690c710fd3e289f75a9e0f8eddb292e6e1d560fc
Relu : 156022e5fd8d545d0cd30bf9671124bd23f614b8

## 1. Lot entier (agent ace325520968e1d60), jusqu'au commit f7efdd26 : « pro », aucun GRAVE
- MOYEN : crédit Abritel d'un autre bien pris pour un paiement, d'où une somme à zéro. Corrigé : un crédit d'un autre bien ne paie jamais.
- MOYEN : un export de l'an d'avant rend Abritel inconnue. Première correction refusée à la relecture 2 ; gardé dans le sens prudent, écrit en tête du module et dans le plan.
- FAIBLE : essai des biens distincts sans crédit portant un bien. Corrigé.
- FAIBLE : raison PayPal affichée pour Abritel. Reformulée : « pour cette plateforme ».
- FAIBLE : une ligne Abritel à zéro rend la somme inconnue. Gardé, conforme à la fiche.

## 2. Lot entier (agent a8814b86bdbdf1312), jusqu'au commit 44428a19 : « non », un GRAVE
- GRAVE : export Abritel de l'exercice tiré trop tôt, couvert par l'export de l'an d'avant réenregistré plus tard : somme à zéro à tort. Corrigé : chaque export du jeu doit être daté d'après la clôture, sinon inconnue ; essai ajouté.
- FAIBLE : deux biens payés le même jour du même montant, chacun son crédit, dits ambigus. Corrigé, essai ajouté.
- FAIBLE : reprise pas encore retenue non essayée. Essai ajouté.

## 3. Lot entier (agent ab06a295de9b4e17a), jusqu'au commit relu : « pro », aucun GRAVE
- MOYEN : Abritel reste inconnue tant que l'export de l'an d'avant est daté d'avant la clôture. Remède pour un lot suivant : garder l'exercice de chaque export dans le jeu.
- FAIBLE : la réserve « classement-en-double » n'arrête pas le calcul. À ajouter au lot suivant.
- FAIBLE : la date lue est celle de l'enregistrement du fichier : un export tiré trop tôt et réenregistré après la clôture passe. Le résultat reste « à prouver ».
- FAIBLE : deux biens, même montant, un crédit avec bien et l'autre sans : dit ambigu. Prudent, gardé.
- Contrôlé : aucune écriture ni aucun solde changé ; réponse du robot : un code et un nombre ; aucune donnée privée ; preuve des paiements Abritel inchangée.
- Non contrôlé par les relecteurs : données réelles, suite entière des essais.
