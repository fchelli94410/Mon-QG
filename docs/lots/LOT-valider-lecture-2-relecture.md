Verdict : pro

Base : ac817e270705eca08c4d26f79116b73a07e9f8d0
Relu : ba7970f706fd07c218afd443fdb2e0cf0fba591c

Deuxième relecture, par un agent neuf : 0 GRAVE, 0 MOYEN. Le GRAVE de la première (recherche des papiers rangée avec sa date, donc toujours refusée) est corrigé et essayé de bout en bout : vrai rangement du journal, vrai rangement de la recherche, vraie route, données inventées. Formes de toutes les valeurs lues comparées à qui les écrit.

FAIBLE 1 : « au moins », nombre 0 et montant 0 possibles ; l'écran ne doit pas écrire 0 € seul (repris dans la fiche valider-ecran-1).
FAIBLE 2 : le total des papiers est la somme des motifs mesurés, comme la fiche le demande ; égal au montant du jugement.
FAIBLE 3 : un cas inventé des essais n'est pas réaliste (recherche pas finie sans la raison des lignes à prouver) ; le code est juste.
FAIBLE 4 : compta/preuves/sans-justificatif-liste.js touché sans être dans la liste de la fiche, et réponse 500 pour une faute de calcul, non prévue : justifiées et testées.
