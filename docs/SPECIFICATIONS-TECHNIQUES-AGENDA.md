# Mon QG organisation (agenda) — spécifications techniques (étape 4 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 0.2 | 07/12/2026 | relue deux fois : 0 GRAVE | — | — |
| 1.0 | 07/12/2026 | **validée par Franck** (« Validé » ; choix A+ du § 3 et 3 suppressions du § 10 accordés) | parties techniques de l'ancien cahier des charges (`docs/archives/CAHIER-DES-CHARGES.md` § 5, 6, 7) | — |
| 1.1 | 07/12/2026 | DC01 : § 14 « Appli indépendante » ajouté, lot 1a complété ; **validée par Franck le 07/12/2026** (« Validé ») | v1.0 | — |
| 1.2 | 09/12/2026 | DC09 et DC10 (cahier v1.7) : § 15 ajouté (vue des 8 jours, ordre, gestes ; préparation des rendez-vous dans Outlook, avec la règle de la donnée d'entrée vérifiée dans le code) | v1.1 | — |
| 1.3 | 09/12/2026 | relecture de DC09 et DC10 : § 15.2 complété (occurrences seulement, `If-Match`, trace « déjà écrit », rubriques ouvertes, preuve d'usage du droit Outlook) | v1.2 | — |

Cadre : `docs/SPECIFICATIONS-AGENDA.md` v1.0 (le « quoi », validé le 07/12/2026). Ici : **où vivent les données, quel
fichier calcule quoi, quel robot tourne quand, comment les interdits sont tenus**. Chaque paragraphe cite ce qu'il
réalise (§ 4.3, REL1…). **Existe** = déjà en place (fichier cité) ; **à faire** = construit aux lots de l'étape 6.
Hors périmètre, jamais modifiés : les fichiers compta (`api/_lmnp*`, `api/_compta*`, `api/_banque*`, `api/_sites*`,
`pc/`, `config/lmnp.json`…, liste du prompt de la refonte).

---

## Synthèse d'une page (c'est elle que Franck signe)

1. **On garde ce qui existe** : le même écran, la même base, Outlook pour les mails et l'agenda, les mêmes robots.
   Rien de nouveau à payer, aucune nouvelle table : 3 colonnes ajoutées (§ 2).
2. **Ta journée en Thaïlande** (choix proposé, § 3) : Mon QG garde le jour de Paris, mais les robots passent aussi à
   7 h et 10 h heure de Thaïlande. Ton matin là-bas commence donc avec les réponses déjà cherchées et les relances dues dans la journée.
   Seule différence : entre minuit et 6 h en Thaïlande, Mon QG est encore « hier ». Les heures des rendez-vous que tu
   dictes suivront l'heure de ton téléphone (aujourd'hui, « 15 h » dicté en Thaïlande devient 15 h à Paris).
3. **Les relances ne dépendent plus de Notion** : les choses attendues passent dans la base, en 8 étapes sûres avec
   copie avant et retour arrière possible (§ 2). La copie vers Notion s'arrête après (RET3).
4. **Ouvrir un mail sur l'iPhone** : on garde le lien actuel vers Outlook (il marche, mais Microsoft ne le documente
   pas) ; essai réel sur ton iPhone au 1er lot ; s'il casse, Outlook s'ouvre sur sa boîte. Sur le PC, le lien vers
   Outlook du bureau marche déjà.
5. **Ce que Mon QG supprime, écrit en clair** (§ 10) : Mon QG n'envoie et ne paie rien. Il met à la corbeille
   d'Outlook (récupérable) seulement 5 choses, dont 2 que tu as déjà accordées. **Ta signature vaut accord pour les 3
   autres** : copies en double d'un mail déjà archivé, dossiers de mails vides, et rendez-vous posés par Mon QG quand tu
   touches « Annuler ». Un test refuse toute autre suppression.
6. **Coûts** : rien de payant n'est ajouté ; environ 150 minutes de robot de plus par mois, sur 2 000 gratuites (on en
   use environ 850). **Avant le code**, tu ouvres une fois la page de facturation Google et celle de Supabase dans le
   navigateur de l'appli, connecté, et je lis (§ 10).
7. **Risque** : le 1er lot (19/12) est chargé (relances, questions, micro, migration, jours fériés). S'il ne tient pas,
   on retire la migration du lot et on la passe au lot suivant ; je te le dis le 15/12 au plus tard.

Signature de Franck : « Validé », le 07/12/2026.

---

## 1. Architecture et contraintes (existe)

| Pièce | Où | Contrainte |
|---|---|---|
| Écrans | `public/index.html`, `public/jour.js`, `public/jour.css`, cache `public/sw.js` | sans framework ; à chaque changement, monter le numéro `?v=` dans `index.html` **et** dans `sw.js` (`CLAUDE.md`) |
| Serveur | `api/home.js` (opérations `?op=…`, partagé avec la compta), `api/mcp.js` (connecteur Claude), `api/journal.js`, `api/login.js` (routes de l'ancien écran retirées par RET5, C89) | Vercel Hobby : 6 fonctions sur 12 depuis RET5 (`api/*.js` + `api/auth/*.js`), 60 s par appel |
| Écriture unique | `api/_coeur/index.js` (tâches, attentes, questions, dossiers) | aucun autre code n'écrit ces tables ; chaque ligne a un numéro de `version` : une modification faite entre-temps est relue, jamais écrasée |
| Questions | `api/_coeur/guichet.js` (guichet unique, QA) | rien d'autre n'écrit dans `qg_questions` (`tests/guichet.test.js`) |
| Mails | `api/_tri.js`, `api/_tri_boite.js`, `api/_tri_envois.js`, `api/_fermeture.js`, Microsoft Graph | brouillons seulement, Century Gothic 12 (`api/_coeur/relanceBrouillon.js`) |
| Agenda | `api/_rappels.js`, `api/_rdvmail.js`, `api/_coeur/api.js` (Graph) | vrais rendez-vous seulement (AGE1) |
| Robots | `.github/workflows/tri-mails.yml`, `memoire.yml`, `maintenance.yml` | 2 000 minutes gratuites par mois ; un passage à la fois (verrou en base) |
| Mise en ligne | branche `claude/refonte-agenda` → `git push origin HEAD:recette`, jamais `main` | un lot = une mise en ligne, `npm test` vert avant |

**Taille des fichiers** (`tests/garde-fous.test.js:83`) : `api/home.js` (836 lignes, plafond 840) et
`api/_coeur/index.js` (819, plafond 820) sont pleins. Toute nouvelle opération ou écriture va dans un **nouveau
module** de moins de 700 lignes (`api/_orga_relances.js`, `api/_orga_questions.js`, `api/_orga_ecran.js`,
`api/_coeur/ecrire2.js`), avec une seule ligne d'aiguillage dans `home.js` ou `index.js`.

## 2. Données (S1 de l'ancien cahier, D1 à D7)

Tables existantes (`docs/schema-coeur.sql`) : `qg_taches`, `qg_relances`, `qg_questions`, `qg_dossiers`,
`qg_mails_suivis`, `qg_historique`, `qg_etat`. **Aucune nouvelle table.** Colonnes ajoutées par le mécanisme existant
`api/_schema.js` (« add column if not exists », jamais de suppression), et écrites dans `docs/schema-coeur.sql` :

| Table | Colonne | Pourquoi |
|---|---|---|
| `qg_relances` | `elements jsonb` | les choses attendues (« A, B et C »), chacune cochée ou non, avec sa preuve et sa date (F1, F3) |
| `qg_relances` | `brouillon_id text`, `brouillon_le timestamptz` | le brouillon Outlook préparé (« [plus utile] » si l'attente se ferme) ; « Brouillon ouvert le … » |
| `qg_questions` | `source text`, `rang int` | la file du § 4.5 (rangs 1 à 9) et le plafond de 5 par jour toutes sources |

Déjà là : `qg_taches.ordre` (ordre à la main), `qg_taches.un_jour_depuis` (§ 4.4), `qg_questions.action` (effet de
Oui / Non, § 4.10), `qg_historique` (avant / après de chaque changement : « Fait seul », raisons MES1 avec l'action
`raison`, départ des 8 jours de DOS4), `qg_etat`. La colonne `qg_dossiers.avancement` (0 à 100) n'est plus lue par les
écrans : la barre est calculée à l'affichage (§ 6) ; la colonne reste, sans suppression.

| Clé de `qg_etat` | Contenu | Écrite par |
|---|---|---|
| `tri:dernier` | heure du dernier passage du tri des mails | `api/_tri.js` (à faire) |
| `mesures:<jour>` | les 8 compteurs T1 à T8, gardés 30 jours | robot de nuit (§ 9) |

### 2.1 Migration des attentes Notion vers `elements` (lot 1a ; REL10 au lot 1b)

Aujourd'hui `api/_fermeture.js` travaille sur la base Notion « Relances » : les éléments viennent du **titre**
(`elementsDe(r.dossier)`, « Qui : A, B et C », `_fermeture.js:45` et `:177`), les éléments déjà réglés des **Notes**
(lignes « ☑ » et « ➜ », `reglesDansNotes`, `:71`, gardées sur 1 990 caractères). Les écrans lisent `qg_relances`, reliée
à Notion par `qg_relances.notion_id`.

1. **Copie de la base** (robot `sauvegarde.yml`, copie de moins de 26 h obligatoire, comme pour la compta).
2. **Lecture** de chaque attente Notion ouverte : titre et Notes.
3. **Rapprochement** par `notion_id`. Attente présente d'un seul côté : rien n'est créé ni fermé ; elle est listée dans
   le rapport et devient une question (rang 2, étalée, § 4.5 de la spec).
4. **Essai à blanc** : le script écrit seulement un rapport (nombre d'attentes, d'éléments, de cochés, d'écarts).
5. **Écriture par paquets** de 20 attentes par appel (moins de 60 s) ; le script peut être relancé sans dégât (il
   n'écrit que si `elements` est vide). À la fin, il pose le drapeau `qg_etat` `migration-elements` ; **tant que
   ce drapeau manque, la recherche des réponses saute toute attente dont `elements` est vide** (rien coché, aucun
   brouillon préparé à tort), même si le nouveau `_fermeture.js` est déjà en ligne.
6. **Bascule** : à partir de l'écriture, `_fermeture.js` lit et écrit `elements` dans la base ; l'écriture des Notes
   Notion s'arrête dans le même changement (aucun élément coché ne peut être perdu entre les deux).
7. **Comparaison** avant / après : même nombre d'attentes ouvertes et d'éléments cochés, sinon arrêt.
8. **Retour arrière** : reporter dans les Notes Notion les éléments cochés depuis la bascule (lignes « ☑ », même
   format), puis vider `elements` et remettre l'ancien `_fermeture.js`.

**Nouvelles attentes après la bascule** : `elements` est rempli à la création, dans le module d'écriture
(`api/_coeur/ecrire2.js`), quelle que soit l'entrée (tri des mails envoyés, outil `ajouter_relance`, bouton de
l'écran) : `elementsDe(objet)` si l'objet suit « Qui : A, B et C », sinon un seul élément = l'objet entier. Test :
`tests/fermeture-auto.test.js`, étendu aux trois entrées.

Test au faux Notion et à la fausse base (`tests/fermeture-auto.test.js`, étendu). **REL10** (documents attendus d'un
dossier, lus dans la fiche par `maj_dossier`) : même script, une attente par dossier avec un élément par document, au
lot 1b.

## 3. Le jour de Mon QG (spec § 4.9, MAI2, MAI3)

**Constat** : 131 lignes de 56 fichiers parlent de l'heure de Paris (`Europe/Paris` ou `jourParis`). Environ 100 sont
dans l'organisation (dont `_rdvmail.js` 11, `_coeur/api.js` 9, `_tri_boite.js` 7, `_ms.js` 6, `_tri.js` 5,
`_tri_envois.js` 5, `_coeur/index.js` 5, `_coeur/robots.js` 5), 29 dans la compta, 2 à classer (`_ranger.js`,
retiré depuis par RET5, C89, et `_pj.js`). Les rendez-vous sont posés avec `timeZone: 'Europe/Paris'` (`_coeur/index.js:774-775`, `_coeur/api.js:507`),
les créneaux et les rappels calculés à Paris (`_coeur/regles.js:172`, `_rappels.js:146-151`).

**Choix proposé (A+) — le jour reste celui de Paris, les robots couvrent ton matin en Thaïlande** :
- rien ne change dans les 131 lignes ni dans la compta ;
- `tri-mails.yml` passe de `5 6-20/3 * * *` à `5 0-18/3 * * *` : 7 passages (0 h à 18 h UTC), soit 7 h, 10 h, 13 h …
  1 h en Thaïlande et 1 h, 4 h, 7 h … 19 h à Paris l'hiver ;
- (remplacé le 23/12 par C197 : un passage par jour, le soir) la recherche des réponses (`memoire.yml`, opération `attentes`) passe de `7 5-22/3` à `7 0-21/3` (8 passages au lieu
  de 6) : le passage de 0 h UTC (7 h en Thaïlande) cherche les réponses aux relances du jour, déjà le bon jour à Paris (1 h) ;
- seul écart : entre 0 h et 6 h en Thaïlande (18 h à minuit à Paris), Mon QG affiche encore « hier » ;
- **heure dictée** (lot 1b) : l'écran et le micro envoient le fuseau de l'appareil avec la phrase ; « 15 h » est
  compris à l'heure de l'appareil (Siri envoie aussi le fuseau, `api/_coeur/siri.js`) et converti avant d'aller dans Outlook (le rendez-vous apparaît à la bonne heure
  partout). Fichiers : `api/_coeur/oral.js`, `_coeur/index.js:774-775`, `_coeur/api.js:507` ; les créneaux libres et les
  rappels (`regles.js:172`, `_rappels.js:146-151`) suivent le même fuseau ;
- l'alerte « tri en panne » (spec § 5) lit la liste des passages prévus dans `config/organisation.json` (fichier **à
  créer**) ; l'en-tête de `tri-mails.yml` est corrigé (MAI2) ;
- tests : la suite tourne sous `TZ=Europe/Paris` **et** sous `TZ=Asia/Bangkok` (nouvelle ligne de `tests.yml`).

**Choix B écarté — le jour là où est Franck** : changer environ 100 lignes dans 34 fichiers, faire lire aux modules de
l'organisation les dates écrites par la compta, et décider quel appareil donne le fuseau (le PC à l'heure de Paris et
l'iPhone en Thaïlande se contrediraient). Gain : seulement la nuit thaïe. Possible plus tard par une demande de
changement.

## 4. Relances (spec § 4.2, 4.3, 4.10 ; REL1 à REL11, DON2)

| Quoi | Où | État |
|---|---|---|
| Jours ouvrés + fériés (article L3133-1, Pâques calculé) | fonction pure `joursOuvres(date, n)` dans `api/_coeur/dates.js` | à faire |
| Délai de 5 jours ouvrés partout (REL11) | `api/_tri_envois.js` (délai de 7 jours, commentaire l. 237, calcul dans `jourP` l. 238 et ses appels), outils de `api/mcp.js`, `api/_coeur/sites.js` | à faire |
| Recherche en 4 étapes avant le brouillon | `api/_fermeture.js` (`evaluerAttente`, `evaluerElement`), lancé par `memoire.yml` (op `attentes`) ; fil = `conversation_id` ; personne / société = mémoire des mails (`qg_memoire`) ; documents et courrier = inventaire OneDrive du PC (lecture seule) | existe sur Notion → rebranché sur `elements` (§ 2.1) |
| Inventaire de plus de 48 h → « Documents non vérifiés depuis … » (DON2) | date du fichier d'inventaire lue par Graph (`api/_coeur/inventaireDocs.js`, C82) | fait |
| Brouillon de relance, même si une source n'est pas à jour | `api/_coeur/relanceBrouillon.js` | fait, par le bouton seulement (REL6, C193) |
| Revérifier à l'ouverture de la fiche É3 | `api/_orga_relances.js`, op `relance-verifier` : appel Outlook direct sur la conversation (`conversation_id`), pas la mémoire (remplie le soir, C197), moins de 10 s | à faire |
| « [plus utile] » au début de l'objet du brouillon quand l'attente se ferme | Graph, modification du brouillon (jamais de suppression) | à faire |
| Relance envoyée reconnue | `api/_tri_envois.js` voit le mail dans « Éléments envoyés », même conversation | existe |
| Questions REL3, F5, REL7 | `api/_coeur/guichet.js`, effets dans `action` (§ 5) | existe en partie |
| 60 s par appel | 12 attentes par passage (comme aujourd'hui), reprise au passage suivant | existe |

## 5. Questions (spec § 4.5, 4.10 ; QUE1 à QUE6, QA à QG)

- Le guichet (`api/_coeur/guichet.js`) reste l'unique entrée (existe). À faire (`api/_orga_questions.js`) : remplir
  `source` et `rang`, choisir la question du jour par rang puis par date, compter 5 par jour de Paris, laisser passer
  un rang 1 à la place de la dernière question non urgente.
- Chaque modèle de question est une fonction qui rend le texte et l'`action` de Oui et de Non (tableau § 4.10) ; un test
  vérifie 20 mots au plus, aucune abréviation, Non sans effet destructeur (QUE2, QE).
- « pas claire » : `reponse = 'pas claire'`, statut `repondue` (la contrainte de la table ne change pas), compté par MES2.
- Le lien du mail ou du document (QUE6) est rangé dans `contexte`.

## 6. Tâches, liste et dossiers (spec § 4.1, 4.4, 4.6, 4.7 ; TAC, DOS, GAR7)

- Ordre de la liste (§ 4.1) : une seule fonction dans `api/_coeur/api.js`, partagée par l'écran et Claude (TAC8).
- Doublons : seuil « même tâche » 0,8 → 0,9 dans `api/_coeur/texte.js:8` (TAC3) ; `api/_coeur/juge.js:7` et
  `api/_liens.js` ne changent pas. Regroupement (TAC9) : paires de 50 à 90 % cherchées au passage du soir de
  `memoire.yml`, une question par paire (rang 4).
- Tâche venue d'un mail (TAC1) : seulement si l'expéditeur est une personne — ni adresse « noreply / no-reply /
  notification », ni envoi en masse (lien de désabonnement, déjà repéré par `_tri.js`), ni robot connu
  (`config/organisation.json`, liste à créer).
- Tâches des robots pour eux-mêmes (TAC2) : écrites avec `source = 'robot'` et lues seulement par le journal technique
  (clé `qg_etat` `journal-technique`), jamais par la liste de Franck.
- Un dossier sans objectif de fin est une tâche (GAR7) : déjà tenu par la base (`objectif_fin not null`).
- Passage dans « Un jour » au 8e jour de retard et question du 31e jour : au premier passage du jour (`memoire.yml`),
  avec une ligne `qg_historique` par changement (« Fait seul »).
- Fait et Annuler : l'écran écrit tout de suite ; « Annuler » (4 s) remet la tâche ouverte (`rouvrirTache`, existe,
  `api/_coeur/api.js:329`) ; si l'écriture échoue, la case se décoche (règle T6). **À faire** : l'Annuler de « Fait
  seul » pour une attente fermée seule (rouvrir l'attente, retirer la preuve) et pour un rendez-vous posé seul
  (suppression accordée, § 10).
- Dossiers : groupes, barre et 8 jours de DOS4 calculés à l'affichage depuis les tâches, attentes et `qg_historique`.
  « Dossier fini » = `finirDossier` (existe, `api/_coeur/index.js`).
- Le mot « dossier » partout (DOS5) : outil `mes_projets` renommé, avec un alias gardé 30 jours.

## 7. Écrans (spec § 2, É1 à É9 ; ECR, DON1)

- `public/jour.js` et `public/jour.css` sont réécrits pour É1 à É8 (nouveaux fichiers de moins de 700 lignes si
  besoin) ; l'ancien écran sort avec RET5.
- Tailles : unités relatives au texte (`rem`) et police système `-apple-system-body` (taille du texte de l'iPhone) ;
  test au navigateur (Playwright, robot `.github/workflows/ecran.yml`, à étendre) à 390 × 844 pour la taille normale,
  la plus grande taille normale et une taille « accessibilité » (ECR2).
- Ordinateur (É9) : la même page ; au-delà de 1 000 points, deux colonnes (`@media (min-width: 1000px)`) ; contour de
  focus épais (`:focus-visible`), focus envoyé dans la fiche ouverte, Échap la ferme. Test à 1 280 × 860.
- Couleurs : jetons CSS uniques (vert `#2F5544`, bleu `#2B4F70`, brun `#664020`, gris `#444A51`, texte `#3A3F45`) ; un
  test calcule les contrastes (au moins 6,5:1).
- Animations (ECR4, É8) : transitions CSS de moins d'1 s, sans son, coupées si l'iPhone demande « réduire les
  animations » (`prefers-reduced-motion`).
- Données manquantes (DON1) : chaque appel de l'écran rend l'état de ses sources ; « agenda pas lu » si l'appel Graph
  de l'agenda échoue ; « je n'arrive pas à lire tes données » si la base ne répond pas (écran entier, jamais une liste
  vide) ; « mails non lus depuis … » d'après `tri:dernier` et `config/organisation.json`.
- Liens :
  - mail sur l'iPhone : `ms-outlook://emails/message/open?restID=…` (existe, `public/jour.js:258-270`, non documenté
    par Microsoft) ; essai réel sur l'iPhone de Franck au lot 1a ; repli `ms-outlook://` (Outlook s'ouvre) ;
  - mail sur le PC : `outlook:<EntryID>` par `api/_outlookpc.js` (existe, marche depuis le 26/11) ;
  - agenda (AGE3) : iPhone `calshow:` (Calendrier d'Apple, non documenté), essai réel au lot 1a, repli `ms-outlook://` ;
    PC : `outlook:` sur le Calendrier, essai réel, repli Outlook du bureau ouvert ;
  - document : son lien OneDrive (l'iPhone l'ouvre dans OneDrive, le PC dans Word, Excel ou le lecteur PDF).

## 8. Agenda, micro, Siri et Claude (AGE2, ORA1 à ORA3, CLA1)

- Rappel 1 h avant seulement (AGE2) : `reminderMinutesBeforeStart: 60` sur les rendez-vous posés par Mon QG
  (`api/_rappels.js`), et plus aucun rappel pour une tâche (RET6).
- Micro (ORA1) : `webkitSpeechRecognition` (existe, `public/jour.js:412`) ; à faire : quand Safari coupe (`end`),
  relancer seul tant que « Fini » n'est pas touché, et garder le texte déjà dicté.
- Phrase courte rangée sans IA (`api/_coeur/dates.js`), longue par un modèle rapide (existe, ORA3) ; « pour Claude »
  rangé comme une demande (ORA2, `api/_coeur/siri.js`, `api/_coeur/claude.js`).
- Consigne du connecteur (CLA1) : texte de `api/mcp.js:54`, 3 lignes et le lien ; retrait de la consigne « document
  rangé en brouillon » (RET4).

## 9. Robots et mesures (MES1 à MES4, D6)

| Robot | Quand | Ce qu'il fait | État |
|---|---|---|---|
| `tri-mails.yml` | 7 passages par jour (§ 3) + alerte à l'arrivée d'un mail (`/api/notif`) | tri, attentes créées depuis les mails envoyés (REL8), `tri:dernier` | existe, horaire à changer |
| `memoire.yml` | un passage par jour, le soir (C197) | mémoire ; recherche des réponses (§ 4) ; « Un jour » et questions du jour (§ 6) ; puis les 8 compteurs T1 à T8 (MES2) | existe, à compléter |
| Tirage mensuel (MES3) | le 1er du mois, dans `memoire.yml` | tire 10 relances fermées et écrit la liste au journal ; **Claude les vérifie** dans une discussion avec Franck (connecteur Mon QG), pas dans un robot : `mails-claude` (Claude dans GitHub) est retiré par RET2 | à faire |
| Robot en panne (MES4) | à chaque échec | mécanisme existant : le robot appelle `op=garde quoi=alerte` (`memoire.yml:44`, `api/_garde.js`) ; à faire : la même étape dans `tri-mails.yml`, et l'alerte affichée ligne 5 de l'accueil. Aucun jeton de la compta n'est utilisé | existe en partie |

Les raisons MES1 sont des lignes `qg_historique` (action `raison`) ; « non classé » est classé par Claude au contrôle.

## 10. Sécurité et coûts (SEC1 à SEC3, D7, G56, règle P3)

**Mon QG n'envoie et ne paie rien** : brouillons Outlook seulement ; aucun appel Graph `sendMail` ni `send` dans le code
de l'organisation. Le dernier envoi, `envoyerReponse` (bouton de Franck), est parti avec RET2 (C84, 09/12).

**Suppressions : liste fermée**, toutes vers « Éléments supprimés » d'Outlook (récupérables ; à vérifier au lot 1a
pour les dossiers et les rendez-vous). `tests/interdits.test.js` est étendu : tout `DELETE` envoyé à Outlook ou à
OneDrive (messages, dossiers de mails, rendez-vous, fichiers) et tout déplacement `vers: 'deleteditems'` hors de ces
4 lignes (5 avant RET5 : la suppression du dossier de mails vide est retirée, C89) fait échouer les tests. Exceptions techniques nommées dans le test (elles ne touchent aucune donnée de
Franck) : verrou en base (`api/_coeur/base.js:140`), ménage de la mémoire (`api/_souvenirs.js:104`), abonnements
Outlook (`api/_direct.js:29`), envoi interrompu vers OneDrive (`api/_pj.js:117`), déconnexion (`api/auth/login.js:8`,
`api/login.js:35`), ordre du veilleur (`pc/veilleur.bat:15` et `:30` : fichiers d’ordre déposés par Claude dans le
dossier OneDrive « 00 - Claude », effacés une fois lus). Les lectures du mot `deleteditems` (`_tri.js:637`, `home.js:83`,
`_souvenirs.js:240` et `:250`) ne sont pas des suppressions ; `home.js:79` est un commentaire.

| Suppression | Où | Accord |
|---|---|---|
| « Sans intérêt » de plus de 30 jours (150 par nuit) | `api/_tri_boite.js:135` | accordé par Franck (P3) |
| Pub, avis de connexion, code mis par Franck dans « À ranger » | `api/_tri.js:357`, `:359`, `:472` | accordé par Franck le 03/12 (P3) |
| Copie en double d'un mail dont l'original est dans « Archive » | `api/_tri.js:390`, `:591` | **à accorder par la signature** |
| Rendez-vous posé par Mon QG (catégorie Mon QG, sans invité), quand Franck touche « Annuler » | `api/_rdvmail.js:137` | **à accorder par la signature** |

Aucun mot de passe écrit ni montré ; jamais Gmail ni Google Drive (SEC2).

**Coûts** :
- connus : Vercel Hobby (gratuit) ; Claude Code (abonnement déjà payé ; `mails-claude` retiré par RET2) ;
- minutes GitHub : environ 850 par mois estimées aujourd'hui (1 650 mesurées le 03/12 dans `docs/AUDIT-2026-12-03.md`,
  avant le passage du tri de 32 à 5 fois par jour le 07/12) ; **+150 par mois au plus** avec le § 3 (2 tris et 2
  recherches de plus par jour, à 1 minute chacun ; si un passage est facturé 2 minutes, +300 : durée mesurée au lot 1a), plus les tests d'écran du § 7 et les envois sur `recette` (aussi utilisés par la
  compta) : remesurés au lot 1a ; seuil d'alerte 1 600 ;
- quota Gemini (tri des mails) : 2 passages de plus par jour ;
- **à lire avec Franck avant le code** : facturation Google (clé Gemini) et formule Supabase. Si un coût apparaît, il
  est présenté à Franck, qui tranche (G56).

## 11. Retraits (RET1 à RET8), dans cet ordre

1. RET8 (phrase « dès qu'il est testé » de `api/_regles.js`) et RET7 (« Objectifs » du journal) : sans risque.
2. RET4 (consigne du connecteur) en même temps que CLA1.
3. RET6 (doubles des tâches dans `api/_rappels.js`), après le test AGE2.
4. RET1 (brief du matin), seulement après le test AGE4 vert.
5. RET2 (réponses préparées par Claude, workflow `mails-claude`, `envoyerReponse`) : **fait le 09/12 (C84)** ; RET3 (copie Notion), après la
   migration du § 2.1.
6. RET5 (ancien écran, coach du matin, workflows morts), après relevé des appels réels sur 7 jours.

À la mise à jour de `docs/REGLES.md` : F6 dit « chaque heure, 6 h à 24 h », alors que `memoire.yml` passe une fois par jour, le soir (C197).

## 12. Lots et tests

- **Lot 1a, le 19/12** : relances et questions (REL1 à REL4, REL6, REL9, QUE1 à QUE5), micro (ORA1), et ce dont ils
  dépendent : colonnes et migration du § 2, horaires du § 3, jours ouvrés ; **le test de détection IND1 (§ 14) est écrit en premier, avant tout code**. Essai réel des liens Outlook et agenda sur
  l'iPhone. Point d'étape le 15/12 : si le lot ne tient pas, la migration passe au lot 1b et les relances restent sur
  Notion jusque-là.
- **Lot 1b, le 15/01/2027** : tâches, écrans É1 à É9, heure dictée, données manquantes, mesures, sécurité, REL10.
- Chaque exigence « à écrire (étape 5) » du cahier des charges a son test avant le code ; `npm test` (sous Paris et
  sous Bangkok) et le robot `ecran.yml` passent à 100 % avant chaque mise en ligne ; tests au faux Notion et à la fausse
  base, jamais sur les vraies données.

## 13. Correspondance avec les spécifications fonctionnelles

| Spécification fonctionnelle | Ici |
|---|---|
| § 2 principes, É1 à É9 | § 7 |
| § 4.1, 4.4, 4.6, 4.7, 4.8 | § 6 |
| § 4.2, 4.3 | § 4 |
| § 4.5, 4.10 | § 5 |
| § 4.9 | § 3 |
| § 5 cas particuliers | § 3 (tri en panne), § 4 (documents, brouillon), § 7 (liens, données manquantes) |
| § 8 exigences « étape 4 » | § 2.1 (REL4, REL10), § 3 (MAI2, MAI3), § 6 (TAC1, TAC2, TAC9, GAR7, DOS5), § 7 (ECR4, DON1), § 8 (AGE2, ORA2, CLA1), § 9 (MES2 à MES4), § 10 (SEC1 à SEC3), § 11 (RET) |
| § 9 renvoyé à l'étape 4 | § 3, § 7, § 10, § 11 |
| § 8, ligne IND (DC01) | § 14 |

## 14. Appli indépendante (IND1, IND2 ; DC01)

- **Réglages** : `config/organisation.json` (déjà prévu au § 3) reçoit tout ce qui est propre à l'utilisateur : son
  prénom (consignes à Claude et à Gemini), ses adresses mail, sa catégorie Outlook, ses lieux et fournisseurs connus,
  ses robots connus (TAC1), les heures du tri. Un fichier d'exemple vide (`config/organisation.exemple.json`) montre
  ce qu'une autre personne remplit.
- **Test de détection** (`tests/independance.test.js`, au lot 1a, avant tout code) : il lit les fichiers de
  l'organisation (§ 1) et échoue s'il y trouve une valeur de l'utilisateur. Les valeurs cherchées sont **lues dans les
  réglages et les données de test**, jamais écrites dans le test. Les vrais papiers et mails de Franck servent seulement à tester, jamais à écrire le code. Au départ, les lignes déjà présentes sont listées
  dans une exception datée qui ne peut que rétrécir ; chaque famille corrigée la retire.
- **Relevé complet par outil** au lot 1a (pas d'estimation à l'œil) : un premier relevé du 07/12 trouve 209 lignes
  (commande : recherche des 18 mots du relevé et d'une année dans les fichiers du § 1, casse respectée,
  lignes commençant par `//` sautées), dont 70 dans `api/_outils_notes.js`, 31 dans `api/_tri.js`, 21 dans `api/_outils_journee.js` ; le
  relevé complet ajoutera les noms des personnes et les adresses.
- **Corrections par famille**, une famille = un point à part : 1) prénom et noms ; 2) sociétés, lieux et fournisseurs ;
  3) années fixes (l'année vient de la date du jour) ; 4) adresses mail. Familles 1 et 3 au lot 1a si le temps le
  permet, sinon au lot 1b.
- **Test de l'autre personne** (IND2, étape 5) : réglages vides, autre année, jeu de mails et d'attentes inventé ;
  l'organisation tourne sans erreur et n'affiche rien de Franck.
- Les fichiers compta ne sont pas concernés ici (hors périmètre) ; le même travail leur revient dans leur propre
  discussion.

## 15. Vue des 8 jours et préparation des rendez-vous (DC09, DC10 ; ECR21 à ECR42, TAC11 à TAC16, AGE6 à AGE17)

**À faire**, après les lots 5 et 6 ; relevé du code fait le 09/12/2026 sur `origin/main`.

### 15.1 Vue des 8 jours (DC09)

- **Aucune fonction Vercel nouvelle** (12 au plus, déjà 12) : le Résumé et les 8 jours sont une vue de plus de la route
  existante (vue jour du cœur, `api/_coeur/api.js`, servie par `api/home.js`), calculée par le serveur pour J à J+7 au
  jour de Paris (AGE5). Les nombres par période (ECR21) sont comptés par le serveur ; une source absente rend « ? »
  (champ `manque`, comme ECR11).
- **Écritures** : seulement par `api/_cascade.js` (règle DOMINOS) : nouvelle date d'une tâche par `modifierItem`, date
  de relance par `changerRelance`, Archivé par `modifierItem` ; jamais d'écriture directe dans Notion. Le geste montre
  son résultat tout de suite ; la mémoire « en vol » (`public/etat.js`, retiré le 22/12/2026 : aucune page ne le chargeait) garde le geste jusqu'à la réponse ; hors ligne,
  il part au retour du réseau (ECR20).
- **Ordre (TAC12, TAC13)** : l'ordre à la main réutilise le champ `ordre` du cœur (`docs/schema-coeur.sql`,
  `ordonnerTache` dans `api/_coeur/index.js`). **Champs à ajouter** au cœur : `priorite` (haute, normale, basse) et
  `duree_min` (nombre entier), remplis à la création par le rangement (`api/_coeur/` ; modèle d'IA déjà en place :
  Gemini gratuit, relais Claude par l'abonnement, MAI4, C77 ; 0 € de plus) ; absents : règle de TAC8. Aucun robot
  n'écrit `ordre`.
- **Écran** : fichiers `public/` nouveaux (vue des 8 jours et sa feuille de style), avec le `?v=` et la VERSION de
  `sw.js` montés à la mise en ligne (`CLAUDE.md` du projet). Défilement natif (`scroll-snap`) ; glisser par les
  événements de pointeur (souris et doigt), sans bibliothèque.
- **Fiche (ECR27)** : chaque information est rendue avec sa source par le serveur (`{ texte, source }`) ; une rubrique
  sans information n'est pas envoyée à l'écran. Sources : `api/_chercher.js` (Outlook, OneDrive, Notion), mémoire
  (`api/_souvenirs.js`), inventaire des documents (D2, âge lu par `api/_coeur/inventaireDocs.js`, DON2).

### 15.2 Préparation d'un rendez-vous dans Outlook (DC10)

- **Droits Microsoft Graph : rien de nouveau.** `Calendars.ReadWrite` est déjà demandé à la connexion
  (`MS_LOGIN_SCOPE`, `api/_ms.js:15`) et déjà pris par le serveur (`jetonServeur('Calendars.ReadWrite offline_access')`,
  `api/_rappels.js:37`, `api/_coeur/api.js:59`) ; Mon QG écrit déjà dans les rendez-vous (`PATCH /me/events/{id}` :
  `api/_rappels.js:57`, `api/_rdvmail.js:179`, `:210`) et pose déjà un texte dans le corps d'un rendez-vous qu'il crée
  (`api/_rdvmail.js:247`). Aucune reconnexion d'Outlook n'est demandée à Franck. Preuve que le droit est accordé, et pas seulement demandé : le `PATCH` d'`api/_rappels.js:57`, à vérifier dans les journaux Vercel (« à faire » n° 3 du `CLAUDE.md` du projet).
- **Qui écrit** : un module nouveau (proposé : `api/_coeur/rdvPreparation.js`), lancé au passage du tri (7 par jour,
  G58), pour les rendez-vous de J à J+7 lus par `calendarView` (comme `getMsEvents`, `api/_ms.js:120`, avec en plus
  `body`, `location`, `attendees`, `isOrganizer`, `type`) ; **seulement les occurrences et les rendez-vous simples, jamais le
  `seriesMaster` d'une série** (AGE17) ; écrire sur une occurrence crée une exception dans la série Outlook, et c'est accepté.
- **Comment, sans rien effacer (AGE7)** : 1) relire le rendez-vous juste avant d'écrire ; 2) s'il a d'autres invités, ne rien
  écrire dans Outlook (garde `sansInvites` d'`api/_rdvmail.js`) : la préparation est gardée dans le cœur (`qg_etat`,
  clé du rendez-vous) et rendue par la vue des 8 jours pour le lien « Préparé par Claude » (C95) ; 3) Graph remplace le corps entier : le texte de Franck est recopié
  **tel quel**, seul le bloc entre les repères est ajouté ou remplacé ; repères absents mais texte « Préparé par Claude »
  présent (bloc touché par Franck) : rien n'est écrit ; 4) bloc identique : rien n'est écrit ; 5) envoyer l'`@odata.etag` lu dans `If-Match` (AGE15) : refus pour version changée = relire et réessayer **une seule fois**, sinon rien n'est écrit (retenté au passage suivant) ; Graph qui n'accepte pas `If-Match` : rien n'est écrit, l'essai réel le dit ; 5 bis) **trace « déjà écrit »** gardée dans le cœur (`qg_etat`, clé du rendez-vous et date) : bloc absent alors que la trace existe = effacé par Franck, plus jamais réécrit (AGE16) ; id changé (rendez-vous déplacé vers un autre calendrier) : trace perdue, le bloc est retrouvé par son repère dans `body` et n'est jamais doublé ; 6) jamais de `DELETE` (le test des interdits, `tests/interdits.test.js`, est étendu).
  Corps en HTML ou en texte : le bloc est ajouté dans le même format, à la fin (avant `</body>` en HTML).
- **Essai réel obligatoire (recette)** : le bloc se lit dans Outlook du PC et dans Calendrier de l'iPhone (compte Outlook
  synchronisé), avec ses retours à la ligne.

**Règle de la donnée d'entrée, information par information (vérifié dans le code le 09/12/2026)**

| Information | D'où elle vient | Qui la récupère, comment | La source existe ? | Si elle manque |
|---|---|---|---|---|
| Adresse | lieu du rendez-vous (`location`) ; sinon le mail de confirmation (site de rendez-vous, cabinet) | lieu : Graph, déjà lu par `toEvent` (`api/_ms.js:117`, champ `lieu`) ; mail : `searchMails` (`api/_ms.js:215`), `api/_chercher.js`, mémoire | oui (lieu lu depuis le lot 4 ; mails dans la mémoire, GAR10) | rubrique absente ; pas de Trajet non plus |
| Trajet | l'adresse ci-dessus | lien d'itinéraire construit par le module (aucun appel réseau) | lien : oui, gratuit. **Durée : aucun outil dans le code** (relevé du 09/12 : rien dans `api/` ni `config/` ; pas d'adresse de départ dans les réglages) | pas d'adresse : rubrique absente ; durée : jamais écrite sans choix de Franck |
| Quoi apporter | mail de l'organisateur ou du site de rendez-vous ; note de Franck (fiche, dossier) ; documents rangés | `api/_chercher.js` (Outlook, OneDrive, Notion), mémoire ; le modèle d'IA ne fait que **relever** ce qui est écrit, avec la phrase de la source | oui | rubrique absente |
| Dernier échange | dernier mail reçu ou envoyé avec l'organisateur, un invité ou la même société | `searchMails` (`api/_ms.js:215`), mémoire | oui | rubrique absente |
| Autres rubriques utiles pour CE rendez-vous (AGE10 ; ex. du dentiste : cabinet, téléphone, dernier rendez-vous, mutuelle, papiers) | mails (confirmation, signature), rendez-vous passés du même nom (agenda), documents rangés (carte de mutuelle…), notes de Franck | `api/_chercher.js`, mémoire, `calendarView` sur les mois passés (`api/_ms.js:120`) ; le modèle d'IA choisit ce qui est utile et ne fait que **relever** | oui | rubrique absente |

Contrôle avant d'écrire (AGE8) : chaque information doit se retrouver dans sa source (texte relu) ; sinon elle est
jetée. **Durée du trajet (SEC3, à trancher par Franck)** : options relevées, conditions à relire le jour du choix :
serveur de démonstration OSRM (gratuit, pas fait pour un usage suivi), openrouteservice (gratuit avec un compte et une
clé : compte à créer par Franck), service d'itinéraire de Google (payant au-delà d'un quota) ; il faut aussi une adresse
de départ dans `config/organisation.json` (IND1 : jamais dans le code). **C95 (chef de projet, 09/12, modifiable par
Franck) : lien seulement, aucune durée.**
