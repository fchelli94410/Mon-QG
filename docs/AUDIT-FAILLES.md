# Audit des failles (compteur) — version 1, 05/12/2026 (A05 fermée le 05/12 : écran Déclaration LMNP complété)

Une **faille** = un cas où l'outil peut afficher un résultat faux, ou ne pas faire ce qu'il doit, sans prévenir (définition de Franck, 04/12). Chaque faille est reliée à une exigence de `docs/MATRICE-EXIGENCES.md`. Objectif : **0 faille ouverte**. Le compteur s'affiche avec `node scripts/compteur-failles.mjs`.

Classes : `fonction absente` (l'outil ne fait pas ce qu'il doit), `chiffre non contrôlé` (rien ne le vérifie), `règle non sourcée` (règle fiscale sans source ni date), `test périmé` (un test s'appuie sur un vieux chiffre), `reprise non testée` (panne ou changement sans test).
États : `ouverte`, `fermée` (avec le test qui la bloque).

| Réf | Faille | Classe | Exigence | État | Preuve ou test bloquant |
| --- | --- | --- | --- | --- | --- |
| A01 | FCI : pas de comptabilité à partie double (bilan 2025 saisi à la main) ; partielle (05/12) : FEC ou soldes du grand livre du cabinet lus, contrôlés et liasse refaite, mais l'outil ne passe pas encore lui-même les écritures | fonction absente | F1 | ouverte | api/_liasse_is.js, tests/liasse-is.test.js |
| A02 | FCI : liasse 2033 A à D, F et G (la E n'est pas exigée sous 152 500 €), 2065, 2065 bis et ter non produite | fonction absente | F2 | fermée | tests/liasse-is.test.js : liasse FCI 2025 refaite case par case depuis le grand livre, égale à celle déposée (−41 422 €, fiscal −31 825 €, pertes 262 863 €) ; onglet Déclaration (public/liasse-is.js) |
| A03 | Chelsy : pas de comptabilité à partie double ; partielle (05/12) comme A01 | fonction absente | C1 | ouverte | api/_liasse_is.js, tests/liasse-is.test.js |
| A04 | Chelsy : liasse et solde d'IS non produits | fonction absente | C2 | fermée | tests/liasse-is.test.js : liasses Chelsy 2024 (FEC) et 2025 (grand livre) égales à celles déposées ; solde d'IS (2572) avec réduction mécénat reportée |
| A05 | LMNP : 2031 bis et suite, état 39 C, 2033-A complète non produits (la 2033-E n'est pas exigée sous 152 500 €) | fonction absente | L1 | fermée | tests/declaration-lmnp.test.js, tests/lmnp.mjs (2033-A refaite contre le bilan 2025 déposé, 1 € d'arrondi expliqué) |
| A06 | Revenus fonciers 2044 non calculée | fonction absente | P2 | fermée | tests/foncier.test.js : 2044 2025 refaite ligne par ligne (F2 et parking) = déclaration déposée, 15 € en case 4BA ; répartition du déficit (lignes 435 à 442, 10 700 €) et déficits d'avant testés |
| A07 | DRI et 3916 non traités (3916 : document collecté seulement) | fonction absente | P4 | fermée | tests/dri3916.test.js : DRI et 3916 2025 = déclaration déposée (DSEC 61 650 €, Binance, 8UU) ; 2026 : bunq et Binance à déclarer ; oubli ou case vide signalés |
| A08 | Aucun contrôle des cases N-1 contre N (l'oubli Pinel 7JW a été vu à la main) | chiffre non contrôlé | P3 | fermée | tests/comparer-cases.test.js : 2024 → 2025 signale la case 7JW (Pinel) disparue, et les déficits 5RO, 5RP, 5GG ; une cause écrite fait taire l'alerte |
| A09 | Chiffres lus dans un scan, enregistrés sans seconde lecture | chiffre non contrôlé | T7 | fermée | tests/double-lecture.test.js : noter_chiffre exige une seconde lecture (montant_relu) ; lectures différentes refusées, lecture unique signalée « à relire » dans le pointage |
| A10 | Règles fiscales sans source ni date de contrôle (ex. déduction 10 % 2025 « à vérifier ») | règle non sourcée | T2 | fermée | tests/veille.test.js : chaque règle de config/fiscalite.json a verifieLe et annees ; api/_veille.js liste à l’écran perso celles sans source, contrôlées il y a plus d’un an ou non confirmées pour l’année |
| A11 | Loi de finances 2027 non suivie | règle non sourcée | L4 | fermée | tests/loi-finances.test.js : config/fiscalite.json › loiFinances2027 (statut, étapes, mesures, source, date) ; écran perso : alerte quand une étape passe ou que le suivi a plus de 30 jours ; rien ne s’applique avant publication |
| A12 | Aucun calendrier des dates limites ni rappel | fonction absente | T1 | fermée | tests/calendrier.test.js : config/calendrier.json + api/_calendrier.js (date des liasses calculée par la règle, égale aux dates publiées 2025 et 2026) ; rappel dans ma_journee (echeances_fiscales) et sur l’écran perso |
| A13 | Copie de test du registre 2026 périmée (7 841 € et 13 292 € « provisoires ») | test périmé | L3 | ouverte | tests/registre-2026.json |
| A14 | Sauvegarde de nuit jamais restaurée en test | reprise non testée | T5 | ouverte | .github/workflows/sauvegarde.yml |
| A15 | Pas d'écran de contrôle avant dépôt | fonction absente | T3 | ouverte | |
| A16 | Dépôt gratuit en ligne choisi (05/12) : pas encore d'écran qui donne chaque chiffre case par case | fonction absente | T4 | ouverte | seuil du réel simplifié contrôlé (T8) |
