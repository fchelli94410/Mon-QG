Verdict : pro

Base : 7934d88ae62e41b779c1e7ca46424030b7be7cbb
Relu : 4d24c69df976bf2ee526754d2efaade8564b8bc1

Première relecture sur e74c38590dcba49fdf415698714a5b26bedc123a : pro, 0 GRAVE, un MOYEN (fait de titres seul sans sa réserve) et trois FAIBLES, tous repris. Seconde relecture du lot entier, reprises comprises : pro, 0 GRAVE.

MOYEN non bloquant : api/_compta_papiers_lus.js:38 : fiches en panne et ligne « à prouver » citant un document et un fait : « non lus » puis « lu, pas ouvrable ici », sans la réserve ; l'étiquette « sans preuve » reste.
FAIBLE : « non lus » dit deux fois si deux groupes ont des documents.
FAIBLE : tous les faits d'une écriture partagent une clé ; un fait de titres et un autre fait prouvé perdent la réserve des titres.
FAIBLE : compta/preuves/preuve-case.js:31 : deux formes de preuve de titres non reconnues ; aucun code ne les produit.
Limite acceptée : le papier d'une ligne prouvée paraît aussi sous une ligne « à prouver » de la même écriture ; l'étiquette et la raison les distinguent.
