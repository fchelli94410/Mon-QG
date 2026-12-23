Verdict : pro

base : 12f00c1eb2f142e9c8610f35953b45227b7f344a
relu : e169e71ff6ca1278045eececcde9f9622487af3f

Deux relecteurs indépendants à la suite (23/12/2026), chacun dans sa propre copie.

1re relecture (commit 9b3a7feb) : pro, aucun GRAVE. MOYEN : contrôle « partagé » limité au dossier de l'année ; quatre changements volontaires du code non vus par les essais ; paramètre de conflit de la copie non pris en charge sur un OneDrive personnel. Corrigé dans le commit relu ensuite : dossiers parents contrôlés, attente demandée par OneDrive suivie, base relue une seule fois par état, copie reconnue par son empreinte, essais ajoutés.

2e relecture (lot entier) : pro, aucun GRAVE, aucun MOYEN. Les quatre changements volontaires sont maintenant vus par les essais.

3e relecture (réunion avec la branche recette, deux lignes changées par deux fils) : pro. Les deux côtés sont gardés ; aucune autre différence avec la fusion automatique ; aucun nouveau parcours de OneDrive.

FAIBLE, laissés
- api/_compta_archive.js:50-56 : mémoire de 5 minutes propre à chaque machine : au pire un passage rouge à tort, jamais un faux « 0 écart ».
- api/_compta_archive.js:39 : une demande de copie relancée après une panne peut être refusée parce que la première a réussi : rouge une fois.
- Deux copies de même empreinte et d'extensions différentes : une seule est relue.
- Le paramètre de conflit est écrit pour les comptes professionnels ; à voir au premier passage réel.
- pc/fouille.mjs peut trouver une copie si l'inventaire du PC l'a rangée : à voir après le premier passage.
