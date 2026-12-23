# Mon QG organisation (agenda) — spécifications fonctionnelles (étape 3 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 0.1 | 07/12/2026 | relue (0 GRAVE) | — | — |
| 1.0 | 07/12/2026 | **validée par Franck** (« accord ») | partie organisation de `docs/REGLES.md` (table de passage § 7) | — |
| 1.1 | 07/12/2026 | DC01 : ligne IND ajoutée au § 8 (aucun écran ne change) ; **validée par Franck le 07/12/2026** (« Validé ») | v1.0 | v1.2 |
| 1.2 | 08/12/2026 | corrections de DC07 (cahier v1.5, § 4 de DC07) : encadré « Corrections DC07 » ci-dessous et lignes marquées « (DC07) » ; l'aspect des écrans suit la maquette v4 validée par Franck le 08/12/2026 | v1.1 | — |
| 1.3 | 09/12/2026 | DC09 et DC10 (cahier v1.7, validées par Franck le 09/12/2026) : écrans É10 (Résumé et 8 jours glissants) et É11 (préparation d'un rendez-vous dans Outlook), § 4.1 complété (TAC12, TAC13), § 8 complété ; l'aspect suit la maquette web validée le 09/12/2026 (`docs/captures-dc-trello/`) | v1.2 | — |
| 1.4 | 09/12/2026 | relecture de DC09 et DC10 (cahier v1.8) : périodes du Résumé, 450 ms, échéance non glissable (GAR2), une seule zone « Archiver », nombre du jour, bouton principal visible, rubriques ouvertes d'un rendez-vous, contrôle de version, bloc effacé jamais réécrit, occurrence seulement | v1.3 | — |

Cadre : `docs/CADRAGE-AGENDA.md` v1.0 et `docs/CAHIER-DES-CHARGES-AGENDA.md` v1.0 (validés le 07/12/2026), aujourd'hui v1.5.

> **Corrections DC07 (cahier v1.5, validée par Franck le 08/12/2026) : elles l'emportent sur le texte ci-dessous.**
> - Aspect de tous les écrans : maquette v4 (https://claude.ai/artifact/1YyWEeNx4htYznAXMEjc56), à la place des maquettes
>   du 07/12. Accueil É1 : celui de la v4 (anneau « N/M faites », « Encore N à faire », 3 compteurs En retard / J'attends /
>   Réponses prêtes, rendez-vous proche, « À faire », « Faites », question, accès, bouton + rond) ; **il défile** : le
>   plafond de 7 lignes et le repli à 1 tâche sont retirés (cahier ECR2, ECR8, ECR11, ECR16, ECR17).
> - § 2 : texte courant **19 pt**, 5 tailles (16, 19, 22, 26, 30, plus 34 et 44 pour les chiffres), **rien sous 16 pt**,
>   jusqu'à 200 % ; fond crème #F8F5EF ; couleurs de la v4 (bleu #2A6FE0 actions, rouge retard, vert fait, jaune
>   étoile) ; contrastes : texte et gris ≥ 7:1, bleu ≥ 4,5:1, contours ≥ 3:1, 7:1 partout en contraste renforcé ; mode
>   sombre doux (cahier ECR4, ECR15, ECR20). Les tailles 22/28 pt, le plancher de 20 pt et les couleurs du § 2 sont remplacés.
> - « Annuler » : 4 s par défaut, réglable à 8 ou 12 s (cahier MES1, ECR20). Gestes doublés d'un bouton : balayer à droite
>   = Fait, à gauche = Plus tard ; Actualiser ; états vide, erreur, hors ligne, squelettes (ECR20).
> - Alertes et pannes : ligne bleue « À savoir (n) » sous la carte des compteurs (DON1, MES4, ECR17).
> - Ordinateur É9 : colonne de droite = question, réponses prêtes, « À savoir », accès (écran 17 de la v4, ECR19).
> - Lignes corrigées sur place, marquées « (DC07) » : É1 lignes 1 et 6, É1 titre des tâches, § 4.10 DOS4. Chaque écran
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
au lieu de 3 ; sur l'ordinateur, deux colonnes dès 1 000 points de large ; un vert plus foncé, plus lisible.

**Ce qui reste ouvert.** Le fuseau horaire : le « jour » de Mon QG est celui de Paris, ton iPhone est à l'heure de
Thaïlande, et le premier tri des mails passe à 13 h chez toi ; à trancher à l'étape 4 (§ 4.9). À vérifier aussi à l'étape 4 : les coûts (facture Google, formule de la base), et si
l'iPhone sait ouvrir un mail précis dans Outlook et l'agenda depuis Mon QG. Une idée de TickTick à trancher plus tard : une tâche reportée 3 fois passe en question
(« Je la garde ? »). Elle n'est pas dans le cahier des charges ; si tu la veux, elle y entre comme demande de changement.

À ta signature, la partie organisation de `docs/REGLES.md` est remplacée par la table du § 7.

Signature de Franck : « accord », le 07/12/2026.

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
la nuit en silence (To Do). **Déjà essayé dans Mon QG** : une carte à la fois (« Paquet du jour », créé le 17/11, commits 8e6d6ba0 et 41ab0cdd),
remplacé le 27/11 par l'accueil à compteurs (2031792e) ; on ne le refait pas. **Piste non retenue sans accord** : tâche reportée 3 fois → question (TickTick), à valider comme
demande de changement.

## 2. Principes communs à tous les écrans

- Fond crème `#F6F5F1`, texte gris foncé, jamais de noir (règles du 03/11, `CLAUDE.md`).
- Texte de base 22 pt, titres 28 pt ; suit la taille de texte de l'iPhone (Dynamic Type) ; l'accueil est vérifié aux 7
  tailles normales de l'iPhone, jusqu'à la plus grande, et se replie au-delà (É1, ECR2).
- Une chose par écran ; gros boutons pleine largeur, 56 pt de haut au moins (y compris Retour, raisons, « pas claire »,
  Changer) ; jamais deux boutons collés. Aucun texte utile sous 20 pt (infos sous un titre, liens, raisons compris).
- Couleurs : contraste visé 7:1 pour tout texte, jamais sous 6,5:1, sur le fond où il est posé. Vert `#2F5544` (blanc
  dessus 8,4 ; sur crème 7,7), bleu `#2B4F70` (8,6 ; 7,8), brun des retards `#664020` (9,1 ; 8,3), gris des infos `#444A51`
  (9,0 ; 8,2 ; 7,4 sur le gris clair `#ECEAE3`), texte `#3A3F45` (9,7 sur crème). Les couleurs d'avant (vert `#5B8A72` à
  3,9:1, bleu `#3F6E9A` à 5,4:1) ne sont plus employées pour du texte.
- Tout geste a son bouton visible (glisser = raccourci, jamais le seul moyen).
- Chaque action faite seule par Mon QG laisse une ligne « Fait seul » avec **Annuler** (REL2, TAC4, GAR5).
- Si une donnée manque, l'écran le dit en clair (DON1) : « Mails non lus depuis 10 h », « Agenda pas lu »,
  « Je n'arrive pas à lire tes données ».
- Un mail s'ouvre dans l'appli Outlook (iPhone) ou Outlook du bureau (PC), jamais Outlook web ; si l'iPhone ne sait pas
  ouvrir le mail précis, Outlook s'ouvre sur sa recherche (MAI1, QUE6). Un document s'ouvre dans l'appli qui le lit :
  OneDrive ou Fichiers sur l'iPhone, Word, Excel ou le lecteur PDF sur le PC.
- Si les données de Mon QG ne se lisent pas du tout (D3), tout l'écran le dit (« Je n'arrive pas à lire tes données,
  réessaie dans 5 minutes ») au lieu de lignes vides (DON1).

## 3. Les écrans

### É1 — Accueil (ECR1, ECR2, ECR4, QUE1, QUE5, AGE4, DON1)

7 lignes au plus, dans cet ordre. **Une ligne = un bloc** : la question (texte + Oui/Non) et la barre du jour (texte +
barre) comptent chacune pour une ligne ; une tâche = une ligne, son titre **entier, jamais coupé** (DC07 : ECR9, validée par Franck le 08/12, l'emporte sur ce texte du 07/12 et sur C33).

| Ligne | Contenu | Quand elle n'a rien |
|---|---|---|
| 1 | Barre du jour : « 3 faites sur 8 » et une barre qui avance (ECR4) ; à droite du texte, le lien « Fait seul (3) » dès que Mon QG a fait une chose seule **ces 7 derniers jours** (DC07, C30) (É7) | « Rien de prévu aujourd'hui » |
| 2-4 | Les 3 premières tâches de la liste (ordre § 4.1) ; une relance due compte comme une tâche (TAC7). Case à gauche (56 pt) = Fait ; le reste de la ligne ouvre la fiche É3 | moins de lignes |
| 5 | Un seul contenu, dans cet ordre de priorité : 1) alerte de donnée manquante (DON1) ; 2) rendez-vous dans moins d'1 h ; 3) la question du moment, **Oui** / **Non** (QUE1) ; 4) le prochain rendez-vous du jour ; 5) « Cette semaine » (AGE4) | « Cette semaine » |
| 6 | « Tout voir (8) » · « Dossiers (n) » (DC07 : ECR11, DOS1) · « Agenda (2) » (nombre de rendez-vous du jour, pour qu'ils ne disparaissent pas derrière une question) | — |
| 7 | Gros bouton micro « Ajouter » (ORA1) | — |

**Plafond de 7 lignes : confirmé** (T6, ECR2), avec cette mesure :
- tailles de texte normales de l'iPhone (les 7 crans de Réglages > Luminosité et affichage > Taille du texte) : les 7
  lignes tiennent sans défiler sur l'écran de l'iPhone de Franck ; test au navigateur à la plus grande ;
- au-delà (tailles « accessibilité ») : les lignes 3 et 4 passent dans « Tout voir » ; l'accueil garde la barre, 1 tâche,
  la question, les liens et « Ajouter » (5 lignes) ; si ça ne tient toujours pas, seul l'accueil défile, rien n'est caché.

Plus rien d'autre : ni Idées (ECR5), ni
Métriques (ECR6), ni brief (RET1). La ligne « N'oublie pas » (ECR7, G32) s'affiche sous une tâche, dans sa fiche É3, seulement si elle est remplie : elle
n'ajoute pas de ligne à l'accueil ; un réglage l'éteint après l'essai.

### É2 — Liste « Tout voir » (TAC7, TAC8, GAR2)

Une seule liste : tâches du jour, retards, échéances de la veille (GAR3), relances dues. Une ligne par élément, gros
texte, case à gauche. En bas : « Un jour (12) », « Idées » et « Fait seul (3) » (liens). Toucher la case = Fait ; toucher le reste de la ligne ouvre É3. Pour changer l'ordre (TAC8) : boutons **Monter** et
**Descendre** dans É3, utilisables au clavier ; l'appui long n'est qu'un raccourci. Glisser à droite = Fait (raccourci).
Après un Fait de Franck : « Annuler » pendant 4 s (réglable à 8 ou 12 s, DC07 : ECR20) ; si l'enregistrement échoue, la case se décoche et l'écran le dit
(règle T6 : « Fait » seulement si réussi).

### É3 — Fiche d'un élément (REL6, REL9, MES1, TAC10, MAI1)

- **Tâche** : titre, dossier, date ; boutons **Fait** · **Plus tard** (demain, dans une semaine, Un jour) · **Effacer**.
- **Relance due** : « Tu attends : A, B de X depuis le 3/12 » ; boutons **Ouvrir le brouillon** (Outlook) · **Reçu** ·
  **Abandonner**. « Reçu » est le même mécanisme que la réponse trouvée seule (REL9). Pas de « Plus tard » : la relance
  revient seule 5 jours ouvrés après (§ 4.2).
  - Après l'envoi : pas de bouton « Envoyée ». Au tri des mails suivant (3 h au plus), le mail envoyé est retrouvé dans le
    fil et compte comme relance ; d'ici là, la fiche dit « Brouillon ouvert le … ».
  - Attente fermée (Reçu, Abandonner ou seule) alors qu'un brouillon existe : Mon QG ne le supprime pas (Franck seul
    supprime) ; il met « [plus utile] » au début de son objet.
- **Échéance** : « Date limite le 15/12 » ; boutons **Continuer** (mail, appel, déplacement, attendre une réponse →
  tâche demain dans le même dossier, échéance à J+7) · **Finir** (règle R6).
- Sur toutes les fiches : **Changer de dossier** (liste des dossiers en cours, puis les autres) et **Monter** /
  **Descendre** (ordre de la liste).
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

Trois groupes, dans cet ordre : **En cours** (au moins une tâche à faire, même s'il attend aussi quelqu'un),
**En attente** (seulement des attentes : « attend X depuis 6 jours »), **Pas commencés** (rien à faire ni à attendre).
Un dossier est dans un seul groupe (DOS2). À l'ouverture, seul « En cours » est déplié ; les deux autres sont repliés
avec leur nombre (« En attente (12) ») (G19, DOS1). Chaque dossier : nom, barre d'avancement (§ 4.6), prochaine chose.
Toucher un dossier ouvre sa fiche : objectif de fin, étapes, attentes, documents (liens), et le bouton **Dossier fini**
(règle M3 : attentes ouvertes fermées, tâches encore ouvertes montrées à Franck, jamais fermées en silence).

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
- **Fenêtre large** (1 000 px et plus ; en dessous de 1 040 px, les marges se réduisent) : deux colonnes côte à côte, pour éviter de passer d'un écran à l'autre.
  - À gauche, l'accueil É1 tel quel (7 lignes : barre, 3 tâches, question, liens, « Ajouter ») ;
  - à droite, « Tout voir » É2 (la liste entière, avec ses liens « Un jour », « Idées », « Fait seul »), puis les
    dossiers « En cours » (É5).
  - La fiche d'un élément (É3) et la question en grand (É4) s'ouvrent à droite, à la place de la liste, avec
    « Fermer ».
- Texte aussi grand que sur l'iPhone (22 points au moins), contenu limité à 1 280 px de large et centré, pour ne pas
  lire des lignes trop longues ; la taille suit le zoom du navigateur (Ctrl +).
- Liens : un mail s'ouvre dans **Outlook du bureau** (MAI1), un document dans Word, Excel ou le lecteur PDF ; « Agenda » ouvre Outlook du bureau (G17,
  AGE3).
- Saisie : le micro marche dans Edge et Chrome ; en mode écrit, Entrée valide.
- Souris et clavier : chaque bouton se touche aussi au clavier (Tab, Entrée) ; rien ne dépend du survol de la souris ;
  l'élément choisi au clavier a un contour épais bien visible ; quand une fiche s'ouvre à droite, le clavier passe
  dedans, et Échap la ferme (retour à la liste).
- Dictée : « Écrire » met le curseur dans la zone de texte ; Entrée ne valide pas une dictée (seul « Fini » valide). Le
  micro de Chrome passe par Google, celui d'Edge par Microsoft (même chose que Safari, qui passe par Apple).
- Maquette : artboard « É9 Ordinateur » de la toile.

### É10 — Résumé et les 8 jours glissants (DC09 : ECR21 à ECR42, TAC11 à TAC16)

Demande de Franck : `docs/DC-TRELLO.md` ; maquette web validée le 09/12/2026 (« ok ça m'a l'air bien mieux ») :
`docs/captures-dc-trello/maquette-web-01-resume.png`, `-02-les-8-jours.png`, `-03-fiche-ouverte.png`. **Cette vue
remplace l'accueil É1 quand elle est mise en ligne** (après les lots 5 et 6). Sur le téléphone, une page par jour, glissée
au doigt avec des points en bas : **maquette dessinée et validée par Franck plus tard, le web d'abord ; rien n'est codé pour le
téléphone avant (ECR12, C95)**.

- **Résumé (1re page, ECR21).** À gauche, l'anneau « Aujourd'hui : N faites sur M » et le tableau des nombres par genre
  (Tâches, Relances, Échéances, Rendez-vous, Mails à répondre) et par période (Aujourd'hui en grand, Semaine = 7 prochains
  jours, Mois, Année). À droite, « Ouvrir » : « Les 8 jours » en bouton plein, puis une tuile par onglet avec son chiffre
  (J'attends, Réponses prêtes, Agenda, Dossiers, Idées, Un jour, À savoir, Fait seul, Réglages). Dessous, la question du
  jour (Oui / Non / En savoir plus), puis la panne s'il y en a. Une source absente : « ? », jamais 0 (DON1). Périodes : Aujourd'hui = le jour
  de Paris ; Semaine = J à J+6 ; Mois = le mois civil en cours ; Année = l'année civile en cours ; actions ouvertes et faites,
  jamais les archivées (ECR21).
- **Les 8 jours (ECR22).** Une colonne par jour, d'aujourd'hui à J+7 (jour de Paris). Tête fixe : le jour (« vendredi
  11 »), « aujourd'hui » / « demain », le nombre d'actions, une barre fine (0,3 rem) si elle tient. Cartes blanches qui
  défilent **dans** la colonne : rond à cocher (icône d'agenda pour un rendez-vous), titre, au plus une ligne de détail
  (retard en rouge, « Relance · 9 j », « Réponse prête », lieu). « + Ajouter une carte » fixe en bas. Ordinateur :
  colonnes côte à côte (18 rem), défilement de gauche à droite dans le tableau, 8 points pour aller à un jour ; la page
  ne défile pas. Retards, échéances, relances dues et réponses prêtes sont des cartes de leur jour.
- **Toucher une carte** : sa fiche (ECR27) ; une carte mail : le mail et sa réponse (MAI1) ; un rendez-vous : Outlook
  ou Calendrier, directement (AGE3, É11).
- **Cocher (ECR24)** : rond vert, texte grisé, la carte **reste à sa place** ; toucher de nouveau la décoche ; « Fait ·
  Annuler » 4 s ; le nombre du jour compte toutes les cartes non archivées, faites comprises (ECR24).
- **Glisser (ECR23)** : souris = on tire ; doigt = appui long immobile 450 ms puis on tire (un balayage fait défiler). La
  carte se soulève et penche, une place vide la suit. Même jour = nouvelle place (TAC12) ; autre jour = nouvelle date
  (TAC11). Doublé dans la fiche par Monter, Descendre, « Déplacer à… ». Un rendez-vous (son heure se change dans Outlook, C95) et une échéance due ou en retard (GAR2 : elle reste en tête) ne se glissent pas (ECR37 ; C183, 21/12 : un rendez-vous change de place dans son jour) ; une échéance future se glisse comme les autres cartes. Glisser ne fusionne jamais deux cartes (ECR36).
- **Archiver (ECR25)** : pendant le glisser, bande par-dessus le haut du tableau, une seule zone « Déposer ici pour
  archiver » (« Corbeille » retirée, C95 ; rien n'est supprimé) ; aussi « Archiver » dans la fiche ; « Annuler » 4 s.
- **Ajouter sur place (ECR26)** : « + Ajouter une carte » ouvre une saisie dans la colonne ; Entrée ajoute à la date de la
  colonne et garde la saisie ouverte ; Échap ferme ; « Rangé : … · Changer » 8 s.
- **Fiche (ECR27)** : à droite sur l'ordinateur, « Fermer » ou Échap ; boutons d'action en haut (Fait, Plus tard ;
  Finir, Continuer ; Reçu, Préparer la relance) ; rubriques remplies par Claude, **chacune avec sa source écrite dessous** :
  D'où ça vient (« Ouvrir le mail »), Quand, Dossier (lien), Contact, Documents trouvés, Dates, Déjà fait, Prochaine étape,
  « N'oublie pas » ; **une rubrique vide est cachée** ; le bouton principal reste visible sans défiler (ECR42) ; « Écrire un mot » pour la note de Franck ; liens Monter, Descendre,
  Déplacer à…, Archiver.
- **Fluidité et aspect (ECR28, ECR29)** : défilement natif (`scroll-snap`), résultat d'un geste à l'écran tout de suite
  (enregistrement derrière, gardé hors ligne) ; style Trello : fond doux derrière les colonnes, colonnes gris clair aux
  coins arrondis (1 rem), cartes blanches à ombre légère (0,6 rem), texte gris foncé, jamais de noir ; couleurs d'ECR4 ;
  tailles et contrastes d'ECR15 ; coach dans une bande fixe en bas qui ne cache rien.

### É11 — Préparation d'un rendez-vous, écrite dans Outlook (DC10 : AGE6 à AGE17)

Décision de Franck du 09/12/2026 : « je pense que c'est le Outlook ou agenda iPhone ; par contre quand je cherche dans le
détail du rdv via Outlook ou l'iPhone, là j'ai les bonnes infos ». **Pas d'écran de Mon QG, sauf pour une réunion avec
d'autres invités** : le lien « Préparé par Claude » de la maquette web (`maquette-web-04-dentiste-prepare-par-claude.png`)
ne reste que sur leur carte et ouvre la même préparation, avec ses sources, à droite (C95).

- Toucher un rendez-vous (8 jours, Agenda, « Une date ») ouvre Outlook ou Calendrier sur ce rendez-vous (AGE3).
- Pour chaque rendez-vous des 8 jours glissants (l'occurrence, jamais la série : AGE17), **à la fin de ses notes**, un bloc
  entre deux repères : `——— Préparé par Claude (Mon QG) ———` … `——— fin de la préparation ———` (AGE6 ; écrire dans les
  notes est une déduction du chef de projet, à confirmer à la recette).
- **Rubriques ouvertes (AGE10)** : seulement ce qui est utile pour CE rendez-vous, chacune avec sa source entre parenthèses
  (AGE11). Exemple du dentiste : cabinet, adresse, téléphone, dernier rendez-vous, mutuelle, papiers à apporter, trajet
  (lien gratuit, sans durée : AGE9), dernier échange. Une information non trouvée n'apparaît pas ; rien trouvé = pas de
  bloc (AGE8).
- **Sûreté de l'écriture** : contrôle de version (`If-Match`) ; conflit = relire et réessayer une fois, sinon rien
  (AGE15) ; un bloc effacé par Franck n'est jamais réécrit (AGE16) ; id changé (autre calendrier) : bloc retrouvé par son repère, jamais doublé. Écrire sur une occurrence crée une exception dans la série Outlook, et c'est accepté (AGE17).
- **Ajout seulement (AGE7)** : le texte de Franck (avant ou après le bloc) n'est jamais touché ; le bloc n'est remplacé
  que par Claude, et seulement si ses repères sont intacts ; rien n'est jamais supprimé dans Outlook ; un rendez-vous avec
  d'autres invités n'est pas modifié, pour n'envoyer aucune mise à jour (C95) : sa préparation est gardée par Mon QG
  et s'ouvre par « Préparé par Claude ».
- **Trajet** : un lien gratuit, jamais de durée (C95, SEC3).
- Quand : au passage du tri (7 par jour, G58), seulement si le contenu du bloc change.

## 4. Règles de calcul

### 4.1 Ordre de la liste (TAC8, ECR1, GAR2)
1. Les éléments que Franck a placés à la main, dans son ordre ;
2. puis les retards, du plus ancien au plus récent (« en retard (n j) ») ;
3. puis les dates limites, de la plus proche à la plus lointaine ;
4. puis le reste du jour, dans l'ordre de création.
Les 3 premiers = les 3 tâches du matin (ECR1).

**DC09 (TAC12, TAC13), pour chacun des 8 jours** : l'ordre à la main (1) n'est jamais re-trié par Claude ni par un robot, jusqu'à la fin du jour où la carte est posée. Sans ordre à la main : d'abord ce qui a une heure, par heure ; puis par priorité (haute, normale, basse) ; puis par durée (la plus courte d'abord, proposé) ; priorité et durée estimées par Claude à la création ; sans estimation, les règles 2 à 4 ci-dessus. Une échéance due ou en retard reste dans les 3 premières et ne se glisse pas (GAR2, TAC15, ECR37) ; une échéance future se glisse ; à priorité égale, la plus courte d'abord (C95, décidé par le chef de projet le 09/12, modifiable par Franck).

### 4.2 Relance due (REL5, REL11)
Due 5 jours ouvrés après l'envoi ou la relance précédente. Jour ouvré = du lundi au vendredi, hors jours fériés
français (liste légale, article L3133-1 du code du travail ; Pâques calculé). Exception : « Continuer » une échéance
= J+7 (G33).

### 4.3 Avant de relancer : chercher la réponse (REL1, REL2, REL3, REL6, DON2)
Une attente est faite d'**éléments**, un par chose attendue (« X : A, B et C ») ; signer ou payer est une tâche, jamais
un élément (règle F1). Chaque élément trouvé est coché et écrit dans l'attente avec sa preuve ; l'attente est fermée
quand tous sont cochés (F3). « Lié à l'envoi » = même fil, ou même personne ou société, reçu après la date de l'envoi.
Le jour dû, avant de préparer le brouillon, dans l'ordre :
1. un mail reçu dans le même fil depuis l'envoi ;
2. un mail de la même personne, puis de la même société (même domaine, hors gmail, orange… : règle F2) ;
3. un document rangé (OneDrive, PC) portant les mots de la chose attendue, daté après l'envoi (F2) ;
4. un courrier postal rangé (avis de réception de La Poste, lettre) lié à l'envoi (raté R2). Un accusé de réception
   par mail, une promesse (« je vous l'envoie demain ») ou un texte cité ne cochent rien (F2).
Ce qu'on lit dans la réponse (règle R3) : la chose attendue → élément coché ; un accusé de réception → l'attente reste
ouverte ; une question de X → attente fermée et tâche « X demande : … » ; un doute → question F5 (§ 4.10).
Attente sur un mail resté en brouillon → tâche « Envoyer … », pas d'attente (F4). Ne pas trouver le mail envoyé ne prouve
rien : l'attente reste ouverte. Une question encore ouverte sur une attente fermée est retirée seule (F6).
Aujourd'hui le code ne pose une question que si un seul élément reste « probable » (`_fermeture.js`) ; avec plusieurs,
une question par élément, dans la file § 4.5. Le texte de la question suit le § 4.10 (20 mots au plus), au lieu du
gabarit actuel (`_fermeture.js:203`), trop long.
Réponse sûre → « Répondu », ligne « Fait seul » avec la preuve et **Annuler**. Preuve partielle → question F5,
pas de brouillon. Rien → la relance due est dans la journée ; le brouillon (Outlook, Century Gothic 12, jamais envoyé) est fait
seulement par le bouton « Préparer la relance » (C193).
Si une source n'est pas à jour, **le brouillon demandé est quand même préparé** (REL6), mais rien n'est fermé
sur « rien trouvé » (DON2), et la fiche É3 l'écrit au-dessus du bouton « Ouvrir le brouillon » :
- inventaire des documents de plus de 48 h → « Documents non vérifiés depuis le … » ;
- tri des mails en panne (§ 5) → « Mails non vérifiés depuis … ».
Le brouillon est revérifié (étapes 1 et 2) à l'ouverture de la fiche É3 : si une réponse est arrivée entre-temps, la
fiche le dit et propose **Reçu**.

### 4.4 Retard et « Un jour » (TAC4, TAC5, TAC6)
Sans date → « Un jour ». Une tâche en retard depuis plus de 7 jours calendaires (le 8e jour), sans date limite →
« Un jour », ligne « Fait seul » avec Annuler. Les relances et les échéances ne vont jamais dans « Un jour ».
30 jours dans « Un jour » (le 31e jour) → question « Je la remets dans une semaine ? », une seule fois par tâche.

### 4.5 File des questions (QUE5)
Au plus 5 par jour, toutes sources, compta comprise (elle passe par le même guichet, QA). Ordre :
1) ce qui touche aujourd'hui ou demain : rendez-vous à confirmer (GAR5), doute sur une relance due (REL3, F5) ;
2) mail envoyé dont on ne sait pas s'il attend une réponse (REL8) ; une attente qui ressemble à une autre (R2) ;
3) « Tu l'appelles ? » (REL7) ; 4) regroupements de tâches (TAC9) ; 5) rattachement d'un élément à un dossier (M5) ;
6) expéditeur rangé à la main : « je range ou je garde ? » (E7) ; 7) Un jour > 30 jours (TAC6) ; 8) dossier sans
étape (DOS4) ; 9) questions de la compta.
Les doutes de la mise en ligne (REL4) entrent au rang 1 ou 2 selon leur date et sont étalés sur plusieurs jours.
Une question du rang 1 ne peut pas être repoussée par le plafond : si 5 questions sont déjà posées, elle prend la place
de la dernière question non urgente, qui passe au lendemain. Une question en file
compte comme posée pour les critères T2 et T5.

### 4.6 Barre d'avancement d'un dossier (DOS3)
Étapes faites / étapes prévues (tâches et attentes du dossier). Sans prochaine étape (ni tâche ouverte ni attente
ouverte) : barre arrêtée et question DOS4 le 8e jour, compté depuis la dernière étape finie ou la création du dossier.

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
| Doute sur une relance due (REL3) | « Tu as déjà reçu A de X ? » + lien du mail ou document trouvé | attente « Répondu », ligne « Fait seul » avec Annuler | rien n'est préparé, la relance due reste dans la journée (C193) | non |
| Preuve partielle (F5) | « Ce mail de X du 3/12 est la réponse pour A ? » + lien | attente « Répondu » (ou l'élément A coché si l'attente en a plusieurs), « Fait seul » avec Annuler | rien n'est préparé, la relance due reste dans la journée (C193) | non |
| Après 2 relances (REL7) | « Tu appelles X pour A ? » | tâche du jour « Appeler X pour A » ; l'attente reste | rien ; l'attente reste, sans 3e brouillon | pas avant 14 jours |
| Tâches ressemblantes (TAC9, § 4.7) | « Ces deux tâches sont la même chose : … et … ? » | réunies en une (titre et date la plus proche gardés) ; l'autre effacée, « Fait seul » avec Annuler | deux tâches gardées | jamais pour cette paire |
| 30 jours dans « Un jour » (TAC6) | « Je remets T dans ta liste dans une semaine ? » | date = aujourd'hui + 7 jours | reste dans « Un jour » | non (une seule fois) |
| Dossier sans prochaine étape (DOS4) | « On ajoute une étape au dossier D ? » | tâche « Choisir la prochaine action » pour demain (DC07 : C24, DOS4) | rien | non (une fois) |

## 5. Cas particuliers

| Cas | Ce que fait Mon QG |
|---|---|
| Aucune tâche aujourd'hui | Accueil : « Rien de prévu aujourd'hui », la ligne 5 montre la semaine |
| Plus de 3 retards | Les 3 plus anciens en tête ; les autres dans « Tout voir » |
| Une relance due et une question de doute sur la même | La question et la carte de la relance ; jamais de brouillon seul (§ 4.3, C193) |
| La même personne répond sur une autre adresse | Cherché à l'étape 2 du § 4.3 (même société) ; une adresse gmail, orange… n'est pas reconnue (F2) : la relance reste dans la journée et Franck répond « Reçu » |
| La réponse est un document déposé sur un site (impots.gouv…) | Tâche « Lire / Vérifier sur X » (règle R4), attente repoussée de 5 jours ouvrés (REL11) |
| Un mail annonce un document déposé sur un extranet (syndic, agence, banque) | Tâche « Récupérer le document déposé par X » dans 3 jours ouvrés, avec le lien du site, une seule fois par mail (règle R4b) |
| Deux rendez-vous se chevauchent | Le second n'est pas posé seul : question (règle P2) |
| Rendez-vous dans moins d'1 h | Le rappel Outlook sonne (AGE2) ; l'accueil le montre en ligne 5, avant la question (É1) |
| Tri des mails en panne : un passage prévu (7 h 05, 10 h 05, 13 h 05, 16 h 05, 19 h 05 à Paris, `.github/workflows/tri-mails.yml`, heures d'hiver ; l'été, une heure plus tôt) n'a pas tourné 1 h après son heure | Ligne 5 : « Mails non lus depuis … » ; les relances dues restent quand même dans la journée, avec « Mails non vérifiés depuis … » sur la fiche (§ 4.3). La nuit, entre 19 h 05 et 7 h 05, aucun passage n'est prévu : pas d'alerte |
| PC éteint (inventaire des documents de plus de 48 h) | Aucune fermeture sur « pas de document » ; relances affichées le jour dû ; le brouillon demandé porte « Documents non vérifiés depuis … » (§ 4.3, DON2) |
| 6e question du jour | Elle attend le lendemain (QUE5) |
| Franck dicte une heure précise | Vrai rendez-vous Outlook (AGE1), rappel 1 h avant (AGE2) |

## 6. Maquettes

Toile de maquettes (privée) : https://claude.ai/artifact/D5VfLT1zJaJ6j6FueE9XAY — 6 écrans iPhone de 390 × 844 points et l'accueil sur l'ordinateur (1 280 × 860) :
É1 Accueil (cases cliquables, barre qui avance), É2 Tout voir, É3 Fiche d'une relance, É4 Question, É5 Dossiers,
É6 Ajouter. Les noms et dates sont des exemples tirés des vraies attentes du 07/12 ; aucune donnée n'est envoyée.
É7 « Fait seul » et É8 animations sont décrits ci-dessus et dessinés à l'étape 6 avec le code.

## 7. Table de passage des règles de `docs/REGLES.md` (organisation)

Les règles C1 à C18 (compta et règles générales de Claude) restent dans `REGLES.md`, sauf trois qui touchent aussi
l'organisation : C5 (un point réglé ne ressort jamais) → reprise par QUE3 ; C9 (mise en ligne par `main`) → pour la
refonte, mise en ligne par la branche `recette` (cadrage), C9 à réécrire au lot 1a ; C10 (rayer l'ancienne règle) →
appliquée par cette table. « Gardée » = reprise telle quelle.

| Règle | Verdict | Où |
|---|---|---|
| M1 tâches et dossiers seulement | gardée | GAR1 |
| M2 objectif de fin | remplacée : un dossier sans objectif de fin est une tâche ; revue du dimanche mise de côté | GAR7, G45, G10 |
| M3 dossier fini | gardée | É5 (bouton « Dossier fini ») |
| M3b fiche dossier copiée dans Notion | remplacée | G54, RET3 |
| M4 petits dossiers | gardée ; « fiche Notion archivée » caduque (copie Notion arrêtée) | GAR7, G54 |
| M5 rattachement au dossier | gardée (`_liens.js`, non touché) | TAC3 |
| M6 une seule liste « Dossiers » | remplacée par 3 groupes | G20, DOS2 |
| T1 trois états, retard visible | gardée, complétée | GAR2, TAC4, TAC5 |
| T2 titre verbe + objet, 60 caractères | gardée (`mcp.js` `ajouter_tache`, `_coeur/texte.js` ; `_titres.js` retiré par RET5, C89) | aucune exigence nouvelle |
| T3 Effacer | gardée, étendue | TAC10 (C03) |
| T4 doublons 90 % (`CERTITUDE_MIN` du juge, `juge.js:7`) | gardée, non touchée ; distincte du seuil de ressemblance de `texte.js` (TAC3) | aucune exigence nouvelle |
| T5 commentaire dans l'historique | gardée (sans copie Notion) | RET3 |
| T6 « Fait » seulement si réussi | gardée | É3 |
| R1 relance 5 jours ouvrés | gardée, fériés ajoutés | REL5, REL11 |
| R2 une attente par personne et sujet | gardée (`pont.js`, non touché) ; doute → question | § 4.5 rang 2 |
| R3 lire la réponse avant de fermer | gardée, élargie | REL1, REL2 |
| R4 réponse déposée sur un site | gardée ; délai de 7 jours aligné | REL11 |
| R4b document annoncé sur un extranet | gardée | § 5 (ligne « extranet ») |
| R5 question après 2 relances (4 choix) | remplacée par « Tu l'appelles ? » | G35, REL7 |
| R6 Continuer / Finir une échéance (J+7) | gardée | § 4.2 |
| R7 Abandonner une attente | gardée | É3 |
| R8 brouillons jamais envoyés | gardée ; « Préparer la réponse » gardé | REL6, RET2 |
| F1 à F6 fermeture sur preuve | gardées | GAR8, § 4.3, § 4.10 (F5) |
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
| E3 tâche d'un mail cochée seule | gardée côté cœur ; partie Notion caduque (G54) | aucune exigence nouvelle (`_mailtache.js`) |
| E4 rangement prudent | gardée | GAR6 |
| E5 rangement de nuit par Vercel | gardée | GAR9 |
| E6 date limite d'un mail | gardée | GAR4 |
| E7 dossier « À ranger » | gardée ; sa question « je range ou je garde ? » passe de la revue du dimanche à la file | GAR6, § 4.5 rang 6 |
| E8 pub évidente | gardée | GAR6 |
| E9 un seul tri à la fois | gardée | GAR9 |
| P1 une seule vérité, Notion copie | gardée ; copie Notion arrêtée | G54, RET3 |
| P2 rendez-vous Outlook, pas de chevauchement sans accord | gardée | GAR5, AGE1, § 5 |
| P3 seul Franck envoie, supprime, paie | gardée | SEC1 |
| P4 pas de limite muette | gardée | DON1 |
| P5 gratuit et limites techniques | gratuit remplacé par la règle des coûts ; limites techniques (12 fonctions, 60 s) gardées | G56, SEC3 |

À la signature, `docs/REGLES.md` renvoie vers cette table pour l'organisation.

## 8. Où chaque exigence est traitée

« Étape 4 » = sans écran, réglée dans les spécifications techniques. Les exigences « fait » du cahier des charges sont
gardées telles quelles (GAR, QUE1, SEC1…).

| Exigences | Où |
|---|---|
| GAR1-GAR11 | gardées (cahier des charges § 3) ; GAR2 § 4.1, GAR3 É2, GAR5 § 4.5, GAR8 § 4.3 |
| REL1, REL2, REL3, REL6 | § 4.3, § 4.10 |
| REL4 (mise en ligne : toutes les attentes revues) | § 4.5 (étalement) ; déroulé à l'étape 4 |
| REL5, REL11 | § 4.2, § 5 |
| REL7 | § 4.10 |
| REL8 | § 4.5 rang 2 ; détection à l'étape 4 |
| REL9 | É3 (Reçu) |
| REL10 (documents attendus d'un dossier → attente) | § 4.3 (éléments) ; lecture de `maj_dossier` à l'étape 4 |
| TAC1, TAC2 | É7 (TAC2) ; TAC1 à l'étape 4 (tri des mails) |
| TAC3, TAC9 | § 4.7, § 4.10 |
| TAC4, TAC5, TAC6 | § 4.4, § 4.10 |
| TAC7, TAC8 | É2, § 4.1 |
| TAC10 | É3 (Effacer) |
| QUE1-QUE6 | É4, § 4.5, § 4.10 |
| ECR1-ECR7 | É1, É2, É8, § 1 ; ECR6 : rien à l'écran |
| AGE1, AGE2 | § 5 ; AGE3 : lien « Agenda » de É1 (ouvre Calendrier de l'iPhone, Outlook sur le PC ; faisabilité à l'étape 4) ; AGE4 É1 |
| ECR21 à ECR42, TAC11 à TAC16 (DC09 ; TAC14 à TAC16 : découpe de TAC8) | É10, § 4.1 ; technique : spec technique § 15 |
| AGE6 à AGE17 (DC10) | É11 ; technique : spec technique § 15 |
| DOS1-DOS4 | É5, § 4.6, § 4.10 |
| DOS5 (le mot « dossier » partout) | tous les écrans ; renommage de l'outil et du champ à l'étape 4 |
| MAI1 | § 2 ; MAI2, MAI3 : étape 4 (§ 4.9) |
| ORA1, ORA3 | É6 |
| ORA2 (demande Siri pour Claude) | étape 4 ; É6 range aussi « pour Claude » quand la phrase le dit, comme dans G23 (déplacer, fait, pour Claude) |
| CLA1 | étape 4 (consigne du connecteur) |
| RET1-RET8 | étape 4 (retraits, sans écran) ; RET1 après AGE4 |
| DON1, DON2 | § 2, § 4.3, § 5 |
| MES1 | É3 |
| MES2, MES3 | étape 4 (compteurs de nuit, tirage mensuel) |
| MES4 (robot rouge) | ligne 5 de l'accueil, comme une alerte de donnée manquante (rang 1, É1) ; détail à l'étape 4 |
| SEC1-SEC3 | § 2, É3 (brouillon jamais envoyé ni supprimé) ; SEC2 à l'étape 4 ; SEC3 : coûts à l'étape 4 |
| IND1, IND2 (DC01) | aucun écran ne change ; les textes d'écran et de questions ne citent ni prénom, ni lieu, ni année fixe : ils viennent des réglages ou des données ; spécifications techniques § 14 |
| W1-W3 | non faites cette fois (revue du dimanche, bilan du soir, brief) : rien à l'écran |

## 9. Renvoyé à l'étape 4 (spécifications techniques)

- Le fuseau et le « jour » de Mon QG (§ 4.9), les heures du tri (MAI2, MAI3).
- Les coûts : facture Google (Gemini) et formule Supabase, lues sur les pages ouvertes une fois par Franck (SEC3).
- Ouvrir un mail précis dans Outlook de l'iPhone et l'agenda depuis Mon QG (MAI1, AGE3) : essai réel.
- La taille du texte qui suit le réglage de l'iPhone dans une appli web (`-apple-system-body`).
- Les retraits RET1 à RET8, les compteurs MES2, le tirage MES3, l'alerte MES4, la consigne CLA1, Siri (ORA2).
