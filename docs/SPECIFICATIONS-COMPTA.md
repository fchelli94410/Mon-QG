# Mon QG comptabilité — spécifications fonctionnelles (étape 3 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 05/12/2026 | **validée par Franck le 05/12/2026** (figée ; tout changement passe par une demande de changement) | — (premier document de ce niveau ; reprend les règles écrites dans le code et dans `docs/CARTOGRAPHIE.md` § 4.4 à 4.10) | — |

Cadre : `docs/CADRAGE-COMPTA.md` v1.0 et `docs/CAHIER-DES-CHARGES-COMPTA.md` v2.0 (validés). Ce document dit **ce que
l'outil montre et calcule**, écran par écran et règle par règle. Le « comment » (base, robots, verrous, sécurité) est
à l'étape 4. Chaque paragraphe cite les exigences qu'il précise (ex. « FC1 »). Ce qui existe déjà est marqué
**existe** (avec son fichier), ce qui reste à construire **à faire**. Rien d'existant ne change de résultat.

---

## Synthèse d'une page (c'est elle que Franck signe)

1. **Un écran d'entrée « Mes comptes »** : en haut, les 3 critères de « terminé » (feu vert / rouge) ; puis la Ligne
   d'arrivée, une ligne par déclaration. Une déclaration n'est à 100 % que si **papiers, contrôles et feuille de
   contrôle** sont tous verts (aujourd'hui seuls les papiers comptent : à compléter).
2. **Une feuille de contrôle par déclaration** (LMNP, Perso, FCI, Chelsy) : chaque case dans l'ordre exact de saisie
   sur impots.gouv, son montant, sa pièce source, ses contrôles. Franck la lit et appuie sur « Je signe ». Un chiffre
   qui change après la signature annule la signature.
3. **Les règles de calcul** de chaque déclaration sont écrites ici (§ 4), avec leur source. Ce sont celles qui ont
   refait 2025 à l'euro près : elles ne changent pas. Les nouvelles (contrôles bloquants, registre 39 C par bien,
   acomptes, LMP, comptes annuels) sont ajoutées.
4. **Deux sortes d'alertes** (§ 7) : **bloquante** (une déclaration serait fausse, ou un garde-fou est tombé : elle
   remet le compteur des 30 nuits à zéro) et **mineure** (un papier pas encore arrivé dans son délai, un fichier à
   classer depuis moins de 7 jours).
5. **Tout ce que l'outil demande à Franck est classé H1 à H4** ; une demande hors de ces 4 cas est enregistrée comme
   défaut (critère 3 de « terminé »).
6. **37 cas particuliers** (§ 6) ont leur comportement écrit : la plupart viennent d'incidents réels déjà corrigés.

Ce que Franck fait dans l'outil, et rien d'autre : **choisir** (H1), **taper un code SMS** (H2), **donner un papier
introuvable** (H3), **signer la feuille, saisir sur impots.gouv, envoyer, payer** (H4).

Signature de Franck : « validé », le 05/12/2026 (décision D19 de `docs/DECISIONS.md`).

---

## 1. Principes communs à tous les écrans

| N° | Principe | Exigences |
|---|---|---|
| PC1 | Montants calculés en **centimes entiers** ; arrondi à l'euro seulement à l'affichage des cases. Un total de liasse est le total exact arrondi (il peut différer d'1 € de la somme des lignes arrondies, comme sur les liasses du cabinet) : il se recopie tel quel. | L1, F2, C2 |
| PC2 | **Jamais un zéro caché** : une case vide, un montant illisible, un chiffre d'affaires vide, un compte non classé sont une **erreur affichée**, jamais 0. | T7, L7 |
| PC3 | **Chaque montant montré a sa source** : pièce (lien OneDrive), ligne du registre, ligne du FEC ou du relevé. Un montant sans source n'apparaît pas sur la feuille de contrôle. | FC1, T7 |
| PC4 | Le **relevé bancaire fait foi** ; un écart n'est accepté qu'avec sa cause écrite (`config/commun.json`). | COL5 (D02) |
| PC5 | **Une panne n'est jamais un « manque »** : OneDrive, Supabase ou la banque illisibles → bandeau orange « lecture impossible », jamais « pas trouvé » ni « tout est vert ». | COL3, T9 |
| PC6 | **Heure des chiffres** affichée sur chaque écran (« chiffres de 14 h 05 ») ; relecture directe à l'ouverture. | L15 |
| PC7 | **L'IA propose, une règle écrit** : l'IA peut reconnaître un papier (type, période, fournisseur) ; un chiffre déclaré vient d'une règle fixe, et un chiffre lu sur un scan est relu deux fois (deux lectures identiques, sinon refus). | T7 |
| PC8 | **Années closes** (2025) : aucun papier n'est plus demandé ; leurs chiffres servent de référence et ne bougent pas. | D04, L3 |
| PC9 | **Règles par année** : chaque règle fiscale porte les années où elle s'applique et sa source ; une année sans règle votée affiche « estimation » à côté de chaque chiffre concerné. | R1, T2 |
| PC10 | **Rien ne part tout seul** : aucun dépôt, aucun envoi de mail, aucun paiement par l'outil. Il prépare des brouillons Outlook (Century Gothic 12) et des feuilles. | SEC1 |
| PC11 | Mots simples à l'écran ; les numéros officiels (2033-B ligne 310, case 5NA…) sont donnés en plus, jamais seuls. | FC1 |

**États d'un papier attendu (une « case »)** — existe (`api/_lmnp.js`, `api/_gestion.js`) :

| État | Sens | Compte dans la Ligne d'arrivée ? |
|---|---|---|
| reçu (ok) | le fichier existe dans OneDrive et sa fiche le reconnaît | oui, comme fait |
| manque | dû à ce jour, introuvable dans tout OneDrive et la mémoire | oui, comme reste |
| à vérifier | trouvé mais un détail cloche (montant, période, doublon) | oui, comme reste |
| à venir | pas encore dû (date future) | non |
| introuvable (tranché) | Franck a dit qu'il n'existe pas, ou « payé sans justificatif » (H1/H3) | non |

---

## 2. Écrans

### 2.1 « Mes comptes » (`/comptes`) — existe en partie (`public/comptes.js`)

En haut, **à faire** (SUI4) : un bandeau de 3 feux, un par critère de « terminé » :

| Feu | Vert quand | Source du chiffre |
|---|---|---|
| 1. Ligne d'arrivée | les 4 déclarations de l'année à déclarer sont à 100 % **et** l'année en cours n'a aucun papier en « manque » depuis plus de 30 jours | § 2.1 ci-dessous |
| 2. 30 nuits | le compteur des nuits sans alerte bloquante est à 30 ou plus | § 5.2 (SUI2) |
| 3. Franck seulement H1-H4 | 0 demande « défaut » sur les 30 derniers jours | § 5.3 (SUI3) |

Puis la **Ligne d'arrivée** (T9), une ligne par déclaration (LMNP, Perso, Chelsy, FCI) : barre, pourcentage, ce qui
reste (« 3 papiers à récupérer, 1 à vérifier »), un appui ouvre « Ce qui manque » de l'outil.

- **Existe** : % = papiers reçus ÷ (reçus + manque + à vérifier).
- **À faire** (T9, SUI4) : le 100 % exige aussi (a) 0 fichier « à classer » pour cet outil et cette année, (b) 0
  débit bancaire sans papier ni décision (COL5), (c) tous les contrôles bloquants de la déclaration verts (§ 4),
  (d) la feuille de contrôle signée et pas annulée (§ 3). La ligne dit lequel des 4 manque. Ordre d'affichage :
  papiers, banque, contrôles, signature.

### 2.2 Écran de chaque déclaration (`/lmnp`, `/perso`, `/chelsy`, `/fci`) — existe

Mêmes onglets pour les 4 (existe, avec des noms proches) :

| Onglet | Contenu | Exigences |
|---|---|---|
| Ce qui manque | les cases par bien/groupe et par mois, avec leur état ; « À classer » en bas | COL1, COL2 |
| Les chiffres | registre (LMNP) ou écritures (sociétés) ; contrôles de cohérence | L1, F1, C1 |
| L'impôt / Déclaration | cases de la liasse ou de la déclaration, case par case | T4 |
| Feuille de contrôle | **à faire** : voir § 3 | FC1, FC2 |
| Au fil de l'eau / Dépenses du mois | rapprochement banque ↔ papiers du mois | COL5 |

### 2.3 « Avant dépôt » — existe pour le foyer (`api/_avant_depot.js`), à étendre

Un feu par déclaration : **rouge** = à corriger avant de déposer, **orange** = à vérifier ou compléter, **vert** =
rien à redire ; plus « ce qui a changé depuis l'an dernier » (cases apparues, disparues, montants très différents).
**Existe** : 2042, 2044, DRI, 3916, règles fiscales, date limite. **À faire** : même bloc pour la liasse LMNP (2031 +
2033) et pour chaque liasse IS (2065 + 2033 + 2572), alimenté par les contrôles du § 4. Un feu rouge empêche de signer
la feuille de contrôle.

### 2.4 Boîte d'arrivée — à faire (COL4, COL8)

Liste des fichiers qu'aucune case ne reconnaît (aujourd'hui « À classer », par outil). Pour chacun, **une** question
à la fois : « C'est quoi ? » avec des choix : un des papiers attendus proposés par la fiche (type, période, bien),
« nouveau papier à suivre », « pas pour la compta », « doublon ». La réponse est retenue : le même fournisseur sur le
même type de papier n'est plus jamais demandé. C'est un **H1** (choisir). Un fichier non traité depuis 7 jours =
alerte mineure ; depuis 30 jours = la Ligne d'arrivée de cet outil ne peut pas être à 100 %.

Même écran pour la **veille** (COL8) : un nouveau fournisseur vu en banque ou un nouvel expéditeur avec pièce jointe
→ « nouveau papier à suivre ? » (Oui = une case ajoutée au catalogue, sans code ; Non = retenu). Question annuelle
de janvier : « un nouveau bien, prêt, compte ou société cette année ? ».

### 2.5 Tableau d'avancement — à faire (SUI1)

Une page, chiffres calculés, aucun « à l'œil » :
- les 10 étapes de la méthode, avec la date prévue et l'état (validée le…) ;
- les exigences : nombre de Must / Should / Could, et pour chacune Code vert et Réel vert ;
- les échéances fiscales à venir (date, estimée ou confirmée) ;
- les lois en attente (loi de finances 2027 : votée ou non, date de gel des règles R2) ;
- les préalables : espace professionnel impots.gouv actif avec « Déclarer le résultat » **par SIREN** (X4),
  plateforme agréée choisie, relecteur choisi (D15), question écrite au SIE envoyée.

### 2.6 Ce que l'outil ne montre pas

Aucun mot de passe, aucun code, aucune pièce d'identité ou avis d'impôt de locataire (SEC2, SEC3). Ces fichiers sont
marqués « locataire » par leur dossier et ne sont jamais lus par l'IA ; ils n'apparaissent que comme « reçu ».

---

## 3. Feuille de contrôle (FC1, FC2, FC3, FC4) — à faire

### 3.1 Contenu

Une feuille par déclaration et par année : **LMNP** (2031 + annexes 2033 + état 39 C + 2042 C PRO), **Perso** (2042,
2042 C, 2042 C PRO, 2042 RICI, 2044, DRI, 3916), **FCI** et **Chelsy** (2065 et annexes, 2033 A à G, 2572).

En tête : déclaration, année, date et heure de la version, empreinte de la version (calculée sur toutes les lignes),
date limite, feu « Avant dépôt ».

Une ligne par case à remplir sur impots.gouv, **dans l'ordre de l'écran de saisie en ligne (EFI)** (FC2) : pour les
liasses, les annexes 2033 d'abord (A, B, C, D, puis E si exigée, F, G), puis 2031 ou 2065, comme le demande la fiche
DGFiP de saisie ; pour l'impôt sur le revenu, dans l'ordre des rubriques de la déclaration en ligne.

| Colonne | Contenu |
|---|---|
| N° | numéro d'ordre de saisie (1, 2, 3…) |
| Formulaire et case | numéro officiel (ex. « 2033-B, ligne 310 » ; « 2042 C PRO, case 5NA ») |
| En clair | ce que c'est, en mots simples |
| Montant | en euros, tel qu'à saisir |
| Pièce source | lien vers la pièce, la ligne du registre, du FEC ou du relevé ; plusieurs si c'est une somme |
| Contrôles | ✔ ou ✖ pour chaque contrôle qui touche cette case (§ 4), avec sa phrase |
| N-1 | montant de l'an dernier, et l'écart s'il dépasse 20 % ou 1 000 € |

En bas : les **totaux de contrôle** à comparer à ceux qu'affiche impots.gouv après la saisie (FC3) : pour une liasse,
total du bilan, résultat, résultat fiscal ; pour l'IR, revenu imposable et impôt estimé. Puis la liste des points
« à vérifier » restants (orange), et la zone de signature.

### 3.2 Règles de la feuille

| N° | Règle |
|---|---|
| FCR1 | Une feuille n'existe que si toutes ses cases ont une pièce source (PC3) ; sinon l'écran dit lesquelles manquent. |
| FCR2 | Un feu rouge « Avant dépôt » ou un contrôle bloquant ✖ empêche la signature (bouton grisé, raison affichée). |
| FCR3 | « Je signe » enregistre : qui, date et heure, empreinte de la version, et la ligne « H4 » dans le journal. |
| FCR4 | Si un seul chiffre change après la signature, la signature est **annulée** (alerte mineure « feuille à resigner ») et la Ligne d'arrivée redescend sous 100 %. |
| FCR5 | La feuille signée est gardée en PDF dans le dossier de l'année (« Déclarations AAAA »), avec son empreinte ; elle n'est jamais écrasée (une nouvelle version porte un nouveau numéro). |
| FCR6 | Après la saisie, Franck peut taper les totaux affichés par impots.gouv (facultatif, H4) : un écart avec les totaux de contrôle est signalé avec la ligne probable. |
| FCR7 | La feuille sert aussi de **mode d'emploi manuel** (plan B, FC4) : avec elle, ses pièces et le § 4, un comptable reprend le dossier sans Mon QG. Elle s'exporte sans Vercel ni Supabase (CON2). |

---

## 4. Règles de calcul

Les règles marquées **existe** ont refait 2025 à l'euro près (tests cités) et ne changent pas. Sources des taux et
seuils : `config/fiscalite.json` (chaque règle y a sa source, sa date de vérification et ses années).

### 4.1 LMNP (2031, 2033 A à D, état 39 C, 2042 C PRO) — `api/_lmnp_calculs.js`, `api/_lmnp_liasse.js`

| N° | Règle | État | Exigences |
|---|---|---|---|
| RL1 | Le registre de l'année (`LMNP AAAA - Registre.xlsx` : Charges, Recettes, Amortissements, Reports, Immobilisations, Bilan N-1, Bilan N) est la seule entrée des calculs. | existe | L1 |
| RL2 | Chaque charge a un **traitement** pris dans une liste fermée : Charge, À amortir, Perso, Exclu, À venir, Manquant. Toute autre valeur est une erreur. | existe | L1 |
| RL3 | Ligne de la 2033-B d'une charge : 294 intérêts d'emprunt, 244 impôts et taxes (CFE, taxe foncière), 242 tout le reste ; classée par catégorie **et** objet (« Intérêts » rangés en « Banque » → 294). | existe | L1 |
| RL4 | Une charge « Perso » ou « Exclu », ou un « À amortir déjà compté » d'une autre année, n'entre dans aucun total. | existe | L1 |
| RL5 | **Quote-part** d'une ligne mixte : « Mixte 64,1 % » écrit dans la remarque, sinon déductible ÷ TTC ; sinon 100 %. Montévrain 27,94 %, Saint-Maurice 64,1 % (D13). | existe ; branchement à vérifier | L8 |
| RL6 | Catégorie d'immobilisation (2033-C) d'après le nom du composant ; un équipement (électroménager, canapé) est du mobilier. | existe | L1 |
| RL7 | Durée d'amortissement : colonne « Durée », sinon « amorti sur N ans » écrit dans la remarque ou le traitement, sinon 10 ans. | existe | L1 |
| RL8 | Dotation de la 1re année : **prorata au jour près** depuis la date d'achat. Date illisible ou hors de l'année = erreur (dotation 0 et alerte). | existe | L1 |
| RL9 | **Terrain jamais amorti** ; composants = prix d'achat **hors terrain** ; la somme des composants d'un bien = prix hors terrain (écart = blocage). | à faire (le terrain est classé à part, sans blocage) | L7 |
| RL10 | **Art. 39 C** : l'amortissement de l'année ne peut pas créer de déficit ; il est limité au résultat avant amortissement. Le reste est reporté sans limite de durée. | existe | L1, L7 |
| RL11 | Ordre d'imputation : (1) amortissement de l'année dans la limite ; (2) amortissements reportés, dans la même limite ; (3) déficits passés (10 ans), du plus ancien au plus récent. | existe | L3 |
| RL12 | **État 39 C par bien** : colonnes A à H du modèle de la liasse 2025 ; la limite s'apprécie sur toute l'activité ; C réparti au prorata des dotations, B au prorata des reports par bien, G au prorata de B, au centime (plus fort reste), chaque répartition marquée « au prorata ». | existe | L1 |
| RL13 | **Registre 39 C par bien** tenu d'une année sur l'autre, avec date de mise en location ; stock au 31/12/2026 = total de l'état 39 C. Prêt pour la loi de finances 2027 (art. 7, non voté) : si elle est votée, la règle et sa date d'effet sont ajoutées par année (R1). | à faire | L5, L4 |
| RL14 | **Cumul des amortissements réellement déduits**, par bien, depuis la mise en location (utile en cas de vente : plus-value). | à faire | L6 |
| RL15 | Provisions de l'an passé lues dans le FEC (comptes 408), jamais écrites en dur. | existe | L11 |
| RL16 | **2042 C PRO** : 5NA (bénéfice) ou 5NY (déficit) = résultat de la 2031 **avant** déficits passés (les impôts les retirent eux-mêmes) ; contrôle bloquant : case = ligne de la 2031, écart d'1 € bloque. | case existe ; blocage à faire | P6 |
| RL17 | Déficits LMNP préremplis par l'administration comparés au registre des reports ; un écart est signalé (cases exactes à confirmer sur la notice 2027). | à faire | P7 |
| RL18 | **LMNP ou LMP** : LMP si les recettes de location meublée du foyer dépassent 23 000 € **et** les autres revenus d'activité du foyer (CGI art. 155, IV) ; passage en LMP = alerte bloquante (autre régime). 120 nuits par an maximum pour la résidence principale louée (Saint-Maurice) : alerte à 100, blocage au-delà. | 120 nuits existe ; LMP à faire | L13 |
| RL19 | 2033-E exigée seulement au-dessus de 152 500 € de chiffre d'affaires (exercice ramené à 12 mois). | existe | L1 |
| RL20 | Contrôles de cohérence de la liasse : actif net (110 − 112) = passif ; résultat 136 du bilan = ligne 310 du compte de résultat. | existe | L1 |
| RL21 | Même objet amorti deux fois (même bien, même libellé proche, même montant à 1 € près) ; même recette comptée sur deux biens (même date, même montant, deux biens) : signalés « à vérifier ». | à vérifier | L9, L10 |
| RL22 | Fonds de travaux de copropriété : jamais en charge ; en attente jusqu'à l'utilisation. | à faire (Could) | L12 |

### 4.2 Sociétés à l'IS : FCI et Chelsy Invest (2065, 2033 A à G, 2572) — `api/_liasse_is.js`, `api/_ecritures.js`

| N° | Règle | État | Exigences |
|---|---|---|---|
| RS1 | Écritures à partie double depuis les relevés de **tous** les comptes ; relevé contrôlé au centime (totaux et soldes) ; virements internes par le compte 580000 ; intérêts courus extournés ; plus-values sur titres. | existe | F1, C1 |
| RS2 | Source de la liasse, dans cet ordre : FEC de l'année s'il est lu et juste ; sinon la balance saisie (soldes du grand livre) ; sinon rien, avec la raison. FEC introuvable par panne ≠ FEC absent (PC5). | existe | F2, C2 |
| RS3 | Passage des comptes aux cases : `config/liasse_is.json` (formulaire 2033-SD 2026). Un compte non classé est signalé, jamais mis à 0. | existe | F2, C2 |
| RS4 | 2033-C et 2033-D : début = à-nouveaux, augmentations = débits de l'année, diminutions = crédits ; totaux 490-496, 570-576, 680-686. | existe | F2 |
| RS5 | Corrections fiscales (réintégrations, déductions, déficits d'avant) : lues dans `config/<société>.json`, bloc « liasse » ; montant illisible = erreur. | existe | F2, F3 |
| RS6 | **IS** : 15 % jusqu'à 42 500 € de bénéfice (société détenue à 75 % au moins par des personnes physiques, chiffre d'affaires < 10 M€), 25 % au-delà (CGI art. 219). | existe | F3, C2 |
| RS7 | **Déficits reportés** : un déficit passé efface le bénéfice jusqu'à 1 000 000 €, puis 50 % au-delà ; le reste se reporte sans limite (CGI art. 209, I). FCI : 262 863 € de pertes en 2025. | existe | F3 |
| RS8 | **Acomptes d'IS** : dus seulement si l'IS de l'exercice de référence dépasse 3 000 € ; tests à 3 000 € et 3 001 €. | saisie existe ; règle à faire | S4 |
| RS9 | **2572** (solde d'IS) : IS de l'année − acomptes versés ; solde à payer le 15 du 5e mois (18/05/2027 visé, R3). | existe | C2 |
| RS10 | **Parts des SCI** de Chelsy : calculées depuis les comptes des SCI (146 + 1 872 + 1 943 € en 2025). | existe | C3 |
| RS11 | **FEC** par société au format de l'art. A47 A-1 du LPF, relu par Test Compta Demat chaque année ; refus = alerte bloquante. | format existe ; Test Compta Demat à faire | S1 |
| RS12 | **Écritures validées non modifiables** : une correction passe par une écriture inverse datée ; l'exercice se clôt ; une tentative de modification est refusée et affichée. (Le « comment » est à l'étape 4 ; Franck décide de la structure Supabase.) | à faire | S2 |
| RS13 | **Comptes annuels et décision de l'associé unique** (FCI) / **des associés** (Chelsy) : approbation des comptes et affectation du résultat (report à nouveau, réserve légale si bénéfice) au plus tard le 30/06 ; documents prêts le 15/06/2027. | affectation existe ; documents à faire | S5 |
| RS14 | Dossier de dépôt au greffe (comptes, décision, option de confidentialité) prêt le 30/06/2027. | à faire | S6 |
| RS15 | **TVA** : FCI assujettie (comptes 445 de la balance = montants suivis) ; Chelsy traitée non assujettie, à confirmer par la question écrite au SIE. | à vérifier | S7 |
| RS16 | Totaux arrondis : comme PC1 ; une phrase le rappelle sur la feuille. | existe | F2 |

### 4.3 Impôts du foyer (2042, 2042 C, C PRO, RICI, 2044, DRI, 3916) — `api/_perso.js`, `api/_dri3916.js`

| N° | Règle | État | Exigences |
|---|---|---|---|
| RP1 | Barème de l'impôt (revenus 2025, loi de finances 2026) et décote ; même arrondi que l'avis. Revenus 2026 : estimation au barème 2025 tant que le barème 2026 n'est pas voté (PC9). | existe | P1 |
| RP2 | Déduction forfaitaire de 10 % (salaires, rémunération de gérant art. 62), avec minimum et plafond de l'année. | existe | P1 |
| RP3 | Revenus fonciers (2044) par immeuble ; prélèvements sociaux 17,2 % (location nue) ; LMNP à 18,6 %. | existe | P2 |
| RP4 | Déficit foncier : la part due aux intérêts d'emprunt ne réduit pas le revenu global, elle se reporte (CGI art. 156, I, 3°). | existe | P2 |
| RP5 | Réduction Pinel (2042 RICI, case 7JW…) préparée chaque année ; elle s'arrête à l'impôt dû (le reste est perdu, pas remboursé). | existe | P8 |
| RP6 | **Cases N-1 / N comparées** : une case déclarée l'an passé et absente cette année, sans raison écrite = feu rouge (incident Pinel 7JW). | existe | P3 |
| RP7 | **DRI** : cases DSAE, DSEC, DSAA (gérant majoritaire de FCI) ; montant absent = « à remplir », jamais inventé. | existe | P4 |
| RP8 | **3916** : chaque compte à l'étranger ouvert, utilisé ou clos dans l'année ; case 8UU ; **un compte de l'an passé qui disparaît de la liste = alerte bloquante** tant que sa clôture n'est pas prouvée (amende 1 500 € par compte, 750 € pour un compte d'actifs numériques). | liste existe ; alerte de disparition à vérifier | P4, P5 |
| RP9 | Avis rejoué : l'impôt recalculé depuis les cases déposées = l'avis (2025 : 1 203 €). | existe | P1 |
| RP10 | Déclaration et avis de l'année rangés en PDF dans le dossier de l'année. | à faire | P9 |

### 4.4 Règles transverses

| N° | Règle | État | Exigences |
|---|---|---|---|
| RT1 | **Dates limites** 2027 (revenus 2026) : liasses visées au **4/05/2027**, solde d'IS au **18/05/2027**, IR selon le calendrier publié ; le délai de 15 jours du dépôt en ligne n'est compté que lorsque la DGFiP l'a publié. Une date estimée porte « estimée » (X1). | calendrier existe ; correction à faire | T1, R3 |
| RT2 | **Régime réel simplifié** : plafond par activité et par année ; « à surveiller » à l'approche, « dépassé » = alerte bloquante (le dépôt gratuit n'est plus possible). | existe | T8 |
| RT3 | **Gel des règles** : quand la loi de finances 2027 est publiée, Franck fixe la date de gel des règles 2026 ; après, toute modification d'une règle 2026 est refusée et affichée. | à faire | R2 |
| RT4 | Règles rangées par année : modifier une règle 2027 ne change aucun chiffre 2025 ni 2026 (vérifié par un test sur les chiffres 2025). | partiel | R1 |
| RT5 | Une règle sans source ni date de vérification est signalée (veille). | existe | T2 |

---

## 5. Collecte et suivi

### 5.1 Vie d'un fichier (COL2, COL3, COL4, COL5) — existe en partie (`api/_pieces.js`, `robots/pointage*.mjs`)

1. Un fichier arrive dans OneDrive (mail rangé, robot de site, séance SMS, dépôt à la main) → sa **fiche** est écrite
   « en cours » avant lecture (existe).
2. Le robot de lecture lit le contenu (pas le nom) et remplit la fiche : type, période, montant, fournisseur, bien,
   confiance (existe ; LMNP à moitié, FCI, Chelsy, perso à lancer : COL2).
3. La fiche se range dans une case attendue → état « reçu » ; sinon → **boîte d'arrivée** (§ 2.4).
4. Échecs : 20 s au plus par fichier ; quarantaine au 2e échec ; fichier de plus de 15 Mo en quarantaine directe ;
   3 passages sans fiche nouvelle = alerte bloquante (le robot est cassé) (existe, annexe A du cahier des charges).
5. **La banque juge** (COL5) : chaque débit des relevés des 4 a un statut : **justifié** (papier lié), **à justifier**
   (rien encore), **sans pièce possible** (décision de Franck, H1, retenue pour ce fournisseur). Un débit « à
   justifier » de plus de 45 jours = alerte mineure ; à la date de la feuille de contrôle = blocage (FCR1).
6. Une facture peut couvrir plusieurs débits et un débit plusieurs factures (COL9) : la somme doit tomber juste.
7. Factures électroniques (COL10) : importées depuis la plateforme agréée avec leur fichier d'origine (Factur-X, UBL,
   CII) ; elles se rangent comme les autres, sans relecture IA du montant (il est dans le fichier).

### 5.2 Compteur des 30 nuits (SUI2) — à faire

Chaque nuit, après les robots, l'outil fait le bilan des alertes **bloquantes** ouvertes (§ 7). Aucune → compteur
+1. Au moins une → compteur à 0, avec la date et la cause affichées. Les alertes mineures ne touchent pas le compteur.
Le compteur et l'historique des 60 dernières nuits sont visibles sur « Mes comptes » et dans le tableau d'avancement.

### 5.3 Mesure du critère 3 (SUI3) — à faire

Toute demande faite à Franck (question Oui/Non, boîte d'arrivée, brouillon de relance, feuille à signer, code SMS) est
enregistrée avec sa classe : **H1** choisir, **H2** code SMS, **H3** papier introuvable ailleurs, **H4** signer,
saisir, envoyer, payer. Une demande qui n'entre dans aucune classe est enregistrée **« défaut »**, avec sa cause ; elle
devient une exigence à l'étape 2. Exemples de défauts : demander un papier que l'outil pouvait trouver, demander de
recopier un chiffre, demander de renommer un fichier, redemander une réponse déjà donnée.

### 5.4 Relances (COL6, COL11) — existe en partie (`api/_relances.js`)

Un papier sans paiement (acte, bail, IFU, attestation, 2072 des SCI) a une date limite ; à cette date, un **brouillon**
de demande est prêt dans Outlook, au bon destinataire (H4 pour l'envoyer). 2072 des SCI : brouillon le 1/04, alerte
mineure le 30/04, bloquante pour Chelsy si absente à la date de la feuille (C3).

---

## 6. Cas particuliers

| N° | Cas | Comportement attendu | Exigences |
|---|---|---|---|
| CP1 | OneDrive ou Supabase ne répond pas | bandeau orange « lecture impossible », dernière lecture réussie affichée ; jamais « manque » ni « tout est vert » | PC5, T9 |
| CP2 | FEC trouvé mais illisible (format refusé, .zip) | même bandeau, autre cause ; la balance n'est pas prise en silence | RS2 |
| CP3 | Papier mal nommé | reconnu par son contenu (fiche), rangé dans sa case | COL2 |
| CP4 | Fichier qui fait planter la lecture | quarantaine visible, les autres continuent | COL3 |
| CP5 | Fichier de plus de 15 Mo | quarantaine directe, visible | COL3 |
| CP6 | Papier introuvable partout | une seule demande H3 ; si Franck dit « n'existe pas » ou « payé sans justificatif » → introuvable tranché, plus jamais demandé | COL1, H3 |
| CP7 | Même papier dans deux dossiers | une seule case reçue ; l'autre fichier marqué doublon | COL2 |
| CP8 | Ligne du registre sans date | erreur affichée, la ligne n'est pas comptée en silence | RL8 |
| CP9 | Registre recopié de l'an passé (colonnes « Montant 2025 » seules) | aucune dotation d'une autre année n'est prise ; erreur affichée | RL1 |
| CP10 | « Garantie 2 ans, amorti 5 ans » dans la remarque | 5 ans, jamais 2 | RL7 |
| CP11 | Ligne « Loyers janv.-sept. (9 x 620) » | 620 € chaque mois, calcul exact | RL1 |
| CP12 | Ligne « Booking janv.-sept. » sans détail | rangée « à détailler », jamais inventée | RL1 |
| CP13 | Commissions Booking prélevées sur le versement | recette brute + commission en charge ; écart avec la banque expliqué | COL5 |
| CP14 | Chauffe-eau amorti deux fois (incident 26/11) | signalé « à vérifier » | RL21 |
| CP15 | Même recette sur deux biens (« T1 Paix », 26/10) | signalé « à vérifier » | RL21 |
| CP16 | Intérêts rangés dans « Banque » | ligne 294, pas 242 | RL3 |
| CP17 | Bien à usage mixte | quote-part appliquée à chaque ligne, au centime | RL5 |
| CP18 | Achat de l'année avant la mise en location | amortissement à partir de la mise en location (date du registre 39 C par bien) | RL13 |
| CP19 | Terrain inscrit comme composant | blocage | RL9 |
| CP20 | Amortissement qui créerait un déficit | limité, le reste reporté | RL10 |
| CP21 | Déficit LMNP de plus de 10 ans | perdu, affiché « expiré » l'année où il tombe | RL11 |
| CP22 | Recettes meublées au-dessus de 23 000 € et des autres revenus d'activité | alerte bloquante LMP | RL18 |
| CP23 | Saint-Maurice loué plus de 100 nuits | alerte mineure ; au-delà de 120 : bloquante | RL18 |
| CP24 | IS de référence de 3 000 € exactement | pas d'acompte ; 3 001 € : acomptes | RS8 |
| CP25 | Compte du FEC non classé | signalé, jamais 0 | RS3 |
| CP26 | Total de liasse qui diffère d'1 € de la somme des lignes | normal, recopié tel quel, phrase d'explication | PC1 |
| CP27 | Correction d'une écriture validée | refus ; proposer l'écriture inverse | RS12 |
| CP28 | Case 2042 disparue sans raison (Pinel 7JW) | feu rouge | RP6 |
| CP29 | Compte étranger de l'an passé absent de la liste | alerte bloquante jusqu'à preuve de clôture | RP8 |
| CP30 | Réduction Pinel plus grande que l'impôt | limitée à l'impôt, le reste affiché « perdu » | RP5 |
| CP31 | Loi de finances pas votée au moment du calcul | chiffres marqués « estimation », règles de l'année d'avant | PC9 |
| CP32 | Une règle change après le gel | refus et alerte | RT3 |
| CP33 | Chiffre d'affaires vide | erreur, jamais « régime simplifié » par défaut | RT2 |
| CP34 | Chiffre lu sur un scan, deux lectures différentes | refusé, demande H3 de la pièce lisible | PC7 |
| CP35 | Chiffre changé après la signature | signature annulée, feuille à resigner | FCR4 |
| CP36 | Fichier de locataire (pièce d'identité, avis d'impôt) | jamais lu par l'IA, seulement « reçu » | SEC2 |
| CP37 | Document 2025 demandé par un écran | interdit (année close) : c'est un défaut | PC8 |

---

## 7. Alertes

| Sorte | Exemples (liste fermée, complétée seulement par l'étape 2) | Effet |
|---|---|---|
| **Bloquante** | contrôle bloquant ✖ d'une déclaration (§ 4 : RL9, RL16, RL18, RP6, RP8, RS11, RT2) ; robot de lecture arrêté (3 passages vides) ; sauvegarde non restaurée la nuit ; un robot de nuit en échec 2 nuits de suite ; tests rouges sur `main` ; lecture OneDrive ou Supabase impossible plus de 24 h ; tentative de modifier une écriture validée ou une règle gelée ; date limite à moins de 15 jours avec une Ligne d'arrivée sous 100 % | compteur des 30 nuits à 0 ; alerte en haut de « Mes comptes » ; signature impossible si elle touche la déclaration |
| **Mineure** | papier en retard dans son délai ; fichier à classer depuis plus de 7 jours ; débit à justifier depuis plus de 45 jours ; feuille à resigner ; règle à revérifier ; date estimée | affichée dans l'outil concerné ; ne touche pas le compteur |

---

## 8. Renvoyé à l'étape 4 (spécifications techniques)

Où et comment : verrou des écritures et clôture (RS12, choix Supabase par Franck), blocage technique des interdits
(SEC1 : hooks, permissions), conservation 10 ans et empreintes (CON1), export complet hors Vercel, Supabase et Notion
(CON2), robots de collecte (COL7), import de la plateforme agréée (COL10), calcul du compteur des nuits (SUI2),
carte de la compta (DOC2).

## 9. Correspondance avec le cahier des charges

Chaque exigence **Must** du cahier des charges v2 est précisée ici :

| Exigences | Paragraphes |
|---|---|
| COL1, COL2, COL3, COL4, COL5, COL7 | § 1 (états), 2.2, 2.4, 5.1, CP3 à CP7 ; COL7 surtout à l'étape 4 |
| L1, L3, L4, L5, L7 | § 4.1 (RL1 à RL13, RL19, RL20) |
| P1, P2, P3, P4, P5, P6, P8 | § 4.3, RL16 |
| F1, F2, F3, C1, C2, C3, S1, S2, S5 | § 4.2 |
| T3, T4, FC1, FC2 | § 2.3, 3 |
| T1, T2, T5, T7, R1, R2, R3 | § 1 (PC7, PC9), 4.4 ; T5 à l'étape 4 |
| T9, T10, SUI2, SUI3, SUI4 | § 2.1, 5.2, 5.3 ; T10 à l'étape 4 |
| SEC1, SEC2, SEC3 | § 1 (PC10), 2.6, CP36 ; blocage technique à l'étape 4 |
