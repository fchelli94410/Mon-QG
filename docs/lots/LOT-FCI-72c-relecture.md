Verdict : pro

Lot FCI-72c (écart n° 5, première partie, 24/12/2026) : sans ouverture rangée en base (exercice 2025), les charges constatées d'avance (486) d'ouverture sont reprises au 1er janvier depuis le FEC de l'exercice précédent. compta/faits/journal-entite.js appelle, dans un « else » du bloc if (lue) resté intact, compta/faits/cca-ouverture.js › reprisesCca avec les lignes du FEC (compte, date, débit, crédit, n° d'écriture, journal), hors journal d'ouverture, seulement si l'entité règle od.cca. Les causes citent le FEC (paramètre papier, défaut « grand livre » inchangé) et la raison est RAISON_CCA_FEC, suivie de la raison d'ouverture posée sur les sources « extourne- ». Règle societe-reprise-charges-avance élargie (première année 2025), rapport d'expert docs/lots/LOT-FCI-72c-regle.md (agent aca61c17cbf67b056, « pro »).

Base : c5a152032ca13e6372da2e2441a830f399b1ffde
Relu : b8534fa99de68b2138309b9be3f274d779f93c69

Avis avant code : agent a7635d9e2bc469b58, « pro », 0 GRAVE, MOYEN pris dans la fiche.
Relecture du code : agent a9487f08c2cfd6031, « pro », 0 GRAVE, 0 MOYEN dans le code. Essais de pannes : chaque nouveau test tombe sans sa partie du code. tests/compta-lot51e.test.js : deux échecs identiques avec et sans le lot (autres règles), hors lot.
FAIBLE gardés pour un lot suivant :
1. Le test 72c-3 ne distingue pas à lui seul référence et n° d'écriture (72c-1 le fait).
2. Le test 72c-2 vérifie la raison par deux inclusions, pas par égalité (égalité vérifiée par le relecteur).
3. Une regex du test 72c-4 accepte deux causes.
4. Pas de test de deux journaux du FEC au même n° d'écriture (vérifié à la main).
5. Journal d'ouverture du cabinet supposé avoir le code de l'appli (risque faible : dernier jour seulement, pièce de bilan refusée).
6. Aucune garde d'année : un journal plus ancien sans ouverture rangée ferait aussi la reprise (juste, « à prouver »).
7. Texte du PCG au 1er janvier 2026 pour une première année 2025 : stabilité des articles non vérifiée.
