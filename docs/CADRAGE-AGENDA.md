# Mon QG organisation (agenda) — note de cadrage (étape 1 sur 10)

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 1.0 | 07/12/2026 | **validée par Franck le 07/12/2026, figée** (relue deux fois par un second agent : 1er passage 6 GRAVE, 14 MOYEN, 5 FAIBLE, 24 corrigés et 1 reporté à l'étape 2 (cas réels de relances) ; 2e passage 0 GRAVE, ses 10 remarques corrigées) | partie organisation de `docs/CAHIER-DES-CHARGES.md` (26/11) et de `docs/REGLES.md` (04/12), `docs/REFONTE-PHASE1.md` | — |

Écrite à partir de l'existant : relevé du 06/12 (OneDrive « 00 - Claude/Cadrage refonte agenda - regles, contradictions
et questions (06-12-2026).md »), inventaire du 06/12, réponses de Franck du 07/12. Aucune ligne de code dans cette étape.
Décisions : `docs/DECISIONS-AGENDA.md` (G01 à G55 et C01 à C10 ; les codes G entre parenthèses ci-dessous y renvoient). La compta et
le LMNP sont hors sujet (`docs/CADRAGE-COMPTA.md`).

---

## Synthèse d'une page (c'est elle que Franck valide)

**Le but.** Mon QG devient ton seul outil pour savoir quoi faire, ouvert toute la journée. Aujourd'hui il est
« moyen » parce qu'il n'est pas fiable. On ne recommence pas à zéro : 78 règles sur 92 sont gardées.

**Ce qui a été fait le 07/12.** Tu as répondu à 24 questions et donné 9 remarques. Les questions déjà réglées avant
ne t'ont pas été reposées. Tes tâches sont bien sauvegardées chaque nuit ; le voyant reste rouge à cause de contrôles
de la compta, que la discussion compta doit corriger.

**Ce qu'on corrige d'abord.**
1. Les relances périmées : avant de relancer, Mon QG cherche si on t'a répondu ; si oui, la relance disparaît (avec
   Annuler) ; s'il doute, il te demande.
2. Les tâches fausses : un mail ne crée une tâche que s'il vient d'une vraie personne ; plus de tâches de robots.
3. Les questions : une seule à la fois, Oui ou Non, claires.
4. L'écran : le matin, tes 3 tâches les plus importantes d'abord, seulement les dossiers en cours, dessiné d'après
   les meilleures applis.

**Ce qui change aussi.** Heure précise = vrai rendez-vous Outlook, rappel 1 h avant. Retard de plus de 7 jours =
retour dans « Un jour ». Une seule liste. Dossiers en 3 groupes avec une barre qui avance. Une animation quand tu
finis. Le micro ne coupe plus. Mails et rendez-vous s'ouvrent dans Outlook (iPhone ou PC), jamais le web. On retire
le brief, les réponses de Claude, la copie Notion, les copies dans tes brouillons et le vieux code.

**Les relances.** Mon QG repère seul tes mails qui attendent une réponse. 5 jours ouvrés après, il vérifie que
personne n'a répondu et te la rappelle dans ta journée ; il prépare le brouillon quand tu le demandes, tu l'envoies. Après 2 relances : « tu l'appelles ? ».

**Choix faits à ta place** (tu peux les changer) : Idées derrière un lien ; Métriques caché ; micro et Siri gardés ;
une tâche avec date limite reste dans ta journée ; ton ordre passe avant le retard ; « terminé » et les dates.

**Les coûts** (ta règle) : gratuit d'abord, sinon le moins cher ; si un outil payant a du sens, je te le présente et
c'est toi qui tranches (G56).

**Ce qui reste ouvert.** La revue du dimanche et le bilan du soir, quand l'appli sera fiable. La ligne
« N'oublie pas », après ton essai. Les exemples réels de relances restées à tort, à étudier au début de l'étape 2.

**Terminé =** 30 jours de suite, compté par l'outil : aucune relance périmée, aucune tâche en double ni de robot,
une question à la fois, aucun oubli, un accueil de 7 lignes au plus, aucun robot en rouge, et toi qui corriges
1 fois sur 100 au plus. **Dates visées** :
premier lot en ligne le 19/12, ta semaine de test jusqu'au 27/12, « terminé » fin février 2027.

Validation de Franck : « Validé », le 07/12/2026 (avec la règle des coûts G56).

---

## 0. Historique et existant

Mon QG organisation existe depuis début novembre 2026 : V2 en page d'accueil le 03/11 (`CLAUDE.md`), cœur Supabase
d'abord le 03/12 et guichet unique des questions le 04/12 (`docs/REGLES.md`, mémoire `d20261204-45n8hu`). Par défaut, on
garde. « Preuve » = test automatique existant dans `tests/`, toute la suite verte sur le serveur de tests le 07/12/2026
(branche `recette`, version af2c35f, celle en ligne) ; l'état réel sur les vraies données sera revérifié à l'étape 8.

| Morceau | Décision | Preuve ou raison |
|---|---|---|
| Cœur (tâches, attentes, dossiers, questions dans Supabase) | **gardé** | `tests/coeur.test.js`, `tests/schema.test.js` ; copie de nuit restaurée à l'identique (passage du 07/12, artefact `sauvegarde-47731170577`) |
| Guichet unique des questions, Oui/Non | **gardé, à resserrer** (G21) | `tests/guichet.test.js` ; Franck : « beaucoup sont stupides ou peu claires » |
| Relances 5 jours ouvrés, fermeture sur preuve F1 à F6 | **gardé, à compléter** (G33, G36) | `tests/relances.mjs` (18 cas : reconnaître un mail reçu comme réponse), `tests/fermeture-auto.test.js` ; aucun test du délai de 5 jours ouvrés : à ajouter (étape 2) ; défaut vu par Franck : relances périmées |
| Tâches depuis les mails, mails envoyés → attentes | **gardé, à resserrer** (G30, G38) | `tests/mails.test.js`, `tests/suivi.test.js` |
| Tri des mails | **gardé** | 5 fois par jour, de 7 h à 19 h, heure de Paris (6 h à 18 h UTC, `.github/workflows/tri-mails.yml:5`, depuis le 07/12 7 h 15, commit 9095476, pour les minutes gratuites) + alertes en direct à l'arrivée d'un mail (`/api/notif`) ; l'en-tête du fichier dit encore « 30 minutes » : à corriger |
| Rendez-vous lus dans les mails, rendez-vous faits | **gardé** (G41) | `tests/rdvmail.test.js`, `tests/rdvfait.test.js` |
| Doublons | **gardé, seuils à aligner sur 90 %** | `tests/doublons.test.js` ; `api/_liens.js:6-7` et `api/_coeur/texte.js:8-9` sont encore à 0,8 / 0,5 |
| Dossiers | **gardé, écran à refaire** (G19, G20, G46) | `tests/dossiers.test.js` |
| Ouverture d'un mail dans Outlook du PC | **gardé, à étendre à l'iPhone** (G55) | `tests/outlookpc.test.js`, `tests/liens.test.js` |
| Mémoire (mails, fiches, journal, fichiers, discussions) | **gardé** | `tests/memoire.test.js` |
| Oral (micro, Siri) : phrase courte sans IA, longue par un modèle rapide | **gardé, micro à corriger** (G22, G23) | `api/_coeur/oral.js:1-5` ; `public/jour.js:412-422` sans écoute continue |
| Rappels (`api/_rappels.js`) | **partie « doubles des tâches » à retirer ; partie « vrais rendez-vous » gardée et réglée sur 1 h avant** (G31, G42) | les doubles sont lus dans Notion (contraire à P1) ; les lignes 106 à 140 posent les rappels des vrais rendez-vous (veille 20 h ou 3 h avant + alarme « Dans 1 h ») |
| Copie vers Notion (`miroir.js`, `_cascade.js`, `public/dominos.js`, `_relances.js` Notion) | **à retirer après mise à l'abri** (G54) | Franck n'ouvre plus Notion |
| Brief (`brief.js` `fabriquerBrief`, outil `mon_brief`, workflow `secours-gemini`) | **à retirer ; `semaineAVenir` gardé** (G50) | brief jugé nul, arrêté le 06/12 (G03) ; `api/_coeur/api.js:271` utilise `semaineAVenir` pour la ligne « Cette semaine » de l'accueil |
| Réponses préparées par Claude (`_direct.js` partie réponses, workflow `mails-claude`) | **à retirer** (G44) | Franck ne les lit plus |
| Ancien écran (`api/items.js`, `item.js`, `batch.js`, `event.js`, `relance.js`, `_proposer.js`, `_titres.js`, `_ranger.js`, `_dicte.js`, ops mails de l'ancien écran) | **à retirer, après vérification des appels** | aucun fichier de l'écran ne les appelle (relevé C1 à C4) ; réserve du relevé : l'appel par défaut de `/api/home` est à vérifier (voir risques) ; libère des fonctions Vercel (plafond 12) |
| Coach du matin (`_dossiers.js` `questionsDuJour`, champs « Reporté au », « Question de Claude ») | **à retirer** | coupé en permanence (`_tri.js:537`), 2e porte à questions |
| Workflows `methode-franck`, `regroupement-mails`, `test-mail-claude` | **à retirer** | 0 lancement, ou dernier en novembre (relevé C9 à C11) |
| Écran Métriques | **retiré de l'écran, mesures gardées** (G08) | — |
| Revue du dimanche, bilan du soir | **mis de côté** (G10) | non utilisés tant que l'appli n'est pas fiable |

## 1. Objectif

Dans les mots de Franck (07/12) : « Si l'appli était bien, ça serait mon référent. Je l'ouvrirais tout le temps au lieu
d'aller ailleurs. » Ligne directrice (03/11, `CLAUDE.md`) : Franck fait le moins de choses possible ; l'appli et Claude
font seuls, on ne lui demande que l'indispensable.

## 2. Périmètre

**Dedans.** Tâches, attentes et relances, échéances, agenda Outlook, journée, dossiers, tri des mails, journal, mémoire,
micro et Siri, questions (guichet), consignes de Claude (outils du connecteur Mon QG pour cette partie). Le brief du matin
(retiré, G50), la revue du dimanche et le bilan du soir (mis de côté, G10) en font partie : leur sort est décidé ici.

**Dehors.** Compta, LMNP, banques, sites de factures, robots de pointage et leurs fichiers (`api/_lmnp*`, `api/_compta*`,
`api/_banque*`, `api/_sites*`, `pc/`, `robots/pointage*`, `config/lmnp.json`, `gestion.json`, `fci.json`, `chelsy.json`,
`perso.json`, `docs/*COMPTA*`, `docs/MATRICE-EXIGENCES.md`) : pilotés par la discussion compta. Les contrôles compta
branchés sur le robot « Sauvegarde de la base » (rouge à cause d'eux ; la copie elle-même réussit)
ont été signalés à la discussion compta le 07/12.

**Hors périmètre, noir sur blanc.** Mon QG n'envoie, ne supprime et ne paie rien ; les mails sont des brouillons
Outlook (Century Gothic 12) ; jamais Gmail ni Google Drive ; aucun mot de passe écrit ni montré.

## 3. Parties prenantes et rôles

| Qui | Rôle |
|---|---|
| Franck | décide, choisit quand Mon QG hésite, envoie, supprime, paie ; teste une semaine après chaque lot |
| Claude (cette discussion) | cadre, écrit, construit par lots, fait relire, met en ligne par `recette` |
| Second agent (lecture seule) | relit chaque livrable et chaque lot et essaie de le casser, jusqu'à zéro GRAVE |
| Robots (GitHub Actions, Vercel) | tri des mails toutes les 3 h + alertes en direct, nuit, sauvegarde |
| Discussion compta | seule à toucher les fichiers compta ; pousse aussi sur `recette` |

## 4. Ce que Franck fait encore à la main

Aujourd'hui : fermer des relances déjà réglées, effacer des tâches fausses, répondre à des questions inutiles, chercher
un mail dans Outlook web. Cible : seulement **choisir** (une question Oui/Non à la fois), **envoyer**, **supprimer**,
**payer**.

## 5. Définition mesurable de « terminé »

Tous en même temps, pendant 30 jours de suite, comptés par l'outil (mesures en coulisse, G08), sauf le tirage de T1,
un contrôle à part fait par Claude, dont la liste tirée et le résultat sont notés au journal. Les critères couvrent
les quatre agacements de Franck (G05). Ils sont mesurés indépendamment des règles qu'ils contrôlent : une règle ne
peut pas se noter elle-même.

| N° | Critère | Mesure |
|---|---|---|
| T1 | Aucune relance périmée (G05 c, G36) | relances fermées à la main par Franck avec le motif « déjà répondu » = 0 ; plus un tirage de 10 relances par mois vérifiées à la main par Claude contre la boîte mail : 0 écart |
| T2 | Aucune tâche en double (G05 a) | tâches effacées par Franck avec le motif « en double » = 0 ; paires ressemblantes de 50 à 90 % restées ouvertes plus de 24 h = 0 |
| T3 | Aucune tâche de robot dans la liste de Franck (G18) | tâches de source robot dans la journée = 0 |
| T4 | Questions utiles et claires (G05 b, G21) | questions affichées en même temps ≤ 1 ; reposées après réponse = 0 ; marquées « pas claire » par Franck = 0 |
| T5 | Aucun oubli (G05 c) | relance, tâche ou échéance due absente de la journée = 0 (C193 : le brouillon n'est plus préparé seul, il n'est plus compté) |
| T6 | Écran pas chargé (G05 d, G15) | 7 lignes au plus sur l'accueil, sur l'iPhone de Franck avec le texte au plus grand, sans défiler (plafond provisoire, révisable avec la maquette à l'étape 3) |
| T7 | Aucune alerte des robots de l'organisation | passages rouges = 0 pour : tri des mails, nuit de l'organisation, copie de la sauvegarde ; les contrôles compta du robot de sauvegarde sont exclus |
| T8 | Franck n'a fait que choisir, envoyer, supprimer, payer (relevé P8) | corrections de Franck avec motif (tâche fausse, doublon, relance déjà réglée, mauvais dossier) ≤ 1 pour 100 éléments créés par Mon QG |

Aujourd'hui, les motifs (« déjà répondu », « en double », « pas claire ») et les compteurs n'existent pas (relevé P8) :
ils deviennent des exigences de l'étape 2 (voir risques). Le motif ne coûte rien à Franck : un seul appui facultatif
proposé au moment d'effacer ; sans appui, l'élément compte comme « non classé » et Claude le classe au contrôle.

## 6. Contraintes

- Vercel gratuit : 100 mises en ligne par jour, 60 s par passage, 12 fonctions au plus (déjà 12). Une mise en ligne
  par lot, par `recette`.
- GitHub : 2 000 minutes par mois (d'où le tri des mails toutes les 3 h depuis le 07/12, complété par les alertes en
  direct).
- Coûts (G56) : gratuit d'abord, sinon le moins cher ; tout outil payant est présenté à Franck (prix par mois, raison,
  option gratuite) et il tranche ; rien de payant sans son accord. Facturation Google (Gemini) et formule Supabase à
  vérifier à l'étape 2.
- Outlook est le seul agenda (G31) ; l'iPhone suit l'heure de l'appareil.
- Très mauvaise vue de Franck : tout très grand, une chose par écran, gros boutons (règles du 03/11, `CLAUDE.md`).

## 7. Risques et parades

| Risque | Parade |
|---|---|
| Fermer seul une relance encore utile (G36) | ligne au journal avec « Annuler » ; doute = question, jamais fermeture |
| Les mesures de « terminé » n'existent pas encore (P8, G08) | motifs et compteurs écrits comme exigences Must à l'étape 2, testés à l'étape 5 ; « terminé » ne démarre qu'une fois les compteurs en ligne |
| Tri toutes les 3 h : une réponse arrive après le passage, la relance part quand même | vérification de G36 faite au moment de préparer le brouillon, pas seulement au tri ; alertes en direct à l'arrivée d'un mail |
| Le tri ne tourne pas la nuit (7 h à 19 h, heure de Paris), alors que Franck vit souvent en heure de Thaïlande | alertes en direct la nuit ; heures du tri revues à l'étape 4 selon le fuseau de Franck |
| L'écoute continue du micro est mal tenue par Safari sur iPhone (G22) | essai sur l'iPhone de Franck dès le lot 1 ; si Safari coupe quand même, reprise automatique de l'écoute et texte gardé |
| Couper Notion et perdre ce que Claude y lit (journal, fiches) | inventaire de chaque lecture Notion et déplacement dans le cœur avant de couper (G54) |
| Retirer du code encore appelé (raccourcis iPhone, Siri, appel par défaut de `/api/home`) | relevé des appels réels dans les journaux Vercel avant de retirer ; un test par route retirée |
| Retirer trop dans `_rappels.js` ou `brief.js` | seulement les doubles des tâches et `fabriquerBrief` / `mon_brief` ; rappels des vrais rendez-vous et `semaineAVenir` gardés, avec un test |
| Collision avec la discussion compta sur `recette` et sur les fichiers partagés (`home.js`, `sauvegarde.yml`) | fusion de `origin/main` avant chaque envoi ; aucun fichier compta touché |
| Écran redessiné moins lisible | comparatif du marché, maquette validée par Franck avant le code, test d'une semaine (G25) |
| Quota Vercel dépassé | une seule mise en ligne par lot |
| Un coût apparaît sans que Franck le sache (Gemini, Supabase, abonnement Claude) | règle G56 ; relevé des formules et des factures à l'étape 2 |

## 8. Planning (proposé)

| Étape | Livrable | Date visée |
|---|---|---|
| 1 Cadrage | cette note | validation le 08/12/2026 |
| 2 Cahier des charges | exigences numérotées (MoSCoW, source, critère chiffré, test, donnée d'entrée) ; 3 à 5 cas réels de relances restées à tort, avec leur cause | 10/12 |
| 3 Spécifications fonctionnelles | comparatif des applis du marché, maquettes des écrans, nombre de lignes de l'accueil (T6) | 12/12 |
| 4-5 Technique et plan de tests | synthèse en mots simples | 15/12 |
| 6-7 Lot 1 (Must : relances périmées, tâches fausses, questions, micro, accueil 3 tâches, compteurs de « terminé ») | code relu, tests à 0 échec | 18/12 |
| 8 Recette du lot 1 | contrôle sur les vraies données, procès-verbal signé par Franck | 19/12 |
| 9 Mise en production du lot 1 | en ligne par `recette`, note de version validée par Franck | 19/12 |
| — | test d'une semaine par Franck, puis ajustements | 20/12 → 27/12 |
| 6 à 9 Lots suivants (retraits, Notion, dossiers, animations) | même cycle : relu, recette, note de version | janvier 2027 |
| 10 Exploitation, « terminé » | 30 jours de suite verts | fin février 2027 |

## 9. Plan de rangement des anciens documents (à faire après validation)

| Document | Devient |
|---|---|
| `docs/CAHIER-DES-CHARGES.md` (26/11) | `docs/archives/`, en tête « remplacé par le cahier des charges de l'organisation » (à la validation de l'étape 2) |
| `docs/REFONTE-PHASE1.md` (26/11) | `docs/archives/`, « remplacé par `CADRAGE-AGENDA.md` » (migration terminée) |
| `docs/REGLES.md`, partie organisation | les règles reprises dans le cahier des charges de l'organisation ; la ligne de `REGLES.md` renvoie vers lui |
| `docs/CARTOGRAPHIE.md` § 2, § 4.1, § 9 | corrigés (mise en ligne par `recette`, plus de Coach) |
| Relevé et inventaire du 06/12 (OneDrive) | restent dans OneDrive comme sources, cités ici |

## 10. Glossaire

| Mot | Sens |
|---|---|
| Tâche | une chose que Franck fait lui-même ; aujourd'hui, à une date, ou « Un jour » (sans date) |
| Attente | Franck attend quelqu'un (réponse, document, paiement) ; une relance est prévue |
| Relance | rappel affiché dans la journée le jour venu ; brouillon préparé dans le fil au clic (C193), jamais envoyé seul |
| Échéance | date limite ; entre dans la journée la veille |
| Dossier | objectif à plusieurs étapes, avec une fin ; en cours, en attente, ou pas commencé |
| Guichet | la seule porte par laquelle Mon QG pose une question, une à la fois, Oui ou Non |
| Cœur | la base Supabase, seule vérité pour tâches, attentes, dossiers, questions |
| Lot | un paquet de changements relu, testé et mis en ligne d'un coup |
| Recette | branche qui relance les tests et ne met en ligne que s'ils passent ; aussi, le contrôle sur les vraies données (étape 8) |
