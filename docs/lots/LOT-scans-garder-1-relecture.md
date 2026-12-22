Verdict : pro

Lot scans-garder-1, base 245a27f205c1011de5a8f1b945c4d54f5f05ab66, dernier commit de code relu 27773bbdcb8153d03bd2302133f45afbc6572977.

Relecture par un agent indépendant de l'auteur, en lecture seule. Aucun GRAVE, aucun MOYEN.
- Sept mutations (nouvel essai dans un « reste », erreur dite, abandon à 30 jours, journal, jour de lecture, restes à la coupure) font toutes échouer au moins un test.
- Aucun texte perdu trouvé, aucune boucle, les lots neufs passent toujours avant les « reste ».
- FAIBLE : le compteur en attente ne compte pas un « reste » coupé par le temps, ni ceux déjà lus le jour même.
- FAIBLE : un texte qui fait rater la recherche est essayé au plus une fois par jour, sans fin, erreur dite à chaque fois.
- FAIBLE : base lente, un « reste » coupé peut n'avancer que d'un texte par passage ; les suivants attendent (ordre de lecture : lot suivant).
- FAIBLE : un vieux texte peut encore remplacer un plus récent, sans la borne des 30 jours (date du lot : lot suivant).
