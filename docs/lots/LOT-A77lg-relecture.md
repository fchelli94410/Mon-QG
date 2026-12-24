Verdict : pro

Lot A77lg, lettrage provisoire des comptes 467 d'Airbnb et d'Abritel. Relecture indépendante (agent aeac83cb37c13479b, jusqu'au commit 38367ea7), pas par l'auteur : « pro », aucun GRAVE.
Base : 3821ab784faa9962b00e52005fc91ad5bda105ce
Relu : 6eb5b3014f236fb258539744d24e2c0af615af6e

## Remarques
- MOYEN : pour les séjours d'un autre profil, la ligne du journal est jugée par la règle de journal-autre-profil.js, la lettre par celle des versements. Deux versements du même montant les mêmes jours avec deux crédits : lignes « à prouver » au journal, mais réunies et lettrées ici. Le groupe est juste. À unifier avant la lettre définitive (à la validation).
- FAIBLE : l'essai par le vrai branchement ne contient aucun groupe lettré ; à vérifier en ligne.
- FAIBLE : l'essai « autres clés d'export » ne compare que la lettre et le crédit.
- FAIBLE : un séjour au net nul n'a pas de ligne au 467 ; son versement reste sans lettre, avec la raison « ligne absente » : prudent, texte à préciser.

## Contrôlé par le relecteur
- Preuve de paiement existante comparée à l'ancienne sur environ 270 000 tirages : aucune différence de statut ni de raison.
- Environ 40 000 tirages de lettrage : aucune somme non nulle, aucune ligne dans deux groupes, reste toujours égal au solde, ordre sans effet.
- Entrées cassées : « calcul impossible », aucune exception. Aucune écriture ni réponse publique changée, aucun nom ni montant réel.
- Non contrôlé : vraies données, suite entière, source BOFiP citée.

## Trois réunions avec la recette (agents a6f82bd3cd537f3e3, a27520ffc5ecdaa0e, a3d4f92c13c8a6a2a), jusqu'au commit relu : « pro » chaque fois, aucun GRAVE ni MOYEN
- Les deux côtés des conflits sont gardés ; les lots reçus (extournes d'ouverture, conciergerie, TVA des factures) n'écrivent pas aux comptes 467 d'Airbnb et d'Abritel.
- Le numéro de branchement reste celui de la recette : la version du module de lettrage, rangée avec les sources, suffit à faire refaire le calcul.
