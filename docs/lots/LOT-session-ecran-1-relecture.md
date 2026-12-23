Verdict : pro
Base : 8141e2395a42301a6266379294607474fdf5813b
Relu : 075842354e015d6ba1abf97f672b12d324b1adf0

Relecture finale par un agent indépendant (ac5cf3eb31fe98939, lecture seule), après deux relectures « pro » (ac94d8fa16f1e103e, aeea3dcbeff9bbd71) dont les remarques sont prises.

GRAVE : aucun. MOYEN : aucun.
FAIBLE : les valeurs inventées de l'essai sont posées par tableaux puis boucle, une forme que le relevé SEC2 ne voit pas ; aucun vrai secret n'est caché, limite du contrôle déjà connue.

Vérifié : même ordre des deux secrets dans api/login.js et api/_lib.js ; secret vide ou absent refusé ; clé mêlant les deux ; tests/interdits.test.js inchangé ; aucun secret dans le code ; la nouvelle branche de guard n'agit qu'avant le 401, utilisateur et ancienne session de lecture inchangés ; liste fermée, à la lettre (réglages de la compta et vue comptable refusés) ; C195 et SEC2 fidèles, limites dites. 10 mutations sur copie, toutes détectées.

Pris aux relectures précédentes : les réglages de la compta (numéros de compte) sont refusés ; chaque paramètre de la compta est contrôlé, une valeur nouvelle reste refusée ; adresse illisible = refus sans exception ; panne des clés de GitHub essayée.

Non fait : aucun essai en vrai, pas d'appelant avant le lot suivant ; la forme réelle de l'adresse après la réécriture de Vercel sera vue au premier passage (en cas d'écart, le code refuse).
