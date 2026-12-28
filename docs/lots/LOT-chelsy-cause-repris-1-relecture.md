Verdict : pro

Lot chelsy-cause-repris-1 — relecture indépendante du code (lead développeur + expert-comptable), 28/12/2026, lecture seule.
Base : a9e39a0a893f47c09e4fe585a35de2807ea8a538 (commit de la fiche)
Relu : 929b3e2e96e3fd92eff0b2726a3dd5436563b3b6
Périmètre : git show 929b3e2e (compta/faits/liasse-entite.js, tests/chelsy-cause-repris.test.js, 8 tests de version). Lu aussi : fiche docs/lancements/LOT-chelsy-cause-repris-1.json (avis_avant_code MOYEN 1 à 3), comparer (journal-entite.js:1150), compterCases, les 8 règles.

Tests lancés dans un worktree à part (supprimé ensuite) : chelsy-cause-repris + les 8 tests de version (chelsy-c2-2c6, chelsy-c2-compteur, chelsy-c2-rf28, chelsy-cause-case-2, chelsy-cause-case, e48-calc, fci-repris-depose, reprise-n1-branche) : 117 tests, 117 réussis, 0 échec, 0 sauté. Plus aucune trace de liasse-entite-24 dans le code ni dans les tests.

Avis :
- MOYEN 1 (débit/crédit) intégré : liasse-entite.js:558, seulement dans la branche avec od. La ligne reprise à écart sans od est refusée (l.535). Une seule égalité suffirait : avec od === appli_solde − gl_solde, l'égalité au débit entraîne celle au crédit. C'est pour cela que retirer un seul des deux contrôles ne fait échouer aucun test : ce n'est pas un défaut. Si les champs débit ou crédit manquent (undefined), le calcul donne NaN et la ligne est refusée.
- MOYEN 2 (texte) intégré : l.566, « écriture reprise des comptes N-1 approuvés (à-nouveau ou son extourne), jamais prouvée ». Le texte ne dit jamais « prouvée » pour la part reprise.
- MOYEN 3 (version) intégré : liasse-entite-25, 8 tests à jour.
- Statut et montant des cases : inchangés. Seuls la cause et la raison d'une case déjà « ecart » changent. compterCases ne lit pas la cause. sans_cause baisse ; la case reste en écart et bloquante.
- Écart masqué : la couverture partielle est refusée (cr-3), le mauvais signe aussi (od !== écart), et deux erreurs qui s'annulent sur le solde aussi (cr-6, essai de retrait du contrôle : cr-6 et cr-8 échouent). Une ligne d'OD « a-prouver » est refusée (cr-4), une ligne « a-prouver » aussi (cr-5), un statut inconnu, null ou undefined aussi, sans exception (cr-9). FCI suit la même règle (cr-8). Deux calculs donnent le même résultat (cr-10).
- Valeurs privées : aucune. Les numéros de compte sont ceux du plan comptable général, les montants sont inventés, et ni nom ni secret ne figure dans le code ou les tests.

MOYEN A — tests/chelsy-cause-repris.test.js:56 (cr-2) ne prouve pas son piège. J'ai retiré le garde `if (reprise && !avecOd) return null;` (liasse-entite.js:535) : cr-2 et tout le fichier restent verts. Le jeu est refusé pour une autre raison : notaireLu(journal) rend null, car aucun statut « frais du notaire » n'est présent. Le code est juste, mais ce piège de la fiche n'a pas de test bloquant (règle 7). À corriger dans ce lot ou le suivant : ajouter à cr-2 une lecture du notaire prouvée qui ferait passer la cause garde_exacte sans le garde, et vérifier que le test devient rouge quand on retire la ligne 535.

FAIBLE 1 — liasse-entite.js:527 : une ligne reprise SANS écart est acceptée sans contrôle débit/crédit. C'est le même traitement qu'une ligne prouvée sans écart, la case reste « ecart » et le compte est cité comme repris. Aucun chiffre ne change.
FAIBLE 2 — Le contrôle compare des totaux par côté. Deux erreurs qui s'annulent du même côté (deux débits faux en sens contraire) restent invisibles. C'est une limite des données de comparaison (pas de détail des mouvements), et la case reste bloquante.
FAIBLE 3 — Le texte de controle_en_ligne de la fiche est figé et garde l'ancien libellé « solde de départ repris des comptes approuvés, jamais prouvé ». Le contrôle en ligne et le champ fin de docs/lots doivent chercher le texte du code (l.566), comme le demandait l'avis MOYEN 2.
FAIBLE 4 — L'avis MOYEN 1 demandait de vérifier sur le jeu réel, avant le code, que la ligne 768000 remplit la condition débit/crédit. Je n'ai pas pu le voir dans le commit. L'auteur doit en donner la preuve dans fin, sinon le contrôle en ligne montrera sans_cause toujours à 1.

GRAVE : aucun.

---

## Relecture de d602038dd07305588f3bf27f17e64cec9d3f06cd (lot chelsy-cause-repris-1 : cr-2 renforcé)

Relecteur indépendant (lead développeur + expert-comptable), 28/12/2026, lecture seule, worktree détaché.

Verdict : pro. GRAVE : aucun.

Vérifié par mutation dans le worktree : la ligne `if (reprise && !avecOd) return null;` (compta/faits/liasse-entite.js l.535) neutralisée :
- nouveau cr-2 : ÉCHOUE (cause attendue null, obtenue « ecarts-des-comptes ») ; les 10 autres essais restent verts ;
- ancien cr-2 (version d602038d^) : RÉUSSIT malgré la mutation : le renforcement corrige bien le MOYEN A.
Fichier remis à l'identique (git status vide). La garde inventée (100) vaut bien gl − appli du 768000 (−3000 − (−3100)) ; lecture du notaire marquée « inventé ». Essais sans mutation : 73 / 73 avec compta-lot51e, chelsy-c1-fin, chelsy-don-fait.

Point FAIBLE : la mutation ne fait échouer que cr-2 ; aucun autre essai ne garde cette ligne (suffisant, mais un seul garde-fou).

---

Ajout de l'auteur pour la fiche de fin (l'avis ci-dessus n'est pas changé) : base a9e39a0a893f47c09e4fe585a35de2807ea8a538 ; relu 6b7159a7c1060b156b872fc2b6b2cfbb35db7e63 = commit des essais docs/essais/LOT-chelsy-cause-repris-1.json (version essayée d602038dd07305588f3bf27f17e64cec9d3f06cd, dernier code relu ci-dessus) ; ce commit n'ajoute que le fichier des essais, aucun code.
