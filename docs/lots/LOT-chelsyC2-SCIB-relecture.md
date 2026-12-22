Verdict : pro
Lot chelsyC2-SCIB (contrepartie d'une ligne de banque choisie par le nom de tiers imprimé dans le libellé : remboursements de comptes courants des SCI vers le compte courant de chaque SCI ; règle de classement inchangée ; moteur commun : champ de ligne « contre » facultatif).
base 0b9c2003d96f71e9a129e520d170876dea6675fd
relu 759d3164b4b339734ff8e43537e95a67903f3e39

Relecture 1 (Sonnet, sur a6449e04) : « non ». MOYEN : nom cherché en sous-chaîne, un nom prolongé allait sur le compte d'une SCI. Corrigé dans 759d3164 : nom entier (bord ou caractère ni lettre ni chiffre), deux graphies du même compte = ce compte, regles non vide, tests C2-SCI-B-4 et assertions de config plus strictes.

Relecture 2 (Sonnet, sur 759d3164) : « pro », 0 GRAVE, 0 MOYEN, 34 tests ciblés verts ; libellés prolongés, accentués, vides, deux tiers différents = compte d'attente ; injection depuis la config refusée par le contrôle ; moteur commun inchangé sans « contre ».
FAIBLE reportés : borne de début du nom non testée ; nom de config avec espace final accepté par le contrôle (effet prudent) ; contrôle de config appelé par les tests seulement ; nom de société cité dans un commentaire de code ; nom cherché aussi dans le motif du virement ; graphie sans espace absente (compte d'attente) ; accents non normalisés ; réserve 455 ou 267 sur un seul compte courant (lot SCI-C).
