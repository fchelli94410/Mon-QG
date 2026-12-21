Verdict : pro

Lot Chelsy-37d (21/12/2026), action 37 : version du lecteur des factures du cabinet passée de fac-entite-v1 à fac-entite-v2.

- base : c767323519f0565ac396abedb12190283421d948
- relu : fd55fa4cdb94d74130d9deb4d8f2d40de1b812fc
- relecteur : agent indépendant ab61ae52e4c47e768 (Sonnet), 0 GRAVE, 0 MOYEN.

Cause : le lot 37c a changé le lecteur (avoir accepté) sans changer sa version ; la règle « lu une fois » (clé doc = empreinte + version) n'a pas relu l'avoir refusé en v1 (robot 50838254386 : « déjà rangé, rien relu »).
Vérifié : changement de version = toutes les factures relues une fois, faits v1 gardés à côté (ajout seul), jeu fac-<entité> pris sur la seule version courante ; aucune dépendance à « fac-entite-v1 » ; JSON valide ; tests du lot à 0 échec.
FAIBLE : la 1re passe relit toutes les factures (voulu).
