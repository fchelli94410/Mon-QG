# Audit des écrans « organisation » de Mon QG sur le téléphone (14/12/2026)

> **Suite donnée (14/12/2026, décision C123, demande de changement DC11).** Franck a délégué les choix et la mise en ligne
> (« tu fais les choix concernant l'organisation et ce qui reste visible ou pas », « n'attend pas ma validation pour les mise en
> ligne ») : la signature de la maquette demandée plus bas (ECR33, ECR12) est remplacée par cette délégation pour le téléphone. Les
> 16 corrections (A1-A4, B1-B3, P1-P2, F1-F2, J1-J2, D1, I1, C1) sont codées sous `body.tel` (`public/jours-tel.js`,
> `public/fiche-tel.js`, `public/plus-tel.js`, `public/tel.css`) ; l'ordinateur (`body.pc8`) ne change pas d'un pixel.
> C1 (compteurs en mots) s'applique à la carte « Encore N à faire » de la page des jours, qui remplace l'accueil v4 sur le
> téléphone ; l'ancien accueil reste le plan B « ?accueil=v4 ». Tests : `tests/ecrans-tel-jours.mjs` (navigateur),
> `tests/tel-jours.test.js`. Captures « après » : dossier `tel-audit-apres/` du dossier de travail.


Périmètre : accueil (la journée v4 ; le « placard » n'existe plus), la vue « jour par jour » (aujourd'hui : la page Programme ;
demain : ECR33, une page par jour), J'attends, Dossiers, Idées, Ajouter, fiche d'une tâche.
Code audité : worktree `wt-lot-dc09`, commit 482c6933 (= ce qui part en ligne). Lecture seule : aucune ligne du code changée, aucun commit.
Méthode et grille : celles du rapport ordinateur (`AUDIT-ECRANS-AGENDA.md`, partie 1), adaptées au téléphone (voir 1).

Consigne de Franck du 14/12 (relayée) : « tu adaptes l'appli pour l'iPhone avec les bonnes pratiques ; tu fais les choix concernant
l'organisation et ce qui reste visible ou pas ». **Ce rapport ne laisse donc aucune question ouverte** : chaque choix est tranché,
avec sa référence. Les choix qui changent une décision déjà écrite au cahier sont listés en 4, pour être écrits au cahier
(mémoire « rien hors cahier ») dans le même lot ; ce ne sont pas des questions. Seule reste l'étape que le cahier impose
(ECR33, ECR12) : montrer la maquette `maquette-tel-jour.html` à Franck et la faire signer avant le code.

Captures réelles (Playwright, Chromium, profil iPhone tactile, faux serveur, **données inventées**, aucune donnée de Franck) :
`(dossier de travail de l’audit) tel-audit-avant/`
- 390 × 844 (iPhone 15 / 16) et 430 × 932 (iPhone Pro Max), texte à 100 % ; 390 × 844 avec « Taille du texte » à 200 % (accueil,
  J'attends, tâche dépliée, fiche) ;
- chaque écran en page entière (`tel-<écran>-<largeur>.png`) et en écran visible (`…-ecran.png`) ; mesures dans `mesures.json`
  et `mesures-fiche.json`.
Script : `.../audit-ecrans/capture-tel-audit.mjs <code> <dossier>` (`SEUL=fiche` pour un seul écran). À relancer tel quel vers
`tel-audit-apres/` après les corrections.

---

## 0. Ce qui a été mesuré

| Écran (390 et 430, identiques) | Tailles de texte (px) | Textes < 16 px | Contraste < 4,5:1 | Cibles < 24 px | Cibles < 44 px de haut |
|---|---|---|---|---|---|
| Accueil | 16 · **17** · 19 · 22 · 30 | 0 (les « 15,997 » sont des 16) | 0 | 0 | 11 / 17 |
| Tâche dépliée | 16 · 17 · 19 · 22 · 30 | 0 | 0 | 0 | 7 / 17 |
| Fiche | 16 · 17 · 19 · 22 · 26 · 30 | 0 | 0 | 0 | 15 / 27 |
| Ajouter | 16 · 17 · 19 · 22 · 30 | 0 | 0 | 0 | 12 / 22 |
| **Programme** (jour par jour) | **11 · 12 · 13 · 14 · 15** · 17 · 21 · 34 · 36 | **21 / 32** | 2 (date grise 4,15:1) | 1 (« tout voir » 61 × 20) | 6 / 18 |
| J'attends | **11** · 16 · 17 · 19 · 22 · 34 | 3 (onglets) | 0 réel (*) | 0 | 5 / 10 |
| Dossiers / dossier ouvert | **11** · 16 · 19 · 26 · 34 | 3 (onglets) | 0 réel (*) | 0 | 1 / 13 · 3 / 21 |
| Idées / revue | **11** · 16 · 19 · 22 · 26 · 30 | 3 (onglets) | 0 réel (*) | 0 | 1 / 7 · 1 / 11 |

(*) Le script compte 3 contrastes à 2,46:1 sur les libellés des onglets : c'est une erreur de mesure (le fond `color(srgb …)` à 92 %
n'est pas lu). Le vrai contraste de #4A4D53 sur le crème est d'environ 8:1. Les vrais défauts des onglets sont la **taille (11 px)**
et le fait qu'elle **ne grandit pas** avec « Taille du texte ».

Aucune erreur JavaScript, aucun défilement de côté, fond crème #F8F5EF (celui d'ECR15), police système, jamais de noir pur.
Deux points des captures viennent du faux serveur et **ne sont pas comptés** : « Agenda ? » sur l'accueil (le rendez-vous de 16 h 30
n'y apparaît donc pas) et « Dossier lié (nom illisible pour l'instant) » dans la fiche.

Constats vus sur les captures :
1. **Texte coupé partout** : sous-lignes en une ligne avec « … » (« Société Exemple · Depuis 1 j… », « En retard de … »,
   « Rénovation i… ») alors que c'est souvent l'information utile ; titres limités à 2 lignes. À 200 %, l'accueil coupe le 1er titre
   (« Envoyer l'attestation… ») et J'attends casse un mot en deux (« Rembourseme | nt »). Contraire à ECR9 et ECR15
   (« rien n'est coupé ») et au HIG d'Apple (« Keep text truncation to a minimum as font size increases »).
2. **Deux applis en une** : la page Programme (seule vue « jour par jour » du téléphone) est l'ancien écran : fond gris #F4F4F7,
   gros bloc violet, 9 tailles de texte de 11 à 36 px, retour en lien texte, micro violet au lieu du « + » bleu (`tel-programme-390.png`).
3. **Navigation double** : sur J'attends, Dossiers, Idées, on a à la fois le rond « ‹ », le rond « ··· » et la barre d'onglets ;
   l'accueil, lui, n'a pas d'onglets (ECR16). Deux façons de se déplacer selon la page.
4. **Le « + » rond recouvre du contenu** : la ligne « Faites » à 390 (`tel-accueil-390.png`), le « 0 › » de « Réponses prêtes » à 430
   (`tel-accueil-430-ecran.png`) ; il passe aussi sur la liste de Programme et de Tout voir.
5. **Onglets à 11 px**, sous la règle « rien sous 16 » d'ECR15, et qui ne grandissent pas à 200 %.
6. **Titres des lignes à 17 px** alors qu'ECR15 fixe la base à 19 (la taille 17 n'est même pas dans l'échelle 16/19/22/26/30).
7. **Toucher une tâche** l'ouvre en carte dépliée (6 boutons : Fait, Plus tard, Date, Dossier, Modifier, Archiver), puis
   « Modifier » ouvre une 2e fiche, plus pauvre que celle de l'ordinateur (ni description de Claude, ni sources, ni « Ouvrir le mail » :
   ECR27, ECR38, ECR41 ne sont faits que sur l'ordinateur). La fiche dit « Quand : Aujourd'hui » pour une tâche prévue samedi et en
   retard ; « Effacer » en rouge alors que rien n'est jamais effacé (la tâche est archivée).
8. **J'attends** sur le téléphone n'a ni « À relancer aujourd'hui » ni « Reçu » sur la ligne (faits sur l'ordinateur seulement) ;
   « 12 j » sans mot.
9. **Dossiers** : le retard d'une étape n'est pas sur la ligne ; « 4 en cours » et « À toi 4 » disent la même chose ; dossier ouvert :
   la même étape deux fois (« Ensuite » puis « À faire »), « 6 j » sans mot.
10. **Idées** : la liste ne s'ouvre pas au doigt (seulement sur l'ordinateur) ; la revue a deux boutons bleus pleins.
11. **Ajouter** : la validation est un petit rond ✓ en haut à droite, loin du pouce ; le bloc Siri occupe le bas à chaque ajout.

---

## 1. Grille (reprise de l'ordinateur, adaptée au téléphone)

Mêmes critères et mêmes points que `AUDIT-ECRANS-AGENDA.md` partie 1 (FOND : utilité 3, clarté 3, moins d'actions 2, justesse 2 ;
FORME : lisibilité 3, hiérarchie 2, cohérence 2, accessibilité 2, finition 1), avec ces seuils propres au téléphone :

| Critère | Seuil téléphone | Référence |
|---|---|---|
| Lisibilité | texte courant 19 px (ECR15), rien sous 16, ≤ 5 tailles + chiffres 34/44 ; **à 200 % rien de coupé** ; −0,5 par taille hors échelle, −1 si une information utile est coupée à 100 % ou à 200 % | ECR15, HIG Typography (Dynamic Type), W3C basse vision |
| Hiérarchie | 1 action principale pleine par écran, au pouce (bas de l'écran ou en tête de la fiche) | Material 3 (un seul bouton plein), HIG |
| Cohérence | une seule navigation (barre d'onglets) sur toutes les pages de 1er niveau ; « ‹ » seulement sur une page ouverte par-dessus | HIG Tab bars et Navigation bars ; Nielsen 4 |
| Accessibilité | cibles ≥ 24 px (WCAG 2.5.8 AA), principales ≥ 44 pt (HIG, WCAG 2.5.5 AAA) ; tout geste doublé d'un bouton (WCAG 2.5.1, 2.5.7) | WCAG 2.2, HIG Accessibility (44 × 44 pt, minimum 28) |
| Finition | rien de recouvert par un bouton flottant, rien de coupé, pas de grand vide | — |

Seuil de réussite : **9/10 en FOND et en FORME sur chaque écran, à 390 et 430 px, et à 200 % sans coupure.**

---

## 2. Notes de départ

| Écran | FOND | FORME | Ce qui retire le plus |
|---|---|---|---|
| Accueil (journée) | **8** | **7** | coupures (−1 clarté, −0,5 finition), « + » sur la liste (−0,5), pas d'onglets ici mais onglets ailleurs (−0,5), titres 17 px, accès à 0 au même rang |
| Jour par jour (Programme) | **6,5** | **4** | ancien style (cohérence 0), 9 tailles de 11 à 36 px, gros bloc violet avant les tâches, « RELANCE » en capitales, 8 jours sur une seule longue page (pas « une page par jour »), cible 61 × 20 |
| J'attends | **7** | **7,5** | « Reçu » en 2 appuis, pas de groupe « à relancer », « 12 j », sous-lignes coupées, mot cassé à 200 % |
| Dossiers (liste + ouvert) | **7,5** | **8** | retard absent de la ligne, doublons (« 4 en cours », étape en double), « 6 j », coupures |
| Idées (liste + revue) | **7** | **8** | liste inerte au doigt (−1,5 actions), deux boutons pleins |
| Ajouter | **9** | **7,5** | validation petite et loin du pouce, bloc Siri à chaque fois, deux actions principales (micro et ✓) |
| Fiche d'une tâche | **6,5** | **8** | deux niveaux (carte dépliée puis fiche), fiche sans le contenu de Claude, « Quand : Aujourd'hui » faux pour un retard, « Effacer » |

Détail FOND / FORME (grille point par point) :
- **Accueil** — FOND : utilité 2,5 (répond à « que faire », mais accès à 0 au même rang que le reste) ; clarté 1,5 (retards coupés,
  « 3 Aujourd'hui » à côté de « Encore 5 à faire ») ; actions 2 ; justesse 2. FORME : lisibilité 2 (17 px, coupures à 200 %) ;
  hiérarchie 2 ; cohérence 1,5 ; accessibilité 1,5 (11 cibles sur 17 sous 44 px) ; finition 0.
- **Programme** — FOND : utilité 2 ; clarté 1,5 (« 16 ouvertes en tout (toutes dates) », capitales) ; actions 1,5 ; justesse 1,5
  (compteurs du bloc violet sans lien avec l'accueil). FORME : lisibilité 1 ; hiérarchie 1 ; cohérence 0 ; accessibilité 1,5 ; finition 0,5.
- **J'attends** — FOND : utilité 2 ; clarté 2 ; actions 1 ; justesse 2. FORME : lisibilité 2 ; hiérarchie 1,5 ; cohérence 1,5 ;
  accessibilité 2 ; finition 0,5.
- **Dossiers** — FOND : utilité 2,5 ; clarté 1,5 ; actions 1,5 ; justesse 2 (le retard se voit à l'ouverture) ; FORME : lisibilité 2,5 ;
  hiérarchie 2 ; cohérence 1,5 ; accessibilité 2 ; finition 0 (coupure « En retard de … » dans le dossier ouvert).
- **Idées** — FOND : utilité 2 ; clarté 3 ; actions 0,5 ; justesse 1,5 (compteur « 5 idées à revoir » juste ici, mais la liste ne mène
  nulle part). FORME : lisibilité 2,5 ; hiérarchie 1,5 ; cohérence 1,5 ; accessibilité 2 ; finition 0,5.
- **Ajouter** — FOND : utilité 3 ; clarté 2,5 (« Raccourci » sans dire ce qu'il fait) ; actions 1,5 (valider loin du pouce) ;
  justesse 2. FORME : lisibilité 3 ; hiérarchie 1 ; cohérence 2 ; accessibilité 1 ; finition 0,5.
- **Fiche** — FOND : utilité 1,5 (rien de ce que Claude sait) ; clarté 1,5 ; actions 1,5 (2 niveaux) ; justesse 2 (« Aujourd'hui »
  pour un retard compté −1 en clarté). FORME : lisibilité 3 ; hiérarchie 2 ; cohérence 1 (deux fiches différentes, téléphone ≠
  ordinateur) ; accessibilité 1,5 ; finition 0,5 (grand vide sous les boutons).

---

## 3. Plan d'exécution (prêt à coder, un seul lot, une seule mise en ligne)

Ordre : d'abord le cahier (4), puis les corrections ci-dessous dans l'ordre des numéros. « Gain » = points gagnés selon la grille,
sur les écrans cités. Aucun calcul ni règle métier n'est changé, sauf P1 qui **réutilise** le calcul des 8 jours de l'ordinateur.

### Étape A — lisibilité et coupures (CSS seulement, sans risque)

| N° | Fichiers | Changement exact | Référence | Gain |
|---|---|---|---|---|
| A1 | `public/v4.css` l. 130-131 ; `public/jour.css` l. 91 ; `public/pages-v4.css` (`.attente4`, `.dossier4`, `.id7`, `.g-ligne .val`) | Titres : retirer `-webkit-line-clamp: 2` / `line-clamp` ; sous-lignes : retirer `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` ; remplacer `overflow-wrap: anywhere` par `overflow-wrap: break-word; hyphens: auto` (plus de « Rembourseme | nt ») ; dans les sous-lignes, le retard passe **en premier** (« En retard de 1 jour · Relance · Société Exemple ») | ECR9, ECR15 ; HIG Typography « Keep text truncation to a minimum » | tous : FOND clarté +1, FORME finition +0,5 |
| A2 | `public/v4.css` (`.a4 .tache .t` l. 130 : `1rem` → `1.118rem`) et mêmes lignes de `pages-v4.css` (`.attente4 .t`, `.dossier4 .t`, `.id7 .t`) | Titres de ligne à 19 px (base d'ECR15) au lieu de 17 ; la taille 17 disparaît de l'échelle ; marges verticales des lignes réduites de 2 px pour garder la densité | ECR15 (19 pt) ; W3C « Low vision needs » ; HIG (17 pt par défaut, on monte pour la basse vision) | tous : FORME lisibilité +0,5 |
| A3 | `public/jour.css` l. 150-151 | Onglets : libellé `font-size: min(1rem, 19px)` (16 px à 100 %, 19 px au plus), icônes `min(1.6rem, 30px)`, bouton ≥ 56 px de haut ; à 150 et 200 % (classe `.grand`) : icônes seules, `aria-label` gardé, libellé montré à l'appui long | ECR15 ; HIG Tab bars et Accessibility (Large Content Viewer pour les barres qui ne grandissent pas) | J'attends, Dossiers, Idées, Jours : FORME lisibilité +0,5 |
| A4 | `public/v4.css` l. 29 et 193-196 | Le « + » rond ne recouvre plus rien : la réserve de bas de page (`padding-bottom` = 60 + 34 + 16 px) vaut **aussi** sur l'accueil (retirer la restriction `:not(.v-jour)`) ; le « + » est caché sur la page des jours (voir P1 : bouton d'ajout pleine largeur dans la page) | Material 3 (un seul bouton flottant, jamais sur le contenu) ; finition | Accueil, Dossiers, Tout voir : FORME finition +0,5 |

### Étape B — une seule navigation

| N° | Fichiers | Changement exact | Référence | Gain |
|---|---|---|---|---|
| B1 | `public/index.html` (`#onglets`) ; `public/jour.js` (`demarrer`, l. 663 ; `charger`, l. 209-210) ; `public/v4.css` l. 28 | **Barre d'onglets sur toutes les pages de 1er niveau, accueil compris**, 4 onglets : **Jours** (la page des jours, qui s'ouvre sur Aujourd'hui = nouvel accueil) · **J'attends** · **Dossiers** · **Plus** (Agenda, Idées, Réponses prêtes, Tout voir, Un jour, Fait seul, À savoir, Réglages, Parler avec Siri). « Programme » quitte le téléphone (remplacé par Jours) ; « Mois » reste sur l'ordinateur. Retirer `body.v4.v-jour .onglets { display: none }` | HIG Tab bars (3 à 5 onglets, toujours visibles sur les vues de 1er niveau) ; Things 3, Todoist, Microsoft To Do iPhone : une barre fixe ; Nielsen 4 | tous : FORME cohérence +1 |
| B2 | `public/attends.js`, `public/dossiers.js`, `public/idees.js`, `public/tout.js` (en-têtes `.nav` / `tete6`) ; `public/pages-v4.css` | Pages de 1er niveau (J'attends, Dossiers, Plus) : plus de rond « ‹ » ni de rond « ··· » ; la page se relit seule au retour au premier plan (`visibilitychange`, déjà le cas de l'accueil) ; « Actualiser » devient un lien texte en bas de page. Pages ouvertes par-dessus (fiche, dossier ouvert, Idées, Agenda, Réglages) : un bouton texte « ‹ Nom de la page d'avant » de 44 px | HIG Navigation bars (le retour porte le nom de l'écran précédent) ; correction T1 de l'ordinateur | J'attends, Dossiers, Idées : FORME cohérence +0,5 |
| B3 | `public/accueil.js` l. 238-244 (`carte acces`) → `public/tout.js` (page Plus) | Les accès quittent l'accueil (ils sont dans « Plus ») ; dans Plus, les lignes à 0 sont regroupées sur une ligne « Rien en attente : Réponses prêtes, Un jour, Fait seul » ; les autres d'abord | « une chose par écran » (Franck) ; Things « Today » sans menu ; correction R5 de l'ordinateur | Accueil : FOND utilité +0,5, FORME hiérarchie +0,5 |

### Étape C — la page des jours (ECR33), après signature de la maquette

| N° | Fichiers | Changement exact | Référence | Gain |
|---|---|---|---|---|
| P1 | nouveau `public/jours-tel.js` + `public/jours-tel.css` ; `public/jour.js` (`charger('jour')` sur téléphone) ; données : vue `huit` existante (`api/_coeur/huitJours.js`, **aucune nouvelle route**, 12 fonctions Vercel inchangées) | La maquette `maquette-tel-jour.html`, décrite en 5 : 8 pages (J à J+7) en défilement natif `scroll-snap` ; tête (date, « ★ Aujourd'hui » / « Demain » / « Mercredi 16 », flèches ‹ › de 44 px) ; « 1 fait sur 6 » + barre fine ; sur Aujourd'hui seulement, la carte « Encore N à faire, dont 2 en retard » avec 3 pastilles qui s'ouvrent ; groupes dans cet ordre : Rendez-vous, En retard, À faire (relances et échéances avec leur mot), faites repliées ; « + Ajouter une action » pleine largeur ; le coach après ; 8 points en bas (boutons de 44 px) au-dessus des onglets. **Mêmes cartes et mêmes nombres que les 8 jours de l'ordinateur** (même calcul) | ECR22, ECR31, ECR32, ECR33 ; TickTick « Daily View » mobile ; Todoist iOS « Upcoming » (choisir un jour, glisser entre les jours) ; Things « Today » (rendez-vous en tête) ; Sunsama (« N faits sur M ») ; Apple Rappels « Aujourd'hui » = du jour + en retard | Jour par jour : FOND +3, FORME +5,5 (remplace Programme) ; Accueil : FOND +0,5 (justesse : mêmes nombres partout) |
| P2 | `public/jours-tel.js` | Gestes : toucher le rond = Fait (« Annuler » 4 s, ECR24 : la carte reste) ; toucher la carte = fiche (P3) ; appui long 450 ms puis glisser = changer l'ordre dans le jour (ECR23, TAC12) ; **pendant un glisser, tenir la carte 0,6 s au bord gauche ou droit = jour d'avant / d'après** (comme les icônes de l'écran d'accueil de l'iPhone) ; **aucun balayage de côté sur une carte** (il change de jour : un seul geste par direction) ; chaque geste a son bouton (fiche : « Demain », « Déplacer à… ») | ECR23, ECR28, ECR35 ; HIG Gestures (ne pas faire entrer deux gestes en conflit) ; WCAG 2.5.7 (glisser doublé d'un appui simple) | Jour par jour : FOND actions +0,5, FORME accessibilité +0,5 |

### Étape D — fiche, J'attends, Dossiers, Idées, Ajouter

| N° | Fichiers | Changement exact | Référence | Gain |
|---|---|---|---|---|
| F1 | `public/jour.js` l. 613 et `oc.fiche` l. 278 ; `public/accueil.js` (carte dépliée des tâches) | Sur le téléphone, toucher une **tâche** ouvre directement la fiche pleine page (plus de carte dépliée à 6 boutons) ; relances et échéances gardent leur fiche d'attente (`public/attente.js`) | Todoist iOS (toucher une tâche ouvre sa page) ; « une chose par écran » (Franck) | Fiche : FOND actions +0,5, FORME cohérence +0,5 |
| F2 | `public/fiche.js` (`pageFiche`, l. 38-60) en reprenant le contenu de `public/huit-fiche.js` (ordinateur, C105-C106) | Fiche du téléphone = celle de l'ordinateur, en une colonne : titre (modifiable sur place, ECR43) ; puce « En retard de 2 jours · prévu samedi 12 » (remplace « Quand : Aujourd'hui ») ; **« Fait » plein, pleine largeur, en tête** (ECR42) ; « Demain » et « Déplacer à… » (7 jours + « Un jour » + « Autre date… ») ; « Ce que Claude a compris » avec sa source ; liens Ouvrir le mail / Dossier / documents ; Prochaine étape ; en bas « Archiver cette action » (remplace « Effacer », en gris, « Annuler » 4 s) | ECR27, ECR38, ECR41, ECR42, ECR43, C105-C106 ; HIG (libellé = ce qui se passe vraiment) | Fiche : FOND +2,5, FORME +1 |
| J1 | `public/attends.js` (`pageAttends`, `ligneAttenteHTML`, `sousLigneAttente`) ; `public/pages-v4.css` l. 155-160 | Le téléphone reçoit volontairement ce que l'ordinateur a (A2-A4) : groupes « À relancer aujourd'hui (N) » puis « On attend » ; « Reçu » sur la ligne (pastille de 44 px, à droite ; sous le texte à 150-200 %) ; « depuis 12 jours » ; contact et dossier sur une ligne, état de la relance sur la sienne. Passer le mode par un nom (`{ tel: true }`), jamais par un numéro de ligne (défaut G1 du 14/12) | GTD « En attente » ; Microsoft To Do (cocher depuis la liste) ; Nielsen 2 | J'attends : FOND +2, FORME +1 |
| D1 | `public/dossiers.js` (`ligneDossier` l. 52, `sousLigneDossier`, `pageDossiers4`, `pageDossier`) | Ligne : « Ensuite : … · en retard de 2 jours » en corail ; retirer « 4 en cours » (garder « À toi 4 ») ; « Pas encore lancé » montre le 1er titre. Dossier ouvert : plus de carte « Ensuite » séparée, la 1re ligne de « À faire » porte le mot « Ensuite » ; « depuis 6 jours » ; « Écrire l'objectif de fin » aligné sous le titre | Todoist / Things (retard en rouge sur la tâche du projet) ; Nielsen 8 | Dossiers : FOND +1,5, FORME +0,5 |
| I1 | `public/idees.js` (`ligneIdee` l. 54 : le paramètre `pc` ne commande plus le clic ; `carteRevue` l. 92) ; `public/pages7.css` | Chaque idée s'ouvre au doigt (page par-dessus, `carteRevue(i, …, seule = true, sansCompte = true)`) ; « + Noter une idée » pleine largeur en bas ; revue : « J'en fais une tâche » plein, « J'en fais un dossier » en contour | Things « Un jour » (chaque élément s'ouvre) ; Material 3 (un seul bouton plein) | Idées : FOND +2, FORME +1 |
| J2 | `public/ajouter.js` l. 40 et 139-156 ; `public/pages-v4.css` (`.f4`) | Ajouter : la validation devient un bouton **pleine largeur « Ajouter »** sous la saisie, collé au-dessus du clavier (le rond ✓ du haut disparaît ; Entrée reste) ; le micro reste le gros bouton rond (la voix d'abord) ; le bloc « Ajouter avec Siri » part dans Plus › Parler avec Siri | Règles de Franck (gros boutons pleine largeur, voix + bouton) ; HIG (action principale à portée du pouce) | Ajouter : FOND +0,5, FORME +1,5 |
| C1 | `public/accueil.js` (carte de la journée) | Compteurs en mots : « 3 prévues aujourd'hui » au lieu de « 3 Aujourd'hui » ; dans la page Jours, les pastilles « 2 en retard » (va au groupe), « 4 j'attends », « 1 réponse prête » (ouvrent leur page) | Nielsen 1 et 2 | Accueil : FOND clarté +0,5 |

### Étape E — tests et mise en ligne

1. `tests/ecrans-lot3.mjs` : le contrôle « J-E2 aucune ligne ordinateur » devient « téléphone : Reçu sur la ligne, depuis N jours » (J1
   change le téléphone **exprès**) ; ajouter l'attente explicite avant E-E1 (défaut F9 du 14/12).
2. `tests/orga-ecran.test.js` : ECR16 (onglets sur l'accueil, 4 onglets) ; nouveau `tests/ecrans-tel-jours.mjs` (390 et 430, 100 et
   200 %) : 8 pages, point marqué, 0 texte coupé (`scrollWidth` = `clientWidth` et aucune `text-overflow`), 0 cible < 44 px pour les
   ronds, flèches, points et onglets, rien sous le « + », mêmes nombres que la vue `huit`.
3. Monter les `?v=` (index.html, imports, SHELL et VERSION de `sw.js`), `npm test`, `node tests/ecrans.mjs`, `node tests/ecrans-8jours.mjs`
   (rien ne doit changer sur l'ordinateur : `body.pc8` intact), puis `capture-tel-audit.mjs ../wt-… tel-audit-apres` et notation par un
   relecteur indépendant ; vérification de la production (routes en 200 ou 401, jamais 500).

### Notes visées après le plan

| Écran | FOND avant → visé | FORME avant → visée |
|---|---|---|
| Accueil (= page Aujourd'hui des Jours) | 8 → **9,5** | 7 → **9,5** |
| Jour par jour | 6,5 → **9,5** | 4 → **9,5** |
| J'attends | 7 → **9** | 7,5 → **9,5** |
| Dossiers | 7,5 → **9** | 8 → **9,5** |
| Idées | 7 → **9** | 8 → **9,5** |
| Ajouter | 9 → **9,5** | 7,5 → **9** |
| Fiche | 6,5 → **9** | 8 → **9,5** |

**16 corrections** (A1-A4, B1-B3, P1-P2, F1-F2, J1-J2, D1, I1, C1), plus l'étape E (tests) et les 7 lignes de cahier de la partie 4. Les gains
sont des estimations par la grille, à confirmer par les captures « après ».

---

## 4. Choix tranchés qui changent une décision écrite (à écrire au cahier dans le même lot)

Franck a délégué ces choix le 14/12 ; ils sont tranchés ici, avec leur référence. Ils doivent être écrits au cahier (nouvelle demande
de changement « Téléphone, bonnes pratiques iPhone ») avant le code.

| Décision écrite | Ce qui change | Pourquoi |
|---|---|---|
| **ECR16** : « pas d'onglets en bas sur l'accueil du téléphone », « + » rond, retour « ‹ Aujourd'hui » | Onglets sur toutes les pages de 1er niveau, accueil compris (B1) ; « ‹ » seulement sur les pages ouvertes par-dessus (B2) | HIG Tab bars ; une seule navigation (constat 3) |
| **Commentaire de `v4.css` du 08/12** (retour de Franck) : titre 17 px « sur 2 lignes au plus » | 19 px, jamais coupé (A1, A2) ; la base reste fixe (l'agrandissement de l'iPhone n'est toujours pas suivi, seul le réglage de l'appli l'est, comme décidé le 08/12) | ECR9 et ECR15 sont des exigences signées ; le 08/12 réglait surtout la taille de l'iPhone, gardée ici |
| **ECR2** (accueil v4 qui défile, accès en bas) | L'accueil devient la page « Aujourd'hui » de Jours ; la carte de la journée (anneau, ECR8) reste en tête ; les accès passent dans Plus (B3, P1) | ECR22 dit déjà que les 8 jours remplacent l'accueil ; « une chose par écran » |
| **ECR33** : « dessinée et validée par Franck plus tard » | Maquette faite (`maquette-tel-jour.html`) ; reste sa signature, exigée par ECR33 et ECR12, avant tout code de l'étape C | — |
| **Programme** (onglet du téléphone) | Retiré du téléphone, remplacé par Jours ; « Mois » reste sur l'ordinateur | constat 2 (ancien style, 4/10 en forme) |
| **Carte dépliée « façon Things »** des tâches (accueil) | Toucher une tâche ouvre la fiche pleine page (F1) | une seule fiche, la même que l'ordinateur ; une chose par écran |
| **« Effacer »** (fiche, Q11) | « Archiver cette action », même effet (Archivé, « Annuler » 4 s) | le mot dit ce qui se passe (rien n'est supprimé) |

Aucun autre choix de Franck n'est contredit : style doux, crème, jamais de noir, coach après les boutons, « Annuler » 4 s, voix + gros
bouton, rien de supprimé.

---

## 5. Maquette proposée de la page « un jour » (ECR33)

Fichier : `(dossier de travail de l’audit) maquette-tel-jour.html`
(statique, données inventées, style de l'appli, s'ouvre sur l'iPhone ou le PC ; aperçu : `tel-audit-avant/maquette-vue.png`).
Quatre téléphones : 1) la page vivante (glisser, ‹ ›, points, cocher avec « Annuler », toucher une carte ouvre la fiche) ; 2) la fiche ;
3) « Déplacer à… » ; 4) le texte à 200 %. Contrôlée : 0 cible < 24 px, tailles 16/19/30 px seulement (+ 15 px pour la fausse barre d'état
de l'iPhone, masquée aux lecteurs d'écran), aucune erreur.

Description précise (de haut en bas, 390 × 844) :
1. **Tête** : petite date grise 16 px (« lundi 14 décembre » ; « dans 3 jours » pour les jours suivants), titre 30 px
   (« ★ Aujourd'hui », « Demain », « Mercredi 16 »), flèches ‹ › rondes de 44 px à gauche et à droite (‹ grisée sur Aujourd'hui,
   › grisée sur J+7). À 150-200 % les flèches s'effacent, le titre passe à la ligne, les points restent.
2. **Avancement** : « 1 fait sur 6 » et une barre bleue fine (comme Sunsama).
3. **Sur Aujourd'hui seulement** : la carte douce bleu pâle « Encore 5 à faire, dont 2 en retard » et 3 pastilles qui s'ouvrent
   (« 2 en retard » en corail, « 4 j'attends », « 1 réponse prête »). C'est l'anneau d'ECR8 en plus sobre ; l'anneau peut rester à la
   place des pastilles si Franck y tient à la signature.
4. **Rendez-vous** : heure en violet 19 px (« 16 h 30 »), titre, durée et lieu ; toucher = Calendrier (AGE3).
5. **En retard** (titre corail) : ronds corail, « En retard de 2 jours » en premier sur la sous-ligne.
6. **À faire aujourd'hui** : titres 19 px sur autant de lignes qu'il faut, une sous-ligne 16 px ; relances = rond pointillé bleu et
   mot « Relance » ; échéances = mot « Échéance » violet ; rond = zone de 44 px.
7. **« ✓ 1 déjà faite · voir »** repliée (les faites restent dans leur jour, ECR24).
8. **« ＋ Ajouter une action »** pleine largeur, bleu plein (seule action pleine de la page ; « ce jour-là » sur les autres jours).
9. **Coach** : une phrase dans le bandeau bleu pâle, après les boutons.
10. **8 points** (boutons de 44 px, le jour visible en trait bleu), puis la **barre d'onglets** Jours · J'attends · Dossiers · Plus.
Jour vide : « Rien de prévu ce jour-là. » puis le bouton d'ajout.

---

## 6. Comparatif sourcé (complément mobile du comparatif ordinateur)

Le comparatif de l'ordinateur (`AUDIT-ECRANS-AGENDA.md` partie 3, sources CMP1 à N1) reste valable ; voici ce qui est propre au téléphone.

| Sujet | Ce que font les meilleures applis / règles | Ce qu'on en retient |
|---|---|---|
| Vue jour par jour | **TickTick** : « Daily View » et « 3-Day View » réservées au téléphone [TT3, TT4]. **Todoist iOS** : « Upcoming », on glisse le sélecteur de semaine en haut et on touche un jour pour voir ses tâches [TD3]. **Things 3 iPhone** : rendez-vous en tête d'Aujourd'hui et de chaque jour d'« À venir » ; le bouton « Magic Plus » se glisse pour ajouter au bon jour [TH4, TH5]. **Apple Rappels iPhone** : « Aujourd'hui » = du jour + en retard [AP2]. **Sunsama** : l'appli mobile existe mais reste plus pauvre que le web (avis d'utilisateurs, source faible) [SU5] ; on garde son « N faits sur M ». | P1 : une page par jour, rendez-vous en tête, retards dans Aujourd'hui, avancement. Pas de bande de semaine en plus : les 8 points d'ECR32 suffisent et restent lisibles. |
| Ajouter | **Things** : un seul bouton d'ajout, qui ajoute là où l'on est [TH4]. **Microsoft To Do** « Ma journée » [MS1]. | Un seul ajout par page (P1, A4) ; Ajouter avec gros bouton pleine largeur (J2). |
| Navigation | **Apple HIG Tab bars** : barre d'onglets pour les vues de 1er niveau [HIG1]. | B1, B2. |
| Texte | **HIG Typography** : corps 17 pt par défaut, minimum 11 ; Dynamic Type ; « garder les coupures au minimum quand le texte grandit » ; « adapter la mise en page aux grandes tailles » [HIG2, HIG3]. | A1, A2, A3 (19 px pour la vue de Franck, rien de coupé à 200 %). |
| Cibles | **HIG Accessibility** : contrôle 44 × 44 pt par défaut, 28 × 28 minimum [HIG4] ; **WCAG 2.2** 2.5.8 (24 px, AA), 2.5.5 (44 px, AAA), 2.5.7 (glisser doublé d'un appui) [W1-W3]. | A3, P1, P2. |

Sources ajoutées (consultées le 14/12/2026) :
- [TT3] TickTick Help, « Week View » (Daily View et 3-Day View sur mobile) — https://help.ticktick.com/articles/7055782149730861056
- [TT4] TickTick Blog, « Calendar Quickstart » (List View et 3-Day View réservées au mobile) — https://blog.ticktick.com/2020/11/30/ticktick-calendar-quickstart/
- [TD3] Todoist Help, « Plan your week with the Upcoming view » — https://www.todoist.com/help/todoist/get-started/plan-your-week-with-the-upcoming-view-OKOg1mR8
- [TH4] Cultured Code, Things features (Magic Plus, Jump Start) — https://culturedcode.com/things/features/
- [TH5] Things Support, « iPhone Release Notes » (rendez-vous en tête d'Aujourd'hui et d'À venir) — https://culturedcode.com/things/support/articles/2409121/
- [AP2] Apple Support, « Use Smart Lists in Reminders on iPhone » (Today = du jour et en retard) — https://support.apple.com/guide/iphone/use-smart-lists-iphe882772ed/ios
- [SU5] Reddit r/productivity, « Sunsama mobile app is disappointing » (avis d'utilisateurs, source faible) — https://www.reddit.com/r/productivity/comments/1lmkqkv/sunsama_mobile_app_is_disappointing/
- [HIG1] Apple HIG, « Tab bars » — https://developer.apple.com/design/human-interface-guidelines/tab-bars
- [HIG2] Apple HIG, « Typography » (Dynamic Type, tailles, coupures) — https://developer.apple.com/design/human-interface-guidelines/typography
- [HIG3] Apple HIG, « Layout » (prévoir les changements de taille du texte) — https://developer.apple.com/design/human-interface-guidelines/layout
- [HIG4] Apple HIG, « Accessibility » (44 × 44 pt, minimum 28 × 28) — https://developer.apple.com/design/human-interface-guidelines/accessibility

Limites : les écrans des applis concurrentes n'ont pas été capturés sur un iPhone (sources écrites seulement) ; le geste « tenir au bord
pour changer de jour » est repris de l'écran d'accueil de l'iPhone, pas d'une source écrite ; les captures sont faites dans Chromium
avec un profil iPhone, pas dans Safari : à revoir sur l'iPhone de Franck à la recette (barre d'adresse, clavier, zone du bas).
