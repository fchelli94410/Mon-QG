# Registre des décisions — Mon QG comptabilité

Version 1 du 05/12/2026. Créé à l'étape 1 (cadrage), comme le demande `docs/PROMPT-CADRAGE-COMPTA.md` § 0.6.
Une ligne = une décision : date, décision, raison, ce qu'elle remplace, source. Une décision nouvelle qui en contredit
une ancienne raye l'ancienne ici, dans le même changement. Rien ne se décide hors de ce registre.

## 1. Décisions en vigueur

| N° | Date | Décision | Raison | Remplace | Source |
|---|---|---|---|---|---|
| D01 | 03/12/2026 | Plus d'expert-comptable pour tenir la compta dès l'exercice 2026 ; Fideliance prévenue de la fin de mission | Franck veut faire seul ses 4 déclarations | — | `docs/LMNP-JOURNAL-DE-PROJET.md` ; mémoire d20261204-6hvuju (04/12) |
| D02 | 03/12/2026 | Le relevé bancaire fait foi ; zéro écart, un écart n'est accepté qu'avec sa cause écrite | fiabilité | tolérance d'1 € | `docs/REGLES.md` C1, C3 |
| D03 | 04/12/2026 | Biens, sociétés et chiffres en configuration (`config/*.json`), jamais dans le code | changer sans coder | constantes du code | `docs/REGLES.md` C2 |
| D04 | 04/12/2026 | Année 2025 close : aucun document 2025 n'est plus demandé à Franck | tous fournis selon Franck | — | mémoire d20261204-6hvuju ; `config/lmnp.json › anneesCloses` |
| D05 | 04/12/2026 | Mise en ligne par la branche `recette` (tests, puis mise en ligne s'ils passent) ; un lot = une mise en ligne (quota Vercel) | quota Vercel atteint le 04/12 | push direct sur `main` | mémoire d20261204-6hvuju ; `docs/REGLES.md` C9 |
| D06 | 05/12/2026 | Dépôt des liasses gratuit, en ligne, par ressaisie case par case (EFI) | gratuit, au réel simplifié | — | `docs/MATRICE-EXIGENCES.md` T4 (« choix de Franck, 05/12 ») |
| D07 | 05/12/2026 | Relecture unique de la déclaration 2026 par un expert au printemps 2027 (expert et budget à choisir) | première année sans comptable | — | `docs/ETAT-DES-LIEUX.md` § 7 |
| D08 | 05/12/2026 | Écran « Avant dépôt » validé tel quel | — | — | journal Mon QG 05/12 ; `docs/REGLES.md` C18 |
| D09 | 05/12/2026 | Une seule session Claude Code pilote la compta ; depuis le cadrage, c'est la session du cadrage ; `d20261204-6hvuju` n'ajoute plus rien | fin des contradictions entre sessions | deux sessions en parallèle | `docs/PROMPT-CADRAGE-COMPTA.md` |
| D10 | 05/12/2026 | « Terminé », critère 3 : Franck n'intervient que pour H1 à H4 (choisir, code SMS, papier introuvable, envoyer ou payer) | choix B de Franck | « seulement envoyer ou payer » | mémoire d20261204-6hvuju (05/12, 14 h 01) |
| D11 | 05/12/2026 | Méthode en 10 étapes, chacune fermée par un livrable validé par Franck ; rien n'est codé s'il n'est pas écrit et validé | « tourner en rond » | — | `docs/PROMPT-CADRAGE-COMPTA.md` § 1 |
| D12 | 05/12/2026 | On ne recommence pas à zéro ; on remet au propre ce qu'on touche, sans changer un seul résultat | un mois de travail prouvé | — | `docs/PROMPT-CADRAGE-COMPTA.md` |
| D22 | 07/12/2026 | Point 1 (COL2) : les papiers de locataire (jamais lus par une IA, SEC2) sont comptés **à part** (« protégés ») dans le taux de fiches, comme les scans illisibles ; le 100 % porte sur les autres fichiers lisibles. Les longs scans sont lus par le robot GitHub (voie lente) | sinon 100 % impossible par construction ; scans trop longs pour les 20 s d'une fonction Vercel | « quarantaine = sans fiche » (06/12) pour les papiers de locataire | carte « Je code cette solution du point 1 ? » : « Oui, code-la », 07/12 |
| D23 | 08/12/2026 | Budget : le maximum gratuit, d'abord par l'abonnement Claude de Franck (20 € par mois), puis par les offres gratuites ; un service payant n'est proposé que si le gratuit ne suffit pas, avec son coût mesuré, et n'est activé qu'avec l'accord de Franck ; budget des services payants en plus de l'abonnement : 0 € par mois ; tableau du budget dans le cadrage § 7 ; une exigence par service extérieur (BUD1, SRV1 à SRV8, DC32) | panne de la nuit du 07 au 08/12 : clé API Claude payée à part sans crédit et quota Gemini épuisé, sans alerte ni secours | lecture large de « Claude en secours de Gemini déjà accepté » (cadrage 1.0 § 7, `docs/PROMPT-CADRAGE-COMPTA.md` l. 165) ; reprend la décision du 03/11/2026 du journal Mon QG (« Plus aucune dépense en dehors de l'abonnement Claude à 20 € : clé Anthropic payante coupée partout ») | message de Franck du 08/12/2026, 8 h 43 ; journal Mon QG 03/11/2026 |
| D24 | 08/12/2026 | Choix de méthode : avant chaque chantier, au moins 3 options comparées (fiabilité, puis vitesse, puis coût : qui paie, combien par mois) ; choix, options écartées et coût notés ici ; comparaison refaite dès qu'une méthode tombe en panne ; toute nouvelle méthode ou tout changement de méthode attend l'accord de Franck (MET1, DC32) | une méthode choisie sans comparer ni chiffrer le coût est tombée en panne la nuit du 07 au 08/12 | — | consignes du projet Claude « finir mon QG compta », Franck 07/12 (« 1. la plus fiable ; 2. puis la plus rapide ; 3. puis la moins coûteuse ») ; Franck 08/12, 8 h 41 (« avant de faire et de changer les choses, tu as besoin de mon accord ») |
| D25 | 08/12/2026 | Déficits FCI (S3) : pas de question au cabinet sur les écarts des vieilles liasses ; l'appli garde le déficit d'ouverture 2025 repris par la liasse Fideliance 2025 (231 038 €, dont 97 708 € nés en 2024 selon la 2033-D) ; l'écart 2020-2021 (22 833 €) est abandonné. Écarts notés dans `config/fci.json` › deficits › tranches (décision + source), plus rouges | S3 | — | Franck, 08/12 (fil n° 4) |
| D26 | 08/12/2026 | SEC1 : seule suppression ajoutée à la liste fermée : la fiche d'un fichier **déjà supprimé de OneDrive** (404 lu chez OneDrive pour chaque fichier), avec sa facture et son contrôle, par le robot `pieces.yml` (entrée « retirer ») ; le registre des empreintes est gardé | fichiers TEST du n° 2 supprimés : sans cela, le contrôle de nuit dit « pièce disparue » chaque nuit | — | carte de décision du 08/12 14 h 00, choix de Franck « Oui, exception de sécurité » |
| D27 | 08/12/2026 | Accès aux sites de Franck : autorisé pour tous ; banques et impots.gouv en **lecture seule** (rien envoyé, validé, modifié ni payé) ; FranceConnect et connexion via Google, Apple, Facebook, Microsoft toujours interdits ; le code de l'appli ne se connecte toujours jamais à impots.gouv (SEC1, `tests/interdits.test.js`) : seule la session Claude lit, avec Franck | vérifier les déclarations déposées (ex. 2042 corrigée 2025) | SEC3 « aucune connexion à impots.gouv » | message de Franck du 08/12, 10 h 17 (consignes du projet) |
| D28 | 08/12/2026 | Compte mixte : une dépense sans papier est « perso par défaut » (`config/pointage.json` › sansFactureMixte, règle validée une fois à l'écran) ; Franck coche seulement « pro » ; une facture rangée chez une société la reclasse seule | « je peux cocher à peine 10 cases » | « perso probable » deviné, puis décision par marchand (07/12) | décision de Franck du 08/12 (commit eeab1f3) ; **remplacée par D39** (le code en ligne la suit encore jusqu'au lot qui codera D39) |
| D29 | 08/12/2026 | Factures : partir de chaque paiement pour chercher sa facture dans les mails (COL23) ; jamais cherchés dans les mails : débits à contrat, échéancier ou avis (impôts, taxes, cotisations, prêts, assurances), chèques et retraits d'espèces | ils se justifient par un contrat, un échéancier ou un avis ; le relevé ne dit pas à qui va un chèque | — | « go » de Franck du 08/12 (19 h 38 pour les exclusions ; `config/pointage.json` › noteRechercheMailsSans) |
| D30 | 08/12/2026 | Un document manquant (ex. certificat de dépôt au greffe) est noté « manquant » et ne bloque pas la fin d'un point si l'appli fonctionne ; une case sans source ne bloque pas le calcul des autres | finir l'appli sans attendre un tiers | — | message de Franck du 08/12, 13 h 54 |
| D31 | 07/12/2026 | Mise en ligne automatique, sans demander, dès que les tests ont 0 échec et qu'un second agent a relu ; ensuite, preuve en vrai montrée à Franck sur ses données | aller vite sans perdre la sûreté | « résumé de 5 lignes et validé » de `CLAUDE.md` (07/12) : voir X11 | consignes du projet (Franck, 07/12, 23 h 46) |
| D32 | 07/12/2026 | Tests avec Franck comme cobaye, sur ses vrais papiers ; un chiffre pas encore disponible est fourni par lui « au plus près de la réalité », daté (`config/perso.json` › année › fournis) ; pas de faux entrepreneur | tester maintenant ce qui sera déclaré en 2027 | — | décision de Franck du 07/12, 22 h 39 |
| D33 | 07/12/2026 | TVA de FCI 2026 : trimestrielle ; la périodicité s'écrit par année avec sa source (`config/fci.json` › tva.periodiciteLue), jamais déduite d'une autre année (2027 « à confirmer ») | régime fixé chaque année | périodicité unique pour toutes les années | message de Franck du 07/12, 21 h 51 (Paris) |
| D34 | 07/12/2026 | Répartition du différé 39 C entre les biens : au prorata, affichée « retenue » | « question d'analyse tranchée par Claude, règle de Franck du 05/12 » (message du commit) ; à confirmer par Franck s'il veut la revoir | — | commit 9290c98 |
| D35 | 09/12/2026 | Chaque changement mis en ligne met à jour, dans le même lot, le cahier des charges, ce registre, `docs/LISTE-100.md` et la matrice, sans rappel de Franck | le cahier doit permettre de refaire l'appli à l'identique (trou du 08/12 : DC33) | — | message de Franck du 09/12, 0 h 03 ; cahier § 1 |
| D36 | 08/12/2026 | Plus aucune dépense en plus : ni crédit d'API, ni minutes GitHub payantes ; le travail restant passe par l'abonnement Claude et les offres gratuites | budget | rattrapage payant accordé le 08/12 (~0,10 $) | message de Franck du 08/12, 23 h 41 |
| D37 | 08/12/2026 | Écran « Pièces » (COL22) et arrêt rapide du robot des fiches quand l'IA refuse (2 refus de suite = arrêt sans rouge, suite la nuit suivante) | ne plus payer des minutes GitHub à attendre l'IA (765 min perdues, étude de l'indexation) | 6 refus de suite par outil | « go » de Franck du 08/12, 21 h 34 (en-tête de `api/_compta_pieces.js`) |
| D38 | 07/12/2026 | cf@fci-consulting.fr reste séparée d'altedis (pas de transfert) : l'appli la lit en IMAP, lecture seule ; mot de passe saisi par Franck dans Vercel (QG_IMAP_FCI_MDP) | garder la boîte de FCI à part | transfert vers altedis (06/12) | message de Franck du 07/12, 21 h 43 |
| D39 | 08/12/2026 | Dépense sans papier : l'appli relie d'abord seule les factures (mails, OneDrive, puis sites par le robot du PC) ; ce qui reste est « à justifier » (ni perso ni pro), avec date, montant et compte, et passe dans une revue commune unique à la fin ; plus de classement des marchands par nom. **Pas encore codé** (aucun code sans « go » de Franck, règle du 08/12 15 h 42) : le code en ligne applique encore D28 | Franck ne veut pas classer des dépenses une par une | D28 | décision de Franck du 08/12, 15 h 30 (mémoire du projet) |
| D40 | 08/12/2026 | COL2 (n° 1) : quand l'IA payée à part manque (Gemini gratuit saturé, clé Claude API sans crédit), les fiches sont lues par **Claude dans l'appli Claude** (abonnement, 0 €) : lire_piece_jointe puis noter_fiche_lue (api/_compta_pieces_claude.js). Une fiche n'est écrite que si la pièce a vraiment été lue (empreinte liée à l'identifiant OneDrive et à sa version), avec seulement ce qui est écrit dessus ; une fiche n'est écrite que si un second agent lit la même valeur ; sinon elle reste « à vérifier » avec sa raison. Jamais un papier de locataire (SEC2) ni une fiche classée à la main | aucun coût en plus, rien deviné | payer la clé Claude API ; attendre le robot gratuit | messages de Franck du 08/12 (« termine, je ne veux rien payer de plus », « valide la méthode »), essai 6/6 justes contrôlé par un second agent |
| D41 | 09/12/2026 | Pour chaque tâche : chercher et comparer toutes les méthodes, choisir la plus efficace et la plus rapide au moindre coût ; la gratuite par défaut et en priorité ; étudier toutes les solutions gratuites avant de proposer une option payante, avec son coût, prise seulement avec l'accord de Franck | aller le plus vite possible au moins cher | précise D23 et D24 | messages de Franck du 09/12, 1 h 43 et 1 h 44 (Paris) ; cahier MET1 |
| D42 | 09/12/2026 | Leçons de la nuit du 08 au 09/12 : vitesse mesurée sur de vrais fichiers avant tout traitement en masse ; 3 lectures de pièces à la fois au plus ; voie sans Franck cherchée avant de lui demander un geste | 10 lectures en même temps coupées à 60 s ; règle de Franck du 08/12, 0 h 16 | — | constat du fil « Remplir les fiches papiers sans crédit API » (09/12, 1 h) ; cahier MET2 |
| D13 | 04/12/2026 | Quote-part Saint-Maurice 64,1 % : réglée, ne plus demander | — | 33 % de l'ancien cahier | mémoire d20261204-6hvuju (04/12) |
| D17 | 05/12/2026 | Note de cadrage `docs/CADRAGE-COMPTA.md` v1.0 **validée** ; étape 1 fermée, étape 2 (cahier des charges) ouverte | — | v0.2 | « validé » de Franck, 16 h 15 |
| D21 | 05/12/2026 | Plan de tests et de recette `docs/PLAN-TESTS-COMPTA.md` v1.0 **validé**, avec la matrice v2 (77 exigences) ; étape 5 fermée, étape 6 (développement par lots, Must d'abord) ouverte | — | — | « validé » de Franck, 05/12 |
| D20 | 05/12/2026 | Spécifications techniques `docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md` v1.0 **validées** ; verrou des écritures = **option B** (instantané de clôture dans OneDrive + empreinte dans `qg_etat`, comparée chaque nuit), sans changement de structure Supabase ; étape 4 fermée, étape 5 (plan de tests et recette) ouverte | pas de structure Supabase changée par Claude | — | « validé » de Franck, 05/12 |
| D19 | 05/12/2026 | Spécifications fonctionnelles `docs/SPECIFICATIONS-COMPTA.md` v1.0 **validées** (écrans, feuille de contrôle, règles de calcul, 37 cas particuliers, alertes) ; étape 3 fermée, étape 4 (spécifications techniques) ouverte | — | v0.1 | « validé » de Franck, 05/12 |
| D18 | 05/12/2026 | Cahier des charges `docs/CAHIER-DES-CHARGES-COMPTA.md` v2 **validé** (77 exigences, Must 56 % de l'effort) ; étape 2 fermée, étape 3 (spécifications) ouverte ; anciens plans archivés dans `docs/archives/` | — | v1 du 05/12 | « validé » de Franck, 05/12 |
| D16 | 05/12/2026 | **Plan B le lundi 15/03/2027** : si les 3 critères de « terminé » ne sont pas verts, le dossier 2026 part chez un comptable ; Mon QG continue à côté | laisser le temps à un comptable avant mai 2027 | — | réponse de Franck (Q-g), cette session ; journal Mon QG |
| D15 | 05/12/2026 | Relecture unique de 2026 par un expert-comptable : **budget maximum 100 €** | choix de Franck (Q-e) | D07 sans budget | réponse de Franck, cette session ; journal Mon QG |
| D14 | 05/12/2026 | Une **feuille de contrôle** par déclaration (montant, case officielle dans l'ordre de saisie, pièce source, contrôles) ; Franck la lit et la signe avant d'envoyer (fait partie de H4) | la loi laisse Franck responsable, même si l'erreur vient de l'outil | « je ne dois rien avoir à vérifier » | réponse de Franck (Q-a), cette session ; journal Mon QG « Décision » du 05/12 |

## 2. Décisions attendues de Franck (une à la fois, dans cet ordre)

| N° | Question | Pourquoi elle reste ouverte |
|---|---|---|
| — | Aucune question ouverte (cadrage signé, D17) | — |

Réponses déjà trouvées, à ne pas redemander : régime réel simplifié pour les 3 (liasses 2025 déposées en série 2033 ;
plafonds contrôlés par `api/_regime.js`, T8) ; forme : FCI = SARL à associé unique à l'IS, Chelsy Invest = société
civile à l'IS (`config/gestion.json`) ; dépôt par ressaisie gratuite (D06) ; plateforme agréée : Tiime, offre gratuite,
choisie par Franck le 07/12/2026 (docs/ETUDE-TIIME.md ; ni Pennylane ni Kolecto) ; facture électronique
de la LMNP : question écrite au SIE à préparer par Claude, envoyée par Franck (H4). Q-a tranchée le 05/12 (D14), Q-e le 05/12 (D15), Q-g le 05/12 (D16).
TVA (Q-c, trouvée seul) : FCI est assujettie (comptes 445 dans sa balance, `config/fci.json`) ; Chelsy Invest n'a
aucun compte de TVA dans sa balance 2025 tenue par Fideliance (`config/chelsy.json`) : traitée comme non assujettie,
à confirmer dans la même question écrite au SIE (elle décide si Chelsy doit recevoir les factures électroniques).

## 3. Contradictions relevées (non tranchées : à soumettre à Franck)

| N° | Ce qui se contredit | Proposition |
|---|---|---|
| X1 | `config/calendrier.json` compte les 15 jours de délai du dépôt en ligne (liasses 2026 « 20 mai ») ; le prompt de cadrage et le rapport du 05/12 disent de ne pas y compter (délai 2027 non publié) | viser le 4/05/2027 (liasses) et le 18/05/2027 (solde d'IS) tant que la DGFiP n'a rien publié |
| X2 | `docs/CAHIER-DES-CHARGES-COMPTA.md` § 2 met « les sociétés suivies en contrôle seulement » dehors ; le prompt dit « à trancher » | les garder dehors, sauf ce qui entre dans un calcul déclaré (quote-part des SCI de Chelsy, C3) |
| X3 | `docs/LMNP-PLAN-V2.md` : « oui de Franck avant push main » ; décision du 05/12 : Claude met en ligne seul chaque lot testé | la décision du 05/12 gagne (plus récente) ; LMNP-PLAN-V2 à archiver |
| X4 | Journal Mon QG : l'attente « Espace impots.gouv pro » fermée le 04/12 sur une réponse de Vanessa ; rien ne prouve que chaque SIREN a son espace actif avec « Déclarer le résultat » | rouvrir le point (urgent, voir cadrage § 0.9) |
| X5 | `docs/ETAT-DES-LIEUX.md` : « 1 000 tests » ; `docs/AUDIT-COMPTA-2026-12-05.md` : « 944 » | **close le 05/12** : compté une fois (`npm test`), résultat dans `docs/PLAN-TESTS-COMPTA.md` |
| X8 | `CLAUDE.md` et D05 : toute mise en ligne passe par la recette ; `.github/workflows/maintenance.yml` publie directement sur `main` après ses propres tests | **levée le 05/12** : la maintenance pousse sur `recette` et lance la recette ; `tests/plan-tests.test.js` n'admet plus que `recette.yml` sur `main` |
| X7 | Budget de relecture 100 € (D15) ; le marché relevé le 05/12 commence vers 249 € par an pour la LMNP seule avec expert (`reports/Cadrage compta confronté au réel.md`) | demander 2 devis en février 2027 ; si aucun ne tient dans 100 €, Franck choisit : payer plus, relire seulement une déclaration, ou s'en passer |
| X9 | Décision du 03/11/2026 (journal Mon QG : « clé Anthropic payante coupée partout ») et D23 ; `api/_pieces.js` appelle encore une clé API Claude payée à part (`ANTHROPIC_API_KEY`) | ouverte le 08/12 ; **08/12, 9 h 13, Franck : on laisse la clé pour le moment** (crédit de 5 $ rechargé le 08/12) ; 08/12, 23 h 41 : plus aucune dépense en plus (D36). Texte d'origine : sans accord de Franck avec un plafond, la clé payante n'est pas utilisée (SRV2) ; la méthode de lecture des papiers (voies candidates : Gemini, offre gratuite à vérifier, et Claude par l'abonnement, SRV3) est à proposer à Franck (D24) ; le code change par un lot à part, après son accord |
| X11 | `CLAUDE.md` (07/12) : avant chaque mise en ligne, résumé de 5 lignes et « validé » de Franck ; consignes du projet (07/12, 23 h 46, D31) : mise en ligne automatique | D31 est la plus récente (consignes du projet, hors dépôt) ; `CLAUDE.md` garde encore « résumé de 5 lignes et validé » : à trancher par Franck, puis mettre `CLAUDE.md` d'accord |
| X6 | Rapport du 05/12 : 3 sources sur la date de la 2031 (5 avril en droit, mi-mai en pratique) | suivre le calendrier DGFiP dès sa sortie ; d'ici là, 2031 prête le 30/04 |

## 4. État des documents lus (05/12/2026)

| Document | État | Remplacé par / devient |
|---|---|---|
| `docs/PROMPT-CADRAGE-COMPTA.md` (v6) | en vigueur pour l'étape 1 | — |
| `docs/CADRAGE-COMPTA.md` | v1.0 validée le 05/12/2026, figée | — |
| `docs/CAHIER-DES-CHARGES-COMPTA.md` (v2, 05/12) | v2 validée le 05/12/2026, figée (D18) | — |
| `docs/SPECIFICATIONS-COMPTA.md` (v1.0, 05/12) | validée le 05/12/2026, figée (D19) | — |
| `docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md` (v1.0, 05/12) | validée le 05/12/2026, figée (D20) | — |
| `docs/PLAN-TESTS-COMPTA.md` (v1.0, 05/12) | validé le 05/12/2026, figé (D21) | — |
| `docs/MATRICE-EXIGENCES.md` (v2, 05/12) | matrice exigence → code → test des 77 exigences, contrôlée par `tests/matrice.test.js` | — |
| `docs/archives/ETAT-DES-LIEUX.md` (05/12) | archivé le 05/12 | cadrage § 0 |
| `docs/AUDIT-FAILLES.md` (05/12) | à jour, 0 faille ouverte sur 18 | annexe du plan de tests (étape 5) |
| `docs/AUDIT-COMPTA-2026-12-05.md` | à jour, historique | archive (preuve), étape 5 |
| `docs/archives/LMNP-CAHIER-DES-CHARGES.md` (03/12) | archivé le 05/12 | cahier des charges compta v2 |
| `docs/archives/LMNP-PLAN-DE-TRAVAIL.md` (04/12) | archivé le 05/12 | cadrage + cahier des charges v2 |
| `docs/archives/LMNP-PLAN-V2.md` (03/12) | archivé le 05/12 (X3) | cadrage + cahier des charges v2 |
| `docs/archives/LMNP-JOURNAL-DE-PROJET.md` | archivé le 05/12 (historique) | ce registre + cadrage § 0 |
| `docs/LMNP-GUIDE-EXPLOITATION.md` | en partie périmé (« 414 tests », push direct sur main) | guide d'exploitation compta (étape 10) |
| `docs/archives/PLAN-COLLECTE-SANS-TROU.md` (05/12) | archivé le 05/12 ; ses 8 règles sont l'annexe A du cahier des charges | exigences COL + spécifications (étape 3) |
| `docs/REGLES.md` | en vigueur (règles C1 à C18) | — (reste le registre des règles) |
| `docs/BONNES-PRATIQUES.md` (04/12) | à jour (51 conformes) | spécifications techniques (étape 4) |
| `docs/CARTOGRAPHIE.md` | en vigueur ; manque la carte de la compta par déclaration | complété à l'étape 4 |
| `docs/CONFIGURATION.md` | en vigueur | — |
| `docs/CAHIER-DES-CHARGES.md` (26/11) | Mon QG général, hors compta ; sert seulement à tracer la frontière | — |
| `reports/Cadrage compta confronté au réel.md` | source de recherche ; ses « Points à vérifier » ne sont pas des faits | — |
