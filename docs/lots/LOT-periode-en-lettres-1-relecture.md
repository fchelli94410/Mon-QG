Verdict : pro

Lot periode-en-lettres-1, relecture indépendante de base f366551826883f91a7ad06290266a84620c5d2d1 à relu 48eb69ed892fda6a11e55d386bd1ba73b397f254 (agent adaf86f5b1ada8861, après une première relecture « non » de l'agent a0cb152a8698ba232).

Première relecture (non) : GRAVE, « à » accentué devenu « a » après retrait des accents n'était plus reconnu par EN_LETTRES : une période en lettres non lue disparaissait sans raison ; MOYEN, « 1 er » sans année sans raison. Corrigé avant le relu (séparateur « a » et « \s*er » dans EN_LETTRES, test « relecture »).

Seconde relecture (pro, 0 GRAVE) : correctifs vérifiés ; 17 cas des essais mot pour mot ceux de la fiche ; aucun nom ni chiffre réel ; essais de casse : années absentes, au début, sur deux chiffres, bissextile, mots contenant un mois, deux périodes, fragment non lu : conformes.
- MOYEN (reste) : dates enchaînées mal formées (« du 16 au 31 décembre 2025 au 15 janvier 2026 ») lues en partie sans raison ; même défaut que l'expression en chiffres d'avant ; lot suivant : refuser un début de période placé juste après un séparateur.
- FAIBLE : phrase datée qui n'est pas la période facturée lue comme en chiffres (risque accepté par la fiche) ; « édu 1er au… » artificiel ; la fiche dit « deux formes », le code en lit trois (jour seul « du … au … » compris, dans les cas réels) ; tiret collé non lu (prudent).

Tests : node --test tests/periode-en-lettres-1.test.js tests/compta-lotA24d.test.js : 29 réussis, 1 échec d'environnement (« pannes », réglage privé absent), identique à la base ; 307 fichiers voisins : mêmes échecs qu'à la base, sauf le nouveau fichier.
