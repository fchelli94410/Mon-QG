# Refonte de Mon QG — Phase 1 : fiabilité (verdict et architecture)

Date : 26/11/2026. Aucun code modifié à ce stade.

## 1. Verdict

**99 % est atteignable, mais pas sur le socle actuel.** Il faut changer le cœur des données ; l'écran seul ne suffit pas.

- **Ce qui peut être sûr à ~100 %** (règles fixes, sans IA) : pas de doublon exact, une chose faite n'est plus jamais comptée, une relance se ferme quand la réponse arrive dans le même fil, un rendez-vous n'est jamais créé deux fois, aucun rendez-vous posé sans te prévenir.
- **Ce qui ne peut pas être sûr à 99 % tout seul** (jugement de l'IA) : « ce mail attend-il une réponse ? », « ces deux phrases sont-elles la même tâche ? ». Une IA se trompe environ 5 à 10 fois sur 100. La seule façon d'arriver près de zéro erreur visible : **l'IA propose, une règle fixe écrit, et dans le doute une question Oui/Non**. Jamais de fermeture ou de fusion en silence sur un simple avis de l'IA.

## 2. Pourquoi l'outil actuel n'est pas fiable (causes trouvées dans le code)

1. **Notion est la base, et Notion n'a ni « clé unique » ni transaction.** Le code « regarde si ça existe, puis crée » ; Notion peut répondre « rien » quelques secondes après une création → doublon. Exemple réel aujourd'hui : 3 relances pour la même taxe d'habitation d'Arles.
2. **Les doublons sont devinés par des mots en commun** (2 mots communs, 1 mot du titre, même domaine de l'adresse…). Trop large (faux doublons) et trop étroit (vrais doublons ratés). Ajout depuis l'écran ou `ajouter_relance` : aucun contrôle.
3. **Plusieurs robots écrivent en même temps sans verrou** : tri des mails (cron 5 h 17, 22 h 47, GitHub toutes les 2 h, chaque mail reçu), reformulation des titres et choix de la case à chaque ouverture de l'appli, rappels. Ils se marchent dessus.
4. **Limites silencieuses** : relances lues par 100 maximum, 15 tâches-mails vérifiées, 8 échéances comptées, 300 mails scannés, etc. Au-delà, des choses réglées restent ouvertes.
5. **Réponse à un mail détectée « au hasard »** : même société ou même adresse suffit à fermer une relance (une newsletter du même domaine peut la fermer). L'identifiant exact du mail (`In-Reply-To`) n'est jamais utilisé.
6. **Mails rangés sans être lus** : un mail jugé « info » par l'IA quitte la boîte après 30 minutes (cas SNCF).
7. **Rendez-vous créés depuis des mails** avec un mot commun comme seul contrôle (exemple réel : « Live Club IA » créé depuis une notification Skool).
8. **Oral lent (40-60 s)** : chaque action = 2 à 3 allers-retours avec Gemini Live, outils lents (`ma_journee` 13-15 s), et le prompt envoie les questions à Claude alors que Claude est coupé (tour perdu + erreur).

## 3. Ce que font les meilleurs outils (sources dans la recherche)

- **Things 3** : Aujourd'hui / À venir / Un jour ; ce qui est fait part dans le Journal et n'est plus jamais compté.
- **GTD** : liste « En attente », revue hebdomadaire.
- **Superhuman, Boomerang, Front** : une relance = un minuteur attaché au fil du mail, **annulé automatiquement dès qu'une réponse arrive dans ce fil**. Délai réglable, 3 à 5 jours.
- **Microsoft Graph** : suivre les mails par « delta » (liste des changements, rien n'est raté) + alertes en direct ; identifiants immuables ; une étiquette cachée sur chaque rendez-vous créé par Mon QG pour vérifier avant de recréer.

## 4. Architecture proposée

### 4.1 Le cœur : une vraie base (Supabase/Postgres, déjà utilisée par la mémoire)

- Tables : `taches`, `relances`, `evenements`, `dossiers`, `questions`, `mails_suivis`, `journal_actions`.
- **Chaque élément a une clé unique calculée** (ex. `relance|sip-arles|th-2026`, `rdv|2026-11-27T15:00|dentiste`). La base **refuse physiquement** un second élément avec la même clé : on met à jour au lieu de recréer.
- **Un seul écrivain** : toutes les écritures (écran, oral, MCP, robots) passent par une seule fonction `enregistrer()`, avec un verrou. Plus de robots qui se marchent dessus.
- **Compteurs = calcul direct** sur « ouvert / fait / supprimé ». Une chose faite ou effacée ne peut plus être comptée.
- **Historique de chaque changement** (qui, quand, pourquoi) : on peut toujours expliquer et annuler.
- **Notion devient une copie** (lecture) mise à jour par Mon QG, pour garder tes habitudes et les outils greffés.

### 4.2 Les trois états d'une tâche

`aujourd'hui` · `date précise` · `un jour`. Après 30 jours dans « Un jour » : question « date ou poubelle ». Fini les cases 1 à 4 et les reports multiples.

### 4.3 Relances et échéances

- Relance = j'attends quelqu'un, liée au **fil exact du mail** (identifiant du mail envoyé).
- **Fermeture automatique seulement si la réponse est dans ce fil** (preuve certaine). Réponse probable par un autre mail = question Oui/Non, jamais fermeture seule.
- Sans date : J+5 après l'envoi. Le jour J : elle apparaît dans ta journée. Après 2 relances sans réponse : « on abandonne, on appelle, ou on attend ? ».
- Échéance = date butoir où tu dois agir. Vues séparées, mélangées dans « Ma journée ».

### 4.4 Mails

- Suivi des mails envoyés par **delta Graph** (rien n'est raté), toutes les 10 minutes + alerte en direct.
- L'IA juge « attend une réponse ? ». Sûr → relance créée. Doute → question Oui/Non.
- **Rangement** : seuls les mails sans intérêt connus (règles) partent seuls. Tout le reste doit avoir été **lu** avant d'être rangé. Rangement des mails réglés la nuit seulement.
- Une fois par semaine : une question par expéditeur douteux ; la réponse devient une règle permanente.

### 4.5 Agenda

- Un seul agenda : Outlook. Un événement seulement avec une heure. Sans heure = tâche.
- Chaque événement créé par Mon QG porte une étiquette cachée unique : on vérifie avant de créer, jamais deux fois.
- **Aucun rendez-vous posé depuis un mail sans ta confirmation** (question Oui/Non en haut de l'accueil).

### 4.6 Oral : « c'est fait » en trois mots

- Phrases courtes (« rdv demain 15 h ») lues par une règle fixe, **sans IA** : moins d'une seconde.
- Sinon un modèle rapide, **un seul appel**, il écrit puis répond « C'est fait. » Pas de relecture à voix haute, pas de « je comprends ».
- Réglages de l'oral : pas de reformulation, pas de répétition, vérifier avant d'écrire, agir sans demander.
- Cible : 2 à 3 secondes au lieu de 40 à 60.

### 4.7 Écrans (téléphone d'abord)

- iPhone : Aujourd'hui, Cette semaine, bouton Parler ; menu discret vers Dossiers, Échéances, En attente.
- PC : en plus Mois (points de couleur), Dossiers avec barre d'avancement et objectif de fin, métriques.

## 5. Plan de travail

1. **Cœur** : tables Supabase, clés uniques, `enregistrer()` unique, migration des données Notion (avec fusion des doublons actuels, chaque fusion douteuse = question Oui/Non).
2. **Mails et relances** : delta Graph, fermeture par fil, nouveau rangement prudent.
3. **Agenda** : étiquette unique, confirmation avant rendez-vous venant d'un mail.
4. **Oral rapide**.
5. **Écrans** : Ma journée dépouillée, Dossiers, Mois.
6. **Audit complet + tests** : chaque règle « inacceptable » de ton cahier des charges devient un test automatique qui doit passer avant chaque mise en ligne.

Les outils greffés (Mes comptes, LMNP, Gestion, FCI, Chelsy, Perso) gardent leurs fonctions actuelles (`openRelances`, jeton Outlook, tri LMNP) : elles seront branchées sur le nouveau cœur sans changer leur comportement.
