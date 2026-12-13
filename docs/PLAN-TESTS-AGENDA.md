# Mon QG organisation (agenda) — plan de tests et de recette (étape 5 sur 10)existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |existant (DC10, 09/12) |

| Version | Date | État | Remplace | Remplacé par |
|---|---|---|---|---|
| 0.1 | 07/12/2026 | relue par un second agent : 3 GRAVE, 15 MOYEN, 8 FAIBLE | — | v0.2 |
| 0.2 | 07/12/2026 | contre-relue : 0 GRAVE, 6 MOYEN, 7 FAIBLE | v0.1 | v0.3 |
| 0.3 | 07/12/2026 | corrections de la contre-relecture de la v0.2 | v0.2 | v1.0 |
| 1.0 | 07/12/2026 | **validé par Franck le 07/12/2026** (« Validé »), calendrier et DC03 compris ; figé | v0.3 | v1.1 |
| 1.1 | 08/12/2026 | corrections de DC07 (cahier v1.5, validée par Franck le 08/12/2026) : encadré « Corrections DC07 » ci-dessous et lignes marquées « (DC07) » ; les tests des 7 exigences nouvelles (ECR15 à ECR20, AGE5) sont dans le cahier et la matrice, et s'écrivent avec chaque lot de `docs/PLAN-V4-AGENDA.md` | v1.0 | — |
| 1.2 | 09/12/2026 | DC09 et DC10 (cahier v1.7) : § 4.4, un test pour chacune des 40 exigences nouvelles ou découpées (ECR21 à ECR42, TAC11 à TAC16, AGE6 à AGE17 ; relecture du 09/12 : une idée par exigence) ; aucun autre test ne change | v1.1 | — |

Cadre : `docs/CAHIER-DES-CHARGES-AGENDA.md` v1.1 (80 exigences, DC01 et DC02), `docs/SPECIFICATIONS-AGENDA.md` v1.1,
`docs/SPECIFICATIONS-TECHNIQUES-AGENDA.md` v1.1, `docs/CADRAGE-AGENDA.md` v1.0, tous validés par Franck le 07/12/2026.
Modèle de forme : `docs/PLAN-TESTS-COMPTA.md` (même plan de sections).

> **Corrections DC07 (cahier v1.5, 94 exigences) : elles l'emportent sur le texte ci-dessous.**
> - Calendrier (§ 7, synthèse, PO1) : remplacé selon C18 : la partie sans écran passe en ligne le 11/12/2026 à 12 h ; les
>   écrans suivent la maquette v4 validée (ECR12), en 9 lots (`docs/PLAN-V4-AGENDA.md`), sans semaine de test entre les lots.
> - ECR2 et RB-1 : l'accueil v4 **défile** ; plus de plafond de 7 lignes : on vérifie que l'anneau, les compteurs, le
>   rendez-vous et les tâches à faire sont visibles sans défiler à la taille de base, et 0 titre coupé ni tâche cachée à
>   100, 150 et 200 %. Contrastes : ceux d'ECR15 (texte et gris ≥ 7:1, bleu ≥ 4,5:1, contours ≥ 3:1), à la place de « ≥ 6,5:1 ».
> - ECR3 : prouvé par le comparatif complet du 08/12 (vérifié par le 2e agent, 0 GRAVE, DC05) et la maquette v4 validée
>   par Franck le 08/12/2026, et non plus par le comparatif du 07/12.
> - Tests à écrire pour ECR15 à ECR20 et AGE5 : colonne « Test » du cahier v1.5 et matrice. Ce document dit **comment on prouve** que chaque
exigence est tenue : par un test automatique (code) et par un contrôle sur les vraies données (recette, étape 8).
**Rien n'est deviné** : chaque affirmation cite sa source (document § ou fichier:ligne) ; une estimation de ce plan est
écrite « estimation » ; ce qui n'a pas de test faisable est un point ouvert (§ 9), jamais un test inventé.

---

## Synthèse d'une page (c'est elle que Franck signe)

**Ce qui est fait.** J'ai écrit comment vérifier chacun des 80 points.
10 points sont déjà prouvés, 2 en partie. Pour presque tous les autres, la vérification vient avant le code.
3 se vérifient à la main : les coûts, les maquettes signées, les journaux Vercel.

**Ce que tu feras.** Après chaque mise en ligne, je te guide pas à pas.
Tu touches l'iPhone, puis le PC. En tout, environ 44 minutes, en 3 fois.
Puis une semaine normale (deux si tu es absent).
Après la 2e, 30 jours sans rien faire de plus.

**Choix faits à ta place.** Les essais automatiques utilisent des personnes et des mails inventés.
Sur tes vraies données, un essai porte « [essai] ». Il est effacé ensuite.
La 2e mise en ligne garde seulement l'indispensable. Dossiers, animations et nettoyage passent à la 3e.

**Ce que tu dois décider.**
1. Le nouveau calendrier ci-dessous, avec son risque.
2. La demande de changement DC03 : ce qui va dans chaque mise en ligne.
3. Avant la 1re : ouvrir 2 pages de coûts. Sinon, me dire par écrit d'avancer quand même.

**Calendrier (remplacé par DC07, voir l'encadré).** 1re mise en ligne le **24/12** (prévue le 19/12, un samedi).
2e le **25/01** (prévue le 15/01). 3e le **03/03**, vérifiée 7 jours à part.
« Terminé » au mieux le **04/03/2027**. Fin février ne tient plus.
Risque : si mes jours ne comptaient pas les vérifications, plutôt mi-mars.
Chaque jour de retard d'une signature décale tout d'un jour.

Signature de Franck : « Validé », le 07/12/2026.

---

## 1. Niveaux de test

| Niveau | Ce qu'il prouve | Outil | Où | Quand |
|---|---|---|---|---|
| 1. Unitaire | une règle, cas par cas, bornes des deux côtés (7e et 8e jour, 30e et 31e, 0,89 et 0,90, 0,49 et 0,50, 48 h pile) | `node --test`, faux Notion et faux Outlook (`tests/faux.js:1-2`), fausse base en mémoire (`baseMemoire`, `api/_coeur/base.js`, utilisée par `tests/navigateur.test.js:9`) | `tests/*.test.js` | chaque changement |
| 2. Intégration | une chaîne complète sans réseau : mail envoyé → attente → recherche de la réponse → brouillon ou question → guichet → écran | idem, plusieurs modules ensemble (modèle : `tests/fermeture-auto.test.js:144`) | `tests/*.test.js` | chaque changement |
| 3. Écrans iPhone **et** ordinateur | l'écran s'ouvre, affiche les bonnes lignes, ne plante pas ; responsive décidé en G57 (`docs/DECISIONS-AGENDA.md:74`) | Chromium (Playwright) avec le vrai code de `public/` et la fausse base (modèle : `tests/navigateur.test.js:1-3`), à **390 × 844** (iPhone), **999 × 860** et **1 000 × 860** (bascule en deux colonnes, spec É9), **1 280 × 860** (ordinateur), spec technique § 7. Chromium n'imite la taille de texte de l'iPhone qu'en changeant la police de la page (approximation) : la preuve sur l'iPhone est RB-1 et RB-2 (§ 5) | `tests/orga-ecran.test.js` (nouveau) | chaque changement ; **échoue** (ne saute pas) si Chromium manque pendant les tests avant mise en ligne (§ 6, PO7) |
| 4. Robots | les fichiers des robots disent ce qu'ils font (horaires, nombre de passages, alerte en cas d'échec) ; passages verts réels | lecture des `.github/workflows/*.yml` ; journal des passages GitHub | `tests/orga-robots.test.js` (nouveau) | chaque changement ; chaque jour (MES4) |
| 5. Documents | la matrice exigence → code → test est complète et juste | `tests/matrice-agenda.test.js` (nouveau, règle RA-4) | `tests/` | chaque changement |
| 6. Recette sur vraies données | le tout, avec Franck, sur ses vrais mails, attentes et tâches ; ce qui est créé pour l'essai porte « [essai] » et est nettoyé | scénario du § 5 | iPhone et PC de Franck, Mon QG en ligne | après chaque mise en ligne (étape 8) |

Fuseaux : la suite tourne sous `TZ=Europe/Paris` (aujourd'hui, `package.json`, script `test`) **et** sous le fuseau de
l'utilisateur, clé `fuseau` de `config/organisation.json` (spec technique § 14, à ajouter par DC03, PO2 ; pour Franck, l'heure de Thaïlande, spec technique § 3) ; aucun test
n'écrit ce fuseau en dur. Le jeu « autre personne » (IND2) utilise un fuseau neutre, `America/New_York` (PO6).

## 2. Règles de test

| N° | Règle | Source |
|---|---|---|
| RA-1 | **Aucune vraie donnée dans les nouveaux tests** : personnes, sociétés, adresses, montants et mails inventés. Les vrais mails et papiers de Franck servent seulement à la recette (§ 5). | cahier IND1 (« les vrais papiers et mails de Franck servent seulement à tester, jamais à écrire le code ») ; consigne de l'étape 5 |
| RA-2 | **Jeu « autre personne »** (IND2) : réglages vides (`config/organisation.exemple.json`), une autre année (horloge simulée en 2031), un autre fuseau (`America/New_York`), les mails et attentes d'une personne inventée. Les règles qui dépendent d'une date (jours fériés, Pâques, « Un jour ») sont testées sur deux années. | cahier IND2 ; spec technique § 14 |
| RA-3 | **Le test de détection IND1 est écrit en premier au lot 1a**, avant toute ligne de code : `tests/independance.test.js`. Juste avant lui, `config/organisation.json` est créé, provisoire, avec seulement les valeurs que le test doit chercher (spec technique § 14 : les valeurs sont « lues dans les réglages et les données de test », jamais écrites dans le test). L'exception est **figée au relevé complet** fait par outil au lot 1a (au moins les 209 lignes du relevé partiel du 07/12 ; la relecture signale environ 430 lignes citées par le skill sur un autre périmètre) ; ensuite elle ne peut que rétrécir ; chaque famille corrigée (1 prénom et noms, 2 sociétés, lieux et fournisseurs, 3 années, 4 adresses mail) retire ses lignes. | cahier IND1 et § 5 ; spec technique § 14 |
| RA-4 | **Une matrice pour l'organisation** : nouveau fichier `docs/MATRICE-EXIGENCES-AGENDA.md`, **créé à l'étape 6** (pas maintenant), une ligne par exigence : n°, fichier de code, test, état (`fait`, `partiel`, `à faire`). Vérifiée par `tests/matrice-agenda.test.js` : les 80 n° du cahier y sont chacun une fois, chaque fichier cité existe, une exigence `fait` a un test qui existe. Fichier séparé de `docs/MATRICE-EXIGENCES.md` et de `tests/matrice.test.js` (compta, hors périmètre). | consigne de l'étape 5 ; modèle `tests/matrice.test.js:1` |
| RA-5 | **0 échec avant toute mise en ligne**, par la branche `recette` seulement : les tests avant mise en ligne (`.github/workflows/recette.yml:22-27`, `npm ci` puis `npm test`) ne mettent en ligne que si tout passe ; jamais d'envoi sur `main` (`tests/plan-tests.test.js:18-24`). | spec technique § 1 et § 12 |
| RA-6 | **Interdits bloqués par un test, pas par un texte**, étendus **au début du lot 1a**, avec RA-3 : 1) aucun envoi de mail (le bouton « Envoyer » est parti avec RET2 le 09/12, C84 : la liste des envois est vide) ; 2) aucune suppression hors de la liste fermée P3 + G59 (5 lignes, spec technique § 10, `docs/DECISIONS-AGENDA.md:76`), exceptions techniques nommées dans le test (verrou, ménage de la mémoire, abonnements, envoi interrompu, déconnexion) ; 3) aucun paiement (`tests/interdits.test.js:36`) ; 4) jamais Gmail ni Google Drive (aucune adresse `gmail.googleapis.com` ni `googleapis.com/drive` dans `api/`, `robots/`, `scripts/` au 07/12, recherche faite). | cahier SEC1, SEC2 ; spec technique § 10 |
| RA-7 | Une exigence `à faire` ou `partiel` reçoit son test **avant** son code : le test échoue d'abord, puis passe. Jamais un test sauté ou affaibli pour passer au vert ; un ancien test qui vérifie une règle remplacée est **remplacé** dans le même changement que le code (PO12). | modèle `docs/PLAN-TESTS-COMPTA.md` § 2 (RT-1, RT-2) |
| RA-8 | Chaque raté réel devient un test : R1 (bail rangé), R2 (avis de réception La Poste), R3 (brouillon hors sujet après un « Non »), R4 (mail envoyé non suivi) sont rejoués **en données inventées** (REL1, REL6, REL8). | cahier § 3 |
| RA-9 | Nouveaux fichiers de test de moins de 700 lignes ; aucun fichier compta touché. | `tests/garde-fous.test.js:83` ; cadrage § 2 |

## 3. Critères d'entrée et de sortie : deux portes par lot

**Porte 1 — avant la mise en ligne** (rien ne part en ligne sans elle) :
- tests avant mise en ligne : **0 échec**, sous les deux fuseaux, tests d'écran compris (pas sautés) ;
- relecture par le second agent jusqu'à zéro GRAVE, puis signature de Franck ;
- **lot 1a seulement** : RA-1 (coûts lus, SEC3, DC02) ; **plan B** si Franck ne peut toujours pas se connecter :
  mise en ligne sans coût lu, aucun outil payant ajouté, et accord écrit de Franck noté au journal ;
- **lot 1a seulement** : essai à blanc de la migration (spec technique § 2.1, étape 4 : rapport seul, rien écrit) et
  copie de la base de moins de 26 h (étape 1).

**Porte 2 — après la mise en ligne** : les gestes de recette du lot (§ 5) et le procès-verbal signé
(`docs/PV-RECETTE-AGENDA-<lot>.md`, à créer à l'étape 8). **PV non signé = retour arrière du point en cause, et le lot
suivant ne démarre pas.**

| Moment | Entrée | Sortie |
|---|---|---|
| Lot 1a | ce plan validé ; `config/organisation.json` provisoire, puis `tests/independance.test.js` et les interdits (RA-6) écrits **en premier** ; tests du lot écrits et rouges | porte 1 ; exception IND1 pas plus longue qu'au relevé complet ; matrice à jour ; porte 2 (RA-2 à RA-8) |
| Lot 1b | lot 1a en ligne, PV 1a signé, **semaine de test du lot 1a finie**, retours de Franck écrits comme exigences ou corrections | porte 1 ; en plus : tests d'écran verts à 390, 999, 1 000 et 1 280 px ; 8 compteurs T1 à T8 calculés (MES2) ; porte 2 (RB) |
| Lot 2 | lot 1b en ligne, PV 1b signé, semaine de test du lot 1b finie | porte 1 ; porte 2 (RC) |
| Tests automatiques (étape 7) | tous les lots Must livrés | 0 échec ; toutes les exigences Must à `fait` dans la matrice |
| « Terminé » (étape 10) | semaine de test du lot 1b finie, compteurs en ligne (cadrage § 7 : « terminé » ne démarre qu'une fois les compteurs en ligne) | T1 à T8 verts 30 jours de suite (cadrage § 5) ; tirage mensuel T1 au journal ; PV final |

## 4. Un test par exigence (les 80)

Colonnes : **N°** · **Test** (fichier proposé : ce qu'il vérifie, avec le chiffre du critère du cahier) · **Type**
(U unitaire, I intégration, E écran navigateur iPhone + ordinateur, Rb robot, D revue de document, R recette réelle) ·
**Existant** (fichier:ligne) **ou à écrire**. W1 à W3 sont hors champ (cahier § 4.14) : aucun test.

### 4.1 Lot 1a (relances, questions, micro, garde-fous)

| N° | Test | Type | Existant ou à écrire |
|---|---|---|---|
| IND1 | `tests/independance.test.js` : 0 valeur de l'utilisateur (lue dans `config/organisation.json` et les données de test) dans les fichiers de l'organisation (spec technique § 1, hors tests et réglages), casse respectée, hors exception figée au relevé complet qui ne fait que rétrécir ; aucun texte d'écran avec une année fixe ; compte par famille 1 à 4 | U | écrit (lot 1a) ; exception 61 → 22 lignes et plafonds 2 / 18 / 2 / 0 le 09/12 (C88) ; non-régression des motifs sortis vers config/ : `tests/ind1-non-regression.test.js` ; les 22 lignes restantes servent la compta ou le garde-fou de Claude Code |
| SEC1 | `tests/interdits.test.js` étendu (RA-6) : aucun envoi (liste vide depuis RET2, C84) ; 0 `DELETE` vers Outlook ou OneDrive et 0 déplacement vers `deleteditems` hors des 5 lignes P3 + G59 | U | **existant** `tests/interdits.test.js:25-34` (envoi), `:36` (paiement) ; extension des suppressions à écrire |
| SEC2 | `tests/interdits.test.js` étendu (effort compté au lot 1a, § 7) : test écrit **au lot 1a** pour 0 appel Gmail ni Google Drive ; test écrit **au lot 1b** pour 0 secret (motifs de clés, `password=`) dans le dépôt, et 0 secret **montré à l'écran** (textes rendus par `tests/orga-ecran.test.js`) | U + E | partiel : `tests/interdits.test.js:41` (impots.gouv et FranceConnect seulement) ; à écrire |
| REL1 | `tests/relances-recherche.test.js` : 10 cas en données inventées : même fil ; même personne, autre fil ; autre adresse de la même société ; adresse gmail ou orange non reconnue ; document rangé daté après l'envoi ; document plus vieux que l'envoi ; courrier rangé (avis de réception, R2) ; accusé de réception par mail ; promesse ; rien → **10 bons**, dans l'ordre des 4 étapes du § 4.3 de la spec, sur `elements` | U | partiel : `tests/relances.mjs:5-34` (18 cas : un mail reconnu comme réponse), `tests/fermeture-auto.test.js:42` (document), `:50` (même société), `:69` (accusé), `:76` (promesse) ; à écrire : courrier, ordre, `elements` |
| REL2 | `tests/relances-fermeture.test.js` : réponse sûre → « Répondu », une ligne `qg_historique` « Fait seul » avec la preuve, et **« Annuler » dès le lot 1a** (au minimum la ligne au journal avec Annuler, cadrage § 7 ; DC03) qui rouvre l'attente et retire la preuve ; **100 %** des fermetures du jeu ont ligne, preuve et Annuler | I + E | partiel : `tests/fermeture-auto.test.js:144` (preuves écrites) ; à écrire : ligne « Fait seul », Annuler |
| REL3 | même fichier : doute ou preuve partielle → une question au guichet, **0 fermeture** ; texte retenu : celui de la spec § 4.10 (« Tu as déjà reçu A de X ? » + lien), et non le gabarit actuel de `api/_fermeture.js:203` (choix signalé : la spec est plus récente et validée) | U | partiel : `tests/fermeture-auto.test.js:119`, `tests/coeur.test.js:172` ; à écrire : texte du § 4.10 |
| REL4 | `tests/relances-mise-en-ligne.test.js` : 30 attentes inventées, **100 %** passent par REL1, résultat au journal ; doutes au rang 1 ou 2, étalés (5 par jour) ; sans drapeau `migration-elements`, une attente à `elements` vide est sautée ; migration § 2.1 : essai à blanc (rapport seul), paquets de 20, relance sans dégât, comparaison avant / après, retour arrière | I | écrit (C86, 09/12) |
| REL5 | `tests/jours-ouvres.test.js` : `joursOuvres` sur **5 cas** (envoi un vendredi ; un samedi ; veille du 1er mai ; lundi de Pâques calculé ; par-dessus le 25/12) → 5 bons, sur deux années (RA-2) | U | partiel : `tests/coeur.test.js:190`, `tests/claude.test.js:67` (sans férié) ; à écrire |
| REL6 | `tests/relances-brouillon.test.js` : 20 attentes inventées sur 10 jours simulés : relance due non préparée = **0** ; brouillon sans relance due = **0** ; doute → 0 brouillon tant que la question est ouverte ; **« Non » à la question de doute → brouillon de cette attente seulement, 0 brouillon pour une autre attente** (spec § 4.10 ; R3 : jamais de brouillon hors sujet) ; source pas à jour → brouillon quand même et « Documents non vérifiés depuis … » (spec § 4.3) ; brouillon jamais envoyé | I (faux Outlook) | partiel : `tests/coeur.test.js:1145` (brouillon dans le fil) ; à écrire. `tests/dossiers.test.js:66` (« Non » = aucun brouillon, ancien Coach) contredit la spec § 4.10 : **à remplacer**, pas à réutiliser (PO12) |
| REL9 | `tests/recu-unique.test.js` : le bouton « Reçu », la réponse trouvée et l'outil Claude appellent **une seule** fonction (lecture du code) et donnent le même état final | U | écrit (C86, 09/12) |
| QUE1 | `tests/guichet.test.js` (non-régression) : questions affichées **≤ 1** ; aucun module n'écrit une question hors du guichet | U | **existant** `tests/guichet.test.js:25`, `:179` |
| QUE2 | `tests/questions-forme.test.js` : les **6 modèles** de la spec § 4.10 (F5 comprise) rendus avec des données inventées : Oui / Non, **≤ 20 mots**, 0 abréviation, Non sans effet destructeur → **100 %** | U | partiel : `tests/guichet.test.js:359` (Oui / Non), `tests/coeur.test.js:1230` (mots simples) ; à écrire : 20 mots, abréviations |
| QUE3 | `tests/guichet.test.js` étendu : **0** question reposée après réponse, pour chaque `source` (relances, tâches, dossiers, compta), même après un nouveau passage du tri | U | partiel : `tests/guichet.test.js:215`, `tests/coeur.test.js:62` ; à écrire : par source |
| QUE4 | `tests/questions-forme.test.js` + `tests/orga-ecran.test.js` : bouton « pas claire » sur la question (56 pt au moins), sur l'écran actuel au lot 1a ; réponse `pas claire`, statut `repondue`, comptée par MES2 | U + E | à écrire |
| QUE5 | `tests/questions-file.test.js` : 8 questions de rangs différents le même jour de Paris → **5** posées, 3 le lendemain dans l'ordre du § 4.5 ; un rang 1 en 6e prend la place de la dernière non urgente ; même résultat sous le fuseau du réglage | U | partiel : `tests/dossiers.test.js:39` (ancien Coach, 5 au plus) ; à écrire |
| ORA1 | `tests/micro.test.js` (navigateur, faux `webkitSpeechRecognition` qui s'arrête après 5 s de pause) : écoute relancée seule tant que « Fini » n'est pas touché, texte gardé : **0 mot perdu** ; Entrée ne valide pas une dictée (spec É9) ; puis essai réel iPhone et PC (§ 5, RA-3, RA-4). Écrit le 08/12 sans navigateur (Chromium absent du poste) : la logique du micro est un module pur, `public/micro.js`, chargé tel quel par le test en Node avec le faux Safari | E + R | écrit (Node) ; R à faire |
| MAI2 | `tests/orga-robots.test.js` : l'en-tête de `tri-mails.yml` dit les mêmes heures que sa ligne `cron` (plus de « 30 minutes » ni « 7 h à 23 h ») | Rb | à écrire |
| MAI3 | même fichier : décision écrite (G58, `docs/DECISIONS-AGENDA.md:75`) ; `tri-mails.yml` = `5 0-18/3 * * *`, `memoire.yml` = `7 0-21/3 * * *` (spec technique § 3) ; heures prévues lues dans `config/organisation.json` | Rb + D | à écrire |
| SEC3 | revue, porte 1 du lot 1a (DC02) : Franck ouvre la facturation Google et Supabase, Claude note les coûts au journal ; **0 €** de plus sans accord écrit ; plan B du § 3 | R | pas de test automatique possible (PO8) |

### 4.2 Lot 1b (tâches, accueil, données manquantes, mesures, appli indépendante)

| N° | Test | Type | Existant ou à écrire |
|---|---|---|---|
| TAC1 | `tests/mail-tache.test.js` : 20 mails inventés (noreply, notification, lien de désabonnement, robot connu des réglages, vraies personnes) → tâche seulement pour une vraie personne, **20 bons** ; recette : **≤ 1** tâche fausse sur les 100 derniers mails réels | U + R | partiel : `tests/nuit.mjs:5-11` (no-reply, envoi en masse), `tests/claude.test.js:88`, `tests/mails.test.js:126` ; à écrire |
| TAC2 | `tests/taches-robots.test.js` : tâche `source = 'robot'` → **0** dans la journée et la liste ; **100 %** dans le journal technique (`qg_etat` `journal-technique`) | U | écrit (C85, 09/12) : `tests/taches-robots.test.js` « TAC2 (cahier) » : 20 tâches de robots par les 3 entrées → 0 dans l'accueil (Faites compris), Tout voir, la liste de Claude ; 20 sur 20 au journal technique ; 200 lignes au plus |
| TAC3 | `tests/doublons-taches.test.js` : seuil « même tâche » de `api/_coeur/texte.js` = 0,90 ; paire à **0,90 → 1 tâche** ; à **0,89 → 2 tâches et une question** ; **0** paire ≥ 90 % ouverte ; `api/_liens.js` inchangé | U | partiel : `tests/coeur.test.js:16`, `:25`, `:298` ; à écrire (le test cité par le cahier ne convient pas : PO5) |
| TAC7 | `tests/orga-liste.test.js` : tâches du jour, retards, échéances de la veille et relances dues dans **une seule** liste rendue | U + E | à écrire |
| TAC8 | même fichier : **3 cas** (ordre à la main ; retards du plus ancien ; dates limites de la plus proche) → 3 bons ; une seule fonction pour l'écran et pour Claude | U | partiel : `tests/coeur.test.js:314` (ordre à la main gardé) ; à écrire |
| TAC9 | `tests/doublons-taches.test.js` : paire à **0,50 → une question** (rang 4) au passage du soir ; à **0,49 → deux tâches, pas de question** ; paires de 50 à 90 % ouvertes **plus de 24 h** sans question = **0** ; une question à la fois | U | écrit (C85, 09/12) : `tests/doublons-taches.test.js` « TAC9 (cahier) » ; le délai de 24 h est remplacé par C22 (3 questions au plus par soir, jamais sans avis du juge) ; mêmes mots sans nombres, dates ni lettres isolées (« Facture EDF 2025 » / « 2026 », « lot 12 » / « lot 14 », « loyer 1 » à « 6 ») : 0 fusion, 0 question ; juge en panne à la création = tâche créée ; clé de question sans perte |
| ECR1 | `tests/orga-ecran.test.js` (Chromium, fausse base, 390 × 844) : les 3 lignes de tâches de l'accueil = les **3 premières** de l'ordre TAC8 | E | à écrire |
| ECR2 | (DC07 : remplacé, voir l'encadré) même fichier : accueil **≤ 7 lignes** sans défiler à 390 × 844, police de la page réglée pour la taille normale, la plus grande normale et une taille « accessibilité » (repli à 5 lignes, rien caché) — approximation de Chromium ; à 999 px une colonne, à 1 000 px deux colonnes (G57, É9), Tab, Entrée, Échap ; contrastes **≥ 6,5:1** ; preuve sur l'iPhone : RB-1, RB-2 | E + R | à écrire |
| DON1 | `tests/donnees-manquantes.test.js` : **4 pannes** simulées (mails D1, base D3, agenda D4, robots D6) → 4 messages justes ; jamais une liste vide ni un faux zéro | I + E | **existant** (C90, 09/12) : `tests/don1-ecrans.test.js` (4 pannes + 1 robot rouge dans « À savoir », n = pannes + alertes, 0 rouge ; Tout voir et J’attends ; D3 entièrement illisible = Réessayer sur chaque page v4), `tests/donnees-manquantes.test.js` (messages du serveur) |
| MES1 | `tests/raisons.test.js` + écran : après Effacer, Abandonner, Reçu ou Fait sur un élément de Mon QG : **1 appui au plus**, jamais obligatoire, disparaît après 10 s ; les **5 raisons** du cahier : déjà répondu, en double, tâche fausse, pas claire, mauvais dossier (par type, spec É3) ; sans appui = « non classé » ; ligne `qg_historique` action `raison` | U + E | à écrire |
| MES2 | `tests/mesures.test.js` : sur 31 jours inventés, les **8 compteurs** T1 à T8 calculés chaque nuit (`mesures:<jour>`), gardés 30 jours glissants (le 31e efface le 1er), lisibles par l'outil Claude | U | écrit ; T6 (C93) : `tests/t6-ecran.test.js` (comptage pur, cadres / calques / clip-path = cachée, au navigateur si Playwright est là, jamais un faux vert, lecture pure, rangé 30 jours), mesuré la nuit par le job ecran-t6 de memoire.yml ; reste : 1re vraie nuit |
| MES3 | même fichier : le 1er du mois, tirage de **10** relances fermées, liste au journal, **1** tirage par mois ; la vérification contre la boîte mail est faite par Claude (§ 5) | U + R | à écrire |
| MES4 | `tests/orga-robots.test.js` : `tri-mails.yml` appelle `op=garde quoi=alerte` en cas d'échec, comme `memoire.yml:44` ; alerte en ligne 5 de l'accueil le jour même ; aucun jeton de la compta ; `sauvegarde.yml` non modifié | Rb + U | écrit (C86, 09/12) |
| IND2 | `tests/ind2-autre-personne.test.js` (jeu inventé `tests/donnees/ind2-autre-personne.json`) : réglages de l'organisation vides, profil d'une autre personne, horloge à l'année du jour + 5 (2031 en 2026), fuseau `America/New_York`, ses mails, attentes, tâches et rendez-vous → journée, relances, réponse reçue, fermeture d'une attente, semaine, brouillon et années des écrans tournent **sans erreur** et n'affichent **rien** de Franck ni l'année réelle ; Pâques et fériés sur deux années ; complété par `tests/autre-personne.test.js` (T13 : modules chargés avec des réglages neutres) ; sous Windows, jonction au lieu d'un lien symbolique | I | écrit (09/12, C88) |

### 4.3 Le reste : lot 2, et les exigences déjà faites (non-régression à chaque lot)

| N° | Test | Type | Existant ou à écrire |
|---|---|---|---|
| GAR1 | cœur, seule vérité : tests verts | U | **existant** `tests/coeur.test.js:513` (Claude et l'oral passent par le cœur), `tests/schema.test.js:20` |
| GAR2 | `tests/orga-liste.test.js` : tâche due ou en retard **en tête** de la journée, avec « en retard de N j » (texte de l'écran, `public/jour.js:79`) | U + E | écrit (C85, 09/12) : `tests/orga-liste.test.js` « GAR2 » : en tête (calcul, accueil v4, liste de Claude) et « En retard de N jours » (`public/accueil.js` sousLigne ; « Depuis N jours » dans la section En retard) |
| GAR3 | échéance la veille, « demain dernier délai » | U | **existant** `tests/coeur.test.js:384` |
| GAR4 | date limite lue dans un mail → échéance et tâche | U | **existant** `tests/claude.test.js:111`, `:121` |
| GAR5 | rendez-vous confirmé par mail posé seul avec « Annuler », sinon question | U | **existant** `tests/coeur.test.js:620`, `tests/rdvmail.test.js:8-79` |
| GAR6 | pub rangée dans « Sans intérêt », factures gardées ; mail réglé sorti | U | **existant** `tests/coeur.test.js:231`, `:774`, `tests/memoire.test.js:27` |
| GAR7 | `tests/orga-dossiers.test.js` : **2 cas** (sans objectif de fin → tâche ; avec → dossier) → 2 bons | U | écrit (C85, 09/12) : `tests/orga-dossiers.test.js` « GAR7 » : maj_dossier sans objectif → tâche sans date ; avec → dossier et objectif |
| GAR8 | fermeture seulement sur preuve F1 à F6 | U | **existant** `tests/fermeture-auto.test.js:24-144` |
| GAR9 | tri des mails **7 passages** par jour (MAI3, `5 0-18/3`, G58) + alerte à l'arrivée d'un mail ; coupure à 60 s ; `tests/orga-robots.test.js` compte les heures de la ligne `cron` = **7** | U + Rb | **existant** `tests/gar9-tri-rythme.test.js` (C90, 09/12 : 7 passages, robot = réglages, heures de Paris et de Thaïlande ; abonnement Outlook vers /api/notif et tri en direct), `tests/tri-budget.test.js:11` (coupure) ; reste à la recette : passages verts de `tri-mails.yml` 7 jours de suite |
| GAR10 | mémoire (mails, fiches, journal, fichiers, discussions) | U | **existant** `tests/memoire.test.js:9-163` |
| GAR11 | copie de nuit restaurable à l'identique | U + R | **existant** `tests/restauration.test.js:62` ; passage de nuit du robot de sauvegarde |
| REL7 | `tests/relances-brouillon.test.js` : après 2 relances sans réponse → « Tu appelles X pour A ? » (rang 3) ; **0** troisième brouillon ; pas reposée avant 14 jours (13e jour non, 15e oui) | U | partiel : `tests/coeur.test.js:201`, `:255` (ancienne question à 4 choix, R5 remplacée) ; à écrire |
| REL8 | `tests/envois-attente.test.js` : 20 mails envoyés inventés (dont R4) → attente si sûr, question rang 2 sinon, 0 doublon ; recette : **≤ 1** erreur sur les 100 derniers mails envoyés réels | U + R | partiel : `tests/coeur.test.js:598`, `:721` ; à écrire (le test cité par le cahier ne convient pas : PO5) |
| REL10 | `tests/migration-elements.test.js` : documents attendus d'un dossier (`maj_dossier`) → une attente par dossier, un élément par document ; **0** document attendu hors attente | I | à écrire |
| REL11 | `tests/jours-ouvres.test.js` (lecture du code) : **0** délai de 7 jours restant dans `api/_tri_envois.js`, `api/mcp.js`, `api/_coeur/sites.js`, sauf « Continuer » une échéance (J+7) | U | partiel : `tests/coeur.test.js:1174` (exception J+7) ; à écrire |
| TAC4 | `tests/orga-liste.test.js` : **5 cas** (7e jour de retard : reste ; 8e : « Un jour » ; avec date limite : reste ; relance : jamais ; Annuler : revient) → 5 bons, une ligne au journal chacun | U | à écrire |
| TAC5 | même fichier : **0** tâche sans date dans la journée | U | partiel : `tests/coeur.test.js:146` ; à écrire |
| TAC6 | même fichier : question le **31e** jour (pas le 30e), une seule fois ; rien jeté | U | partiel : `tests/coeur.test.js:156`, `:1034` (ancienne revue du dimanche) ; à écrire |
| TAC10 | même fichier (lecture du code) : **0** « abandon » côté tâches (`modifier_tache`, `api/_outils_aides.js`, `api/_outils_dossiers.js`) ; « Effacer » marche | U | à écrire |
| QUE6 | `tests/questions-forme.test.js` : une question qui parle d'un mail ou d'un document a son lien dans `contexte` (lien vers l'appli Outlook, jamais le web) → **100 %** | U | partiel : `tests/coeur.test.js:454`, `:1244` (preuve citée) ; à écrire |
| ECR3 | (DC07 : comparatif du 08/12 et maquette v4 validée le 08/12/2026, voir l'encadré) revue : comparatif de 6 applis et maquettes signés par Franck (« accord », 07/12, `docs/SPECIFICATIONS-AGENDA.md` § 1, § 6, l. 49) ; la maquette ne dessine pas É7 ni É8 (spec § 6 : dessinés à l'étape 6 avec le code) | D | preuve existante, pas de test automatique (PO8) |
| ECR4 | `tests/orga-ecran.test.js` : animations **< 1 s** (durées CSS lues), jamais bloquantes, coupées sous `prefers-reduced-motion`, sans son | E | à écrire |
| ECR5 | même fichier : **0** idée sur l'accueil ; lien « Idées » dans « Tout voir » | E | à écrire |
| ECR6 | même fichier : **0** lien « Métriques » à l'écran ; les compteurs MES2 restent calculés | E | à écrire |
| ECR7 | même fichier : un seul réglage éteint « N'oublie pas » ; allumée, elle n'ajoute aucune ligne à l'accueil | E | à écrire |
| AGE1 | `tests/agenda-orga.test.js` : heure précise → rendez-vous Outlook (faux Graph) dans **100 %** de 10 cas ; heure dictée à l'heure de l'appareil (fuseau du réglage) convertie juste (spec technique § 3, PO10) | U | partiel : `tests/coeur.test.js:221`, `:271` ; à écrire |
| AGE2 | même fichier : **un seul** rappel, **60 min** avant (`reminderMinutesBeforeStart: 60`) ; aucun rappel pour une tâche | U | partiel : `tests/coeur.test.js:117-127` et `tests/mails.test.js:119` vérifient l'ancien rappel : **à remplacer** (PO12) ; à écrire |
| AGE3 | `tests/orga-ecran.test.js` : lien « Agenda » = `calshow:` sur iPhone, `outlook:` sur PC, avec replis ; **2 cas** → 2 bons ; puis essais réels iPhone et PC (§ 5, RC-6) | E + R | écrit (09/12, C92) : `tests/age3-appareil.test.js` (2 cas iPhone et PC, replis `outlook:calendar` et `ms-outlook://`, même choix d'appareil que les mails, page Agenda 0 oubli sur 5 cas, D4 absente) et `tests/ecrans-age3.mjs` (Chromium, iPhone et PC émulés) ; reste la recette RC-6 |
| AGE4 | `tests/agenda-orga.test.js` : champ `semaine` de l'accueil (`api/_coeur/api.js:271`) testé sans `fabriquerBrief`, **avant** RET1 | U | écrit : `tests/agenda-accueil.test.js` (champ `semaine` de la vue jour, et `semaineAVenir` seule, 09/12, C81) ; le test par le brief (`tests/coeur.test.js`) est retiré avec RET1 |
| DOS1 | `tests/orga-dossiers.test.js` : **0** dossier en attente ou pas commencé sur l'accueil | U + E | à écrire (le test cité par le cahier ne convient pas : PO5) |
| DOS2 | même fichier : 3 groupes, chaque dossier dans **un seul** (tâche + attente → « En cours ») ; sur l'ordinateur, « En cours » dans la colonne de droite (É9) | U + E | partiel : `tests/coeur.test.js:547` (une seule liste) ; à écrire |
| DOS3 | même fichier : barre = étapes faites / étapes, **4 cas** (0, 1 sur 3, 1 sur 2, tout fait) | U | à écrire |
| DOS4 | même fichier : question le **8e** jour (pas le 7e), une fois | U | à écrire |
| DOS5 | lecture du code et des écrans : **0** « projet » ni « sujet » visible ou dans les noms d'outils ; alias `mes_projets` gardé 30 jours | U | à écrire |
| MAI1 | `tests/liens-outlook.test.js` : **0** lien Outlook web à l'écran ; iPhone `ms-outlook://…restID=…`, repli `ms-outlook://` ; PC `outlook:` ; puis essai réel (§ 5, RA-6) | U + E + R | partiel : `tests/outlookpc.test.js:15`, `:47`, `tests/liens.test.js` ; à écrire |
| ORA2 | `tests/coeur.test.js` étendu : une demande Siri « pour Claude » est gardée et **visible à la prochaine discussion** (outil Claude) | U | partiel : `tests/coeur.test.js:924` ; à écrire : visible à l'ouverture de Claude |
| ORA3 | phrase courte rangée sans IA, longue par un modèle rapide ; recette : **≤ 1** erreur sur les 100 dernières phrases réelles | U + R | **existant** `tests/coeur.test.js:892`, `:911` |
| CLA1 | `tests/consignes.test.js` : la consigne de `api/mcp.js` demande 3 lignes au plus et le lien du mail ou du document | U | à écrire |
| RET1 | `tests/orga-retraits.test.js` : `fabriquerBrief`, outil `mon_brief`, `secours-gemini.yml` absents ; AGE4 vert | U | écrit (09/12, C81) |
| RET2 | `tests/interdits.test.js` mis à jour : liste des envois **vide** ; `mails-claude.yml` et ops `amails` / `reponses` absents ; tâche « Préparer la réponse » présente | U | **fait** (09/12, C84) : `tests/interdits.test.js`, tests « ST1 : aucun envoi », « RET2 » et « SEC1 : aucun envoi » |
| RET3 | `tests/orga-retraits-ret3.test.js` : **0** lecture des bases Notion Liste et Relances par l'organisation hors de la copie (temps 1, réglage par défaut) et **0** appel (temps 2, copie coupée) ; inventaire des lectures restantes ; `tests/orga-retraits-ret3-tri.test.js` : réponses du tri reconnues dans les deux modes ; `tests/orga-retraits-ret3-dominos.test.js` : Notion et cœur d'accord après les dominos (Reçu range la tâche liée, tâche cochée ferme l'attente) grâce à la synchro gardée en temps 1 (C91) | U | écrit ; temps 2 en attente de la compta |
| RET4 | `tests/consignes.test.js` : consigne « document rangé en brouillon Outlook » absente de `api/mcp.js` | U | à écrire |
| RET5 | `tests/orga-retraits-ret5.test.js` : un test par route retirée (`/api/items`, `item`, `batch`, `event`, `relance` : fichier absent, `vercel.json` sans réécriture ni réglage vers lui, aucun appelant dans `public/`, `api/`, `robots/`, `.github/`, `.claude/`, `tests/ecrans-*`) ; aides `_proposer`, `_titres`, `_ranger` sans importeur ; Coach du matin absent (réponse aux anciennes questions gardée) ; workflows `methode-franck`, `regroupement-mails`, `test-mail-claude` absents et hors de `surveillance.yml` ; op `regrouper` (home.js gelé) vide sans appel ; pages visibles présentes ; `tests/interdits.test.js` : suppression des dossiers de mails vides retirée de la liste SEC1 ; relevé : **0** appel dans les journaux Vercel sur 7 jours | U + R | **partiel** (09/12, C89) : test écrit et vert ; relevé des journaux sur 7 jours impossible (PO8, RC-7 ; l'offre Hobby ne garde qu'1 h : 0 appel dans l'heure relevée le 09/12) |
| RET6 | `tests/agenda-orga.test.js` : `api/_rappels.js` ne pose plus de rappel pour une tâche ; vrais rendez-vous gardés ; AGE2 vert | U | à écrire |
| RET7 | `tests/orga-retraits-journal.test.js` : **0** type « Objectif » créé au journal (refus clair ; Décision, Activité, Coach marchent ; outils annoncés à jour ; anciens objectifs intacts) | U | écrit (C83) |
| RET8 | même fichier : phrase « dès qu'il est testé » absente de `api/_regles.js` | U | à écrire |
| DON2 | `tests/donnees-manquantes.test.js` : inventaire de **48 h pile → normal** ; 48 h et 1 min → **0 fermeture** sur « pas de document », « Documents non vérifiés depuis … », **brouillon permis** (règle retenue : spec § 4.3, plus récente et validée, au lieu du « 0 décision » du cahier ; précision à mettre dans DC03) | U | à écrire |

**Contrôle des 80 numéros** (fait par script, pas à l'œil, le 07/12/2026, sur la v0.2) : les lignes de tableau du § 4
qui commencent par un numéro d'exigence ont été extraites par `grep` puis comparées aux numéros du cahier § 4.0 à
§ 4.15 (W exclus). Résultat : **80 lignes, 80 numéros distincts, 0 manquant, 0 en double, 0 en trop** (19 au lot 1a,
14 au lot 1b, 47 dans le reste). Commande au § 6.

### 4.4 DC09 et DC10 (09/12/2026) : Résumé, 8 jours glissants, préparation des rendez-vous

Fichiers nouveaux (à écrire avec le lot de la vue, après les lots 5 et 6) : `tests/resume.test.js`, `tests/huit-jours.test.js`,
`tests/fiche-claude.test.js`, `tests/rdv-preparation.test.js` (faux Notion, faux cœur, faux Graph, aucune vraie donnée) et
`tests/ecrans-8jours.mjs` (navigateur, Playwright : 1 903 × 1 000 et 1 269 × 900 sur l'ordinateur ; 390 × 844 pour le
téléphone, après validation de sa maquette). Critères chiffrés : ceux du cahier, ligne par ligne.

| N° | Test | Type | Existant ou à écrire |
|---|---|---|---|
| ECR21 | `tests/resume.test.js` : jeu inventé (actions ouvertes, faites et archivées, réparties sur l'année, dont le 31/12 et le 1er du mois) : 20 nombres (5 genres × 4 périodes) justes, 20 sur 20 ; 0 archivée comptée ; 4 pannes simulées (D1, D3, D4, D6) : 0 faux zéro | U | à écrire |
| ECR22 | `tests/huit-jours.test.js` + `tests/ecrans-8jours.mjs` : 8 colonnes, de J à J+7 : 8 sur 8, y compris avec le téléphone à l'heure de Thaïlande ; 5 jours de test comparés à `ma_journee` : 100 % des éléments présents, 0 dans un autre jour | U + E | à écrire |
| ECR23 | `tests/ecrans-8jours.mjs` (souris et toucher) : 6 gestes (souris et doigt × même jour, autre jour, retour à sa place) : 6 bons ; balayage commencé sur une carte = défilement : 2 cas, 2 bons ; appui de moins de 450 ms : pas de glisser, 1 cas, 1 bon | E | à écrire |
| ECR24 | `tests/ecrans-8jours.mjs` : 3 cas (cocher, décocher, Annuler) : la carte ne change pas de place, 3 bons ; nombre du jour inchangé quand on coche, moins 1 quand on archive : 2 cas, 2 bons | E | à écrire |
| ECR25 | `tests/huit-jours.test.js` + `tests/ecrans-8jours.mjs` : tâche et relance : Archivé 2 fois sur 2 ; 0 zone « Corbeille » ; 0 suppression (lecture du code : aucune page mise à la corbeille de Notion, aucun DELETE) ; Annuler remet la carte : 1 cas, 1 bon | U + E | à écrire |
| ECR26 | `tests/ecrans-8jours.mjs` : 3 cartes tapées d'affilée dans J+3 : 3 cartes datées J+3, dans l'ordre, 3 appuis sur Entrée, sans changer de page ; Échap ferme : 1 cas, 1 bon | E | à écrire |
| ECR27 | `tests/fiche-claude.test.js` + recette : 10 fiches de test : chaque rubrique qui a une information dans les données est remplie, 100 % ; recette : 10 vraies fiches relues avec Franck, au plus 1 information fausse | U + R | à écrire |
| ECR28 | `tests/ecrans-8jours.mjs` (mesures) + recette : Playwright, processeur ralenti 4 fois, pendant un glisser et un passage de jour : 0 image de plus de 50 ms (Long Animation Frames), carte à 1 image (16 ms) du pointeur ; résultat d'un geste à l'écran en 100 ms au plus ; recette : « aussi fluide que Trello », dit par Franck sur l'iPhone et le PC | E + R | à écrire |
| ECR29 | `tests/ecrans-8jours.mjs` (style) + recette : test de style sur le Résumé et les 8 jours : 0 carte de plus d'une ligne de détail, 0 noir pur, 0 bordure de plus de 1 px hors carte choisie et focus, 0 couleur d'accent hors ECR4 ; recette : « réussi » signé par Franck (ECR14) | E + R | à écrire |
| ECR30 | `tests/ecrans-8jours.mjs` : 100 % des onglets présents avec leur chiffre, chacun ouvre sa page : 10 cas, 10 bons ; question du jour présente quand il y en a une | E | à écrire |
| ECR31 | `tests/ecrans-8jours.mjs` : 30 cartes dans un jour : tête et « + Ajouter une carte » visibles en haut et en bas de la liste défilée (2 positions, 2 bons) | E | à écrire |
| ECR32 | `tests/ecrans-8jours.mjs` : 8 points ; toucher le point n montre le jour n : 8 cas, 8 bons ; le point du jour visible est marqué : 3 cas, 3 bons ; 0 défilement de la page sur l'ordinateur | E | à écrire |
| ECR33 | revue (ECR12) : maquette du téléphone signée par Franck avant le code ; 0 ligne de code propre au téléphone avant la signature | D | à écrire |
| ECR34 | `tests/ecrans-8jours.mjs` : 4 genres de carte : 4 ouvertures justes (fiche, mail, Outlook, Calendrier) | E | à écrire |
| ECR35 | `tests/ecrans-8jours.mjs` : Monter, Descendre, Déplacer à… : 3 cas, mêmes résultats que le glisser | E | à écrire |
| ECR36 | `tests/ecrans-8jours.mjs` : carte lâchée sur une autre : 0 fusion, 3 cas | E | à écrire |
| ECR37 | `tests/ecrans-8jours.mjs` : appui long sur un rendez-vous et sur une échéance : 0 carte soulevée, 2 cas, 2 bons ; leur place ne change pas | E | à écrire |
| ECR38 | `tests/fiche-claude.test.js` : 10 fiches de test : 100 % des informations montrées avec leur source | U | à écrire |
| ECR39 | `tests/fiche-claude.test.js` : 10 fiches de test : 0 rubrique vide affichée ; 0 information absente des données | U | à écrire |
| ECR40 | `tests/fiche-claude.test.js` : note écrite puis fiche rouverte et passage d'un robot : texte identique, 2 cas, 2 bons | U | à écrire |
| ECR41 | `tests/ecrans-8jours.mjs` : 4 liens (dossier, mail, attente, document) : 4 ouvertures justes | E | à écrire |
| ECR42 | `tests/ecrans-8jours.mjs` : fenêtres de 1 269 et 1 903 px, texte à 100 et 200 % : bouton principal visible sans défiler, 4 cas, 4 bons | E | à écrire |
| ECR43 | `tests/huit-jours.test.js` : titre et description écrits dans la fiche, Échap annule, appui ailleurs enregistre ; passe par le cœur : 4 cas, 4 bons | U | écrit (+ tests/ecrans-8jours.mjs) |
| TAC11 | `tests/huit-jours.test.js` (faux Notion, faux cœur) : 2 cas (tâche, relance) : date enregistrée et la même dans `ma_journee` : 2 bons ; Annuler : ancienne date, 1 cas, 1 bon ; 0 écriture de date hors `api/_cascade.js` (lecture du code) | U | à écrire |
| TAC12 | `tests/orga-liste-ordre.test.js` : 3 cas (carte nouvelle, passage d'un robot, nouvel appel de `ma_journee`) : place gardée 3 fois sur 3 | U | à écrire |
| TAC13 | `tests/orga-liste-ordre.test.js` : 6 cas (heures, priorités, durées égales ou non, estimation absente) : 6 bons ; 100 % des tâches créées après la mise en ligne ont une priorité et une durée, ou « non estimée » | U | à écrire |
| TAC14 | `tests/orga-liste-ordre.test.js` : ordre à la main absent le lendemain : 1 cas, 1 bon ; un glissement ne place que la tâche déplacée : 1 cas, 1 bon | U | existant (découpe de TAC8) |
| TAC15 | `tests/orga-liste-ordre.test.js` : échéance du jour et échéance dépassée : restent dans les 3 premières malgré un ordre à la main, 2 cas, 2 bons | U | existant (découpe de TAC8) |
| TAC16 | `tests/orga-liste-ordre.test.js` : 2 listes (Programme, Mois) rangées par date, 2 cas, 2 bons | U | à écrire |
| AGE6 | `tests/rdv-preparation.test.js` (faux Graph) + essai réel : 5 rendez-vous de test : bloc à la fin des notes, 5 sur 5 ; hors des 8 jours : rien ; essai réel : le bloc se lit dans Outlook du PC et dans Calendrier de l'iPhone (2 cas, 2 bons) | U + R | à écrire |
| AGE7 | `tests/rdv-preparation.test.js` (faux Graph) : 5 cas (notes vides, texte de Franck en texte, en HTML, bloc déjà là, repères touchés) : texte de Franck identique à l'octet près 5 fois sur 5 ; 2 passages de suite = 1 seul bloc | U | à écrire |
| AGE8 | `tests/rdv-preparation.test.js` (faux Graph) + recette : 5 rendez-vous sans aucune source : 0 bloc ; 10 informations écrites : 10 retrouvées dans leur source ; recette : 10 vrais blocs relus, au plus 1 erreur | U + R | à écrire |
| AGE9 | `tests/rdv-preparation.test.js` (faux Graph) : 3 cas (adresse, lieu sans adresse, pas de lieu) : lien seulement avec une adresse, 3 bons ; 0 durée écrite ; 0 € | U | à écrire |
| AGE10 | `tests/rdv-preparation.test.js` (faux Graph) : cas du dentiste (jeu inventé où les 8 informations existent) : 8 rubriques sur 8 ; rendez-vous où rien d'utile n'existe : 0 rubrique | U | à écrire |
| AGE11 | `tests/rdv-preparation.test.js` (faux Graph) : 5 rendez-vous de test : 100 % des rubriques avec leur source | U | à écrire |
| AGE12 | `tests/rdv-preparation.test.js` (faux Graph) : lecture du code : 0 DELETE sur un rendez-vous ; 0 caractère du texte de Franck en moins (5 cas d'AGE7) | U | à écrire |
| AGE13 | `tests/rdv-preparation.test.js` (faux Graph) : 3 cas (Franck organisateur avec invités, Franck invité, seul) : 0 écriture dans les deux premiers, bloc dans le troisième | U | à écrire |
| AGE14 | `tests/ecrans-8jours.mjs` : réunion avec invités : lien présent et préparation juste ; rendez-vous sans invités : 0 lien (2 cas, 2 bons) | E | à écrire |
| AGE15 | `tests/rdv-preparation.test.js` (faux Graph) : faux Graph qui change la version entre la lecture et l'écriture : 1er conflit → 2e essai juste ; 2 conflits → 0 écriture ; texte de Franck jamais perdu (3 cas, 3 bons) | U | à écrire |
| AGE16 | `tests/rdv-preparation.test.js` (faux Graph) : bloc écrit puis effacé (faux Graph) : 7 passages suivants, 0 écriture | U | à écrire |
| AGE17 | `tests/rdv-preparation.test.js` (faux Graph) : série hebdomadaire (faux Graph) : 1 écriture sur l'occurrence, 0 sur la série | U | à écrire |

## 5. Scénario de recette sur les vraies données (étape 8)

Mené par Claude sur Mon QG en ligne. Ce que Claude crée pour un essai (attente, rendez-vous) porte « [essai] » dans son
titre, est fait exprès pour l'essai et nettoyé ensuite (un rendez-vous posé par Mon QG s'efface par « Annuler », liste
G59). Les durées sont des estimations de ce plan. Chaque ligne a un attendu chiffré et une preuve.

### 5.1 Lot 1a = 1re mise en ligne (Franck : environ 18 minutes)

Écran : le lot 1a ne redessine pas les écrans (écrans au lot 1b, spec technique § 12). Les gestes se font sur
**l'écran actuel** (`public/index.html`, `public/jour.js`), qui sait déjà créer un brouillon de relance
(`public/jour.js:283`) mais n'a ni bouton pour l'ouvrir ni lien agenda (aucun `calshow:` dans `public/`). Le lot 1a y
ajoute un **écran provisoire** : ligne « Fait seul » avec « Annuler », bouton « pas claire », bouton « Ouvrir le
brouillon » (DC03) ; effort **0,5 jour** (estimation), compté à part des 0,5 jour de REL2 (§ 7). Le lien agenda (AGE3)
est essayé au lot 2 (RC-6). Une question d'essai est créée par Claude pour RA-5 ; tout ce qui porte « [essai] » est
nettoyé après la recette.

| N° | Porte | Qui, où, écran | Geste | Durée | Attendu | Preuve |
|---|---|---|---|---|---|---|
| RA-1 | 1 | Franck, PC, navigateur de l'appli | ouvrir une fois la facturation Google et celle de Supabase, connecté (SEC3, DC02) ; plan B du § 3 | 4 min | coûts notés au journal ; 0 € de plus sans accord | ligne du journal |
| RA-2 | 2 | Claude | lire le rapport de la mise en ligne (REL4) | — | 100 % des attentes ouvertes revérifiées ; ≤ 5 questions par jour | journal |
| RA-3 | 2 | Franck, iPhone, écran actuel, bouton micro | toucher le micro, dire « [essai] acheter du pain », se taire 5 s, dire « demain matin », toucher « Fini » (ORA1) | 3 min | la phrase entière est gardée : 0 mot perdu ; la tâche « [essai] » est effacée ensuite | capture |
| RA-4 | 2 | Franck, PC, écran actuel dans Edge ou Chrome | même dictée, commençant par « [essai] » ; appuyer sur Entrée pendant la dictée, puis « Fini » (ORA1, spec É9) | 3 min | 0 mot perdu ; Entrée ne valide pas, « Fini » valide ; essai effacé ensuite | capture |
| RA-5 | 2 | Franck, iPhone, écran actuel, carte de la question | sur la question « [essai] » créée par Claude : répondre Oui ou Non ; rouvrir l'appli ; puis « pas claire » sur une 2e question d'essai (QUE1, QUE3, QUE4) | 3 min | 1 question à la fois ; la réponse ne revient pas ; « pas claire » retire et compte ; questions d'essai nettoyées | captures, journal |
| RA-6 | 2 | Franck, iPhone puis PC, écran provisoire, relance due | bouton « Ouvrir le brouillon » (essai réel des liens, spec technique § 7) | 3 min | iPhone : appli Outlook sur le brouillon (ou sa boîte, en repli) ; PC : Outlook du bureau ; jamais le web | captures |
| RA-7 | 2 | Franck, iPhone, écran provisoire, ligne « Fait seul » | Claude ferme seule une attente « [essai] » ; Franck touche « Annuler » (REL2) | 2 min | l'attente revient ouverte, la preuve est retirée ; l'essai est ensuite effacé | journal |
| RA-8 | 2 | Claude | sur la semaine de test : relances dues et brouillons (REL6) ; 10 relances fermées tirées, vérifiées contre la boîte mail (T1) | — | relance due non préparée = 0 ; brouillon sans relance due = 0 ; 0 écart sur 10 | journal |

### 5.2 Lot 1b = 2e mise en ligne (Franck : environ 11 minutes)

| N° | Qui, où, écran | Geste | Durée | Attendu | Preuve |
|---|---|---|---|---|---|
| RB-1 | Franck, iPhone, accueil É1 | Réglages > Luminosité et affichage > Taille du texte au plus grand cran, puis ouvrir Mon QG (ECR1, ECR2) | 3 min | (DC07) anneau, compteurs, rendez-vous et tâches à faire lisibles, 0 titre coupé, l'accueil défile ; les 3 tâches en tête | capture |
| RB-2 | Franck, iPhone, accueil É1 | taille « accessibilité » au plus grand (spec É1) | 2 min | 5 lignes, rien de caché | capture |
| RB-3 | Franck, PC, É9 | fenêtre large ; Tab, Entrée, Échap ; puis Ctrl + deux fois (spec É9) | 4 min | deux colonnes ; tout se fait au clavier ; le texte grandit avec le zoom, rien ne se chevauche | captures |
| RB-4 | Franck, iPhone, fiche É3 | effacer une tâche « [essai] », puis ne rien toucher 10 s (MES1) | 2 min | raison proposée en un appui, facultative ; sans appui « non classé » | journal |
| RB-5 | Claude | relire les 100 derniers mails reçus et les 100 derniers mails envoyés réels (historique) (TAC1, REL8) | — | ≤ 1 tâche fausse ; ≤ 1 attente fausse | liste au journal |
| RB-6 | Claude | lire les 8 compteurs (MES2), l'état des robots (MES4), les tests IND1 et IND2 | — | 8 compteurs lisibles ; T3 = 0 ; T7 = 0 passage rouge ; IND1 et IND2 verts | journal |
| RB-7 | Claude | relire les 100 dernières phrases réelles dictées ou écrites (historique) (ORA3) | — | ≤ 1 erreur de rangement | liste au journal |

### 5.3 Lot 2 = 3e mise en ligne (Franck : environ 15 minutes)

| N° | Qui, où, écran | Geste | Durée | Attendu | Preuve |
|---|---|---|---|---|---|
| RC-1 | Franck, iPhone, Dossiers É5 | ouvrir « Dossiers » (DOS1 à DOS3) | 3 min | 3 groupes, « En cours » seul déplié, une barre par dossier | capture |
| RC-2 | Franck, PC, É9 | regarder la colonne de droite (DOS2, É9) | 1 min | « Tout voir », puis les dossiers « En cours » | capture |
| RC-3 | Franck, iPhone, accueil É1 et É8 | cocher une tâche « [essai] », finir la journée (ECR4) | 2 min | animation de moins d'1 s, sans son | capture |
| RC-4 | Franck, iPhone, « Fait seul » É7 | toucher « Annuler » sur une ligne « [essai] » (REL2, TAC4) | 3 min | la chose revient comme avant | journal |
| RC-5 | Franck, iPhone, Ajouter É6 | dicter « rendez-vous [essai] demain à 15 h » (AGE1, AGE2), puis « Annuler » | 4 min | rendez-vous Outlook à 15 h à l'heure de l'iPhone, un rappel 1 h avant ; puis effacé (G59) | capture Outlook |
| RC-6 | Franck, iPhone puis PC, accueil É1, lien « Agenda » | toucher « Agenda » (AGE3, essai réel déplacé du lot 1a : l'écran actuel n'a pas ce lien) | 2 min | iPhone : Calendrier (`calshow:`) ou Outlook en repli ; PC : Outlook du bureau (`outlook:`) | captures |
| RC-7 | Claude, puis Franck | relevé des journaux Vercel sur 7 jours avant chaque retrait (RET5) : **impossible en offre Hobby (1 h gardée)** ; point à faire valider par Franck : « le relevé du code (0 appelant) remplace celui des journaux » (C89) | 1 min | 0 appelant dans le code (`tests/orga-retraits-ret5.test.js`) ; accord de Franck | accord écrit |
| RC-8 | Claude | contrôle propre au lot 2 : 7 jours après sa mise en ligne, compteurs T1 à T8 toujours verts, 0 robot rouge | — | 7 jours verts | journal |

**Temps total de Franck** : 18 + 11 + 15 = **44 minutes**, en 3 fois (somme des durées ci-dessus, estimations).

### 5.4 Semaine de test, puis 30 jours verts

- **Semaine de test** après chaque lot (cadrage § 3) : 7 jours calendaires ; **deux semaines** si Franck est absent ou
  ne se sert pas de Mon QG pendant la première. Il se sert de Mon QG comme d'habitude ; ce qui le gêne, il le dit en
  un mot à Claude. Chaque gêne devient une exigence ou une correction (cahier § 7).
- **30 jours verts** (cadrage § 5) : « terminé » observe **les lots 1a et 1b** pendant 30 jours, après la semaine de
  test du lot 1b. Franck ne fait rien de plus. Claude lit les compteurs T1 à T8 une fois par semaine et note le
  résultat au journal. Un compteur rouge remet le décompte à zéro. Le lot 2 n'entre pas dans ces 30 jours : il a son
  propre contrôle de 7 jours après sa mise en ligne (RC-8).
- **Procès-verbal** à chaque lot, dans `docs/PV-RECETTE-AGENDA-<lot>.md` : liste des lignes RA, RB ou RC, résultat,
  preuve, réserves (chaque réserve devient une exigence avec sa priorité). Signé par Franck (« Validé »). PV non signé =
  retour arrière du point en cause et le lot suivant ne démarre pas (§ 3). Un PV final constate « terminé ». À
  l'étape 8, chaque PV créé est cité dans `README.md` et `docs/INDEX-DOCUMENTS.md` (sinon `tests/cartographie.test.js`
  échoue).

## 6. Environnement de test

- **Machine de Claude** : `npm ci` puis `npm test` (`package.json`, script `test`), puis la même suite sous le fuseau
  du réglage. **Limites connues** (échecs locaux qui passent sur les tests avant mise en ligne) :
  `tests/restauration.test.js` (la base de test refuse de démarrer en administrateur, `docs/PLAN-TESTS-COMPTA.md` § 6) ;
  `tests/cartographie.test.js`, test « l'index ne parle d'aucun fichier disparu » (fins de ligne Windows de la copie
  locale, vu le 07/12, avec et sans ce document) ; `tests/interdits.test.js`, test ST3 (garde-fou `.claude/hooks/interdits.sh`,
  vu le 07/12 sur la machine de Claude).
- **Tests avant mise en ligne** (`.github/workflows/recette.yml:22-27`) : `npm ci` puis `npm test`, mise en ligne
  seulement si tout passe ; aussi utilisés par la discussion compta (cadrage § 7 : fusion de `origin/main` avant chaque
  envoi).
- **Chromium pour les tests d'écran — à installer au lot 1a** : aujourd'hui Playwright n'est ni dans `package.json` ni
  dans `package-lock.json` (seulement dans `robots/package.json`), et `recette.yml:22-27` n'installe pas de navigateur :
  `tests/navigateur.test.js:13` le cherche et `:37` **saute** le test s'il manque. Une exigence d'écran « verte » ne
  prouverait donc rien. Au lot 1a : Playwright en `devDependencies` ; une étape `npx playwright install --with-deps
  chromium` dans `recette.yml` avant `npm test` ; les tests d'écran **échouent** (au lieu de sauter) quand la variable
  `CI` est définie et que Chromium manque. Effort : **0,25 jour** (estimation). Minutes GitHub : environ 1 à 2 minutes
  de plus par passage (estimation, à mesurer au lot 1a) ; avec 60 passages par mois au plus (lots et compta,
  estimation), **+60 à +120 minutes** par mois, soit environ 850 + 150 + 120 = 1 120 minutes, sous le seuil d'alerte
  de **1 600** de la spec technique § 10. `recette.yml` est partagé avec la compta : changement à annoncer (PO6, PO7).
- **Faux services** : faux Notion et faux Outlook (`tests/faux.js`), fausse base en mémoire (`baseMemoire`) : aucun
  test n'écrit dans la vraie base ni n'appelle Outlook en envoi.
- **Robot d'écran** (`.github/workflows/ecran.yml`, `robots/ecran.mjs`) : lecture seule sur les vraies données, mais
  aujourd'hui seulement pour l'outil LMNP (`robots/ecran.mjs:3`) ; `tests/ecrans.mjs`, cité dans `CLAUDE.md`,
  n'existe pas (PO7).
- **Copie de la base** de moins de 26 h avant la migration (robot `sauvegarde.yml`, spec technique § 2.1).
- **Contrôle des 80 numéros** (commande utilisée pour le § 4, à relancer à chaque version de ce plan) :

```
D=$(mktemp -d) ; R='^\| (GAR|REL|TAC|QUE|ECR|AGE|DOS|MAI|ORA|CLA|RET|DON|MES|SEC|IND)[0-9]+ \|'
grep -oE "$R" docs/PLAN-TESTS-AGENDA.md | tr -d '| ' | sort > "$D/plan.txt"
grep -oE "$R" docs/CAHIER-DES-CHARGES-AGENDA.md | tr -d '| ' | sort -u > "$D/cdc.txt"
wc -l < "$D/plan.txt" ; sort -u "$D/plan.txt" | wc -l ; uniq -d "$D/plan.txt" ; sort -u "$D/plan.txt" | comm -3 "$D/cdc.txt" -
```

## 7. Planning rechiffré

**Règle unique « en ligne »** : un lot est en ligne le jour ouvré où se termine son travail, relecture jusqu'à zéro
GRAVE, signature de Franck et mise en ligne comprises. Jours ouvrés : lundi à vendredi, hors 25/12/2026 et 01/01/2027.
**Chaque jour de retard d'une signature de Franck décale toutes les dates suivantes d'un jour ouvré.**
Correspondance avec la synthèse : **1re mise en ligne = lot 1a, 2e = lot 1b, 3e = lot 2.**
Semaine de test : 7 jours calendaires, deux semaines si Franck est absent (§ 5.4) ; les dates ci-dessous comptent une
semaine.

**Hypothèses** (écrites, pas devinées) :
- H1 : 1 jour d'effort du cahier = 1 jour ouvré de Claude, compté à partir du 08/12/2026, lendemain des validations du
  07/12. C'est une lecture de ce plan : le cahier § 5 donne seulement les efforts et la date du 19/12. **Le 19/12/2026
  est un samedi.**
- H2 : les efforts du cahier comprennent l'écriture des tests. Le cahier ne le dit pas. **Risque** : sinon, il faut
  ajouter l'écriture des fichiers de test (estimation : 0,25 jour par fichier). Seuls les lots 1a et 1b pèsent sur
  « terminé » (§ 5.4) : lot 1a, 12 nouveaux fichiers et 2 étendus = 3,5 jours ; lot 1b, 9 nouveaux = 2,25 jours. Le
  lot 1a passe alors en ligne le 31/12, le lot 1b le 02/02 (semaine de test du 03/02 au 09/02), et « terminé » serait
  constaté vers le **12/03/2027** (environ mi-mars).
- H3 : sur les 3 jours d'IND1 (provisoires, cahier IND1), 1 jour au lot 1a (réglages provisoires, relevé complet, test
  de détection), 2 jours au lot 1b pour les familles (estimation).
- H4 : matrice `docs/MATRICE-EXIGENCES-AGENDA.md` et son test : 0,5 jour (estimation ; pas dans le cahier).
- H5 : relecture jusqu'à zéro GRAVE, signature et mise en ligne : 0,5 jour par lot (estimation).

**Calcul** (efforts du cahier § 4) :

| Lot | Contenu | Effort | Début | En ligne |
|---|---|---|---|---|
| 1a | REL1 2, REL2 0,5, REL3 0,5, REL4 0,5, REL6 1, REL9 1, QUE2 0,75, QUE3 0,5, QUE4 0,5, QUE5 0,5, ORA1 1 (= 8,75, cahier § 5) + dépendances de la spec technique § 12 : REL5 0,25 (jours ouvrés), MAI2 0,25 et MAI3 0,25 (horaires § 3) + SEC3 0,25 (DC02) + SEC2 0,25 (partie Gmail et Drive avancée, tout l'effort compté ici) + IND1 1 (H3) + matrice 0,5 (H4) + Chromium 0,25 (§ 6) + écran provisoire 0,5 (« Fait seul » et Annuler, « pas claire », « Ouvrir le brouillon », § 5.1, estimation, hors REL2) | 12,25 j | 08/12/2026 | — |
| | relecture jusqu'à zéro GRAVE + signature + mise en ligne (H5) | 0,5 j | | **24/12/2026** |
| — | semaine de test du lot 1a | — | 25/12 | jusqu'au 31/12 |
| 1b | reste du Must : TAC1 1, TAC2 1, TAC3 0,5, TAC9 1, ECR1 1,5, ECR2 1, DON1 0,5, MES1 1, MES2 1,5, MES3 0,5, MES4 0,5, IND1 2, IND2 0,5 + ce dont ECR1 dépend : TAC7 1,5 et TAC8 1 (spec § 3 É1 : « ordre § 4.1 », « une relance due compte comme une tâche ») | 15 j | 04/01/2027 (après la semaine de test du 1a) | — |
| | relecture jusqu'à zéro GRAVE + signature + mise en ligne (H5) | 0,5 j | | **25/01/2027** |
| — | semaine de test du lot 1b | — | 26/01 | jusqu'au 01/02 |
| 2 | tout le reste (Should et Could) : GAR7, REL7, REL8, REL10, REL11, TAC4-6, TAC10, QUE6, ECR3-7, AGE1-4, DOS1-5, MAI1, ORA2, CLA1, RET1-8, DON2 | 21 j | 02/02/2027 (après la semaine de test du 1b) | — |
| | relecture jusqu'à zéro GRAVE + signature + mise en ligne (H5) | 0,5 j | | **03/03/2027** |

Vérification : efforts du cahier comptés = 11 (lot 1a sans matrice, Chromium ni écran provisoire) + 15 + 21 =
**47 jours** = total du cahier § 5. Ajouts de ce plan : matrice 0,5, Chromium 0,25, écran provisoire 0,5,
relectures 3 × 0,5 = 2,75 jours.
Décompte en jours ouvrés : lot 1a 12,75 jours du 08/12 au 24/12 ; lot 1b 15,5 jours du 04/01 au 25/01 ; lot 2
21,5 jours du 02/02 au 03/03.

**« Terminé »** observe les lots 1a et 1b (§ 5.4) : 30 jours verts du 02/02 au 03/03/2027, après la semaine de test
du lot 1b : « terminé » constaté **au mieux le 04/03/2027**. **Fin février ne tient plus.** Et c'est sans marge : un
ajustement après une semaine de test, un jour rouge, une signature en retard, ou H2 fausse (alors vers le 12/03), et
« terminé » recule encore. Le lot 2, en ligne le 03/03, ne compte pas dans ces 30 jours : il a son propre contrôle de
7 jours, du 04/03 au 10/03 (RC-8, PO11). Ce qui a fait bouger les dates : DC01 (3,5 jours, cahier § 7), les
dépendances du lot 1a non comptées dans les 8,75 jours du cahier, Chromium, l'écran provisoire, les relectures, et les
semaines de test placées avant le lot suivant.

**Point d'étape le 15/12** (spec technique, synthèse point 7) : si le lot 1a ne tient pas le 24/12, la migration des
attentes passe au lot 1b et les relances restent sur Notion jusque-là.

## 8. Correspondance avec les documents validés

| Document | Ici |
|---|---|
| Cahier § 4 (80 exigences, colonne Test) | § 4 |
| Cahier § 5 (planning, DC01) | § 7 |
| Cadrage § 5 (T1 à T8, 30 jours), § 7 (Annuler des fermetures seules) | § 3, § 4 (REL2), § 5.4 |
| Spec fonctionnelle É1 à É9, § 4 | § 4 (tests d'écran et de règles), § 5 |
| Spec technique § 2.1 (migration), § 3 (fuseaux), § 10 (interdits, minutes), § 12 (lots), § 14 (IND) | § 1, § 2 (RA-3, RA-6), § 3, § 6, § 7 |

## 9. Points ouverts

| N° | Point | Ce qu'il faut |
|---|---|---|
| PO1 | Nouveau planning (§ 7) : lot 1a le 24/12, lot 1b le 25/01, lot 2 le 03/03, « terminé » au mieux le 04/03/2027 ; vers le 12/03 si H2 est fausse | accord de Franck, risque H2 compris |
| PO2 | **DC03** (validée par Franck le 07/12/2026 avec ce plan ; écrite au cahier § 7) : 1) le lot 1b de ce plan (Must + TAC7, TAC8) est plus petit que celui de la spec technique § 12 (« tâches, écrans É1 à É9, heure dictée, … REL10 ») : écrans É5, É7, É8, heure dictée et REL10 passent au lot 2 ; 2) « Annuler » des fermetures seules (REL2) dès le lot 1a, au minimum une ligne au journal avec Annuler sur l'écran actuel (cadrage § 7) : **conséquence**, un écran provisoire au lot 1a (« Fait seul » et Annuler, « pas claire », « Ouvrir le brouillon »), 0,5 jour en plus de REL2 (estimation, § 7), remplacé par É3, É4 et É7 aux lots suivants ; 3) essai réel du lien agenda (AGE3) déplacé du lot 1a au lot 2 (l'écran actuel n'a pas ce lien) ; 4) précision DON2 : 0 fermeture sur inventaire périmé, brouillon permis (spec § 4.3) ; 5) clé `fuseau` ajoutée aux réglages `config/organisation.json` (spec technique § 14), lue par les tests (§ 1) ; 6) « terminé » observe les lots 1a et 1b ; le lot 2 a son propre contrôle de 7 jours (PO11) | validation de Franck |
| PO3 | Part d'IND1 au lot 1a (1 jour, H3) : estimation ; le cahier dit 3 jours provisoires, revus après le relevé complet (au moins 209 lignes ; environ 430 cités par le skill sur un autre périmètre) | revu au relevé complet (lot 1a) |
| PO4 | La migration du § 2.1 de la spec technique n'a pas d'effort à part dans le cahier : risque sur le lot 1a | point d'étape du 15/12 |
| PO5 | Trois tests cités par le cahier ne vérifient pas l'exigence : `tests/doublons.test.js` (TAC3) porte sur les doublons de pièces de la compta ; `tests/suivi.test.js` (REL8) sur le suivi SUI1 de la compta ; `tests/dossiers.test.js` (DOS1) sur l'ancien rythme du Coach. ORA2 (« à faire ») a déjà un test partiel (`tests/coeur.test.js:924`). GAR2 n'est que partiel (en tête et texte non testés) | corrigé dans la matrice à l'étape 6 (le cahier est figé) |
| PO6 | Second fuseau : la spec technique § 3 prévoit une ligne dans `tests.yml`, mais ce robot ne se lance plus qu'à la main (`.github/workflows/tests.yml:5-7`) et le script `test` fixe `TZ=Europe/Paris` (`package.json`) ; la ligne doit aller dans `recette.yml`, partagé avec la compta, avec le fuseau lu du réglage | accord de la discussion compta |
| PO7 | Tests d'écran : Chromium à installer dans `recette.yml` et Playwright à ajouter au lot 1a, sinon les tests d'écran sont sautés (§ 6) ; écrans sur vraies données : le robot d'écran ne lit que l'outil LMNP (`robots/ecran.mjs:3`), l'ouvrir à l'organisation touche le serveur et un jeton (choix de sécurité). En attendant, tests d'écran sur la fausse base et les yeux de Franck à la recette | accord de la discussion compta pour `recette.yml` ; décision de Franck pour le robot |
| PO8 | Trois choses se vérifient seulement à la main : les coûts, les maquettes signées et les journaux Vercel. Sans test automatique possible : SEC3 (coûts lus sur les pages de Franck), ECR3 (revue signée le 07/12), relevé des journaux Vercel de RET5, et la partie iPhone de ORA1, ECR2, MAI1, AGE3 (Chromium ne reproduit ni la coupure du micro de Safari, ni la taille de texte de l'iPhone `-apple-system-body`, ni `calshow:`, ni l'appli Outlook) | prouvés par la recette (§ 5) ; ECR3 peut passer à `fait` dans la matrice sur sa signature |
| PO9 | Des tests existants contiennent de vrais noms et adresses (`tests/relances.mjs:3-34`, `tests/nuit.mjs:5-11`, `tests/coeur.test.js:84`) ; la règle RA-1 vaut pour les nouveaux tests ; les rendre anonymes n'est pas chiffré | décision de Franck |
| PO10 | L'heure dictée (spec technique § 3, G58) n'a pas de numéro d'exigence ; son test est rangé ici sous AGE1 | numéro à donner par DC03, ou garder sous AGE1 |
| PO11 | Le cadrage § 5 ne dit pas ce que couvrent les 30 jours. Choix de ce plan : « terminé » = lots 1a et 1b observés 30 jours ; seul un compteur rouge remet le décompte à zéro ; le lot 2 (en ligne le 03/03) ne compte pas dans ces 30 jours et a son propre contrôle de 7 jours après sa mise en ligne (RC-8). La date affichée reste le 04/03/2027 | accord de Franck (DC03, point 6) |
| PO12 | Anciens tests qui vérifient une règle remplacée, **à remplacer** (pas à réutiliser) dans le même changement que le code (RA-7) : `tests/dossiers.test.js:66` (« Non » = aucun brouillon, contraire à la spec § 4.10 : remplacé par le test REL6) ; `tests/coeur.test.js:117-127` et `tests/mails.test.js:119` (ancien rappel, remplacés par AGE2) ; `tests/coeur.test.js:255` (question à 4 choix, remplacée par REL7) | au lot de l'exigence concernée |
