# Plan B : déposer chaque déclaration sans Mon QG (exigence FC4)

Version du 06/12/2026. But : si Mon QG est en panne, ou si un comptable reprend le dossier, on dépose quand même chaque
déclaration, à la main, avec **ce document + l'export « plan B » de la déclaration + les pièces rangées dans OneDrive**.

Ce qui est sûr est écrit tel quel. Ce qui n'a pas été vérifié sur un texte officiel est marqué **à vérifier**.
Numéros de cases vérifiés le 06/12/2026 sur la 2042 C PRO des revenus 2025 (impots.gouv, brochure IR 2026, formulaire
n° 11222*28). Intitulés des menus d'impots.gouv : **à vérifier** à chaque campagne (ils changent).

## 1. Récupérer l'export « plan B »

Un fichier texte par déclaration et par année : où déposer, étapes, chaque case avec son montant, sa pièce source et ses
contrôles, les totaux à retrouver sur impots.gouv, une colonne « relu » à cocher.

| Mon QG marche | Mon QG en panne |
|---|---|
| Écran de la déclaration › Feuille de contrôle › « Télécharger le plan B » (route `/api/home?op=planb&decl=perso&an=2025`) | Sur une copie du dépôt : `node scripts/plan-b.mjs perso 2025 > plan-b.md` (aucun accès à Vercel ni à Supabase) |
| — | LMNP, FCI, Chelsy : `node scripts/plan-b.mjs lmnp 2026 feuille.json` avec la dernière feuille gardée, ou sans fichier pour le mode d'emploi seul |

Garder l'export dans le dossier de l'année (à côté de la feuille signée).

## 2. Où sont les pièces (OneDrive)

| Déclaration | Dossier (config/lmnp.json › collecteMails › dossiersCompta) |
|---|---|
| Impôt sur le revenu (perso) | « 03 - Finances personnelles/31 - Impôts » : sous-dossiers « Déclarations et avis IR … » et « Revenus AAAA » |
| LMNP | dossier « Échanges comptables » du LMNP et le registre LMNP de l'année (onglets Charges, Recettes, Amortissements, Reports, Immobilisations, Bilan) |
| FCI | « 02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts » |
| Chelsy Invest | « 02 - Activités Professionnelles/22.Chelsy Invest/223 - Bilans et impôts » |

## 3. Mode d'emploi par déclaration

### 3.1 LMNP : liasse 2031 et annexes 2033 (régime réel), puis 2042 C PRO

1. Ouvrir le registre LMNP de l'année et l'export plan B « lmnp ».
2. Sur impots.gouv, espace professionnel du LMNP (SIRET), service de dépôt de la déclaration de résultat (**intitulé à vérifier**).
3. Saisir dans l'ordre de l'export : 2033-A (bilan), 2033-B (résultat), 2033-C (immobilisations), 2033-D (déficits et
   amortissements reportés), puis 2033-E à G si exigées, puis la 2031. La 2033-E n'est exigée qu'au-dessus du seuil de
   chiffre d'affaires de config/fiscalite.json (notice 2033-NOT-SD) ; les 2033-F et G ne concernent que les sociétés.
4. Comparer les totaux affichés à ceux de l'export : total du bilan (2033-A, case 180), résultat comptable (2033-B, ligne
   310), résultat fiscal. Un écart = une case mal tapée.
5. Déposer, télécharger l'accusé et le PDF de la liasse, les ranger.
6. Reporter le résultat de la 2031 (ligne 7) sur la 2042 C PRO de Franck : **5NA** si bénéfice, **5NY** si déficit.

### 3.2 Impôt sur le revenu du foyer : 2042, 2042 C PRO, 2042 RICI, 2044, DRI, 3916

1. Avoir l'export plan B « perso » et la liasse LMNP déposée.
2. impots.gouv, espace particulier, rubrique de déclaration en ligne (**intitulé à vérifier**).
3. Relire les montants préremplis contre l'export (1GB, 2DC, 2TR, 2BH, 2CK, 6DE…). Différent = noter les deux, chercher la pièce.
4. **Déficits LMNP des années passées** (2042 C PRO, cases **5GA à 5GJ**, une case par année d'origine : 5GA = année N-10,
   … 5GJ = année N-1 ; revenus 2025 : 5GA = 2015, 5GJ = 2024). Ces déficits ne s'imputent que sur les revenus de location
   meublée des dix années suivantes (impots.gouv, page « Location meublée »). Comparer chaque case à l'onglet Reports du
   registre (déficit restant de chaque année). Préremplissage par l'administration : **à vérifier** sur la notice 2027.
   Une valeur dans les cases BIC « autres que locations meublées » (5RN à 5RW) = sans doute un déficit LMNP écrit deux fois
   (déclaration des revenus 2024).
   **Non gérées par Mon QG** (2042 C PRO des revenus 2025) : location meublée au réel du déclarant 2 et des personnes à
   charge (5OA, 5PA bénéfice ; 5OY, 5PY déficit) et micro-BIC (recettes 5NG, 5NH, 5NI, 5OG, 5OH, 5OI, 5PG, 5PH, 5PI).
   Franck déclare seul, au réel : une valeur dans l'une de ces cases est à vérifier à la main (Mon QG la montre en point
   « à vérifier » sous la feuille perso, sans la contrôler).
5. Taper le reste dans l'ordre de l'export : 5NA ou 5NY, 4BA et la 2044, 7JW (Pinel), DRI (DSAE, DSEC, DSAA), 3916 et 8UU.
6. Relire chaque case saisie contre l'export (cocher la colonne « relu »), puis signer.
7. Télécharger le PDF de la déclaration et l'accusé, les ranger dans « 31 - Impôts » ; ranger l'avis d'impôt dès qu'il arrive.

### 3.3 FCI et Chelsy Invest : liasse 2065 et annexes 2033, relevé de solde 2572

1. Avoir le FEC de l'exercice, le grand livre et l'export plan B « fci » ou « chelsy » (Chelsy : aussi les plaquettes des SCI).
2. impots.gouv, espace professionnel de la société, dépôt de la déclaration de résultat (**intitulé à vérifier**).
3. Saisir les 2033 (A, B, C, D, puis F et G) dans l'ordre de l'export, puis la 2065.
4. Comparer les totaux : total du bilan (2033-A, 180), résultat comptable (2033-B, 310), résultat fiscal (370 − 372).
5. Déposer le relevé de solde 2572 avec le montant de l'export ; payer le solde d'IS s'il y en a un.
6. Télécharger accusés et PDF, les ranger dans « Bilans et impôts » de la société.

### 3.4 2072 des SCI

Hors Mon QG : déposée par les gérants des SCI. Mon QG ne fait que relancer (exigence COL11).

## 4. Dates limites

Dans `config/calendrier.json` (règle et source de chaque date). Sans Mon QG : dates officielles sur impots.gouv.

## 5. Après le dépôt (même sans Mon QG)

- Garder l'export coché, l'accusé, le PDF de la déclaration ; plus tard l'avis d'impôt (exigence P9).
- Quand Mon QG remarche : recopier les montants relus sur impots.gouv (route `op=saisie`, exigence FC3) ; Mon QG signale
  tout écart case par case, et compare les déficits 5GA à 5GJ au registre (route `op=deficits`, exigence P7).
  Une saisie recopiée à la main passe toujours avant la lecture du PDF (les deux sont gardées). Rien de relu, ou PDF où
  aucune case n'est trouvée : Mon QG dit « non relu », jamais « aucun écart ».
