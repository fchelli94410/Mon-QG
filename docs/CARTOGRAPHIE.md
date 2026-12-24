# Mon QG — Cartographie complète (fonctionnelle et technique)

Version 1 du 03/12/2026 (moteur des déclarations ajouté le 05/12, § 4.10), partie « QG » revue à l'audit de cohérence du même jour (`docs/AUDIT-2026-12-03.md`). Règles en vigueur : `docs/REGLES.md`. Rédigée à partir du code réel du dépôt (pas de mémoire). Les points non vérifiés sont marqués **À CONFIRMER**.
Objet : donner à n'importe quel développeur (ou à Claude dans une nouvelle discussion) la carte entière de l'outil, pour l'auditer, le corriger et le faire évoluer sans rien casser.

---

## 1. En une phrase

Mon QG est l'assistant personnel de Franck : suivi de ses tâches / rendez-vous / relances / dossiers, tri de ses mails, mémoire totale pour Claude, et quatre outils de comptabilité (LMNP, Perso/impôts, Chelsy Invest, FCI) qui comparent les documents réellement présents dans OneDrive à une liste de documents attendus et calculent les chiffres fiscaux.

## 2. Architecture (vue d'ensemble)

| Couche | Techno | Où |
|---|---|---|
| Écrans | HTML + JavaScript sans framework, appli installable (PWA) | `public/` |
| Serveur | Fonctions Vercel (Node, ES modules) | `api/` |
| Routage | `vercel.json` : réécrit `/api/lmnp`, `/api/fci`… vers `/api/home?op=…` (une seule fonction pour limiter le nombre de fonctions) | `vercel.json`, `api/home.js` |
| Données « vérité » | Supabase (Postgres) = le « cœur » (tâches, relances, questions, dossiers) ; mémoire totale (mails, discussions) | `api/_coeur/`, `api/_souvenirs.js`, `docs/schema-coeur.sql` |
| Copie / ancien système | Notion : depuis RET3 temps 1 (C91), l'organisation ne lit plus les bases « Planning par date » et Relances (lectures dans le cœur) mais continue d'y copier ses changements, car la compta les lit encore ; temps 2 (copie coupée, `notion.copie` = false) après la refonte compta. Le Journal Mon QG reste dans Notion (sa propre source) | `api/_coeur/copieNotion.js`, `api/_coeur/miroir.js`, `api/_lib.js` |
| Documents | OneDrive via Microsoft Graph (lecture, rangement, dépôt) | `api/_ms.js`, `api/_jsonsur.js`, `api/_pj.js` |
| Mails / agenda | Outlook via Microsoft Graph (abonnement « direct », brouillons, agenda) | `api/_tri.js` (passage), `api/_tri_boite.js` (connexion, dossiers Outlook), `api/_tri_envois.js` (suivi des envois), `api/_tri_aranger.js` (C138 : échéance ou relance des mails mis dans « À ranger »), `api/_direct.js`, `api/_ms.js` |
| IA | Claude (API et abonnement via GitHub Actions), Gemini (gratuit : résumés, tri) | `api/_resume.js`, `api/_secours.js` |
| Robots | GitHub Actions (nuit, mensuel, toutes les 10 min) + scripts PC | `.github/workflows/`, `robots/`, `pc/` |
| Porte pour Claude | Serveur MCP (connecteur personnalisé, OAuth signé) : outils lus/écrits par Claude | `api/mcp.js`, `api/_oauth.js`, `api/_regles.js` |
| Déploiement | Push sur `main` du dépôt GitHub `fchelli94410/Mon-QG` → Vercel (projet `mon-qg`), 1 à 2 min | Vercel |

Règles d'or d'architecture (écrites dans le code) :
1. **Rien ne se supprime** (Notion : case « Archivé »). Seul Franck envoie, supprime, paie.
2. **Une seule porte d'écriture** pour les tâches/relances : `api/_coeur/index.js` (+ `api/_cascade.js` pour l'ancien système). Les écrans, la voix, Claude et les robots passent par elle.
3. **Les règles sont écrites une fois, sans IA, et testées** (`api/_coeur/regles.js`, `public/dominos.js` partagé écran + serveur).
4. **L'IA propose, une règle fixe écrit** ; jamais bloquant si l'IA est indisponible.
5. **Anti-doublon physique** : index unique en base sur la clé d'un élément ouvert.

## 3. Écrans (ce que Franck voit)

| Adresse | Fichier | Rôle |
|---|---|---|
| `/` , `/jour` | `index.html`, `jour.js`, `jour.css` | Accueil de la refonte : compteurs (rendez-vous, à faire, dossiers), **une** question Oui/Non à la fois, onglets Aujourd'hui / Programme / Dossiers (une seule liste, objectif de fin, bouton « Reconnecter Outlook ») / Idées |
| `/comptes` | `comptes.html`, `comptes.js` | Accueil « Mes comptes » : 4 cartes (LMNP, Perso, Chelsy, FCI), chacune se remplit seule |
| `/lmnp` | `lmnp.html`, `lmnp.js`, `lmnp-jeu.js`, `lmnp-etat39c.js` | **LMNP** : Ce qui manque / Les chiffres / L'impôt / Tout voir / mode « On en est où ? » / accès des robots / collecte |
| `/perso` | `perso.html`, `perso.js` | Impôt sur le revenu du foyer : 2025, 2026, Ce qui manque, Au fil de l'eau |
| `/<société>` (ex. `/fci`, `/chelsy`, ou `/societe?s=<id>`) | `societe.html`, `societe.js` | Écran unique de chaque société tenue (config/gestion.json, 07/12, T13) : Année close, Estimation, Ce qui manque, Dépenses du mois, Déclaration (liasse case par case, `liasse-is.js`), Collecte |
| `/gestion` | `gestion.html`, `gestion.js` | Moteur « Ce qui manque » commun FCI / Chelsy / Perso |
| `/siri` | `siri.html` | Raccourci Siri (clé dérivée du mot de passe) |
| — | (retirés le 03/12) `voix.js`, `etire.js`, `api/voix.js` | Voix directe (Gemini Live) supprimée sur décision de Franck ; la dictée du bouton micro et Siri restent |
| (toutes) | `sw.js` | Cache de l'appli ; les données `/api` ne passent jamais par le cache |

Accès : mot de passe d'appli (`/api/login`, cookie 1 an). Les outils comptables n'affichent rien sans cette connexion.

## 4. Modules fonctionnels

### 4.1 Cœur « Ma journée » (tâches, relances, questions, dossiers)
- Tâches à 3 états (Aujourd'hui / date / Un jour), report des retards, faite/annulée/effacée, regroupement par genre, ordre manuel.
- Rendez-vous : un seul agenda (Outlook), jamais créé sans prévenir, identifiant unique anti-doublon.
- Attentes (j'attends quelqu'un) et échéances (date butoir) : table `qg_relances` ; prochaine relance à 5 jours ouvrés ; après 2 relances, question (Relancer / Appeler / Attendre 2 semaines / Abandonner).
- Fermeture seule des attentes (`api/_fermeture.js`, 04/12) : chaque attente est découpée en éléments, cochés par un fichier rangé ou un mail de la même société, dans n'importe quel fil ; tout coché → fermée + journal ; brouillon jamais envoyé → tâche « Envoyer » ; doute → une question qui cite la preuve. Lancé chaque heure par le workflow `memoire` (`/api/home?op=attentes`). Réglages : `config/fermeture.json`. Règles F1–F6.
- Questions Oui/Non : **un seul guichet** (`api/_coeur/guichet.js`, branchements réels dans `guichetProd.js`, 04/12). Entrées : mails reçus et réponses lues (`_coeur/index.js`), robots (rendez-vous, envoi de tâche, réponse attendue : `_coeur/robots.js`), relances après 2 essais, doublons, réponse aux anciennes questions du Coach (`_dossiers.js` `repondreDossier` ; le Coach du matin `questionsDuJour` est retiré par RET5, C89), mail lié à une fiche (`_souvenirs.js` `questionCoach`), Claude (`noter_journal` type Coach), anciennes questions Coach du journal Notion (reprises par `trier`). Contrôles avant de poser : journal, fiche « RÉGLÉ », tâche ou mail envoyé sur le même mail / fil, fil Outlook avancé, même question déjà répondue ; doublons réunis. Affichage : une seule question (qui, objet, date et heure, effet de Oui / Non), file triée par urgence (`_coeur/api.js` `fileQuestions`, tri complet toutes les 5 min et à chaque tri des mails). Réponse : journal + fiche « RÉGLÉ jj/mm » ; réponse donnée à Claude (`retenir`, `maj_dossier`, `noter_journal`) = question fermée. Règles QA–QG de `docs/REGLES.md`. 08/12 : forme d’une question (Oui / Non, 20 mots au plus, sans abréviation) et modèles de la spec § 4.10 dans `api/_coeur/questionsForme.js` (QUE2) ; file du jour (5 questions par jour de Paris, ordre § 4.5, rang 1 jamais repoussé) et sujets jamais redemandés dans `api/_coeur/questionsFile.js` (QUE3, QUE5) ; bouton « pas claire » sur la question (QUE4, guichet `pasClaire`).
- Revue du dimanche soir, ligne « Cette semaine » de l'accueil (`_coeur/semaine.js`, AGE4 ; brief du matin retiré le 09/12, RET1), métriques d'erreurs.
- Dossiers : fiche dans le cœur depuis le 04/12 (`api/_coeur/fiches.js`, `qg_etat` clé `fiche:<id Notion>`, même forme qu'une page Notion ; références comprises), recopiée dans Notion après chaque écriture (copie lisible, page id gardé comme lien et comme id du dossier). Fiche créée ou changée à la main dans Notion / depuis l'écran : recopiée dans le cœur (`recopier`, import de l'entretien de nuit, sans écraser le cœur). Contenu : où on en est / on attend / prochaine étape / historique daté, + objectif de fin et fin du dossier tenus par le cœur (`qg_etat` : `objectif:`, `dossier-fini:`). Entretien de nuit (cron Vercel 23 h 17) : doublons, petits dossiers, rattachement, sites, décisions de relance.
- Spécification détaillée : `docs/CAHIER-DES-CHARGES-AGENDA.md` (exigences numérotées REL1…, avec critères testables ; l'ancien cahier est dans `docs/archives/`). Plan de migration : `docs/REFONTE-PHASE1.md`.

### 4.2 Mails
- Tri automatique gratuit (`_tri.js`) : à chaque nouveau mail (abonnement Graph), toutes les 30 min de 6 h à 21 h (workflow `tri-mails`), à l'ouverture, 1×/jour.
- Un mail qui demande une action devient une tâche (drapeau + catégorie) ; un mail de rendez-vous devient une question ou, s'il confirme un rendez-vous précis, est posé seul (avec Annuler).
- Brouillons de réponse : « Préparer la réponse (brouillon) » sur la tâche du mail (`api/_coeur/relanceBrouillon.js`), toujours en brouillon Outlook dans la police réglée. Réponses préparées par Claude, `_dicte.js` et bouton « Envoyer » retirés (RET2, C84). **Jamais d'envoi.**
- Boîte de rangement : un mail à l'adresse « +ranger / +justif / +docs » range une pièce jointe (`_boite.js`).
- Pièces jointes → OneDrive sans limite de taille (`_pj.js`), zips ouverts (`_zip.js`).

### 4.3 Mémoire totale (`_souvenirs.js`, workflow `memoire`)
Copie cherchable (Postgres) de tous les mails, éléments Notion, fichiers OneDrive, discussions. Depuis le 23/12 (C198), l'outil « memoire » cherche et lit les mails directement dans Outlook (`_recherche_directe.js`, `_mails_direct.js`), complétés par la copie. Sert à : chercher un document partout (`_chercher.js`), retrouver une discussion, **vérifier qu'un document n'existe pas ailleurs avant de l'afficher manquant** (index `fichiersDesAnnees` utilisé par l'écran LMNP).
- **Index (04/12)** : table `qg_memoire` décrite dans `docs/schema-memoire.sql` (colonnes, index conseillés). Tout fichier OneDrive a un id `fichier:…` ; `fichiersDesAnnees` lit seulement la tranche de clé primaire [`fichier:` ; `fichier;`[ par pages de 500 : plus de coupure 57014 sur « titre contient 2025 ». Texte de la fonction `qg_chercher` : à copier depuis Supabase (**À CONFIRMER**).

### 4.4 Outil LMNP (`api/_lmnp.js`, ~990 lignes, le plus critique)
Principe : un **catalogue** de documents attendus par bien (lu dans `config/lmnp.json`, voir §4.9) × une **périodicité** (mois, trimestre, an, unique, an-1, an+1, cumul). L'écran lit OneDrive en direct (Graph, dossiers jusqu'à 5 niveaux, dossiers « archive » ignorés), date chaque fichier par son nom (`AAAA-MM-JJ - …`), puis classe chaque case : **reçu / manque / à vérifier / à venir / introuvable**. Avant d'afficher « manque », il cherche le document dans tout OneDrive (index mémoire). Les fichiers qu'aucune case ne reconnaît vont dans **À classer**.
- Décisions de Franck (« payé sans justificatif », « n'existe pas »…) : fichiers JSON dans OneDrive, appliquées par-dessus le catalogue.
- « Les chiffres » : lit le registre `LMNP AAAA - Registre.xlsx` (onglets Charges, Recettes, Amortissements, Reports — colonne « Bien » facultative pour les amortissements reportés —, Immobilisations, Bilan N-1, et « Bilan N » facultatif : Poste / Montant des emprunts restant dus, disponibilités et fournisseurs au 31/12), calcule **en centimes entiers** (`calculerChiffres`), produit la liasse (`liasseLMNP` : 2033-A à D, 2031 et 2031 bis, état de suivi 39 C par bien, 2042 C PRO) et la fiscalité (`fiscalite`), avec contrôle de cohérence contre la base commune.
- Collecte : mails des gestionnaires/syndics rangés tout seuls (`_lmnp_mails.js`), robots de sites (OHM, SFR, Orange…) avec accès chiffrés AES-256-GCM (`_lmnp_coffre.js`).
- Pointage bancaire : chaque débit des relevés doit avoir un justificatif (`robots/pointage*.mjs`, mensuel).
- Fraîcheur : à chaque ouverture et à chaque changement d'année, relecture directe (cache de 5 min contourné) ; alerte rouge si une lecture OneDrive échoue.

### 4.5 Perso, Chelsy Invest, FCI (`_perso.js`, `_chelsy.js`, `_fci.js`, `_gestion.js`)
Même modèle : étape 1 = bilan/déclaration 2025 vérifié (Fideliance), étape 2 = estimation 2026, étape 3 = au fil de l'eau. « Ce qui manque » = même moteur de catalogue que LMNP. Dépenses du mois FCI/Chelsy : rapprochement des débits bancaires aux justificatifs (`robots/depenses.mjs`).

### 4.6 Base commune (`_commun.js`)
Un chiffre partagé par plusieurs outils (prêt et copropriété de Montévrain, loyers du bureau de Saint-Maurice…) est écrit une fois (fichier OneDrive « Données communes ») et contrôlé par tous.

### 4.7 Vérification comptable (`_compta.js`, outil `verifier_compta`)
Répond à une question de compta avec les lignes du grand livre / FEC / registre, jamais avec un résumé.

### 4.9 Configuration (`config/*.json`, `api/_config.js`, 04/12)
Les biens, sociétés, gestionnaires, dossiers OneDrive, documents attendus, contrats des robots, chiffres de référence (bilans, déclarations, base commune) et règles fiscales sont des fichiers JSON dans `config/`, lus et **vérifiés au chargement** par `api/_config.js` (une configuration fausse arrête le chargement). Ajouter un bien = l'ajouter dans `config/lmnp.json`, sans code. Les écrans reçoivent les couleurs et la liste des sites des robots par l'API. Détail et format : `docs/CONFIGURATION.md`. Gardes : `tests/config.test.js` (mêmes résultats qu'avant, aucun nom de bien ni montant écrit en dur).

### 4.10 Moteur des 4 déclarations (04-05/12, objectif « zéro faille »)
Chaîne complète, du papier à la case à taper sur impots.gouv.fr :
1. **Documents** : OneDrive + pièces jointes Outlook (`_pj.js`), lus par `lire_piece_jointe` ; chiffre tiré d'un scan relu deux fois (`noter_chiffre`, T7).
2. **Écritures** (FCI, Chelsy) : `_releves.js` lit les relevés Crédit Agricole de chaque compte (contrôle des totaux et soldes au centime), `_ecritures.js` (`comptaTenue`) passe les écritures à partie double (virements internes 580000, intérêts courus extournés, plus-values titres), points à trancher listés.
3. **Liasses IS** (FCI, Chelsy) : `_liasse_is.js` + `config/liasse_is.json` : 2033-A à G, 2065, 2065 bis, 2572, depuis le FEC ou les écritures ; parts des SCI calculées depuis leurs comptes (`_chelsy.js`, C3).
4. **LMNP** : `_lmnp.js`, `_lmnp_calculs.js` (2033-A/B, 2031, 2031 bis, limite 39 C), registre 2026.
5. **Perso** : `_perso.js` (barème, 2042, 2044, DRI, 3916 ; `rejouerAvis` rejoue l'avis depuis les cases déposées), comparaison case par case N-1/N ; `casesPreparees` (même fichier) prépare la déclaration de l'année en cours (cases sourcées, manquants, provisoire).
6. **Contrôles transverses** : plafond du réel simplifié (`_regime.js`), règles fiscales datées et sourcées (`config/fiscalite.json`, veille), calendrier des dates limites, écran « Avant dépôt » (`_avant_depot.js`, feu par déclaration).
7. **Preuves** : `docs/MATRICE-EXIGENCES.md` (une exigence → un test) et `docs/AUDIT-FAILLES.md` (compteur `scripts/compteur-failles.mjs`) ; 2025 refait à l'euro dans `tests/liasse-is.test.js`, `tests/liasse-lmnp-2025.test.js`, `tests/perso.mjs`.

### 4.11 Carte de la compta, déclaration par déclaration (05/12, exigence DOC2)
Chemin de chaque déclaration, du papier à la case. Règles : `docs/SPECIFICATIONS-COMPTA.md` ; technique : `docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md`. « (à faire) » = prévu aux lots de l'étape 6.

| Étape | LMNP (2031, 2033, 39 C, 2042 C PRO) | Foyer (2042, 2044, DRI, 3916) | FCI et Chelsy Invest (2065, 2033, 2572) |
|---|---|---|---|
| Papiers attendus | `config/lmnp.json` (catalogue par bien) | `config/perso.json`, `config/gestion.json` | `config/fci.json`, `config/chelsy.json`, `config/gestion.json` |
| Collecte | `_lmnp_mails.js`, `robots/ohm.mjs`, `robots/sites.mjs` (workflows `robot-ohm`, `robots-sites`), séance SMS | `_lmnp_mails.js` (`fiscalPerso`), `_pj.js` | `_pj.js`, `robots/depenses.mjs` |
| Fiche du papier | `_pieces.js` → table `qg_pieces` (workflow `pieces`) | idem | idem |
| Boîte d'arrivée | `_boite_arrivee.js` (réponse retenue par fournisseur) | (à faire, avec les fiches) | (à faire, avec les fiches) |
| Ce qui manque | `_lmnp.js` | `_gestion.js` | `_gestion.js` |
| Banque | `robots/pointage.mjs` (workflow `lmnp-pointage`) | (à faire) | `_releves.js`, `robots/depenses.mjs` |
| Calcul | registre Excel → `_lmnp_calculs.js` | `_perso.js`, `_foncier.js`, `_dri3916.js` | `_ecritures.js` → `_fec.js` → `_liasse_is.js` (+ `config/liasse_is.json`), `_chelsy.js` (parts des SCI) |
| Cases | `_lmnp_liasse.js` | `_perso.js` (cases), comparaison N-1/N | `_liasse_is.js` |
| Contrôles | `_lmnp_liasse.js` (contrôles), `_regime.js` ; registre unique `_controles_compta.js` (à faire) | `_avant_depot.js` | `_liasse_is.js`, `_fec.js` (`controleFEC`) |
| Feuille de contrôle | `_feuille.js` + `config/efi.json` (à faire) | idem | idem ; clôture et empreinte (à faire) |
| Écran | `/lmnp` | `/perso` | `/fci`, `/chelsy` |
| Suivi | Ligne d'arrivée (`/comptes`), robot `bilan-nuit` (à faire) | idem | idem |

### 4.8 Voix
Voix directe (Gemini Live) retirée le 03/12/2026 sur décision de Franck (peu utilisée, lente). Restent : la dictée du bouton micro (dictée du navigateur) et Siri (`siri.html`, `/api/home?op=siri`).

## 5. Outils Claude (MCP, `api/mcp.js` = protocole ; outils dans `api/_outils_journee.js`, `_outils_notes.js`, `_outils_dossiers.js`, aides dans `_outils_aides.js`)
Accès : OAuth signé (bouton « Connecter ») ou clé `MCP_KEY`. Règles injectées à chaque réponse (`_regles.js`, `RAPPEL`).
Famille **journée / suivi** : `lire_en_premier`, `ma_journee`, `mes_dossiers` (ancien nom `mes_projets` accepté 30 jours, DOS5 : `api/_outils_noms.js`), `mon_dossier`, `maj_dossier`, `mes_relances`, `ajouter_relance`, `modifier_relance`, `ajouter_tache`, `modifier_tache`, `demande_faite`, `repondre_question`.
Famille **mémoire / journal** : `memoire`, `retenir`, `mon_journal`, `noter_journal`, `noter_bilan`.
Famille **mails / pièces** : `brouillon_mail`, `mail_traite`, `lire_piece_jointe`, `ranger_piece_jointe`, `joindre_fichier`, `dezipper`.
Famille **comptabilité** : `chercher_document`, `verifier_compta`, `ajouter_charge_lmnp`, `ajouter_recette_lmnp`, `corriger_ligne_lmnp` (D226), `maj_report_lmnp`, `etat_lmnp` (nouveau 03/12 : renvoie exactement ce qu'affiche l'écran « Ce qui manque »), `etat_gestion` (même chose pour FCI, Chelsy, Perso, Participations), `noter_chiffre` (enregistre un chiffre lu dans une déclaration ou un avis d'impôt), `chiffres_compta` (15/12, D218 : trésorerie et résultat comptable par entité, année et appartement, avec familles, lignes sources et écritures sans argent marquées ; lecture seule), `point_regle` (inscrit au registre un point que Franck dit réglé ou assumé : il ne ressort plus), `decider_lmnp` (05/12 : fait le clic de l'écran LMNP pour une décision prise par Franck : débit de banque ou fichier à classer), `decider_gestion` (05/12 : même clic pour FCI, Chelsy, Perso, Participations ; « sans objet » prouvé par une pièce, ex. relevé PayPal), `fiche_fichier` (08/12, n° 2 : montre la fiche gardée d'un fichier, sa facture électronique et son contrôle de facture ; lecture seule), `pieces_a_lire` (08/12, n° 1 : fichiers sans fiche sûre de l'écran /pieces, avec chemin et cases ; lecture seule), `noter_fiche_lue` (08/12, n° 1 : fiche écrite par Claude après lecture de la pièce par lire_piece_jointe, empreinte liée à l'identifiant OneDrive ; jamais un papier de locataire ni une fiche classée à la main), `noter_fait_lu` (22/12, lot fait-lu-1 : range un fait lu sur une pièce par deux agents séparés, contrôlé sur la phrase recopiée, jamais remplacé, lu par aucun calcul), `noter_places_tickets` (22/12, lot tickets-1 : place de chaque ticket sur une page qui en porte plusieurs, lue par deux lecteurs ; écran « Papiers à valider » seulement), `noter_pieces` (20/12, lot 13 : toutes les pièces lues dans un fichier rangées en base, empreinte de CE fichier, montant écrit dans le texte), `chercher_base` (20/12, lot 13 : pièces, banque et liens filtrés en quelques secondes, nombre et somme ; lecture seule), `noter_tva` (07/12, S7 : charge une déclaration de TVA déposée de FCI, lue deux fois, avec sa source et son empreinte, dans `tva-declarations:<société>:<an>`).
Écriture (phase 2, 03/12) : les outils de tâches, d'attentes et de journée lisent et écrivent d'abord dans le cœur (`api/_coeur/claude.js`), puis copient dans Notion ; `maj_dossier`, `mon_dossier`, `mes_projets` lisent et écrivent la fiche dans le cœur (04/12), Notion reçoit une copie. Le tri lit aussi le cœur pour les mails qui ont une tâche (`mailsAvecTache`) et les tâches réglées par un mail envoyé (`tachesOuvertes`).
Limite connue : la liste des outils est figée par discussion Claude ; un outil ajouté n'apparaît que dans une **nouvelle** discussion.

## 6. Robots et tâches planifiées (`.github/workflows/`, `robots/`, `pc/`)

| Workflow | Quand | Rôle |
|---|---|---|
| `tri-mails` | toutes les 30 min, 6 h–21 h (UTC) | tri des mails |
| `maintenance` | chaque nuit (éclair) + lundi (complet) | tests et corrections de maintenance (skill `maintenance-mon-qg`) |
| `memoire` | chaque soir à 19 h 07 (UTC), un seul passage (C197) | met à jour la mémoire totale, ferme les attentes réglées, puis les 8 compteurs MES2 (`op=garde&quoi=mesures`), et ensuite le job `ecran-t6` : T6 au navigateur (`robots/t6.mjs`, vue jour en lecture pure, op `mesures-nuit`) |
| horaires Vercel (`schedules` de `vercel.json` → `api/tri-horloge.js`, fonction privée) | 5 h 17 (`tri-matin`), 22 h 47 (`tri-nuit`), 23 h 17 (`tri-entretien`) | tri du matin, rangement de nuit, entretien de la liste |
| `lmnp-pointage` | le 10 du mois | pointage bancaire LMNP |
| `robot-ohm` | le 8 du mois | factures OHM Énergie |
| `robots-sites` | le 8 du mois | autres sites LMNP |
| `sauvegarde` | chaque nuit vers 2 h 41 | copie des tables du cœur, sans secret, gardée 90 jours dans GitHub (`/api/home?op=garde&quoi=sauvegarde`, `api/_garde.js`) |
| `surveillance` | à la fin de chaque robot, à chaque mise en ligne | robot raté ou appli qui ne répond plus → tâche du jour « Robot X en panne : le faire réparer par Claude » (`op=garde&quoi=alerte`) |
Scripts PC (sans automatisme tant que Franck ne les lance pas) : rangement des PDF, OCR Windows, pièces jointes Outlook, factures SFR/Orange.

## 7. Variables d'environnement (noms seulement, jamais les valeurs)
`APP_PASSWORD`, `MCP_KEY`, `NOTION_TOKEN`, `NOTION_DATA_SOURCE_ID`, `NOTION_JOURNAL_ID`, `NOTION_RELANCES_ID`, `NOTION_APPREND_ID`, `MICROSOFT_CLIENT_ID/SECRET/TENANT_ID`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (ou `SUPABASE_SERVICE_KEY`), `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` (+ modèles `GEMINI_*`, `CLAUDE_LECTURE_MODEL`, `DICTE_MODEL`), `GITHUB_DISPATCH_TOKEN`, `SERPER_API_KEY`, `TAVILY_API_KEY`, `ONEDRIVE_ALTEDIS`, `OHM_COMPTES`, `MONQG_URL`, `QG_PC_CLE` (clé PUBLIQUE du robot du PC, V8 : passages des sites signés, api/_cle_pc.js ; pas secrète, posée par Franck, pc/LISEZ-MOI.txt), interrupteurs `COEUR_SANS_PONT`, `COEUR_SANS_SYNCHRO`.

## 8. Tests et qualité
- Commande : `npm test` (syntaxe + linter ESLint + contrôle des types `tsc` + `node --test` + scripts `tests/*.mjs`). Rapide : `TZ=Europe/Paris node --test --test-concurrency=1 tests/*.test.js` → **537 tests, 0 échec** au 04/12 (dont l'écran ouvert dans Chromium : `tests/navigateur.test.js`). Connexion : 10 essais faux en 15 min → bloqué 15 min (`api/_essais.js`). Lancés aussi à chaque push sur `main` (`.github/workflows/tests.yml`) et chaque nuit (`maintenance.yml`).
- Garde-fous des incidents : `tests/garde-fous.test.js` (chaque incident relié à son test ; zéro écart ; pas de code en double ; taille des fichiers ; limite Vercel ; registre des règles). Configuration : `tests/config.test.js`.
- Couverture : règles du cœur (`coeur.test.js`), écrans (`ecran.test.js`), contre-audit LMNP (`contre-audit.test.js`), audit des calculs (`audit-calculs.test.js`), audit des documents et des mails, pointage, liens, mémoire, serveur, outlook PC, etc.
- Jeux de données de test : `tests/donnees/` (vraies données, chiffrées), `tests/donnees-inventees/`, registre par `tests/aide-registre.js`, faux services `tests/faux.js`.
- **Trous connus** (voir §10) : pas de test de bout en bout contre un vrai OneDrive ; pas d'autocontrôle planifié qui compare l'écran aux fichiers réels ; les calculs 2025 ne sont recoupés qu'avec Fideliance.

## 9. Exploitation (runbook)
- Mettre en ligne : push sur `main` → vérifier le déploiement « READY » (Vercel).
- Voir ce qu'affiche l'écran LMNP sans mot de passe : outil `etat_lmnp` (nouvelle discussion Claude).
- Une lecture OneDrive échoue : l'écran LMNP affiche « ⚠ Lecture incomplète » ; ne pas croire la liste, cliquer Actualiser, sinon reconnecter OneDrive.
- Cache : 5 min (serveur) ; contourné à l'ouverture, au changement d'année et sur « Actualiser ».
- Sauvegardes : Notion et OneDrive restent des copies lisibles ; le cœur est dans Supabase (**À CONFIRMER** : sauvegarde automatique Supabase activée ?). Écart noté dans `docs/BONNES-PRATIQUES.md` 6.5.
- Changer un bien, un chiffre de référence ou accepter un écart : `docs/CONFIGURATION.md` (jamais dans le code).

## 10. Audit : risques et écarts identifiés (03/12)
Corrigés aujourd'hui : (1) changement d'année avec cache de 5 min ; (2) lecture des décisions/réglages en échec = avalée en silence ; (3) outil `etat_lmnp` pour lire l'écran.
À traiter (ordre de priorité) :
1. **Écart écran / réalité** : 6 « manquants » et 12 « À classer » en LMNP 2025 non expliqués ; contredit le constat du matin. Cause possible : règles de nommage/dates (`dateDuNom`, mots-clés) ou vrais manques. À lire avec `etat_lmnp` puis vérifier chaque case contre le fichier réel.
2. **Pas d'autocontrôle indépendant** : rien ne vérifie en continu que chaque « reçu » correspond à un fichier réellement ouvrable ni que les totaux se recoupent. À construire (contrôle planifié + alerte).
3. **Calculs recoupés seulement avec Fideliance** : il faut des contrôles indépendants (recalcul depuis les pièces sources, bornes, cohérence liasse ↔ registre ↔ relevés) pour pouvoir se passer de Fideliance dès 2027.
4. **Règles fragiles** : datation par nom de fichier, mots-clés par regex, `MARGE_JOURS = 7`, dossiers « archive » ignorés, profondeur 5 : un fichier mal nommé ou rangé en archive devient « manque » ou « à classer ».
5. **Erreurs avalées restantes** : `.catch(() => null)` sur les onglets du registre (« Les chiffres ») et sur le suivi des automatismes ; échec de l'index mémoire ignoré (signalé maintenant dans l'alerte, mais la case reste rouge).
6. **Une grosse fonction `home.js`** (routeur unique de ~800 lignes) et `_lmnp.js` (~1 080 lignes) : difficiles à tester par morceaux.
7. **Deux systèmes en parallèle** (Notion + cœur Supabase) : l'organisation ne lit plus que le cœur depuis RET3 temps 1 (C91) ; la copie vers Notion reste tant que la compta lit Liste et Relances (temps 2 à venir).
8. **Sécurité** : mot de passe d'appli unique ; clés dans Vercel (bien) ; jetons OneDrive côté serveur. À revoir : limitation des tentatives de connexion (**À CONFIRMER**).

## 11. Conventions de travail (pour toute évolution)
0000. **Écart pièce / paiement (décision de Franck, 03/12/2026)** : une pièce sans paiement visible, ou un paiement sans pièce, n'est jamais « reçu » : c'est « à vérifier » en rouge. Franck n'est interrogé que pour ces cas, une fois par cas, et sa décision est gardée (fichier de décisions) pour ne plus être reposée.
000. **Validation (décision de Franck, 03/12/2026)** : à partir de 2027 il n'y a plus d'expert-comptable ; Franck valide seul. L'outil applique donc les bonnes pratiques comptables : écart non expliqué = zéro, chaque différence (même d'un centime, arrondis compris) a une cause écrite, piste d'audit (chaque chiffre renvoie à sa pièce), historique des corrections jamais écrasé, contrôle par échantillon avant dépôt.
00. **Tolérance sur les chiffres : zéro (décision de Franck, 03/12/2026)** : un chiffre est exact au centime ou signalé comme écart ; aucun seuil d'acceptation. Les écarts sont affichés en rouge, jamais arrondis ni masqués.
0. **Arbitrage des sources (décision de Franck, 03/12/2026)** : quand un relevé bancaire et une pièce (facture, registre, ledger) se contredisent, **le relevé bancaire fait foi par défaut** ; en cas de doute réel, l'outil pose la question à Franck (jamais de choix silencieux).
1. Audit complet avant toute correction ponctuelle.
2. Toute règle nouvelle = un test qui échoue avant, qui passe après.
3. Un point n'est « reçu » ou « réglé » que vérifié dans le vrai fichier (date et source notées).
4. Boucler `npm test` jusqu'à zéro échec avant chaque mise en ligne.
5. Toute décision enregistrée dans Mon QG (retenir + journal) et dans Notion.
6. Documentation à jour dans ce fichier à chaque ajout de module.
7. **Carte complète, contrôlée (04/12)** : chaque fichier de `api/`, `public/`, `robots/`, `pc/`, `scripts/`, `outils/`, `config/`, `.github/workflows/` et chaque outil Claude est cité ici ou dans `docs/INDEX-FICHIERS.md` (une ligne de rôle). `tests/cartographie.test.js` échoue sinon.
