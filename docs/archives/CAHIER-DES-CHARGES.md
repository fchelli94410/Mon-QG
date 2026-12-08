> **Archivé le 07/12/2026 — remplacé par `docs/CAHIER-DES-CHARGES-AGENDA.md` (organisation, v1.0 validée le 07/12/2026) ; la partie technique (§ 5 à 7) est reprise à l'étape 4.** Gardé pour l'historique ; ne plus le suivre.

# Mon QG — Cahier des charges de la refonte

> **03/12/2026 — audit de cohérence** : plusieurs points de ce cahier ont été remplacés (modèle tâches + dossiers seulement, plus de « Projets / Suivis », une seule question à la fois, relance à 5 jours ouvrés partout…). La liste à jour est dans `docs/REGLES.md`, qui gagne en cas de différence.

Version 1 du 26/11/2026, à valider par Franck. Source : la demande de Franck du 26/11, recopiée sans rien retirer. Chaque exigence a un numéro et un **critère de réussite** vérifiable : chaque critère deviendra un test automatique, à faire passer avant chaque mise en ligne.
Tous les choix ont été validés par Franck le 26/11 (marqués « validé le 26/11 »).

---

## 0. Objectif et principes

**Objectif.** Franck relâche son cerveau. Si Mon QG dit qu'il le relance, il le relance. Il doit savoir en une seconde ce qu'il a à faire aujourd'hui et dans les jours qui viennent, quels dossiers sont en cours, quelles relances sont prévues et sur quoi il attend une réponse.

**Principes qui ne se négocient pas**
- **P1 — Une seule vérité.** Chaque chose existe une seule fois, dans la base du cœur (Supabase). Notion n'en est qu'une copie, et Outlook reste la vérité pour l'agenda et les mails.
- **P2 — Vérifier avant d'écrire.** Avant toute création, on cherche ce qui existe. Si la chose existe déjà, on la met à jour. En cas de doute, on pose une question Oui/Non.
- **P3 — L'IA propose, une règle fixe écrit.** Une IA ne ferme, ne fusionne et ne supprime jamais rien seule.
- **P4 — Rien en silence.** Tout ce que Mon QG fait seul est visible (historique, ligne « fait par Mon QG ») et peut être annulé.
- **P5 — Pas de limite muette.** Aucune liste n'est coupée à 8, 15 ou 100 éléments sans le dire.
- **P6 — Téléphone d'abord.** Tout se fait en un appui ou une phrase.
- **P7 — Seul Franck envoie.** Mon QG n'envoie jamais un mail, ne supprime jamais rien d'important et ne paie jamais. Il prépare des brouillons Outlook en Century Gothic 12, dans le style de Franck.

**Mesure de fiabilité.** Mon QG compte les erreurs constatées par Franck : chaque fois qu'il corrige un doublon, une relance fausse ou un oubli. Objectif : moins de 1 erreur pour 100 éléments créés, et zéro pour les règles fixes. Le chiffre est affiché sur l'écran Métriques du PC.

---

## 1. Les objets et leur cycle de vie

### 1.1 Tâche
- **T1. Trois états seulement.**
  - **Aujourd'hui** : datée du jour ou en retard.
  - **Date précise** : un jour futur.
  - **Un jour** : sans date, dans une pile séparée, jamais dans « Ma journée ».

  Critère : aucun autre état visible. Les cases 1 à 4 disparaissent de l'écran.
- **T2. Une tâche non faite reste dans « Ma journée » les jours suivants**, marquée « en retard (n j) », jusqu'à ce qu'elle soit faite, déplacée ou effacée.
- **T3. Faite = un appui.** Elle disparaît de la liste et compte dans « fait aujourd'hui ». Un appui sur « Annuler » (5 secondes) la remet.
- **T4. Effacée = elle disparaît partout** et n'est jamais comptée, ni comme faite ni comme restante.

  Critère : après effacement, aucun compteur ni aucune liste ne la contient.
- **T5. Déplacer = un geste, trois choix** : « Demain », « Choisir une date » ou « Un jour ». Rien d'autre.
- **T6. Plus de 30 jours dans « Un jour »** : une question avec trois boutons, « Date », « Poubelle » ou « Garder 30 jours de plus ». Elle est posée une seule fois par période de 30 jours.
- **T7. Une tâche n'existe que si une action est attendue de Franck.**
- **T8. Une tâche liée à un mail montre une enveloppe.** Un appui ouvre le mail dans Outlook sur le PC et dans l'appli Mail sur l'iPhone, jamais dans Outlook en ligne. Voir T-LIEN au § 7.
- **T9. Plusieurs tâches du même genre = une seule tâche avec un compteur.** Exemple : 5 retours Amazon donnent « Déposer les 5 retours Amazon ».
  - Le genre est reconnu par une règle fixe : même expéditeur automatique, ou même catégorie connue.
  - Une nouvelle chose du même genre augmente le compteur.

  Critère : jamais deux tâches ouvertes du même groupe.
- **T10. Titre.** Un verbe et l'objet, 60 caractères au plus, en mots simples. La carte affiche aussi une phrase de détail : qui, quoi, pourquoi.
- **T11. Ordre dans la journée.** Par défaut, les tâches en retard d'abord (les plus anciennes en premier), puis celles du jour. Franck peut réordonner les cartes à la main, en restant appuyé puis en glissant la carte. Cet ordre est gardé. Une nouvelle tâche arrive en bas. *(Validé le 26/11.)*

### 1.2 Rendez-vous (agenda)
- **A1. Un seul agenda : Outlook**, synchronisé avec l'iPhone. Mon QG n'a pas d'agenda à lui.
- **A2. Un rendez-vous a toujours une heure de début.** Sans heure, c'est une tâche. Exemple : « réviser l'anglais de 15 h à 16 h » est un rendez-vous ; « réviser l'anglais » est une tâche.
- **A3. Identifiant unique.** Chaque rendez-vous créé par Mon QG porte une étiquette cachée unique. Avant de créer, Mon QG vérifie l'étiquette et les rendez-vous au même moment.

  Critère : la même demande répétée ne crée jamais un second rendez-vous.
- **A4. Jamais de rendez-vous sans prévenir.**
  - Un rendez-vous trouvé dans un mail devient une question en haut de l'accueil : « Ajouter RDV dentiste jeudi 15 h ? Oui/Non ».
  - Seul ce que Franck dicte lui-même est créé directement, et il est confirmé par « C'est fait ».
  - *(validé le 28/11)* Exception : un mail qui **confirme** un rendez-vous déjà pris (site de rendez-vous ou organisateur), avec jour **et** heure précis, à venir, est posé seul ; l'accueil affiche « Ajouté à l'agenda le JJ/MM à H (mail de …) » avec **OK / Annuler** (Annuler = retiré de l'agenda). Proposition, heure absente, déplacement, annulation : question Oui/Non. Simple rappel « réserve ton créneau » : rien (tâche éventuelle).
- **A5. Déplacer un rendez-vous dit à l'oral** (« décale le dentiste à vendredi ») modifie le rendez-vous existant et n'en crée jamais un nouveau. S'il y a plusieurs candidats, une question.
- **A8. Jamais de chevauchement** *(validé le 28/11)* : un rendez-vous fixé par d'autres (mail) qui tombe sur un créneau de travail de Franck (posé par lui, sans invités) pousse ce créneau, même durée, sur la plage libre la plus proche entre 9 h et 19 h (même jour d'abord, sinon jour ouvré suivant) ; l'accueil affiche « Déplacé … » avec OK / Annuler (Annuler = remis à sa place). Deux rendez-vous fixés par d'autres en même temps : rien n'est bougé, Franck est prévenu. Rendez-vous dicté : refusé sur un créneau pris, l'heure libre suivante est proposée.
- **A7. Rendez-vous clair** *(demande du 27/11)* :
  - **Titre** court et clair, sans « RDV » en double.
  - **Corps** : tout ce qui est utile (détail, avec qui, téléphone cliquable, adresse ouverte dans Plans, lien de la visio, mail lié, fiche Notion du dossier).
- **A8. Jamais de chevauchement** : un rendez-vous qui chevauche un autre n'est pas créé ; Mon QG propose le premier créneau libre du jour.
- **A9. Prévenu la veille** :
  - Rappel Outlook la veille à 19 h, qui arrive en notification sur l'iPhone.
  - Sur l'accueil de Mon QG, un repère « Demain » liste les rendez-vous du lendemain.
- **A6. L'agenda reste lisible.** Les rappels techniques de Mon QG (les miroirs actuels des tâches avec heure) disparaissent de l'agenda Outlook.

### 1.3 Relance (« En attente » : j'attends quelqu'un)
- **R1. Une relance = qui, quoi, depuis quand, prochaine date**, liée si possible au mail envoyé.
- **R2. Avec date** : le jour venu, elle apparaît dans « Ma journée » sous la forme « Relancer X : objet ».
- **R3. Sans date** : 5 jours ouvrés après le mail envoyé, jamais un week-end. Si Franck donne un autre délai, c'est le sien qui compte. *(Validé le 26/11.)*
- **R4. Fermeture automatique, uniquement sur preuve.** La réponse cite le mail envoyé, ou elle est dans la même conversation et vient d'une personne à qui Franck avait écrit.

  Critère : une newsletter ou un mail ancien ne ferme rien.
- **R5. Réponse probable sans preuve** (même personne, autre conversation) : la question « X a écrit "…" : c'est la réponse pour "…" ? Oui/Non ». Jamais de fermeture seule.
- **R6. Plus jamais de relance périmée.**
  - Une relance fermée ne revient jamais.
  - Une relance dont le dossier est clos se ferme avec lui.
  - Une relance dont la date est passée depuis plus de 7 jours sans action donne une question « On relance, on abandonne ou on attend ? ».
- **R7. Franck relance** (nouveau mail dans le même fil ou à la même personne) : le compteur passe à +1 et la date est reportée de 5 jours.
- **R8. Après 2 relances sans réponse** : la question « On abandonne, on appelle ou on attend encore ? ». *(Validé le 26/11 : 2.)*
- **R9. Une seule attente ouverte par personne et par sujet.** Une nouvelle demande à la même personne déclenche la question « même attente que … ? » avant d'en ouvrir une seconde.

### 1.4 Échéance (je dois agir avant une date butoir)
- **E1. Une échéance = quoi et date butoir.** Exemples : payer la taxe d'habitation avant le 15/12, déclarer avant le…
- **E2. Le jour J, elle est dans « Ma journée »**, mélangée aux tâches.
- **E3. Rappel la veille de la date butoir** : l'échéance entre dans « Ma journée » la veille, marquée « demain dernier délai ». *(Validé le 26/11.)*
- **E4. Une échéance réglée** (tâche liée cochée) se ferme.

### 1.5 Dossier
- **D1. Pas d'objectif de fin, pas de dossier.** L'objectif de fin tient en une phrase, par exemple « appartement Suffren vendu et acte signé ».
- **D2. Dossiers existants** : Mon QG propose un objectif de fin pour chacun, une question Oui/Non par dossier. Avec Non, Franck dicte l'objectif.
- **D3. Nouveau dossier** : Mon QG demande d'abord l'objectif de fin, puis crée le dossier.
- **D4. La page Dossiers montre une ligne par dossier actif** : nom, où on en est, ce qu'on attend et de qui, et une barre d'avancement.
- **D5. Avancement** = part des étapes faites dans les étapes connues du dossier (tâches et relances liées, faites ou fermées, sur le total). La barre est un calcul, jamais une estimation de l'IA.
- **D6. Tant que l'objectif n'est pas atteint**, Mon QG relance. Un dossier sans prochaine action ni attente pendant plus de 7 jours donne la question « Dossier X : rien de prévu, on ajoute une étape ? ».
- **D7. Objectif atteint (proposé) : bouton « Clore ».** Après confirmation, le dossier disparaît de la vue et ses relances ouvertes se ferment.
- **D8. Les projets restent comme avant.**

### 1.6 Question (Coach)
- **Q1. Que des questions fermées** : Oui/Non, ou 2 à 3 boutons fixes. Jamais une question ouverte.
- **Q2. Jamais deux fois la même question.** Une question porte une clé unique pour toujours. Elle ne revient que si un fait nouveau la justifie (un nouveau mail, une date passée), et ce fait fait partie de la clé.
- **Q3. Une question non posée dans une discussion** s'affiche en haut de l'accueil, avec ses boutons. L'élément concerné est marqué « à confirmer ».
- **Q4. Une question utile seulement.** Elle débouche sur une action précise, écrite à l'avance (créer, fermer, fusionner, clore).
- **Q6. Revue du dimanche soir** *(validé le 26/11)* :
  - Les questions qui permettent à Mon QG de s'améliorer y sont posées : expéditeurs douteux (M7), tâches « Un jour » de plus de 30 jours (T6), dossiers sans prochaine étape (D6), objectifs de fin à valider (D2), et règles apprises dans la semaine à confirmer (« quand X t'écrit, c'est toujours une tâche ? »).
  - Elles sont toujours fermées et jamais en double.
  - Chaque réponse devient une règle permanente.
- **Revue du dimanche, en service depuis le 28/11** : le dimanche à partir de 18 h, Mon QG pose :
  - au plus 8 questions sur les expéditeurs douteux ;
  - les tâches « Un jour » de plus de 30 jours, avec 4 réponses : Demain, Dans une semaine, Poubelle, Garder ;
  - au plus 3 objectifs de fin de projet proposés.

  Chaque réponse est gardée : une règle permanente pour un expéditeur, l'objectif pour un projet. Une seule revue par semaine.
- **Q5. Pas plus de 3 questions visibles à la fois** sur l'accueil. Les suivantes attendent, sans être perdues. *(remplacé le 03/12 : une seule question à la fois, voir REGLES.md Q1)*

---

## 2. Écrans

### 2.1 iPhone (conçu en premier)
- **Aujourd'hui (écran d'accueil)**
  - En haut, s'il y en a : 1 à 3 questions Oui/Non. *(03/12 : une seule)*
  - Puis les rendez-vous du jour (heure et titre), puis une seule liste mélangée : tâches, relances du jour, échéances du jour.
  - Un rond à gauche pour « fait », un glissement pour déplacer.
  - En bas : « Reste n » et « Fait n ». L'objectif est d'arriver à zéro, et zéro donne un écran « Journée terminée ».
  - Critère : rien d'autre à l'écran. Pas de bloc mails, pas de jauge à plusieurs couleurs, pas d'habitudes, pas d'idées.
- **Cette semaine** : 7 jours, chacun avec ses rendez-vous et ses tâches.
- **Bouton Parler**, toujours visible, grand, en bas au centre.
- **Menu discret** (☰) : Dossiers, Échéances, En attente, Un jour.
- **Style** : beaucoup de blanc, une seule couleur d'accent, du relief (cartes), des titres de blocs forts avec leur nombre, et des titres de cartes plus marqués que les détails. Pas d'icônes décoratives. Inspiration : Kolecto, Things 3. *(Revu par Franck le 27/11.)*
  - **Ordre de l'accueil** *(Franck, 27/11)* : Rendez-vous, puis À faire, puis À confirmer (questions Oui/Non).

### 2.1 bis Écrans revus avec Franck le 27/11 (remplacent ce qui précède en cas de différence)
- **Accueil (coup d'œil)** : carte bleue de 3 compteurs (rendez-vous, à faire, dossiers en cours) ; prochain rendez-vous ; la liste « À faire aujourd'hui » directement (les tâches sont le plus important) ; puis les questions. Un appui sur un compteur ouvre sa page.
- **Tout est une tâche** : chaque ligne a son titre en gros et, dessous, son genre en couleur (Action, Mail, Relance, Échéance) suivi du contexte.
- **Questions** : le sujet en gras, dessous la question courte.
- **Onglets en bas** : Aujourd'hui, Programme, Dossiers, Idées.
- **Programme** : même carte bleue avec 3 compteurs (actions, échéances, relances ; un appui filtre) et le choix de la période (Semaine, Mois, Année, Sans date) ; le retard toujours en tête. Remplace les anciens onglets Tâches, En attente et Échéances.

### 2.2 PC (en plus)
- **Mois** : un calendrier, avec un point par jour (une couleur pour les échéances, une autre pour les relances). Un appui sur un jour montre le détail.
- **Échéances** et **En attente** : deux listes séparées.
- **Dossiers** : la page décrite au § 1.5.
- **Métriques** :
  - tâches faites par jour et par semaine ;
  - relances fermées et délai moyen de réponse par contact ;
  - taux d'erreur de Mon QG (§ 0) ;
  - mails rangés.

### 2.3 Ce qui sort de l'écran principal *(validé le 26/11)*
Les habitudes, les idées, les objectifs et le compteur « Mails à traiter » quittent l'accueil. Les idées vont dans le menu discret ; les habitudes et objectifs y restent consultables. Aucune donnée n'est supprimée.

---

## 3. Mails

- **M1. Mon QG lit chaque mail envoyé par Franck**, depuis Outlook sur le PC, l'iPhone ou le web, en moins de 10 minutes. Méthode : alerte Outlook plus liste des changements toutes les 10 minutes. Critère : aucun mail envoyé n'est oublié, même si l'alerte se perd.
- **M2. Pour chaque mail envoyé, Mon QG décide s'il attend une réponse.**
  - Sûr → relance créée (date selon R3).
  - Doute → question « Tu attends une réponse de X sur "…" ? ».
  - Pas d'attente → rien.
  - Un mail envoyé n'est analysé qu'une seule fois.
- **M3. Message d'exemple du niveau voulu** : « Tu as envoyé un rappel à M. X pour les documents, ça fait une semaine sans nouvelles. Tu relances ? » Il contient le nom, l'objet en mots simples et la durée réelle.
- **M4. Un mail reçu ne crée une tâche que s'il demande une action de Franck.** Une relance qui demandait ce mail se ferme (R4).
- **M5. Tâche cochée ou réponse envoyée** : le mail quitte la boîte de réception la nuit suivante. La boîte de réception ne garde que ce qui reste à faire.
- **M6. Rangement automatique prudent.**
  - Seuls les expéditeurs classés « sans intérêt » par une règle permanente partent sans être lus.
  - Tout autre mail doit avoir été **lu** avant d'être rangé.
  - Critère : un mail SNCF ou de voyage non lu reste dans la boîte.
- **M7. Une fois par semaine, une question par expéditeur douteux** : « Je range directement les mails de X ou je les garde ? ». La réponse devient une règle permanente, et la question ne revient jamais pour cet expéditeur. Ces questions sont posées le **dimanche soir** (*validé le 26/11*), pendant la revue de la semaine (Q6).
- **M8. Mails de Franck** : toujours des brouillons Outlook, jamais envoyés par Mon QG.

---

## 4. Parler (un seul point d'entrée)

- **V1. Un seul bouton Parler dans Mon QG.** Franck parle naturellement, et Mon QG range au bon endroit : agenda, tâche, relance, échéance, rendez-vous déplacé, tâche faite.
- **V2. Phrases courtes : comprises sans IA, en moins d'une seconde.** Exemples : « rdv demain 15 h dentiste », « rappelle-moi d'appeler Fabien vendredi », « relance Vanessa dans 5 jours ».
- **V3. Phrases longues ou à plusieurs actions** : un modèle rapide, un seul appel, qui rend une liste d'actions. Les règles fixes (P2) vérifient chaque action, puis l'écrivent.
- **V4. Réponse à l'oral : « C'est fait. »**, ou une seule question Oui/Non. Pas de reformulation, pas de relecture, pas de « je comprends », pas de répétition. Le détail s'affiche à l'écran avec un bouton « Annuler ».
- **V5. Délai.** Moins de 3 secondes entre la fin de la phrase et « C'est fait » pour une phrase courte, et moins de 6 secondes pour une phrase longue. Critère : mesuré et affiché dans les Métriques.
- **V6. Jamais de devinette.**
  - Il manque une heure pour un rendez-vous → « À quelle heure ? ».
  - Plusieurs rendez-vous possibles à déplacer → une question avec boutons.
- **V7. Claude dans l'appli Claude** (quand Franck lui parle directement) suit les mêmes règles.
  - Les outils de Mon QG lui renvoient « fait » en trois mots.
  - Ses consignes interdisent la reformulation, les « je comprends » et les relectures.
  - Il vérifie dans Mon QG avant de répondre (P2), sans attendre qu'on le lui demande.

---

## 5. Données : migration et outils greffés

- **G1. Transfert de Notion vers le cœur** : tâches ouvertes, relances ouvertes, dossiers et questions ouvertes.
  - Les doublons actuels sont fusionnés.
  - Chaque fusion douteuse devient une question Oui/Non.
  - Rien n'est supprimé dans Notion : les fiches transférées sont marquées.
- **G2. Notion devient une copie** mise à jour par Mon QG. Franck ne modifie plus rien dans Notion (décision du 26/11).
- **G3. Outils greffés inchangés** : Mes comptes, LMNP, Gestion, FCI, Chelsy, Perso, Product Builder. Leurs fonctions actuelles (lecture des relances, jeton Outlook, rangement des mails LMNP, fiches) gardent le même comportement. Critère : leurs tests actuels passent sans modification.
- **G4. Mémoire (recherche dans les mails et fiches)** : inchangée.

---

## 6. Spécifications techniques

- **S1. Base du cœur** : Supabase (Postgres), tables `qg_taches`, `qg_relances`, `qg_questions`, `qg_dossiers`, `qg_mails_suivis`, `qg_historique` (fichier `docs/schema-coeur.sql`).
  - Index uniques : même mail → une seule tâche ou relance ; même empreinte → une seule chose ouverte ; même groupe → une seule tâche ouverte ; même question → une seule fois.
- **S2. Point d'écriture unique** : `api/_coeur/index.js`. Écran, oral, Claude (MCP) et robots l'appellent ; aucun autre code n'écrit tâches, relances, questions ou dossiers.
- **S3. Concurrence** : chaque ligne a un numéro de version. Une modification faite entre-temps par un autre appareil est relue puis réappliquée, jamais écrasée.
- **S4. Robots** : un seul passage à la fois, avec un verrou dans la base. Un passage déjà en cours fait sortir le suivant tout de suite.
- **S5. Mails** :
  - Microsoft Graph, avec un suivi « delta » des dossiers Éléments envoyés et Boîte de réception toutes les 10 minutes, plus des alertes en direct.
  - Identifiants immuables.
  - La réponse est reconnue par `In-Reply-To` / `References`, puis par la conversation et l'expéditeur.
- **S6. Agenda** : Graph, avec une étiquette cachée `QgCle` sur chaque rendez-vous créé et un `transactionId` calculé depuis la clé. Lecture par `calendarView`.
- **S7. Copie Notion** : à chaque changement du cœur, la fiche Notion correspondante est mise à jour en arrière-plan. Un échec est retenté et n'empêche jamais l'écriture dans le cœur.
- **S8. Contrôle de nuit** : comparaison cœur / Outlook / Notion, réparation des écarts sûrs, et une question pour les autres.
- **S9. Oral** : lecture rapide sans IA (`api/_coeur/dates.js`) ; sinon un modèle rapide avec un seul appel d'outil. Pas de lecture de « ma journée » avant de répondre.
- **S10. Tests** : chaque critère de ce document a un test automatique. `npm test` doit passer à 100 % avant chaque mise en ligne. Écrans testés sur la taille iPhone et PC.
- **S11. Mise en ligne par étapes**, chaque étape réversible :
  1. Cœur et transfert, Notion restant la référence en parallèle.
  2. Bascule.
  3. Nouveaux écrans.

---

## 7. Points techniques à confirmer avant de coder

- **T-LIEN, iPhone.** Réponse du 26/11 : la boîte altedis est dans l'appli Mail d'Apple ET dans Outlook sur l'iPhone. L'appli Mail ouvre un mail précis par `message://<identifiant>`. Outlook iPhone n'a aucun lien documenté vers un mail précis. On essaiera donc d'abord `message://`, avec un essai réel sur ton iPhone pendant le développement (une carte de test). S'il échoue, on se repliera sur l'ouverture dans Outlook iPhone, au mieux sur la recherche du mail. Sur PC, le lien Outlook actuel fonctionne déjà.
- **Accès Supabase** : créer les tables une fois (SQL Editor), ou donner l'accès à Claude Code.

---

## 8. Ce qui est déjà fait (26/11)

- Le cœur (`api/_coeur/`), le nouvel écran (accueil), Claude, l'oral et les robots branchés dessus ; 374 tests.
- Rien n'est encore branché sur l'appli.

## 9. Pour l'audit (relevé en route)

- `tests/rdvfait.test.js` « ma_journee donne l'id du rendez-vous Outlook » échouait entre minuit et 1 h (heure de Paris) : corrigé le 27/11.
- Audit indépendant du 27/11 (11 défauts trouvés, tous corrigés et couverts par un test) :
  1. La synchro cochait une tâche encore ouverte absente de la liste lue (ex. tâche à heure passée) : désormais la fiche Notion est relue et doit être confirmée fermée ; rangée sans « Fait le » = effacée, jamais comptée faite.
  2. La synchro pouvait fermer une chose créée pendant sa lecture : ce qui est créé ou modifié après le début de la lecture n'est jamais touché.
  3. Un doublon Notion fusionné revenait une fois la tâche gardée cochée : il est retenu comme « alias », jamais recréé.
  4. Deux appuis rapides sur Oui pouvaient poser deux rendez-vous : la question est prise avant d'agir, le rendez-vous a un identifiant fixe, les boutons se bloquent au premier appui.
  5. Une question déjà répondue était annoncée « en haut » sans s'afficher : la réponse gardée s'applique.
  6. La relance faite automatiquement par le tri n'était pas comptée dans le cœur : elle l'est.
  7. « Ajouté à l'agenda » affiché à tort quand il n'y avait rien à annuler : message juste.
  8. Une relance présente seulement dans le cœur n'était jamais fermée par la réponse : elle est cherchée aussi.
  9. Sans le cœur, plus aucune relance ne se fermait : une réponse certaine la ferme toujours ; pas de question pour un mail sans rapport.
  10. Dates : relance d'un brouillon datée au jour de Paris ; rappel de la veille juste au changement d'heure ; vue Année : retard puis aujourd'hui en tête.
  11. Rouvrir une tâche alors qu'une identique est ouverte : message clair au lieu d'une erreur.
- 27/11 : la clé Supabase du serveur (`SUPABASE_SERVICE_KEY`) est aussi donnée à la version de test (preview) de Vercel, pour tester la refonte sans toucher à l'appli en service.
- 27/11 (accord de Franck : « branche l'agenda Outlook maintenant ») : les 3 clés Microsoft sont aussi données à la version de test. La version de test ne réécrit jamais la ligne d'état du tri (`api/_tri.js`).

## 10. Proposition du 27/11 : suivre un mail jusqu'au bout (à valider)

Exemple de départ : le mail « Consulte le message sur impots.gouv ». Franck l'a lu, il est allé sur impots.gouv, Claude a préparé une réponse avec des documents, et Franck l'a envoyée à une autre adresse que celle du mail reçu.

### 10.1 Ce que Mon QG sait tout seul, avec certitude (lu dans Outlook)
- **État du mail :** lu ou non lu, toujours dans la boîte, rangé ou effacé.
- **Réponse depuis la boîte altedis :** une réponse envoyée dans le même fil est reconnue.
- **Brouillon de Claude envoyé :** un brouillon préparé par Claude pour une tâche est reconnu quand il part, même vers une autre adresse ou avec un autre objet. Claude note le lien tâche ↔ brouillon au moment où il l'écrit, et Mon QG le retrouve dans les mails envoyés.

### 10.2 Ce que Mon QG ne peut pas voir
- Une démarche sur un site (impots.gouv, banque…).
- Un appel téléphonique.
- Un mail envoyé depuis une boîte non connectée.

C'est Franck qui le dit, en un appui (10.3). Mon QG ne devine jamais.

### 10.3 Menu d'une tâche « Mail »
- **Ouvrir le mail** : Outlook sur le PC, Mail sur l'iPhone.
- **C'est fait →** une question : « Et maintenant ? » avec 4 réponses fermées :
  1. **Rien d'autre, c'est fini** : la tâche est faite, le mail est rangé la nuit.
  2. **J'attends une réponse** : une relance est créée, de qui et à quelle date (5 jours ouvrés par défaut, modifiable).
  3. **Il y a une date limite** : une échéance, avec la date.
  4. **Il reste quelque chose à faire** : une nouvelle tâche, dictée ou écrite, avec sa date.

  Une ligne facultative, dictée, dit « Ce que j'ai fait ». Elle est notée datée dans la fiche du dossier.
- **Dossier :** Mon QG propose le dossier (par la personne ou le sujet), à confirmer d'un appui. « Nouveau dossier » demande d'abord l'objectif de fin.
- **Demain, Choisir une date, Effacer** (aucune action, le mail sera rangé).

### 10.4 Quand Mon QG voit seul que c'est réglé (cas 10.1)
Exemple : le brouillon de Claude pour cette tâche est parti.
- La tâche passe « faite ».
- La fiche du dossier reçoit la ligne datée : « Réponse envoyée à X avec 3 pièces ».
- Une seule question Oui/Non en haut de l'accueil : « Réponse envoyée à X. Tu attends une réponse ? ». Oui crée la relance, Non clôt.

### 10.5 Dossier
- Chaque tâche, relance et échéance est rattachée à un dossier.
- Le dossier montre où on en est, ce qu'on attend et de qui, la prochaine étape, et l'historique daté. Il est tenu à jour à chaque étape ci-dessus.
- Il reste ouvert tant que son objectif de fin n'est pas atteint.

### 10.6 Règles de fiabilité
- Rien n'est conclu sans preuve (10.1) ou sans réponse de Franck (10.3).
- Une même étape n'est jamais notée deux fois.
- Le lien tâche ↔ mail ↔ brouillon ↔ réponse est gardé par identifiant (identifiant du mail, du brouillon et du fil), jamais par ressemblance de mots.
