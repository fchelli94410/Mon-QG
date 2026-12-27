Verdict : pro

base : bd79492947dc2c87c514826cad5d5e4396aa3a2e
relu : 75c64a64bf28dd1a10de3ee2198485a9dd350ae3

Relecture indépendante : agent abb0ee139550b21d1.

GRAVE : aucun. Aucune fuite actuelle du provisoire, aucun montant proposé ni sommé.

MOYEN (restent, à traiter dans le lot de l'écran, avant qu'une vraie liste soit rangée)
1. Provisoire réappliqué seul si la liste revient à « trouve: null » après un papier trouvé, ou si une ligne change puis revient (compta/preuves/papiers-manquants.js:41-43). La fiche l'interdit à celui qui prépare la liste, le code ne le contrôle pas.
2. L'essai bloquant se contourne par des lectures larges écrites autrement (requête sans « select », « neq », « gte », expression SQL, clé fabriquée en morceaux). Les journaux et liasses des sociétés ne sont protégés que par la recherche dans le code, pas par un calcul rejoué.

FAIBLE
3. La surveillance de l'essai ignore etatPlusieurs ; il est trop strict sur un simple commentaire ; le lot de l'écran devra compléter la liste des noms, à préciser dans son en-tête.
4. « 1 500 TTC », « 200k » dans un texte passent ; « 5,55 % » ou « le 15.12 » rendent la ligne illisible, dite en nombre seulement.
5. Apostrophe droite ou courbe : deux papiers au lieu d'un.
6. Quatre mutations survivent (borne haute de l'année, accents, hasOwn de la vue, source d'une annulation).

Essayé : 24 essais du lot, 33 mutations dont 29 attrapées, 25 ajouts de code contre l'essai bloquant, retours en arrière de la liste.
Non vérifié par le relecteur : npm test complet (lancé par l'auteur, 0 échec), vraie base, écran, « rouge avant le code » : l'auteur dit que le module a été écrit avant les essais, contrôlés ensuite par 25 pannes provoquées, toutes vues.
