Verdict : pro

Lot cloture-exercice-1 : fermer un exercice (fini, journal validé et intact, aucune correction en attente, année d'avant close), dire son état et tenir le verrou des écritures. Module pur, pas branché. Base bf914541a6f8670ddbc36bec4442d6c1405d6d11, relu 4157a78a00ec3d56a25f0c7b4f1c01460c4d3da7. Relecteur final indépendant (agent a207453dbd355a98f), lecture seule.

Première relecture du code (agent a67c3628fc2990d0a) : une liste de corrections abîmées (élément nul, nombre, objet vide) donnait « ouvert » et ouvrait le verrou. Corrigé : la chaîne est lue par le module des corrections face au journal validé, essais ajoutés.

Vu par le relecteur final : 15 essais réussis ; 643 chaînes de corrections produites par le vrai module, aucune refusée à tort, chaque clôture acceptée relue « clos » ; aucune clôture permise avec une correction en attente, un recalcul pas à jour, une autre société ou une autre année ; aucun montant dans la réponse.

Écrit après le code et non avant : les essais ont été vus rouges sur un module vide, puis verts ; ceux de la correction ont été vus rouges sur le code d'avant.

Défauts gardés, à reprendre avant le branchement :
- MOYEN : une correction validée abîmée de la même façon dans ses lignes et dans sa cible passe la lecture du module des corrections ; la clôture reste refusée, mais le verrou reste ouvert aux corrections. À corriger dans journal-corrections.js.
- MOYEN : une rupture dans une année plus ancienne que la précédente n'est pas signalée ici ; l'appelant contrôle toutes les années closes.
- FAIBLE : les corrections en attente ne sont pas cherchées tant que l'exercice n'est pas fini.
- FAIBLE : le verrou relit tout le journal ; l'appeler une fois par rangement, pas une fois par écriture.
- FAIBLE : un réglage de sociétés tout à fait anormal peut lever une exception dans anneeValidable.
