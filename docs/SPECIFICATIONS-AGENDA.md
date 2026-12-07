# Mon QG organisation (agenda) — spécifications fonctionnelles (étape 3 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 0.1 | 07/12/2026 | **à valider par Franck** | partie organisation de `docs/REGLES.md` (table de passage § 7) | — |

Cadre : `docs/CADRAGE-AGENDA.md` v1.0 et `docs/CAHIER-DES-CHARGES-AGENDA.md` v1.0 (validés le 07/12/2026). Chaque écran
et chaque règle cite les exigences qu'il sert (REL1, TAC8…). Décisions : `docs/DECISIONS-AGENDA.md`.

---

## Synthèse d'une page (c'est elle que Franck signe)

**Ce qui a été fait.** On a regardé comment 6 applis connues font leur écran « Aujourd'hui » (Things, Todoist,
Microsoft To Do, Rappels d'Apple, TickTick, Sunsama), puis dessiné **6 écrans d'iPhone** (accueil, liste, relance, question, dossiers, ajouter) et
**l'accueil sur l'ordinateur**. Maquettes : https://claude.ai/artifact/D5VfLT1zJaJ6j6FueE9XAY (on peut cocher les tâches
de l'accueil et passer d'un écran à l'autre).

**Ce qui change pour toi.**
- L'accueil tient en 7 lignes : où tu en es (barre), tes 3 tâches, une seule question Oui/Non, « Tout voir · Dossiers ·
  Agenda », et un gros bouton « Ajouter ».
- Une relance s'ouvre sur ce que tu attends et sur ce que Mon QG a déjà cherché ; le brouillon est prêt, tu l'envoies.
- Le micro écoute jusqu'à ce que tu touches « Fini ».
- Sur l'ordinateur, la même appli en deux colonnes : l'accueil à gauche, toute la liste à droite.
- Un écran « Fait seul » montre ce que Mon QG a fait sans toi, avec « Annuler » sur chaque ligne ; on y va par le lien
  « Fait seul (3) » de l'accueil, visible dès que Mon QG a fait quelque chose seul.
- Chaque question dit ce que font Oui et Non ; Non ne jette jamais rien.

**Repris des autres applis.** Les retards dans la même liste que le jour (Rappels d'Apple) ; tes 3 tâches en tête
(Todoist) ; les attentes cachées jusqu'au jour de la relance (Things) ; le compte rendu de ce qui a été fait seul, avec
Annuler (Sunsama) ; la dictée continue (Todoist). **Évité** : les points perdus et les séries (pression), les tâches
qui s'empilent jour après jour, une liste qui se vide la nuit sans prévenir.

**Choix faits à ta place.** Texte de base très grand (22 points), qui suit le réglage de taille de l'iPhone ; aucun son
par défaut ; la question du jour remplace la ligne « Cette semaine » quand il y en a une ; une alerte (tri des mails en
panne, agenda pas lu) prend la place de la question tant qu'elle dure, mais ne bloque jamais les relances ; après Effacer,
Abandonner, Reçu ou Fait, une raison facultative en un appui ; aux très grandes tailles de texte, l'accueil montre 1 tâche
au lieu de 3.

**Ce qui reste ouvert.** Le fuseau horaire : le « jour » de Mon QG est celui de Paris, ton iPhone est à l'heure de
Thaïlande, et le premier tri des mails passe à 13 h chez toi ; à trancher à l'étape 4 (§ 4.9). Une idée de TickTick à trancher plus tard : une tâche reportée 3 fois passe en question
(« Je la garde ? »). Elle n'est pas dans le cahier des charges ; si tu la veux, elle y entre comme demande de changement.

Signature de Franck : _en attente_.

---

## 1. Comparatif des applis du marché (ECR3)

Lu le 07/12/2026 sur les pages d'aide officielles (sauf mention). « Non trouvé » = pas lu dans une source.

| Appli | Écran du jour | Priorités | Retards | Attentes | Retour quand c'est fini | Voix |
|---|---|---|---|---|---|---|
| Things 3 ([aide](https://culturedcode.com/things/support/articles/4001304/)) | filtre « Today », section « Ce soir » en bas | ordre à la main | reprogrammer ; « Someday » à part | étiquette « Waiting » + date ([aide](https://culturedcode.com/things/support/articles/2237050/)) | cercle de progression des projets | Siri |
| Todoist ([aide](https://www.todoist.com/help/todoist/get-started/plan-your-day-with-the-today-view-UVUXaiSs)) | tâches du jour + section « En retard » | 3 tâches en priorité 1, en haut | « Reprogrammer » d'un geste | non trouvé | points « Karma », désactivables, avec pénalité de retard ([aide](https://www.todoist.com/help/todoist/features/introduction-to-karma-OgWkWy)) | dictée libre « Ramble », corrigée à la voix ([aide](https://www.todoist.com/help/todoist/todoist-and-ai/dictate-to-add-tasks-with-ramble-P1Raq7vVF)) |
| Microsoft To Do ([aide](https://support.microsoft.com/en-us/todo/my-day-and-suggestions)) | « My Day » vidé chaque nuit | suggestions | retour dans la liste, en suggestion | non trouvé | son de fin réglable (forum) | raccourcis Siri |
| Rappels d'Apple ([aide](https://support.apple.com/guide/iphone/use-smart-lists-iphe882772ed/ios)) | « Aujourd'hui » = jour + retards | drapeau, priorité | restent dans Aujourd'hui | suggestions tirées de Mail | non trouvé | Siri natif |
| TickTick ([aide](https://help.ticktick.com/articles/7401564165023727616)) | liste « Today » | « tâches suggérées » (reportées 2, 3 ou 5 fois…) | compteur de reports | non trouvé | son (sources non officielles) | raccourci Siri |
| Sunsama ([aide](https://help.sunsama.com/docs/usage-guides/daily-planning/)) | plan du jour ordonné | plan fait par un agent, compte rendu, annulation action par action, « décisions incertaines » à confirmer | report au lendemain (critiqué) | non trouvé | non trouvé | non trouvé |

**Repris** : retards dans la liste du jour (Rappels) → § 4.1 ; 3 tâches en tête (Todoist) → É1 ; attentes cachées
jusqu'à la relance (Things) → TAC7, § 4.2 ; compte rendu avec Annuler, seules les décisions incertaines posées
(Sunsama) → É7, § 4.5 ; dictée continue avec mot de fin (Todoist) → É6 ; récompense légère et coupable (To Do,
Todoist) → É8. **Évité** : pénalités et séries (Todoist) ; report sans fin (Sunsama), remplacé par TAC4 ; liste vidée
la nuit en silence (To Do). **Écarté** : la revue du matin carte par carte (Any.do), déjà essayée et abandonnée par
Franck le 17/11. **Piste non retenue sans accord** : tâche reportée 3 fois → question (TickTick), à valider comme
demande de changement.

## 2. Principes communs à tous les écrans

- Fond crème `#F6F5F1`, texte gris foncé, jamais de noir (règles du 03/11, `CLAUDE.md`).
- Texte de base 22 pt, titres 28 pt ; suit la taille de texte de l'iPhone (Dynamic Type) ; l'accueil est vérifié aux 7
  tailles normales de l'iPhone, jusqu'à la plus grande, et se replie au-delà (É1, ECR2).
- Une chose par écran ; gros boutons pleine largeur, 56 pt de haut au moins ; jamais deux boutons collés.
- Tout geste a son bouton visible (glisser = raccourci, jamais le seul moyen).
- Chaque action faite seule par Mon QG laisse une ligne « Fait seul » avec **Annuler** (REL2, TAC4, GAR5).
- Si une donnée manque, l'écran le dit en clair (DON1) : « Mails non lus depuis 10 h », « Agenda pas lu »,
  « Je n'arrive pas à lire tes données ».
- Un mail ou un document s'ouvre dans l'appli Outlook (iPhone) ou Outlook du bureau (PC), jamais le web (MAI1, QUE6).

## 3. Les écrans

### É1 — Accueil (ECR1, ECR2, ECR4, QUE1, QUE5, AGE4, DON1)

7 lignes au plus, dans cet ordre. **Une ligne = un bloc** : la question (texte + Oui/Non) et la barre du jour (texte +
barre) comptent chacune pour une ligne ; une tâche = une ligne, son titre coupé à 2 rangées au plus.

| Ligne | Contenu | Quand elle n'a rien |
|---|---|---|
| 1 | Barre du jour : « 3 faites sur 8 » et une barre qui avance (ECR4) ; à droite du texte, le lien « Fait seul (3) » dès que Mon QG a fait une chose seule depuis la dernière ouverture (É7) | « Rien de prévu aujourd'hui » |
| 2-4 | Les 3 premières tâches de la liste (ordre § 4.1), chacune avec sa case ; une relance due compte comme une tâche (TAC7) | moins de lignes |
| 5 | La question du moment, avec **Oui** / **Non** (une seule, QUE1) | le prochain rendez-vous du jour, sinon « Cette semaine » (AGE4) |
| 6 | « Tout voir (8) » · « Dossiers » · « Agenda » | — |
| 7 | Gros bouton micro « Ajouter » (ORA1) | — |

**Plafond de 7 lignes : confirmé** (T6, ECR2), avec cette mesure :
- tailles de texte normales de l'iPhone (les 7 crans de Réglages > Luminosité et affichage > Taille du texte) : les 7
  lignes tiennent sans défiler sur l'écran de l'iPhone de Franck ; test au navigateur à la plus grande ;
- au-delà (tailles « accessibilité ») : les lignes 3 et 4 passent dans « Tout voir » ; l'accueil garde la barre, 1 tâche,
  la question, les liens et « Ajouter » (5 lignes) ; si ça ne tient toujours pas, seul l'accueil défile, rien n'est caché.

Une alerte de donnée manquante (DON1) remplace la ligne 5 tant qu'elle dure. Plus rien d'autre : ni Idées (ECR5), ni
Métriques (ECR6), ni brief (RET1). La ligne « N'oublie pas » (ECR7) est un réglage, éteint par défaut après l'essai.

### É2 — Liste « Tout voir » (TAC7, TAC8, GAR2)

Une seule liste : tâches du jour, retards, échéances de la veille (GAR3), relances dues. Une ligne par élément, gros
texte, case à gauche. En bas : « Un jour (12) », « Idées » et « Fait seul (3) » (liens). Toucher une ligne ouvre É3. Appui long = la
déplacer (ton ordre à la main, TAC8). Glisser à droite = Fait (avec bouton Fait dans É3).

### É3 — Fiche d'un élément (REL6, REL9, MES1, TAC10, MAI1)

- **Tâche** : titre, dossier, date ; boutons **Fait** · **Plus tard** (demain, dans une semaine, Un jour) · **Effacer**.
- **Relance due** : « Tu attends : A, B de X depuis le 3/12 » ; boutons **Ouvrir le brouillon** (Outlook) · **Reçu** ·
  **Plus tard** · **Abandonner**. « Reçu » est le même mécanisme que la réponse trouvée seule (REL9).
- Après **Effacer**, **Abandonner**, **Reçu**, ou **Fait** sur un élément créé par Mon QG : une ligne de raisons
  facultatives, un seul appui, qui disparaît après 10 s ; sans appui = « non classé » (MES1). Liste de MES1, par type :
  - relance : **déjà répondu** · en double · mauvais dossier · pas claire ;
  - tâche : en double · tâche fausse · mauvais dossier · pas claire.
  « Déjà répondu » après **Reçu** est ce que compte le critère T1 (relance périmée) ; les autres alimentent T2, T3 et T8.

### É4 — Question (QUE1 à QUE6)

Sur l'accueil (ligne 5) ; toucher le texte l'ouvre en grand : la question (20 mots au plus), le lien du mail ou du
document cité, **Oui** / **Non** pleine largeur, et en petit « pas claire » (QUE4). Une question répondue ne revient
jamais (QUE3). Ce que font Oui et Non : tableau § 4.10. Au plus 5 par jour (QUE5) ; le reste attend le lendemain, dans l'ordre § 4.5.

### É5 — Dossiers (DOS1 à DOS5)

Trois groupes, dans cet ordre : **En cours** (une tâche à faire), **En attente** (« attend X depuis 6 jours »),
**Pas commencés**. Chaque dossier : nom, barre d'avancement (§ 4.6), prochaine chose. L'accueil ne montre que « En
cours » (DOS1). Toucher un dossier ouvre sa fiche : objectif de fin, étapes, attentes, documents (liens).

### É6 — Ajouter (ORA1, ORA3, TAC1)

Le micro écoute jusqu'à ce que tu touches **Fini** : une pause ne coupe pas ; si l'iPhone coupe, l'écoute reprend
seule et le texte déjà dit reste à l'écran (ORA1). Mon QG range seul (tâche, rendez-vous, relance) et montre
« Rangé : … » avec **Changer** pendant 8 s. Bouton **Écrire** pour taper (plan B).

### É7 — « Fait seul » (journal visible) (REL2, TAC2, TAC4)

On y arrive par « Fait seul (n) » : ligne 1 de l'accueil, bas de « Tout voir », et colonne de droite sur l'ordinateur.
Les choses faites seules aujourd'hui et les 7 jours d'avant, une par ligne, avec **Annuler** : relance fermée (avec la preuve), tâche passée
dans « Un jour », rendez-vous posé. Les tâches des robots vont dans un journal technique à part, jamais ici (TAC2).

### É8 — Animations (ECR4)

Tâche finie : la case se coche, la barre du jour avance (moins d'1 s). Dossier fini : la barre se remplit et un mot
« Dossier fini ». Journée finie (barre pleine) : « Journée finie » une fois. Jamais de son par défaut, jamais bloquant.

### É9 — Sur l'ordinateur (mêmes écrans, plus de place)

Même appli, même adresse, mêmes données et mêmes règles que sur l'iPhone : rien n'est propre à un appareil.
- **Fenêtre étroite** (moins de 1 000 px, ou téléphone) : exactement les écrans É1 à É8.
- **Fenêtre large** (1 000 px et plus) : deux colonnes côte à côte, pour éviter de passer d'un écran à l'autre.
  - À gauche, l'accueil É1 tel quel (7 lignes : barre, 3 tâches, question, liens, « Ajouter ») ;
  - à droite, « Tout voir » É2 (la liste entière, avec ses liens « Un jour », « Idées », « Fait seul »), puis les
    dossiers « En cours » (É5).
  - La fiche d'un élément (É3) et la question en grand (É4) s'ouvrent à droite, à la place de la liste, avec
    « Fermer ».
- Texte aussi grand que sur l'iPhone (22 points au moins), contenu limité à 1 280 px de large et centré, pour ne pas
  lire des lignes trop longues ; la taille suit le zoom du navigateur (Ctrl +).
- Liens : un mail ou un document s'ouvre dans **Outlook du bureau** (MAI1) ; « Agenda » ouvre Outlook du bureau (G17,
  AGE3).
- Saisie : le micro marche dans Edge et Chrome ; « Écrire » met le curseur dans la zone de texte, Entrée valide.
- Souris et clavier : chaque bouton se touche aussi au clavier (Tab, Entrée) ; rien ne dépend du survol de la souris.
- Maquette : artboard « É9 Ordinateur » de la toile.

## 4. Règles de calcul

### 4.1 Ordre de la liste (TAC8, ECR1, GAR2)
1. Les éléments que Franck a placés à la main, dans son ordre ;
2. puis les retards, du plus ancien au plus récent (« en retard (n j) ») ;
3. puis les dates limites, de la plus proche à la plus lointaine ;
4. puis le reste du jour, dans l'ordre de création.
Les 3 premiers = les 3 tâches du matin (ECR1).

### 4.2 Relance due (REL5, REL11)
Due 5 jours ouvrés après l'envoi ou la relance précédente. Jour ouvré = du lundi au vendredi, hors jours fériés
français (liste légale, article L3133-1 du code du travail ; Pâques calculé). Exception : « Continuer » une échéance
= J+7 (G33).

### 4.3 Avant de relancer : chercher la réponse (REL1, REL2, REL3, REL6, DON2)
Le jour dû, avant de préparer le brouillon, dans l'ordre :
1. un mail reçu dans le même fil depuis l'envoi ;
2. un mail de la même personne, puis de la même société (même domaine, hors gmail, orange… : règle F2) ;
3. un document rangé (OneDrive, PC) portant les mots de la chose attendue, daté après l'envoi (F2) ;
4. un courrier rangé (avis de réception, lettre) lié à l'envoi (raté R2).
Réponse sûre → « Répondu », ligne « Fait seul » avec la preuve et **Annuler**. Preuve partielle → question F5,
pas de brouillon. Rien → brouillon préparé (Outlook, Century Gothic 12, jamais envoyé).
Si une source n'est pas à jour, **le brouillon est quand même préparé le jour dû** (T5, REL6), mais rien n'est fermé
sur « rien trouvé » (DON2), et la fiche É3 l'écrit au-dessus du bouton « Ouvrir le brouillon » :
- inventaire des documents de plus de 48 h → « Documents non vérifiés depuis le … » ;
- tri des mails en panne (§ 5) → « Mails non vérifiés depuis … ».
Le brouillon est revérifié (étapes 1 et 2) à l'ouverture de la fiche É3 : si une réponse est arrivée entre-temps, la
fiche le dit et propose **Reçu**.

### 4.4 Retard et « Un jour » (TAC4, TAC5, TAC6)
Sans date → « Un jour ». Retard de plus de 7 jours (sans date limite) → « Un jour », ligne « Fait seul » avec Annuler.
30 jours dans « Un jour » → question « Je la remets dans une semaine ? ».

### 4.5 File des questions (QUE5)
Au plus 5 par jour. Ordre : 1) doutes sur une relance due aujourd'hui (REL3) ; 2) « Tu l'appelles ? » (REL7) ;
3) regroupements de tâches (TAC9) ; 4) Un jour > 30 jours (TAC6) ; 5) dossier sans étape (DOS4). Une question en file
compte comme posée pour les critères T2 et T5.

### 4.6 Barre d'avancement d'un dossier (DOS3)
Étapes faites / étapes prévues (tâches et attentes du dossier). Sans étape : barre vide et question DOS4 au 8e jour.

### 4.7 Doublons (TAC3, TAC9)
Ressemblance ≥ 0,9 : même tâche, pas de 2e (on met à jour l'ancienne). De 0,5 à 0,9 : question « C'est la même chose
que … ? » dans les 24 h (via la file § 4.5). Moins de 0,5 : deux tâches.

### 4.8 Barre du jour (ECR4)
Faites aujourd'hui / (faites aujourd'hui + restant dans la liste du jour). Les relances dues comptent.

### 4.9 Le « jour » de Mon QG (à trancher à l'étape 4, MAI3)
- Aujourd'hui, le serveur calcule « aujourd'hui » à l'heure de Paris (`api/_coeur/dates.js:8`), l'écran suit l'heure de
  l'appareil (`CLAUDE.md`), et l'iPhone de Franck est à l'heure de Thaïlande (6 h d'avance en hiver).
- Conséquences tant que ce n'est pas tranché : entre 0 h et 6 h en Thaïlande, l'écran et le serveur ne parlent pas du
  même jour ; le premier tri des mails passe à 7 h 05 à Paris, soit 13 h 05 en Thaïlande, donc le matin en Thaïlande une
  relance due peut s'afficher avant la recherche du § 4.3 et sans brouillon.
- Règles qui en dépendent : § 4.1 (retards, 3 tâches du matin), § 4.2, § 4.4, § 4.8, le plafond de 5 questions par jour.
- Provisoire jusqu'à l'étape 4 : une seule horloge pour tout, celle du serveur (Paris) ; une relance due dont la
  recherche n'a pas encore tourné affiche « Recherche de la réponse au prochain tri des mails » au lieu du brouillon.

### 4.10 Ce que font Oui et Non (QE, QUE2, QUE3)
Règle commune : **Non = le choix prudent, rien n'est jeté ni fermé**. Chaque réponse est écrite au journal (QF) et ne
revient jamais, sauf mention. « Pas claire » : la question est retirée, comptée (MES2) et réécrite par Claude au contrôle.

| Question (exigence) | Texte (20 mots au plus) | Oui | Non | Revient ? |
|---|---|---|---|---|
| Doute sur une relance due (REL3) | « Tu as déjà reçu A de X ? » + lien du mail ou document trouvé | attente « Répondu », ligne « Fait seul » avec Annuler | brouillon de relance préparé tout de suite | non |
| Preuve partielle (F5) | « Ce mail de X du 3/12 est la réponse pour A ? » + lien | attente « Répondu » (ou l'élément A coché si l'attente en a plusieurs), « Fait seul » avec Annuler | brouillon de relance préparé | non |
| Après 2 relances (REL7) | « Tu appelles X pour A ? » | tâche du jour « Appeler X pour A » ; l'attente reste | rien ; l'attente reste, sans 3e brouillon | pas avant 14 jours |
| Tâches ressemblantes (TAC9, § 4.7) | « Ces deux tâches sont la même chose : … et … ? » | réunies en une (titre et date la plus proche gardés) ; l'autre effacée, « Fait seul » avec Annuler | deux tâches gardées | jamais pour cette paire |
| 30 jours dans « Un jour » (TAC6) | « Je remets T dans ta liste dans une semaine ? » | date = aujourd'hui + 7 jours | reste dans « Un jour » | non (une seule fois) |
| Dossier sans prochaine étape (DOS4) | « On ajoute une étape au dossier D ? » | ouvre « Ajouter » (É6), rattaché au dossier D | rien | non (une fois) |

## 5. Cas particuliers

| Cas | Ce que fait Mon QG |
|---|---|
| Aucune tâche aujourd'hui | Accueil : « Rien de prévu aujourd'hui », la ligne 5 montre la semaine |
| Plus de 3 retards | Les 3 plus anciens en tête ; les autres dans « Tout voir » |
| Une relance due et une question de doute sur la même | La question seule ; pas de brouillon (§ 4.3) |
| La même personne répond sur une autre adresse | Cherché à l'étape 2 du § 4.3 (même société) |
| La réponse est un document déposé sur un site (impots.gouv…) | Tâche « Lire / Vérifier sur X » (règle R4), attente repoussée |
| Rendez-vous dans moins d'1 h | Le rappel Outlook sonne (AGE2) ; l'accueil le montre en ligne 5 |
| Tri des mails en panne : un passage prévu (7 h 05, 10 h 05, 13 h 05, 16 h 05, 19 h 05 à Paris, `.github/workflows/tri-mails.yml`, heures d'hiver ; l'été, une heure plus tôt) n'a pas tourné 1 h après son heure | Ligne 5 : « Mails non lus depuis … » ; les relances dues sont quand même préparées, avec « Mails non vérifiés depuis … » sur la fiche (§ 4.3). La nuit, entre 19 h 05 et 7 h 05, aucun passage n'est prévu : pas d'alerte |
| PC éteint (inventaire des documents de plus de 48 h) | Aucune fermeture sur « pas de document » ; relances préparées le jour dû avec « Documents non vérifiés depuis … » (§ 4.3, DON2) |
| 6e question du jour | Elle attend le lendemain (QUE5) |
| Franck dicte une heure précise | Vrai rendez-vous Outlook (AGE1), rappel 1 h avant (AGE2) |

## 6. Maquettes

Toile de maquettes (privée) : https://claude.ai/artifact/D5VfLT1zJaJ6j6FueE9XAY — 6 écrans iPhone de 390 × 844 points et l'accueil sur l'ordinateur (1 280 × 860) :
É1 Accueil (cases cliquables, barre qui avance), É2 Tout voir, É3 Fiche d'une relance, É4 Question, É5 Dossiers,
É6 Ajouter. Les noms et dates sont des exemples tirés des vraies attentes du 07/12 ; aucune donnée n'est envoyée.
É7 « Fait seul » et É8 animations sont décrits ci-dessus et dessinés à l'étape 6 avec le code.

## 7. Table de passage des règles de `docs/REGLES.md` (organisation)

Les règles C1 à C18 (compta et règles générales de Claude) ne sont pas concernées. « Gardée » = reprise telle quelle.

| Règle | Verdict | Où |
|---|---|---|
| M1 tâches et dossiers seulement | gardée | GAR1 |
| M2 objectif de fin | gardée ; question du dimanche remplacée | GAR7 ; G10 (revue mise de côté), DOS4 |
| M3 dossier fini | gardée | GAR1 |
| M3b fiche dossier copiée dans Notion | remplacée | G54, RET3 |
| M4 petits dossiers | gardée | GAR7 |
| M5 rattachement au dossier | gardée (`_liens.js`, non touché) | TAC3 |
| M6 une seule liste « Dossiers » | remplacée par 3 groupes | G20, DOS2 |
| T1 trois états, retard visible | gardée, complétée | GAR2, TAC4, TAC5 |
| T2 titre verbe + objet, 60 caractères | gardée | GAR1 |
| T3 Effacer | gardée, étendue | TAC10 (C03) |
| T4 doublons 90 % (`CERTITUDE_MIN` du juge) | gardée | TAC3 |
| T5 commentaire dans l'historique | gardée (sans copie Notion) | RET3 |
| T6 « Fait » seulement si réussi | gardée | É3 |
| R1 relance 5 jours ouvrés | gardée, fériés ajoutés | REL5, REL11 |
| R2 une attente par personne et sujet | gardée | GAR8 |
| R3 lire la réponse avant de fermer | gardée, élargie | REL1, REL2 |
| R4 réponse déposée sur un site | gardée ; délai de 7 jours aligné | REL11 |
| R4b document annoncé sur un extranet | gardée | § 5 |
| R5 question après 2 relances (4 choix) | remplacée par « Tu l'appelles ? » | G35, REL7 |
| R6 Continuer / Finir une échéance (J+7) | gardée | § 4.2 |
| R7 Abandonner une attente | gardée | É3 |
| R8 brouillons jamais envoyés | gardée ; « Préparer la réponse » gardé | REL6, RET2 |
| F1 à F6 fermeture sur preuve | gardées | GAR8, § 4.3 |
| QA guichet unique des questions | gardée | QUE1 |
| QB chercher la réponse avant de poser | gardée | QUE3 ; § 4.3 |
| QC doublons de questions réunis | gardée | QUE1, QUE3 |
| QD une seule question à la fois, file par urgence | gardée ; plafond de 5 par jour ajouté | QUE1, QUE5, § 4.5 |
| QE Oui/Non, Non = choix prudent, effets dits | gardée, renforcée | QUE2, G21, § 4.10 |
| QF réponse enregistrée tout de suite | gardée (sans copie Notion) | QUE3, RET3 |
| QG ne demander que l'introuvable | gardée | QUE3 ; § 4.3 |
| Q5 revue du dimanche | remplacée | G10 ; TAC6, DOS4 |
| E1 mail → tâche si action | gardée, resserrée | TAC1 |
| E2 mail envoyé → attente | gardée | REL8 |
| E3 tâche d'un mail cochée seule | gardée | GAR6 |
| E4 rangement prudent | gardée | GAR6 |
| E5 rangement de nuit par Vercel | gardée | GAR9 |
| E6 date limite d'un mail | gardée | GAR4 |
| E7 dossier « À ranger » | gardée | GAR6 |
| E8 pub évidente | gardée | GAR6 |
| E9 un seul tri à la fois | gardée | GAR9 |
| P1 une seule vérité, Notion copie | gardée ; copie Notion arrêtée | G54, RET3 |
| P2 rendez-vous Outlook | gardée | GAR5, AGE1 |
| P3 seul Franck envoie, supprime, paie | gardée | SEC1 |
| P4 pas de limite muette | gardée | DON1 |
| P5 gratuit | remplacée par la règle des coûts | G56, SEC3 |

À la signature, `docs/REGLES.md` renvoie vers cette table pour l'organisation.
