# Mon QG comptabilité — spécifications techniques (étape 4 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 05/12/2026 | **validée par Franck le 05/12/2026** (figée ; tout changement passe par une demande de changement) | — (premier document de ce niveau ; reprend `docs/CARTOGRAPHIE.md` § 2, 4.4 à 4.10 et 6 pour la compta) | — |

Cadre : `docs/SPECIFICATIONS-COMPTA.md` v1.0 (le « quoi », validé). Ici : **où vivent les données, quel module calcule
quoi, quel robot tourne quand, comment les interdits sont bloqués**. Chaque paragraphe cite les paragraphes des
spécifications fonctionnelles qu'il réalise (ex. « § 3 FCR4 », « RS12 »). **Existe** = déjà en place (fichier cité) ;
**à faire** = à construire aux lots de l'étape 6. Aucun résultat existant ne change.

---

## Synthèse d'une page (c'est elle que Franck signe)

1. **On garde l'architecture actuelle** : écrans sans framework, une seule fonction Vercel pour toute la compta
   (`api/home.js?op=…`), calculs purs testés, OneDrive pour les papiers, Supabase pour l'état, GitHub pour les robots.
   **Aucune nouvelle fonction Vercel** (11 utilisées sur 12) et **aucune nouvelle table Supabase**.
2. **Verrou des écritures (S2) : choix proposé = « instantané signé »** (option B, § 3). À la clôture d'un exercice,
   les écritures et le FEC sont figés dans un fichier OneDrive avec leur empreinte, et l'empreinte est gardée dans
   Supabase (table `qg_etat` existante). Chaque nuit, l'outil recalcule et compare : un seul centime de différence =
   alerte bloquante. Sans toucher à la structure de Supabase. L'option A (table dédiée qui refuse toute modification)
   est plus solide mais change la structure : **ta signature vaut choix de l'option B** ; l'option A reste possible
   plus tard par une demande de changement.
3. **Feuille de contrôle** : calculée par un module pur (`api/_feuille.js`), ordre de saisie lu dans un fichier de
   configuration (`config/efi.json`), empreinte SHA-256 ; la version signée est imprimée en PDF par un robot GitHub
   (Chromium) et rangée dans OneDrive.
4. **Interdits bloqués par le code, pas par un texte** (SEC1) : aucun appel à impots.gouv, aucun envoi de mail,
   aucun paiement dans le code (un test le refuse) ; aucune écriture sur les vraies données sans sauvegarde de moins
   de 26 h ; un garde-fou Claude Code refuse un envoi direct sur `main`.
5. **Conservation 10 ans et export** (CON1, CON2) : un manifeste par année (empreinte de chaque pièce) et un export
   complet mensuel (CSV + PDF) dans OneDrive, relisible sans Vercel, Supabase ni Notion.
6. **3 nouveaux robots** seulement : bilan de nuit (compteur des 30 nuits), PDF de la feuille, export mensuel.

Signature de Franck : « validé », le 05/12/2026 (décision D20 de `docs/DECISIONS.md`, option B du verrou retenue).

---

## 1. Architecture et contraintes

| Couche | Choix | Contrainte respectée |
|---|---|---|
| Écrans | `public/*.html` + JavaScript sans framework (existe) ; nouveaux onglets dans les écrans existants, pas de nouvel écran sauf « Avancement » | appli installable, téléphone et PC |
| Serveur | une seule fonction `api/home.js`, aiguillée par `op=` (existe) ; nouveaux `op` : `feuille`, `signer`, `boite`, `avancement`, `nuit`, `export` | Vercel gratuit : 12 fonctions au plus (11 utilisées : 9 dans `api/`, 2 dans `api/auth/`), 60 s par appel : **lots bornés à 55 s** (existe, `tests/coupure.test.js`) |
| Calculs | modules purs `api/_*.js`, sans réseau, testés (existe) | « une règle écrit » (PC7) |
| Papiers | OneDrive via Microsoft Graph (existe, `api/_ms.js`) | le papier n'est « reçu » que s'il existe dans OneDrive |
| État | Supabase : tables existantes seulement (`qg_pieces`, `qg_etat`, `qg_questions`, `qg_historique`) | **pas de changement de structure par Claude** |
| Règles et référentiels | `config/*.json` vérifiés au chargement (existe, `api/_config.js`) | aucun chiffre ni nom de bien dans le code (C2) |
| Robots | GitHub Actions (existe) | les robots de nuit actuels ne sont pas modifiés sans lot validé |
| Mise en ligne | branche `claude/…` → `recette` → `main` si tests verts (existe, `.github/workflows/recette.yml`) | quota Vercel : une mise en ligne par lot |

## 2. Données : où vit chaque chose

| Donnée | Où | Clé / chemin | Écrite par | État |
|---|---|---|---|---|
| Papiers (factures, relevés, actes) | OneDrive | dossiers de `config/lmnp.json`, `config/gestion.json` | robots de collecte, rangement des mails, Franck (H3) | existe |
| Fiche d'identité d'un papier | `qg_pieces` | id OneDrive | robot de lecture (`api/_pieces.js`) | existe |
| Registre LMNP de l'année | OneDrive | `LMNP AAAA - Registre.xlsx` | Claude (lots), jamais l'IA seule | existe |
| Écritures FCI / Chelsy | calculées à la demande depuis les relevés + `config/<société>.json` | — | `api/_ecritures.js` | existe |
| Instantané de clôture (écritures + FEC) | OneDrive | `…/Bilans et impôts/AAAA/cloture-AAAA.json` + `FEC-AAAA.txt` | op `cloture` (§ 3) | à faire |
| Empreinte de clôture | `qg_etat` | `cloture:<societe>:<an>` → `{ empreinte, date, nbEcritures }` | op `cloture` | à faire |
| Feuille de contrôle (versions) | `qg_etat` | `feuille:<decl>:<an>:v<n>` → `{ lignes, empreinte, creee }` | op `feuille` | à faire |
| Signature | `qg_etat` + `qg_historique` | `signature:<decl>:<an>` → `{ version, empreinte, quand }` ; ligne d'historique `action = 'signature'` | op `signer` | à faire |
| PDF de la feuille signée | OneDrive | `Déclarations AAAA/<decl>/Feuille v<n> signée AAAA-MM-JJ.pdf` | robot `feuille-pdf` | à faire |
| Réponses de la boîte d'arrivée | `qg_etat` | `boite:<fournisseur>:<type>` → décision retenue | op `boite` | à faire |
| Décisions « introuvable » / « sans justificatif » | OneDrive (JSON des décisions) | existant | écran (H1/H3) | existe |
| Bilan de nuit | `qg_etat` | `nuit:<AAAA-MM-JJ>` → `{ bloquantes:[…], mineures:n }` ; `compteur-nuits` → `{ n, depuis, derniereCause }` | robot `bilan-nuit` | à faire |
| Classe d'une demande (H1 à H4 / défaut) | `qg_questions.contexte.classe` (questions) ; `qg_historique` `action = 'demande'` (autres demandes) | — | guichet unique, op `feuille`, relances | à faire |
| Gel des règles | `qg_etat` | `gel:<an>` → `{ date, empreinteRegles }` | op `gel` (Franck, H1) | à faire |
| Manifeste de conservation | OneDrive | `Déclarations AAAA/manifeste-AAAA.json` (chemin, taille, SHA-256, date) | robot `export` | à faire |
| Export complet | OneDrive | `Déclarations AAAA/export/AAAA-MM/` (CSV + PDF) | robot `export` | à faire |

Règle : toute nouvelle clé `qg_etat` est listée ici et dans `docs/CONFIGURATION.md` ; un test refuse une clé inconnue
dans le code compta.

## 3. Verrou des écritures et clôture (S2, RS12, CP27)

**Option B, proposée (sans changement de structure)** :
1. Pendant l'exercice, les écritures restent recalculées depuis les relevés (existe) : une correction se fait à la
   source (relevé, règle de `config/`), jamais sur une écriture.
2. Op `cloture` (lancée par Claude quand la feuille de contrôle de la société est signée) : génère les écritures et
   le FEC (`api/_fec.js` `genererFEC`, existe), calcule l'empreinte SHA-256 du FEC, écrit les deux fichiers dans
   OneDrive **sans écraser** (un nom déjà pris = refus), puis l'empreinte dans `qg_etat` `cloture:<societe>:<an>`.
3. Après clôture : chaque nuit, `bilan-nuit` recalcule le FEC de l'exercice clos et compare l'empreinte. Différence
   = alerte bloquante « exercice clos modifié » avec les écritures en cause (comparaison ligne à ligne).
4. Une correction après clôture = écriture inverse sur l'exercice suivant, datée, avec sa cause (règle C3).
5. Les règles de l'année close sont gelées (§ 7, `gel:<an>`) : une modification de `config/` qui changerait le FEC
   clos est vue par le test « chiffres 2025 inchangés » (existe) étendu à chaque année close.

**Option A (non retenue sauf demande de Franck)** : table `qg_ecritures` en ajout seul, avec un déclencheur qui
refuse `update` et `delete`. Plus solide contre une erreur humaine dans Supabase, mais c'est un changement de
structure (décision de Franck, script SQL exécuté par lui).

## 4. Feuille de contrôle (§ 3 des spécifications fonctionnelles)

- **Module pur `api/_feuille.js`** (à faire) : `feuille(decl, an, donnees)` → `{ lignes, totaux, points, empreinte }`.
  Entrées : les cases déjà calculées (`liasseLMNP`, `liasseSociete`, cases du foyer, existent) et leurs sources ;
  aucun nouveau calcul de montant.
- **Ordre de saisie** : `config/efi.json` (à faire) : pour chaque déclaration, la liste ordonnée des formulaires et
  cases, avec libellé en clair. Relevé sur les écrans EFI 2026 et la fiche DGFiP ; vérifié à nouveau quand les écrans
  2027 ouvrent (avril 2027). Une case calculée absente de `efi.json`, ou l'inverse = erreur affichée et test rouge.
- **Pièce source** : chaque case garde la liste de ses origines (`{ type: 'piece'|'registre'|'fec'|'releve', ref }`).
  Les modules de calcul qui ne la rendent pas encore l'ajoutent au lot concerné (FCR1).
- **Empreinte** : SHA-256 du JSON canonique (clés triées) des lignes ; même chiffres = même empreinte.
- **Signer** (op `signer`) : refusé si un contrôle bloquant de la déclaration est ✖ ou si « Avant dépôt » est rouge
  (FCR2) ; sinon écrit `signature:<decl>:<an>` + `qg_historique` (`action 'signature'`, `par 'Franck'`, classe H4)
  puis déclenche le robot `feuille-pdf` (`repository_dispatch`, jeton existant `GITHUB_DISPATCH_TOKEN`).
- **Annulation** (FCR4) : `bilan-nuit` et chaque ouverture de l'écran recalculent l'empreinte ; différente de la
  signée = signature marquée annulée (alerte mineure) et Ligne d'arrivée < 100 %.
- **PDF** (FCR5) : robot `feuille-pdf` (GitHub Actions, Chromium) ouvre la page de la feuille en session lecture
  seule (existe, `api/_lib.js` `lectureSeule`), l'imprime en PDF, la range dans OneDrive sans écraser.
- **Plan B** (FC4) : la feuille, ses pièces et l'export (§ 8) suffisent à un comptable.

## 5. Contrôles bloquants et Ligne d'arrivée (§ 2.1, 2.3, 4)

- **Registre des contrôles `api/_controles_compta.js`** (à faire) : liste fermée `{ id, decl, gravite: 'bloquant'|'mineur', verifier(donnees) }`
  reprenant les contrôles existants (cohérence 2033-A/B, cases N-1/N, 3916, régime, FEC) et les nouveaux (RL9 terrain,
  RL16 2042 C PRO, RL18 LMP et 120 nuits, RS8 acomptes, RS11 Test Compta Demat, RT3 gel). Un seul endroit, lu par
  « Avant dépôt », la feuille, la Ligne d'arrivée et le bilan de nuit (aujourd'hui les contrôles sont éparpillés).
- **Avant dépôt** (existe, `api/_avant_depot.js`) : étendu à la LMNP et aux 2 sociétés en lisant ce registre.
- **Ligne d'arrivée** (existe, `public/comptes.js` `avancement`) : le calcul passe côté serveur (op `avancement`) pour
  ajouter les 4 conditions (à classer, banque, contrôles, signature) ; l'écran ne fait plus qu'afficher.
- **Test Compta Demat** (RS11) : outil de la DGFiP à lancer sur un poste (pas d'API) : Claude prépare le FEC ;
  le résultat (PDF ou capture) est rangé par Franck **une fois par an** (H4) ; son absence au 30/04 = alerte bloquante.
  *À confirmer à l'étape 5 : si l'outil n'est utilisable que par Franck, c'est un H4 de plus par société et par an.*

## 6. Robots (§ 5 des spécifications fonctionnelles)

| Robot | Quand (Paris) | Fait | Panne = | État |
|---|---|---|---|---|
| `pieces` | chaque nuit vers 3 h 23 | lit le contenu des nouveaux papiers, écrit les fiches ; 6 en parallèle, 20 s par fichier, quarantaine | alerte bloquante si 3 passages vides | existe |
| `lmnp-pointage` | le 10 du mois | pointage bancaire LMNP | robot en panne (`surveillance`) | existe ; étendu aux 4 (COL5) à faire |
| `robot-ohm`, `robots-sites` | le 8 du mois | factures des sites à mot de passe | idem | existe |
| `memoire` | chaque heure 6 h - minuit | mails et pièces jointes, mémoire | idem | existe |
| `sauvegarde` | chaque nuit vers 2 h 41 | copie des tables, restauration testée | alerte bloquante | existe |
| `surveillance` | fin de chaque robot | robot raté → tâche du jour | — | existe |
| **`bilan-nuit`** | chaque nuit 6 h 10, après tous les robots | lit le registre des contrôles, l'état des robots, la sauvegarde, les empreintes de clôture et de feuille ; écrit `nuit:<date>` et `compteur-nuits` (SUI2) | lui-même surveillé : pas de bilan = alerte bloquante le lendemain | à faire |
| **`feuille-pdf`** | à la signature | PDF de la feuille (§ 4) | alerte mineure, signature gardée | à faire |
| **`export`** | le 1er du mois 4 h 05 | manifeste et export complet (§ 8) | alerte mineure ; 2 mois de suite = bloquante | à faire |

Séances à code SMS (COL7, H2) : inchangées (le 10 du mois, Franck tape le code ; jamais de code gardé).
Plateforme agréée (COL10) : lecture par son interface de programmation une fois la plateforme choisie (avant le
15/12) ; jeton gardé comme secret Vercel, jamais affiché. Détail au lot concerné.

## 7. Sécurité (SEC1, SEC2, SEC3, RT3)

| N° | Mesure technique | Preuve |
|---|---|---|
| ST1 | Aucun appel réseau vers `impots.gouv.fr`, aucun envoi de mail (`/sendMail`, `/send` de Graph), aucune API de paiement dans `api/`, `robots/`, `scripts/` | test qui lit le code et échoue s'il en trouve (à faire ; aucun appel aujourd'hui, vérifié le 05/12 : `impots.gouv.fr` n'apparaît que comme lien affiché) |
| ST2 | Écriture sur les vraies données (registre, `qg_pieces`, OneDrive compta) refusée si la dernière sauvegarde réussie a plus de 26 h | contrôle dans la porte d'écriture compta + test (à faire) |
| ST3 | Garde-fou Claude Code (`.claude/settings.json`, hook « avant commande ») : refuse `git push … main`, toute commande qui écrit dans Supabase avec la clé de service hors des fonctions, et toute suppression de fichier OneDrive | hook + test qui le lance sur des exemples (à faire ; seuls 2 hooks « fin » existent) |
| ST4 | Session robot en lecture seule (secret `ROBOT_LECTURE`) : lectures seulement | existe (`api/_lib.js`) |
| ST5 | Fichiers de locataires : dossiers listés dans `config/lmnp.json` (`dossiersLocataires`), jamais envoyés à une IA (`api/_pieces.js` les marque « reçu » sans lecture) | test (à faire) |
| ST6 | Aucun mot de passe impots.gouv ou FranceConnect dans le code, la configuration ou la base | test existant `tests/garde-fous.test.js` étendu aux mots-clés (à faire) |
| ST7 | Accès des robots de sites chiffrés AES-256-GCM | existe (`api/_lmnp_coffre.js`) |
| ST8 | Gel des règles : `gel:<an>` garde l'empreinte des règles de l'année dans `config/fiscalite.json` ; règle de l'année gelée modifiée = test rouge et alerte bloquante | à faire |
| ST9 | Secrets : variables Vercel et GitHub seulement, jamais affichés ni écrits dans un fichier (liste des noms : `docs/CARTOGRAPHIE.md` § 7) | existe |

## 8. Conservation et export (CON1, CON2, FC4)

- **Manifeste annuel** : pour chaque papier de l'année (fiches `qg_pieces`), chemin, taille, date et SHA-256 ;
  le robot `export` recalcule un échantillon de 50 empreintes par nuit ; différence = alerte bloquante.
- **Export mensuel** : registre LMNP (copie), écritures et FEC des sociétés, fiches des papiers, décisions, feuilles
  de contrôle et leur PDF, règles fiscales de l'année, en **CSV UTF-8 et PDF** dans OneDrive. Lisible avec un tableur,
  sans Vercel, Supabase ni Notion. Gardé 10 ans (art. L123-22 du Code de commerce ; 6 ans au sens fiscal).
- **Restauration** : la sauvegarde de nuit est restaurée et comparée (existe, `tests/restauration.test.js`).

## 9. Carte de la compta (DOC2)

Écrite dans `docs/CARTOGRAPHIE.md` § 4.11 (même document que le reste de l'application, contrôlé par
`tests/cartographie.test.js`) : pour chaque déclaration, papier → collecte → fiche → calcul → contrôle → feuille →
case, avec les fichiers et les robots.

## 10. Correspondance avec les spécifications fonctionnelles

| Spécifications fonctionnelles | Ici |
|---|---|
| § 1 principes (PC1 à PC11) | § 1, 2, 7 |
| § 2.1 Mes comptes, Ligne d'arrivée, 3 feux | § 5, 6 (`bilan-nuit`) |
| § 2.3 Avant dépôt étendu | § 5 |
| § 2.4 Boîte d'arrivée, veille | § 2 (`boite:`) ; lot COL4 |
| § 2.5 Tableau d'avancement | § 1 (op `avancement`) |
| § 3 Feuille de contrôle (FCR1 à FCR7) | § 4, 8 |
| § 4.1 à 4.4 règles de calcul | modules existants + § 5 (contrôles) ; RS12 → § 3 ; RT3 → § 7 ST8 |
| § 5.1 vie d'un fichier | § 6 (`pieces`), § 2 |
| § 5.2 compteur des nuits | § 6 (`bilan-nuit`) |
| § 5.3 critère 3 | § 2 (classe des demandes) |
| § 5.4 relances | existe (`api/_relances.js`) |
| § 6 cas particuliers | modules cités dans chaque règle ; tests à l'étape 5 |
| § 7 alertes | § 5 (registre des contrôles), § 6 |
| § 8 renvoyé ici | § 3, 6, 7, 8, 9 |
