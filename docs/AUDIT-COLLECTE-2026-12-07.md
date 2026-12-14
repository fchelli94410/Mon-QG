# Audit de la collecte — 07/12/2026 (exigence V9, DC29)

Question posée pour chaque exigence du cahier (`docs/CAHIER-DES-CHARGES-COMPTA.md`, mêmes numéros que
`docs/MATRICE-EXIGENCES.md`) : **de quelle donnée a-t-elle besoin, et qui va la chercher ?**
Audit en lecture seule du code de la branche `claude/eager-cerf-qaktk8` (commit 9b13b03), des branches en cours, et des
derniers passages des robots GitHub (`gh run list` / `gh run view`, 07/12/2026).

## Comment lire

**Qui la récupère :**
- **PC** = robot du PC de Franck (`pc/`) ; **GitHub** = robot GitHub (`.github/workflows` + `robots/`) ;
  **Serveur** = Mon QG lui-même (`api/` : Outlook, OneDrive, API) ; **Interne** = calcul de l'outil à partir d'autres données ;
  **Franck** = Franck à la main ; **PERSONNE** = attendue mais aucun code ni personne désignée.
- Une donnée « attendue dans OneDrive » sans code qui l'y dépose = **Franck**.
- **Franck (justifié)** = c'est vraiment impossible autrement, raison écrite (SEC3 : jamais de connexion à impots.gouv ;
  papier unique ; choix de Franck). Ce n'est pas compté comme trou.
- **en cours (branche X)** = une branche non fusionnée le couvre déjà.

**Gravité :** BLOQUANT (sans elle, une déclaration ou un contrôle est faux ou bloqué), MOYEN, FAIBLE.

## Ce qu'il faut savoir avant les tableaux (5 constats transverses)

1. **Le robot du PC ne télécharge jamais rien en passage planifié.** `pc/lancer-ranger.bat` (robot de nuit) et
   `pc/veilleur.bat` lancent seulement `pc/factures.mjs --apprendre` et `--passage`. Or en mode `--passage`,
   `pc/factures.mjs` (ligne 405) ne télécharge pas : il relève seulement identifiant et mode de connexion. Le passage normal
   (`node pc/factures.mjs`, sans option) n'est lancé par aucun fichier. Donc **tout ce qui est marqué « robot PC » dans
   `pc/sites-factures.json` n'est en fait récupéré par personne**, sauf si Franck lance le robot lui-même.
2. **Les robots GitHub des sites (`robots/sites.mjs`) n'ont jamais rien rangé** : seuls Orange et RED ont été essayés
   (26/11, « champ mot de passe introuvable », « connexion refusée ») ; Airbnb, Abritel, Cleerz, ETC Gestion et AXA n'ont pas
   d'accès enregistré (« pas d'accès enregistré : sauté », `robots/sites.mjs` › `comptesDuCoffre`). Airbnb et Booking
   demandent un code SMS : impossible depuis GitHub, il faut passer par le robot du PC.
3. **Seul OHM marche vraiment par robot** : `robots/ohm.mjs`, passage du 06/12 : 2 factures rangées, 13 déjà là.
4. **Le serveur lit bien la boîte fchelli@altedis.com** (réception + Indésirables) : `api/_lmnp_mails.js` › `rangerMailsLMNP`
   (règles `config/lmnp.json` › `collecteMails.regles`), `FRAIS`/`fraisConnu` (Anthropic, OpenAI, OVH, Microsoft, Hostinger,
   Navigo, reçus PayPal), `fiscalPerso`, `api/_boites.js` (Indésirables). **cf@fci-consulting.fr n'est pas lue**
   (`config/boites.json` : `lecture: non_connectee`) et **chellifranck@gmail.com jamais** (`lecture: jamais`).
5. **Tous les relevés bancaires sont déposés par Franck.** Les robots qui les lisent (`robots/pointage-run.mjs`,
   `api/_releves.js`, `api/_banque_perso.js`) les prennent dans OneDrive ; aucun code ne les télécharge (banques en
   `connexionSeule: false` et `documents: null` dans `pc/sites-factures.json`), sauf bunq et Trade Republic, en cours.

---

## 1. Tableaux par exigence

### 4.1 Collecte des papiers

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| COL1 | Liste des papiers attendus | Interne : `config/lmnp.json`, `config/gestion.json` | — | — |
| COL2 | Tous les fichiers de OneDrive (contenu) | GitHub : `.github/workflows/pieces.yml` → `api/_pieces.js` (lit ce qui est déjà dans OneDrive) | — (dépend de qui dépose : voir les lignes suivantes) | — |
| COL3 | idem | GitHub : `pieces.yml` | — | — |
| COL4 | Fichiers inconnus de la boîte d'arrivée | Interne (`api/_boite_arrivee.js`) sur ce que les autres déposent | — | — |
| COL5 | Relevés BRED, LCL, Crédit Agricole perso/Arles/Courbevoie, Société Générale, N26 | **Franck** : `config/lmnp.json` › biens `banques` (`collecte: toi`) ; `pc/sites-factures.json` : `connexionSeule: false`, `documents: null` ; `robots/pointage-run.mjs` les lit dans OneDrive (`op=lmnp-pointage-sources`) | Robot PC + validation de Franck sur le téléphone (même modèle que SEC5), ou agrégateur bancaire DSP2 en lecture seule | BLOQUANT |
| COL5 | Relevés bunq et Trade Republic | **en cours (agent/banques-validation)** — sur la branche principale : Franck (`collecte: toi`) | robot PC + validation (SEC5) | BLOQUANT |
| COL5 | Relevé d'activité PayPal (CSV) perso et LMNP | **Franck** : `api/_banque_perso.js` cherche un relevé dans OneDrive (`config/perso.json` › `releves.paypal.dossier`), sinon « relevé PayPal à fournir » ; page `reports/accountStatements` notée « à vérifier » et jamais téléchargée (constat 1) | Robot PC (page connue, bouton Télécharger) + validation de Franck ; ou API PayPal (recherche de transactions) | BLOQUANT |
| COL5 | Relevés Crédit Agricole Pro FCI et Chelsy | **Franck** : `config/gestion.json` › fci/chelsy › Banque (`collecte: toi`) ; `api/_releves.js` lit les PDF de OneDrive | Robot PC + validation de Franck (clavier virtuel : il tape, le robot télécharge) | BLOQUANT |
| COL5 | Factures et reçus par mail (fournisseurs LMNP, FCI) | Serveur : `api/_lmnp_mails.js` › `rangerMailsLMNP`, `fraisConnu` | — | — |
| COL5 | Factures des sites (box, eau, plateformes, abonnements) | **PERSONNE** en pratique : robot PC jamais lancé en téléchargement (constat 1) ; robots GitHub sans accès (constat 2) | Planifier `node pc/factures.mjs` (sans option) dans `pc/lancer-ranger.bat`, une fois par mois au moins | BLOQUANT |
| COL6 | IFU, attestations de prêt, actes, baux (papiers sans paiement) | **Franck** (`collecte: toi`) ; relances : `api/_relances.js` | IFU et attestations : robot PC sur l'espace banque + validation ; bail : mail du gestionnaire (règles existantes) | voir ces papiers plus bas |
| COL7 | Toutes les sources ci-dessus | partiel : voir constats 1 à 5 | — | BLOQUANT (constat 1) |
| COL8 | Débits des relevés, expéditeurs des mails | Interne sur relevés (Franck) et mails (Serveur) | — | — |
| COL9 | Relevés + pièces | Interne | — | — |
| COL10 | Factures électroniques de la plateforme agréée | **PERSONNE** : `api/_facturx.js` lit seulement les fichiers reçus par mail ou OneDrive ; aucune plateforme branchée | API de la plateforme une fois choisie (avant le 15/12) | MOYEN |
| COL11 | Formulaire 2072 des gérants de SCI | Serveur seulement si l'expéditeur est connu : `config/lmnp.json` › `collecteMails.comptables` = Fideliance, Panda ; les gérants n'y sont pas | Règle de tri par expéditeur des gérants + brouillon de relance (`api/_papiers_demandes.js`) | MOYEN |
| COL12 | Relevés bancaires (entrées) | voir COL5 | voir COL5 | BLOQUANT |
| COL12 | Historique annuel des versements Airbnb et Booking | **en cours (agent/exports-plateformes)** ; sur la branche principale : `config/lmnp.json` dit `robot:airbnb` mais robot GitHub sans accès (constat 2), SMS impossible sur GitHub | robot PC + code SMS de Franck | BLOQUANT |
| COL12 | Export annuel des paiements Abritel | **PERSONNE** : `robot:abritel` (GitHub) sans accès ; la branche exports-plateformes ne couvre que Booking et Airbnb | Robot PC, page `abritel.fr/p/pmc/payments` (mot de passe seul) | BLOQUANT |
| COL12 | Relevés et versements Cleerz | **en cours (agent/cleerz)** | — | BLOQUANT |
| COL13 | Dates de sortie des papiers | Interne (`api/_agenda_collecte.js`) | — | — |
| COL14 | Fiche de chaque site (connexion, identifiant, mode, paiement) | PC : `pc/factures.mjs --passage` + `pc/passage-qg.mjs` (identifiant et mode vus) ; paiement : Interne (relevés) | — | — |
| COL15 | Boîte cf@fci-consulting.fr (Bolt, Uber, autres) | **PERSONNE** : `config/boites.json` › fci `lecture: non_connectee` | Transfert automatique vers fchelli@altedis.com, ou lecture IMAP par le serveur | BLOQUANT |
| COL15 | Boîte chellifranck@gmail.com (Notion) | **PERSONNE** : `config/boites.json` › gmail `lecture: jamais` | Changer l'adresse de facturation, ou API Gmail | FAIBLE |
| COL16 | Reçus Bolt et Uber | **PERSONNE** (arrivent sur cf@, non lue) ; filet partiel possible : `pc/pj-outlook.ps1` lit toutes les boîtes de l'Outlook du PC, si cf@ y est branchée (non prouvé) | voir COL15 | BLOQUANT |
| COL17 | Moyen de paiement de chaque abonnement | Interne sur les relevés (Franck, voir COL5) | — | — |
| COL18 | Factures rangées + débits | Interne | — | — |
| COL19 | Téléchargements faits à la main | PC : `pc/ranger.mjs` (dossier d'arrivée unique) ; règles dans OneDrive `00 - Claude/Ranger/regles.json`, hors dépôt : non vérifiable ici | — | FAIBLE |
| COL20 | Débits FCI du mois | Interne sur relevés FCI (Franck) | voir COL5 | — |
| COL21 | Taux moyens BCE | **Franck/Claude** recopient : `config/taux-bce.json` | API officielle de la BCE (ECB Data Portal, gratuite) | FAIBLE |

### 4.2 Location meublée (LMNP)

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| L1 | Recettes et charges de l'année (relevés + pièces) | Interne sur COL5 / COL12 | — | BLOQUANT tant que COL5 n'est pas automatique |
| L1 | Attestations intérêts et assurance des prêts (LCL ×2, BRED, Crédit Agricole ×2) | **Franck** : `config/lmnp.json` › `pret` (`collecte: toi`) | Robot PC sur l'espace banque (documents) + validation de Franck ; à défaut brouillon de demande (COL6) | BLOQUANT |
| L1 | Taxes foncières (5 biens), taxe d'habitation Arles, CFE | Franck (justifié : SEC3, aucune connexion à impots.gouv) | — | (justifié) |
| L1 | Assurance PNO Le Havre (LCL Pacifica) | **Franck** (`collecte: toi`) | Robot PC espace LCL, ou mail Pacifica (règle de tri) | MOYEN |
| L1 | Assurances AXA (4 biens) | Serveur partiel : règle AXA par contrat (`collecteMails.regles`, avis d'échéance par mail) ; `robot:axa` GitHub sans accès, page générique ; `pc/sites-factures.json` axa `documents: null` | Régler la page documents AXA dans le robot PC | MOYEN |
| L1 | Appels de fonds et décompte ETC Gestion (Saint-Maurice) | Serveur partiel : règle `etcgestion\|egiweb` ; `robot:etcgestion` GitHub avec `pages: []`, sans accès ; PC `documents: null` | Régler la page Orchestra dans le robot PC | MOYEN |
| L1 | Factures commission Booking (Saint-Maurice, Arles) | **Franck** (`collecte: toi`) ; page `finance_invoices` ajoutée le 06/12 « à vérifier », jamais téléchargée (constat 1) | Robot PC + code SMS de Franck | BLOQUANT |
| L1 | Box Free (Saint-Maurice, part perso) | **Franck** (`collecte: toi`) ; page `facture_liste.pl` connue, jamais téléchargée | Robot PC (mot de passe seul : sans Franck) | MOYEN |
| L1 | Électricité OHM | GitHub : `robots/ohm.mjs` (passage du 06/12 réussi) | — | — |
| L1 | Box Orange, RED | Serveur : règles Orange et RED par mail ; robots GitHub en échec (26/11) | Retirer ou réparer les robots GitHub | FAIBLE |
| L1 | Gérance Poulet, Baltard, copros YS, Citya, L'ADB, eau, conciergerie | Serveur : `collecteMails.regles` | — | — |
| L1 | Cleerz (rapports, factures) | **en cours (agent/cleerz)** ; sur la branche principale : `robot:cleerz` GitHub sans accès, PC `documents: null` | — | BLOQUANT |
| L1 | Actes, offres, tableaux d'amortissement, factures d'origine, diagnostics, règlements, mandats, déclarations de meublé | Franck (justifié : papiers uniques, déjà donnés pour 2025 ; `introuvables` noté) | — | (justifié) |
| L2 | Plaquette (liasse) du cabinet de l'année | Serveur : mails Fideliance rangés (`collecteMails.comptables`, `dossiersCompta`) ; **mais Fideliance s'arrête après 2026** (« dernière fois en 2026 ») : pour 2026, la donnée n'existera pas | Décision de Franck (H1) : L2 sans objet à partir de 2026, ou autre relecteur | MOYEN |
| L3 | Registre réel | Interne | — | — |
| L4 | Texte de la loi de finances 2027 | **PERSONNE** : `api/_veille.js` liste seulement les règles à revérifier | API Légifrance (PISTE, gratuite) ou flux du Journal officiel : alerte à la parution | MOYEN |
| L5 | Date de mise en location de chaque bien | **Franck** : `config/lmnp.json` › `miseEnLocation` absent pour les 5 biens ; aucun code ne la lit dans un papier | Lecture du bail ou de la 1re réservation déjà rangés, double lecture (T7), validation de Franck | BLOQUANT |
| L6 | Cumul des amortissements déduits | Interne + liasses passées (OneDrive, `deduitsHistorique`) | — | — |
| L7 | Prix d'achat hors terrain de chaque bien | **Franck** : `config/lmnp.json` › `prixAchatHorsTerrain: null` pour les 5 biens ; contrôle bloquant à la clôture | Lecture de l'acte (déjà dans OneDrive) + double lecture (T7) + validation de Franck | BLOQUANT |
| L8 | Quotes-parts | Interne (config) | — | — |
| L9, L10 | Registre | Interne | — | — |
| L11 | FEC 2025 (comptes 408) | Serveur : mail Fideliance rangé | — | — |
| L12 | Fonds de travaux (décomptes de copro) | voir L1 copros (Serveur + ETC partiel) | — | FAIBLE |
| L13 | Nuits de Saint-Maurice | voir L17 | voir L17 | BLOQUANT |
| L13 | Autres revenus d'activité (revenu de gérant) | voir P4 | — | MOYEN |
| L13 | Avis de CFE | Franck (justifié SEC3) | — | (justifié) |
| L14 | Grand livre du cabinet | Serveur : mail Fideliance | — | — |
| L15 | — | Interne | — | — |
| L16 | Récapitulatif annuel des plateformes (DAC7) Booking, Airbnb, Abritel | **Franck** : `config/gestion.json` › perso › `plateformes` (`collecte: toi`) ; sur agent/nuits : `config/lmnp.json` › `nuits.dac7` « valeurs relevées par Franck » | Mail de janvier des plateformes (règle de tri à ajouter) + robot PC sur l'extranet Booking et l'espace Abritel | BLOQUANT |
| L16 | Recettes par plateforme (registre) | Interne sur COL12 | voir COL12 | BLOQUANT |
| L17 | Mails de réservation (dès le 18/09/2026) | **en cours (agent/nuits)** : `api/_nuits.js` ; rien sur la branche principale | — | BLOQUANT |
| L17 | Export « Réservations » Booking, CSV des gains Airbnb | **en cours (agent/exports-plateformes)** ; sur agent/nuits ce sont des cases `collecte: toi` (`resa-booking`, `resa-airbnb`) | robot PC + code SMS | BLOQUANT |
| L17 | Export « Réservations » Abritel | **PERSONNE / Franck** : case `resa-abritel` `collecte: toi` (agent/nuits) ; exports-plateformes ne couvre pas Abritel | Robot PC, espace propriétaire Abritel (mot de passe seul) | BLOQUANT |
| L17 | Réservations Smoobu (Arles) | **en cours (agent/nuits)** : API Smoobu (clé HMAC) | — | BLOQUANT |
| L17 | Séjours de Courbevoie | **en cours (agent/cleerz)** | — | BLOQUANT |
| L17 | Locations directes | Franck (justifié : seul lui les connaît, liste écrite, H3) | — | (justifié) |
| L17 | Case Courbevoie « Rapports de revenus Airbnb » | **PERSONNE** : `config/lmnp.json` courbevoie › `airbnb` sans champ `collecte` (retirée sur agent/nuits) | Supprimer la case (Cleerz est la source) | FAIBLE |

### 4.3 Impôts perso

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| P1 | Déclaration, avis, avance de janvier | Franck (justifié SEC3) : `config/gestion.json` › perso (`collecte: toi`) | — | (justifié) |
| P1 | IFU des banques et du courtier, relevé des cessions | **Franck** (`collecte: toi`) | Robot PC sur les espaces banque (documents) + validation ; Trade Republic : à ajouter à agent/banques-validation | MOYEN |
| P1 | Attestation fiscale PER AG2R | **Franck** ; `pc/sites-factures.json` ag2r `documents: null` (code SMS) | Robot PC + code SMS, page à régler | MOYEN |
| P1 | Attestation fiscale France Travail | **Franck** ; page ajoutée le 06/12 « à vérifier », jamais téléchargée | Robot PC (mot de passe seul) | MOYEN |
| P2 | Récapitulatif annuel de gérance Baltard (Pinel) | **Franck** (« à demander à Karine Lerman ») ; le serveur rangerait le mail (règle `immobaltard\.com`) | Brouillon de demande automatique (COL6) puis rangement par la règle existante | MOYEN |
| P2 | Charges de copro Montévrain (ASL Immobilier) | **Franck** ; ASL absent des règles de tri (seulement `citya\|matera`) et de la liste des sites | Règle de tri ASL + page ASL dans le robot PC | MOYEN |
| P2 | Taxe foncière Montévrain | Franck (justifié SEC3) | — | (justifié) |
| P2 | Attestation des intérêts LCL (Montévrain) | **Franck** | voir L1 attestations de prêt | BLOQUANT (même trou que L1) |
| P3 | Déclaration N-1 | Franck (justifié SEC3) | — | (justifié) |
| P4 | Revenu de gérant, CSG déductible, fiche de paie de décembre | Serveur si Fideliance l'envoie par mail (`collecte: comptable`) ; **rien après la fin de Fideliance** | Lecture du FEC de FCI tenu par l'outil (F1) | MOYEN |
| P4 | Cotisations Urssaf (échéancier, attestation) | **Franck** ; `pc/sites-factures.json` urssaf `documents: null` | Robot PC (mot de passe seul), page à régler | MOYEN |
| P5 | Liste des comptes à l'étranger | **Franck** : `config/perso.json` › `comptesEtranger` écrit à la main | Déduite des relevés rangés (un relevé bunq ou Binance = un compte) | FAIBLE |
| P5 | Relevé annuel Binance | **Franck** ; `documents: null` (double authentification) | Robot PC + validation, page à régler | MOYEN |
| P6 | Résultat LMNP | Interne | — | — |
| P7 | Déficits préremplis par l'administration | Franck (justifié SEC3) | — | (justifié) |
| P8 | Loyers et charges Pinel | Serveur : CRG Baltard par mail (règle `immobaltard`, `pinel`) | — | — |
| P9 | PDF de la déclaration et de l'avis | Franck (justifié SEC3) ; `api/_declaration_archives.js` vérifie | — | (justifié) |

### 4.4 FCI et Chelsy Invest

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| F1, C1 | Relevés du compte courant, compte-titres, espèces, coupons, frais, DAT, excédent, épargne | **Franck** (`collecte: toi`, `config/gestion.json`) ; `api/_releves.js` lit OneDrive | Robot PC + validation de Franck (Crédit Agricole Pro, une seule connexion pour les deux sociétés) | BLOQUANT |
| F1 | Factures des abonnements FCI (Anthropic, OpenAI, OVH, Microsoft, Hostinger, Navigo) | Serveur : `api/_lmnp_mails.js` › `FRAIS` | — | — |
| F1 | Box Free FCI | **Franck** (`collecte: toi`) ; page connue, jamais téléchargée | Robot PC (mot de passe seul) | MOYEN |
| F1 | Factures et justificatifs du mois (tickets, notes de frais) | **Franck** (case générique `note`) ; tickets papier = justifié (H3) | Le reste vient des mails et sites (COL20) | MOYEN |
| F1 | Reçus Bolt et Uber | **PERSONNE** (cf@ non lue) | voir COL15 | BLOQUANT |
| F2, F3, C2 | Liasse, FEC 2025 | Serveur : mails Fideliance | — | — |
| C3 | Plaquettes et comptes courants des SCI | Serveur pour Fideliance ; **les autres cabinets ne sont pas reconnus** (`collecteMails.comptables`) | Ajouter les expéditeurs des cabinets + brouillon de demande (`api/_papiers_demandes.js`) | MOYEN |
| C3 | Participations (Othenys, SleepingParis, 3M, Freeriders, Boost, 5 Fantastiques, Trident) : bilan, PV, compte courant | idem | idem | MOYEN |
| S1 | Résultat de Test Compta Demat | **PERSONNE** (outil de la DGFiP à lancer) | Robot PC qui lance l'outil gratuit de la DGFiP sur le FEC produit | MOYEN |
| S2, S3, S4, S5 | Écritures, FEC, IS | Interne ; affectation = décision de Franck (H1) | — | — |
| S6 | Pièces du dépôt au greffe, Kbis | **Franck** ; infogreffe `documents: null` | Robot PC Infogreffe, ou API publique des entreprises pour le Kbis | FAIBLE |
| S7 | Déclarations de TVA déposées, périodicité | Franck (justifié SEC3 : espace professionnel) | — | (justifié) |
| C2 | Reçu fiscal du don, droits d'enregistrement | **Franck** | Mail de l'association (règle de tri) | FAIBLE |

### 4.5 Feuille de contrôle et dépôt

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| T3, T4, FC1, FC2, FC4 | Chiffres de l'outil | Interne | — | — |
| FC3 | Totaux affichés par impots.gouv après saisie | Franck (justifié SEC3) | — | (justifié) |

### 4.6 Règles, dates et contrôles transverses

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| T1, R3 | Dates limites publiées par la DGFiP | **Claude à la main** : `config/calendrier.json` | Lecture planifiée de la page publique du calendrier fiscal (pas l'espace perso : SEC3 respecté) | MOYEN |
| T2, R1, R2 | Règles fiscales (sources) | **Claude à la main** : `config/fiscalite.json`, `api/_veille.js` | API Légifrance / BOFiP | MOYEN |
| T5 | Sauvegarde | GitHub : `.github/workflows/sauvegarde.yml` | — | — |
| T6, T8 | — | Interne | — | — |
| T7 | Textes des scans | PC : `pc/scans-vers-qg.py` → `api/_scans.js` | — | — |

### 4.7 Suivi, « terminé », documentation — 4.8 Sécurité et conservation

| Id | Donnée | Qui la récupère + preuve | Automatisable comment | Gravité |
|---|---|---|---|---|
| T9, T10, T11, SUI1–SUI4, DOC1–DOC3 | Chiffres et journaux de l'outil | Interne | — | — |
| T12 | Périodicité de TVA, CFE, IS | Franck (justifié SEC3) | — | (justifié) |
| T12 | Échéances Urssaf du gérant | **Franck** (urssaf `documents: null`) | voir P4 | MOYEN |
| SEC1–SEC3, CON1, CON2 | — | Interne | — | — |
| SEC4 | Mots de passe dans le coffre de Windows | Franck une fois (justifié : DC21, import automatique `pc/ranger-maintenant.bat`) | — | (justifié) |
| V1–V3, V5, V6 | — | Interne | — | — |
| V4 | Relevés + pièces rangées | Interne sur COL5 | — | — |
| V7 | Fiches des sites | PC (`--passage`) + écran `/sites` | — | — |
| V8 | Seconde lecture d'une information vérifiée | Interne | — | — |
| V9 | Ce document | — | — | — |

---

## 2. Sites dont le robot ne connaît pas la page des documents

### 2.1 `pc/sites-factures.json` : `documents: null` (14)

| N° | Site | Raison écrite |
|---|---|---|
| 12 | Cleerz | page des rapports à régler — **en cours (agent/cleerz)** |
| 13 | ETC Gestion (Orchestra) | aucune adresse publique des documents de copropriété |
| 32 | AXA | interface interne |
| 33 | AG2R La Mondiale | adresses non publiques |
| 26 | Urssaf | aucune adresse sûre |
| 30 | Infogreffe | aucune adresse sûre |
| 44 | Notion | Réglages > Facturation (fenêtre) |
| 15 (+16, 17) | Crédit Agricole (FCI, perso, Chelsy) | adresse propre à chaque caisse régionale |
| 18 | LCL | appli à une page |
| 19 | BRED | aucune adresse publique |
| 20 | Société Générale | adresse non publiée |
| 22 | N26 | aucune adresse publique |
| 21 | bunq | **en cours (agent/banques-validation)** |
| 25 | Binance | aucune adresse sûre |

### 2.2 Page écrite d'après une page d'aide, jamais vérifiée (« à vérifier au passage ») (5)

Booking (9, factures ; les relevés « dépendent de l'établissement »), France Travail (29), Hostinger (40), Canal+ (47),
PayPal (24). Trade Republic (23) : la page notée est celle des transactions, pas des relevés — **en cours
(agent/banques-validation)**.

### 2.3 Sites de `config/sites-depart.json` absents du robot du PC

- Crédit Agricole Perso (16) et Chelsy (17) : pas d'adresse de connexion dans la fiche (couverts par la ligne 15 du robot).
- Fideliance (31) : « aucune adresse d'espace client connue » (`exclus`).
- Anthropic, Vercel, GitHub, Navigo, Amazon (35–37, 45, 46) : exclus « par mail » — correct, la boîte altedis est lue.
- **Bolt (48) et Uber (50)** : exclus « par mail » mais leurs mails vont sur cf@fci-consulting.fr, **non lue** → trou.
- Supabase, Make, Airtable (41–43) : gratuits, rien à chercher. Impôts (27, 28) : exclus (SEC3).
- OHM (1, 2) : robot à part, qui marche.

### 2.4 Robots GitHub (`robots/sites.mjs`) sans vraie page

ETC Gestion (`pages: []`), Cleerz (accueil seulement), AXA (accueil seulement) ; Airbnb, Abritel, Cleerz, ETC, AXA sans accès
enregistré ; Orange et RED en échec le 26/11.

### 2.5 Sources sans aucun site ni règle de tri

ASL Immobilier (copro Montévrain, perso), cabinets comptables des SCI et participations (hors Fideliance), espace Estale
(L'ADB, Courbevoie : les mails suffisent), Smoobu (**en cours, agent/nuits**).

---

## 3. Liste des trous classés par gravité

### BLOQUANT — ouverts (11)

| # | Trou | Exigences | Remède proposé |
|---|---|---|---|
| B1 | Le robot du PC ne télécharge jamais (seuls `--apprendre` et `--passage` sont planifiés) | COL5, COL7, et toutes les lignes « robot PC » | Ajouter le passage normal `node pc/factures.mjs` dans `pc/lancer-ranger.bat` (mensuel au moins) |
| B2 | Relevés BRED, LCL, Crédit Agricole perso/biens, Société Générale, N26 : Franck | COL5, COL12, COL17, L1, V4, V5 | Robot PC + validation de Franck (modèle SEC5) |
| B3 | Relevés Crédit Agricole Pro de FCI et Chelsy (9 + 6 papiers) : Franck | F1, C1, COL5, COL12, COL20 | Robot PC + validation de Franck |
| B4 | Relevé d'activité PayPal : Franck | COL5 (perso, dons 7UF), COL16 | Robot PC (page connue) ou API PayPal |
| B5 | Export réservations Abritel : personne | L17, L13 | Robot PC, espace propriétaire Abritel |
| B6 | Export paiements Abritel : personne (robot GitHub sans accès) | COL12, L16 | idem |
| B7 | Récapitulatifs annuels DAC7 des plateformes : Franck | L16, L17 (recoupement) | Règle de tri des mails de janvier + robot PC |
| B8 | Factures commission Booking mensuelles : Franck | COL5, L1 | Robot PC + code SMS (même séance que l'export Booking) |
| B9 | Attestations intérêts et assurance des prêts (5 + LCL perso) : Franck | L1, P2, COL6 | Robot PC sur les espaces banque, ou brouillon de demande |
| B10 | Prix hors terrain et date de mise en location des 5 biens : vides, aucun code ne les lit | L5, L7 | Lecture de l'acte et du bail rangés, double lecture, validation de Franck (voir aussi agent/sources, DC24) |
| B11 | Boîte cf@fci-consulting.fr non lue (Bolt, Uber) | COL15, COL16, F1 | Transfert vers altedis ou IMAP |

### BLOQUANT — en cours (5)

| # | Trou | Branche |
|---|---|---|
| E1 | Relevés bunq et Trade Republic | agent/banques-validation |
| E2 | Export Réservations Booking | agent/exports-plateformes |
| E3 | CSV des gains Airbnb (nuits) et historique des versements Airbnb | agent/exports-plateformes |
| E4 | Mails de réservation lus chaque nuit + API Smoobu (Arles) | agent/nuits |
| E5 | Factures, comptes rendus et séjours Cleerz (Courbevoie) | agent/cleerz |

### MOYEN (19)

| # | Trou | Exigences |
|---|---|---|
| M1 | Urssaf du gérant (échéancier, attestation) : Franck, page inconnue | T12, P4 |
| M2 | Revenu de gérant et CSG : rien après la fin de Fideliance | P4, L13 |
| M3 | IFU et relevés de cessions (banques, Trade Republic) : Franck | P1, COL6 |
| M4 | Copro Montévrain ASL Immobilier : ni règle de tri ni site | P2 |
| M5 | Récapitulatif annuel Baltard (Pinel) : demande à la main | P2, P8 |
| M6 | Attestation PER AG2R : Franck, page inconnue | P1 |
| M7 | Attestation France Travail : page jamais vérifiée | P1 |
| M8 | Relevé annuel Binance : Franck, page inconnue | P4, P5 |
| M9 | Assurances AXA : robot GitHub sans accès, page inconnue (mail partiel) | L1 |
| M10 | ETC Gestion : robot sans page ni accès (mail partiel) | L1, L12 |
| M11 | Assurance PNO Le Havre (LCL Pacifica) : Franck | L1 |
| M12 | Box Free (Saint-Maurice et FCI) : Franck alors que la page est connue | L1, F1 |
| M13 | Justificatifs du mois FCI (case générique) : Franck | F1, COL20 |
| M14 | Plateforme de factures électroniques : pas choisie | COL10 |
| M15 | Cabinets comptables des SCI et participations non reconnus | C3 |
| M16 | Plaquette du cabinet 2026 : n'existera pas (fin de Fideliance) | L2 |
| M17 | Loi de finances, règles fiscales : personne ne guette la parution | L4, T2, R1, R2 |
| M18 | Calendrier fiscal 2027 : recopié à la main | T1, R3 |
| M19 | Test Compta Demat : personne ne le lance | S1 |

### FAIBLE (8)

| # | Trou | Exigences |
|---|---|---|
| F1 | Taux moyens BCE recopiés à la main | COL21 |
| F2 | Boîte Gmail jamais lue (Notion) | COL15 |
| F3 | Case Courbevoie « Rapports de revenus Airbnb » sans collecteur | L17 |
| F4 | Kbis, statuts, pièces du greffe : Franck | S6 |
| F5 | Reçu fiscal du don et droits d'enregistrement Chelsy : Franck | C2 |
| F6 | Liste des comptes à l'étranger écrite à la main | P5 |
| F7 | Robots GitHub Orange et RED en échec (les mails suffisent) | L1 |
| F8 | Règles du rangeur du PC hors dépôt (non vérifiables) | COL19 |

### À la main, justifié (non compté)

impots.gouv (SEC3) : taxes foncières, TH, CFE, IS, TVA et sa périodicité, déclaration, avis, avance, préremplissage,
totaux après saisie ; papiers uniques (actes, offres, diagnostics, règlements, mandats, conventions) ; locations directes ;
tickets papier ; rangement des mots de passe dans le coffre (une fois, puis import automatique).

**Total : 11 BLOQUANT ouverts + 5 BLOQUANT en cours, 19 MOYEN, 8 FAIBLE.**

---

## 4. Découpage et suivi (point 38 de LISTE-100, soir du 07/12)

Tous les trous BLOQUANT ouverts dépendent d'une donnée ou d'un choix que Claude ne peut pas trouver seul. Découpage :

| Morceau | Trous | État au 07/12 soir | Ce qu'il faut |
|---|---|---|---|
| 1. Robot du PC en passage normal | B1, puis B2, B3, B4, B5, B6, B8, B9 | Mis de côté : le robot des factures a encore 3 erreurs graves (POINT-ETAPE) ; le lancer seul chaque mois sans les corriger risque de mauvais rangements | Avis de Franck : corriger d'abord les 3 erreurs, puis planifier `node pc/factures.mjs` (mensuel) ; relevés bancaires avec validation de Franck (SEC5) |
| 2. Récapitulatifs DAC7 | B7 | Vérifié dans Outlook (recherche « DAC7 ») : aucun récapitulatif reçu, seulement l'avis Airbnb du 15/09/2022 | Un exemple de mail de récapitulatif (expéditeur réel) avant d'écrire la règle de tri ; rien deviné |
| 3. Dates et prix des biens | B10 | Dates de mise en location vérifiées sur le tableau des dotations (point 14) ; contrôle « composants = prix hors terrain » déjà codé (L7) | Prix hors terrain de chaque bien : lecture de l'acte, double lecture, validation de Franck |
| 4. Boîte cf@ | B11 | = point 9 : compte Hostinger à récupérer par Franck | auth.hostinger.com/account-recovery puis transfert vers altedis |
| 5. Branches en cours | E1 à E5 | Non fusionnées | Finir chaque branche (banques, exports plateformes, nuits, Cleerz) |
| 6. Fideliance | (L14, report 39 C) | Brouillon Outlook prêt, non envoyé : détail par bien des 23 361 € (39 C) depuis 2019 ; FEC 2025 du 03/12 final ou non | Franck relit et envoie |
| 7. MOYEN et FAIBLE | M1 à M19, F1 à F8 | F1 (taux BCE) codé le 07/12 : robot taux-bce.yml en janvier, 1er vrai passage en janvier 2027 ; les autres non commencés ; M14 = point 5 (plateforme), M16 sans objet après Fideliance | Un par un après les BLOQUANT |

---

## 5. Contrôle par le code (14/12, D184)

Depuis le 14/12, cet audit est refait par le code à chaque `npm test` : `node scripts/audit-collecte.mjs` liste les papiers attendus et leurs trous ; `tests/v9-collecte.test.js` échoue si un trou nouveau apparaît ou si un trou bouché reste dans `tests/donnees/v9-trous.json`.

État du 14/12 : 204 papiers attendus, 163 avec un moyen écrit, 41 trous. Tous sont des papiers marqués « à la main » sur un site que le robot du PC connaît déjà (pc/sites-factures.json) : Crédit Agricole 18, LCL 5, BRED 2, Booking 2, Free 2, Urssaf 2, bunq 2, Infogreffe, AG2R, France Travail, Airbnb, Société Générale, N26, Trade Republic et PayPal 1 chacun. Ils correspondent aux trous B2, B3, B4, B8, B9, M1, M3, M6, M7, M12 et F4 ci-dessus. Chaque trou se bouche en passant la case en `robot:<site>` une fois le téléchargement prouvé par le robot du PC (point 4).
