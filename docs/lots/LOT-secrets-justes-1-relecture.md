Verdict : pro

Base : 2a8d6ddad857c5865e0a70190f632bde1bc2fc01
Relu : 7c947603783d0bf93e01eba8f558f30dd500668a

Première relecture (5b88b309e3528257948ca8ed0c0e558f09dbf61f) : non. GRAVE : sur un texte énorme, la recherche du repère de suivi débordait la pile et la sauvegarde échouait. Corrigé.

Deuxième relecture (51304a09fbc109e862f03ef15ca784b2d5b29b13) : pro, 0 GRAVE ; mais la suite entière a refusé un faux secret écrit en clair dans un essai. Essai corrigé, et code récrit plus court : adresse jugée par une seule expression sur la case entière, chaque ligne jugée une fois.

Troisième relecture (65f7388039df1fc4c75b263129f0d58a8f816b9e) : pro, 0 GRAVE. 150 000 textes au hasard, vingt adresses, fichiers compressés piégés, 15 mutations.
MOYEN, corrigé : une adresse de plusieurs millions de signes débordait encore ; au-delà de 1000 signes, elle est comptée sans être cherchée (les vraies font moins de 300 signes).

Quatrième relecture, sur l'écart (7c947603783d0bf93e01eba8f558f30dd500668a) : pro, 0 GRAVE, 0 MOYEN. L'essai échoue sans la borne ; tenu jusqu'à 32 millions de signes.
FAIBLE : code d'avant ce lot (api/_secret.js) : débordement possible sur certains textes au hasard de plus de 11 millions de signes, pareil avant et après ; autre lot.
FAIBLE : environ 0,8 seconde par million de signes sur une adresse énorme.

Non vérifié par les relecteurs : la vraie base, les 98 lignes relues, la nuit en ligne. Les 98 lignes ont été jugées par l'auteur sur leur forme et leurs mots publics, sans afficher de valeur ; deux sources douteuses restent comptées.
