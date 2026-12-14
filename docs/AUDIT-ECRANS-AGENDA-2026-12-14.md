> Copie du rapport d’audit du 14/12/2026 (décision C122 de `docs/DECISIONS-AGENDA.md`). Les corrections ont été faites dans le même
> lot ; H1 et H3 ont reçu l’accord de Franck le 14/12 (« oui fais les deux »), qui remplace C102 sur ces deux points.

# Audit des écrans « organisation » de Mon QG sur ordinateur (14/12/2026)

Périmètre : Résumé, 8 jours (vue Trello), J'attends, Dossiers et Idées sur ordinateur (`?pc8=1`, barre de menu en bas).
Code audité : production du 14/12/2026 (commit aa2534e9). Lecture seule : aucune ligne du code changée par l’audit.
Captures réelles (Playwright, Chromium, faux serveur, données inventées, aucune donnée de Franck) à 1440 × 900 et 1280 × 800,
prises hors du dépôt (non versionnées), avec un script repris de `tests/ecrans-8jours.mjs`.

Méthode reprise de la compta (DC46, DC47) : une note de FORME et une note de FOND par écran, sur ordinateur, par un relecteur
indépendant sur des captures ; but 9/10 sur chaque écran ; aucun calcul ni règle métier changé par les corrections de forme.

---

## 0. Ce qui a été mesuré (chiffres des captures, identiques à 1440 et 1280 px)

| Écran | Tailles de texte vues (px) | Textes < 16 px | Contraste < 4,5:1 | Cibles < 24 px (WCAG 2.5.8) | Cibles < 44 px de haut | Focus clavier |
|---|---|---|---|---|---|---|
| Résumé | 14,9 · 17 · 25,5 · 28 | 18 / 61 | 0 | 0 | 10 / 18 | visible partout (2 px bleu) |
| 8 jours | **12,75** · 14,9 · 28 | **65 / 66** | 0 | **12** (rond à cocher 16 × 16, « + » entre deux 256 × 10) | 33 / 48 | visible ; rond et crayon cachés sans souris |
| Fiche (8 jours) | 12,75 · 14,9 · 23,8 · 25,5 · 28 | 87 / 90 | 0 | 15 (rond 16 × 16, « Ouvrir le dossier » 21 px, « Sources » 21 px) | 44 / 61 | visible |
| J'attends | 14,9 · 16 · 17 · 19 · 22 · 34 | 24 / 31 | 0 | 0 | 14 / 16 | visible |
| Dossiers | 14,9 · 16 · 19 · 34 | 18 / 28 | 0 | 0 | 10 / 19 | visible |
| Idées | 14,9 · 16 · 19 · 30 | 20 / 29 | 0 | 0 | 10 / 13 | visible ; **les lignes d'idées ne sont pas atteignables** (ni clic ni Tab) |

Police système (Segoe UI sous Windows), fond crème #F6F5F1, texte #172B4D, aucun noir pur, aucune erreur JavaScript, aucun
défilement de côté de la page. Les contrastes passent tous AA (aucun < 4,5:1) ; ce n'est pas le point faible. Le point faible
est la **taille** (8 jours : presque tout sous 16 px) et l'**incohérence** entre les deux familles d'écrans.

Constats vus sur les captures (preuves : nom du fichier) :
1. **Deux appli en une** : Résumé et 8 jours sont « Trello » (titre 28 px à gauche, pleine largeur, `+ Ajouter` en haut à
   droite) ; J'attends, Dossiers, Idées sont l'écran **du téléphone** centré sur 600 px (rond « ‹ » retour, rond « ··· », titre
   34 px), avec 58 % de la largeur vide à 1440 px (`attends-1440.png`, `dossiers-1440.png`, `idees-1440.png`).
2. **Bug de superposition** : sur Dossiers, le rond bleu « + » (`.a4 .plus`, téléphone) recouvre l'onglet « Dossiers » de la
   barre du bas (`dossiers-1440.png`, `dossiers-1280.png`) ; à l'ouverture d'un dossier, « + Ajouter » chevauche le rond « ··· »
   du panneau (`dossiers-detail-1440.png`).
3. **Résumé incohérent avec la colonne du jour** : « Tâches aujourd'hui 3 » et « Relances aujourd'hui 0 », alors que la colonne
   Aujourd'hui montre 5 tâches (dont 1 en retard) et 1 relance en retard, et que l'en-tête dit « 1 sur 6 fait » (`resume-1440.png`
   contre `8jours-1440.png`). Les retards ne sont pas comptés dans « Aujourd'hui » du tableau, mais le sont dans la colonne.
4. **Résumé** : « ? » en ambre sur toute la ligne « Mails à répondre », expliqué seulement dans une infobulle ; les nombres du
   tableau ne s'ouvrent pas ; 40 % de l'écran vide à droite ; tuiles à 0 (Réponses prêtes, Un jour, Fait seul) aussi grosses que
   les autres.
5. **8 jours** : seulement 5 colonnes sur 8 visibles à 1440 (4,5 à 1280, la 5e coupée) et aucune barre de défilement ni repère
   « où suis-je » visible dans la capture (ECR32 prévoit des points) ; barres de couleur (bleu = relance, violet = rendez-vous)
   sans légende ni mot ; « 1 / 6 » sans unité ; grand vide mauve sous les colonnes ; rond à cocher seulement au survol (C102).
6. **J'attends** : la seule information « à agir » (« Relance à faire aujourd'hui ») est coupée en « Relance… » ; « Reçu » exige
   de déplier la ligne (2 clics) ; « 12 j » sans mot.
7. **Dossiers** : un dossier avec une étape en retard (Prêt immobilier, 2 jours) ne le montre pas dans la liste (seulement à
   l'ouverture) ; « 4 en cours » et « À toi 4 » disent la même chose deux fois.
8. **Idées** : la liste n'est pas cliquable : pour transformer une idée précise en tâche, il faut lancer la revue et passer les
   idées plus anciennes ; aucune saisie sur place.

---

## 1. Grille de notation (reprise pour la note « après »)

Chaque note est sur 10 ; on retire des points selon des critères chiffrés, vérifiables sur les captures et `mesures.json`.

### FOND (utilité, clarté de l'information, moins d'actions, justesse) — 10 points

| Critère | Points | 100 % des points si… | Retraits |
|---|---|---|---|
| Utilité | 3 | l'écran répond en 5 s à « qu'est-ce que je fais maintenant ? » ; la 1re chose à faire est en haut | −1 si l'information n'est pas actionnable sur place ; −1 si la priorité (retard, dû aujourd'hui) n'est pas visible sans clic ; −0,5 par bloc sans usage (vide, tuile à 0 mise au même rang) |
| Clarté de l'information | 3 | chaque chiffre, couleur et abréviation a un mot ; aucun texte coupé qui porte une information utile | −0,5 par code non expliqué (couleur seule, « ? », « 1 / 6 », « 12 j ») ; −1 par information utile tronquée ; −0,5 par doublon d'information |
| Moins d'actions | 2 | l'action la plus fréquente se fait en 1 clic depuis la liste (Fait, Reçu, Garder…) | −1 par action fréquente à 2 clics ou plus ; −0,5 si l'action dépend du survol sans autre chemin visible |
| Justesse | 2 | les nombres de deux écrans qui parlent de la même chose sont égaux ; rien d'affiché faux | −1 par incohérence chiffrée entre écrans ; −1 par état important caché (retard non montré) |

### FORME (lisibilité, hiérarchie, cohérence, accessibilité, finition) — 10 points

| Critère | Points | 100 % des points si… | Retraits |
|---|---|---|---|
| Lisibilité | 3 | texte courant ≥ 16 px (ECR15 : rien sous 16 pt à la base) et ≤ 5 tailles ; lignes ≤ 80 caractères ; contraste ≥ 7:1 pour le texte courant (recommandation basse vision W3C) | −1 si > 50 % des textes < 16 px ; −0,5 si un texte < 13 px ; −0,5 si > 5 tailles ; −0,5 si contraste du texte courant < 7:1 |
| Hiérarchie | 2 | 1 titre, 1 action principale, l'urgent ressort ; l'écran remplit la largeur utile | −0,5 par action principale doublée ; −0,5 si > 35 % de la largeur vide à 1440 px ; −0,5 si l'urgent n'a pas de poids visuel |
| Cohérence | 2 | même en-tête, mêmes marges, même navigation sur les 5 écrans (Nielsen 4) | −1 si deux styles d'en-tête/navigation ; −0,5 par contrôle en double (retour + barre, deux « + ») |
| Accessibilité | 2 | WCAG 2.2 AA : cibles ≥ 24 px (2.5.8), focus visible (2.4.7) et jamais caché (2.4.11), rien seulement au survol ; cibles principales ≥ 44 px (HIG / 2.5.5 AAA) vu la vue de Franck | −1 si une cible < 24 px ; −0,5 si une action n'existe qu'au survol ; −0,5 si > 50 % des cibles < 44 px de haut |
| Finition | 1 | aucun chevauchement, aucun texte coupé, aucun grand vide involontaire | −0,5 par chevauchement ; −0,5 par grand vide ou coupure |

Seuil de réussite : **9/10 en FOND et 9/10 en FORME sur chaque écran, aux deux tailles (1440 × 900, 1280 × 800)**.

---

## 2. Notes de départ et corrections par écran

Les corrections sont classées par gain attendu (le plus fort d'abord). « T » = correction transverse (sert plusieurs écrans) ;
son gain est compté sur chaque écran concerné. Les gains sont des estimations par la grille ci-dessus, pas des promesses.

### Corrections transverses (à faire d'abord)

| N° | Fichiers | Ce qui change | Référence | Écrans |
|---|---|---|---|---|
| T1 | `public/huit.css` (règles `body.pc8`), `public/v4.css`, `public/pages-v4.css`, en-têtes de `public/attends.js`, `public/dossiers.js`, `public/idees.js` (`tete6`/`.nav`) | Sur ordinateur (`body.pc8`) : **un seul en-tête** pour les 5 pages, celui du Résumé (`.h8-haut` : titre à gauche, date / nombre à côté) ; **retirer** le rond « ‹ » retour (la barre du bas suffit) et le rond « ··· » (Actualiser passe en petit bouton texte ou disparaît : la page se relit seule) ; même marge gauche que la planche | Nielsen 4 « cohérence et standards » ; Things 3 et Todoist : un seul gabarit de liste pour Aujourd'hui / À venir / Projets | J'attends, Dossiers, Idées |
| T2 | `public/huit.css`, `public/pages-v4.css` | Pages liste sur ordinateur **en deux volets** (maître-détail) : liste à gauche (≈ 560–640 px), détail à droite sur le reste (au lieu de 600 px centrés + 58 % de vide) ; le détail ouvert par défaut sur la 1re ligne | Apple Rappels sur Mac (listes intelligentes à gauche, contenu à droite), Things 3 Mac, Sunsama (le détail s'ouvre à côté) | J'attends, Dossiers, Idées |
| T3 | `public/v4.css` l. 193 (`.a4 .plus`), `public/huit.css` | **Cacher le rond « + » du téléphone sur ordinateur** (`body.pc8 .a4 .plus { display:none }`) : « + Ajouter » en haut à droite suffit ; **décaler** « + Ajouter » quand un panneau latéral est ouvert (`body.pc8.dossier-cote .h8-plus { right: calc(var(--col) + 1.5rem) }`) | correction d'un chevauchement (finition) ; Material 3 : un seul bouton flottant par écran | Dossiers (et toute page `.a4` sur ordinateur) |
| T4 | `public/huit.css` (`.h8-barre button`, `.h8-plus`, `.h8-voir`) | Barre du bas et « + Ajouter » : cibles de **44 px de haut** (aujourd'hui ≈ 36 px), texte 16 px ; garder l'aspect Trello | Apple HIG 44 × 44 pt ; WCAG 2.5.5 (AAA, 44 px) ; besoin de Franck (« gros boutons ») | les 5 |
| T5 | `public/huit.css` (variables `--h8-gris`, `--h8-gris2`, `.h8-haut p`, `.h8-d`) | Textes gris secondaires : #44546F au minimum partout (déjà le cas pour la plupart), jamais #626F86 pour une information ; viser ≥ 7:1 sur le texte courant | W3C, besoins basse vision (contraste 7:1 recommandé) | les 5 |

> Point à trancher par Franck, **non compté** dans les gains : C102 (« même grosseur que Trello », 14 px) contredit ECR15
> (« rien sous 16 pt »). L'audit ne change pas la taille des cartes sans son accord. Proposition (une ligne) : garder les
> proportions Trello mais partir de 16 px sur l'ordinateur (titres de carte 16 px, détails 14 px, en-têtes de colonne 16 px
> demi-gras), le réglage « Taille du texte » (ECR15) restant. Si Franck dit non, la note de FORME des 8 jours plafonne à
> ≈ 8,5 en lisibilité selon la grille (voir 8 jours, correction H1).

---

### 2.1 Résumé — FOND 5,5 / 10 · FORME 6,5 / 10

**Fond** : utilité 1,5/3 (un tableau de 20 nombres, aucun ne s'ouvre, rien ne dit quoi faire maintenant) ; clarté 1,5/3
(« ? » sur toute une ligne sans mot, tuiles à 0 au même rang que les autres) ; actions 1,5/2 ; justesse 1/2 (« Tâches
aujourd'hui 3 / Relances 0 » contre 5 tâches et 1 relance en retard dans la colonne du jour, « 1 sur 6 fait »).
**Forme** : lisibilité 2/3 (17 px, mais en-tête gris 14,9 px) ; hiérarchie 1/2 (tableau dominant, 40 % vide à droite, deux
boutons bleus pleins « + Ajouter » et « Voir les 8 jours ») ; cohérence 1,5/2 ; accessibilité 1,5/2 (cibles de la barre < 44 px) ;
finition 0,5/1 (vide à droite et en bas).

| # | Fichier | Ce qui change | Référence | Gain attendu |
|---|---|---|---|---|
| R1 | `api/_coeur/huitJours.js` (`nombres`, l. ≈ 182) — calcul d'affichage seulement | « Aujourd'hui » du tableau = **les cartes de la colonne Aujourd'hui** (retards et relances dues comprises, ECR22) ; même chiffre que l'en-tête « N sur M » et que la colonne ; test de garde : somme des genres du jour = cochables de la colonne | Apple Rappels : « Aujourd'hui » inclut les rappels en retard ; Nielsen 1 (état du système exact) | FOND +1 (justesse) |
| R2 | `public/huit.js` (`resume`), `public/huit.css` | En haut, avant le tableau, **une phrase et un bouton** : « Aujourd'hui : 6 choses, dont 2 en retard » + « Commencer » (ouvre les 8 jours sur la colonne du jour, 1re carte en retard choisie) | Microsoft To Do « Ma journée », Sunsama « planification du jour », Things « Aujourd'hui » | FOND +1 (utilité) ; FORME +0,5 (hiérarchie) |
| R3 | `public/huit.js` (`resume`) | Chaque nombre du tableau **cliquable** (ouvre les 8 jours filtrés sur ce genre et cette période, ou l'onglet lié : Relances → J'attends, Rendez-vous → Agenda) ; `<td><button>` avec un libellé lisible (« 3 tâches aujourd'hui ») | TickTick / Todoist : les compteurs des listes intelligentes s'ouvrent ; Nielsen 7 (efficacité) | FOND +0,5 (actions) |
| R4 | `public/huit.js`, `public/huit.css` | « ? » remplacé par une ligne en mots sous le tableau : « Mails à répondre : pas encore lus aujourd'hui » (même texte que la source D1), cellules vides grisées « — » | Nielsen 1 et 9 (dire l'état, en mots) | FOND +0,5 (clarté) |
| R5 | `public/huit.js` (`resume`), `public/huit.css` (`.h8-tuiles`) | Tuiles : celles à 0 en ligne simple « Rien en attente : Réponses prêtes, Un jour, Fait seul » ; tuiles avec un chiffre ≠ 0 d'abord ; tableau + tuiles côte à côte à partir de 1280 px (tableau à gauche, accès à droite) pour remplir la largeur | Material 3 / HIG : densité et hiérarchie (le vide ne porte rien) ; Notion Calendar : une seule colonne d'accès | FORME +1 (hiérarchie, finition) ; FOND +0,5 (clarté) |
| R6 | `public/huit.css` | « Voir les 8 jours » en bouton secondaire (contour bleu) puisque « Commencer » (R2) devient l'action principale ; un seul bouton plein par écran avec « + Ajouter » | Material 3 : une seule action principale (filled) par vue | FORME +0,5 (hiérarchie) |
| T1–T5 | voir plus haut | cibles 44 px, gris plus foncés | HIG, WCAG | FORME +0,5 |

Note visée après corrections : **FOND 9 · FORME 9**.

---

### 2.2 Les 8 jours (vue Trello) — FOND 7,5 / 10 · FORME 6,5 / 10

**Fond** : utilité 2,5/3 (c'est l'écran central, bien rempli : retards en étiquette rouge, ajout dans la colonne et entre deux,
glisser) ; clarté 2/3 (barres de couleur sans mot, « 1 / 6 » sans unité) ; actions 1,5/2 (cocher seulement au survol : un
déficient visuel ne voit pas le rond tant qu'il n'a pas visé la carte) ; justesse 1,5/2 (Résumé ≠ colonne, voir R1).
**Forme** : lisibilité 1,5/3 (65 textes sur 66 sous 16 px, détails à 12,75 px) ; hiérarchie 1,5/2 (Aujourd'hui seulement
marquée par un filet bleu de 3 px) ; cohérence 1,5/2 ; accessibilité 0,5/2 (rond 16 × 16 et « + » entre deux de 10 px de haut :
sous le minimum WCAG 2.5.8 de 24 px ; rond et crayon seulement au survol) ; finition 0,5/1 (5 colonnes sur 8 visibles, la 5e
coupée à 1280, aucun repère de position, grand vide mauve).

| # | Fichier | Ce qui change | Référence | Gain attendu |
|---|---|---|---|---|
| H1 | `public/huit.css` (`.h8-t`, `.h8-d`, `.h8-r`, `.h8-tete h2`, `.h8-ajout`) | **Sous réserve de l'accord de Franck (C102 contre ECR15)** : cartes 16 px / détails 14 px / en-têtes 16 px demi-gras, colonnes 300 px ; sinon au minimum : détails et étiquette retard de 12,75 à 13,6 px (0,8 rem) et en-têtes de colonne 16 px | ECR15 ; W3C basse vision (12 pt ralentit la lecture) ; Trello garde ses proportions | FORME +1 (lisibilité) — +0,5 seulement sans accord |
| H2 | `public/huit.css` (`.h8-rond`, `.h8-entre`) | Zone de clic du rond : **24 × 24 px minimum** (le rond dessiné peut rester à 16 px, la zone autour grandit, `padding` ou `::before`) ; « + » entre deux : zone de 24 px de haut (ligne pointillée inchangée) | WCAG 2.2 SC 2.5.8 (24 × 24 CSS px, niveau AA) ; Google « 48 dp avec marge » | FORME +1 (accessibilité) |
| H3 | `public/huit.css` (`.h8-rond`, `.h8-carte:focus-within`) | Rond **toujours visible en gris pâle** sur les cartes de la colonne Aujourd'hui (et à la prise de focus clavier), plein au survol comme aujourd'hui : on coche sans chercher ; ailleurs le survol Trello reste | Things 3, Todoist, Apple Rappels, Microsoft To Do : la case est toujours là ; Nielsen 6 (reconnaître plutôt que se souvenir). À valider par Franck (C102 a choisi « au survol ») | FOND +0,5 (actions) ; FORME +0,5 (accessibilité) |
| H4 | `public/huit.js` (`carte`), `public/huit.css` (`.h8-sorte`) | La barre de couleur porte **son mot** en petites capitales sous la barre (« Relance », « Rendez-vous 10 h », « Échéance ») au lieu du `title` caché ; « 1 / 6 » devient « 1 fait sur 6 » (ou une barre fine d'avancement, ECR31) | Trello : étiquettes avec texte (mode « libellés lisibles ») ; Sunsama : barre d'avancement par jour ; Nielsen 2 | FOND +0,5 (clarté) |
| H5 | `public/huit.css` (`.h8-col`, `.h8-planche`), `public/huit.js` (`planche`) | **Voir plus de jours sans défiler** : colonnes à `minmax(240px, 1fr)` qui se partagent la largeur pour montrer au moins 5 jours entiers à 1280 et 6 à 1440 ; **repères de position** visibles : flèches ‹ › aux bords de la planche et les 8 points de ECR32 sous la planche (jour visible en bleu) ; barre de défilement épaisse visible | ECR32 ; Sunsama et TickTick (vue semaine : 7 jours tenus dans l'écran) ; Nielsen 1 (où suis-je) | FORME +1 (finition, hiérarchie) ; FOND +0,5 (utilité : la semaine d'un coup d'œil) |
| H6 | `public/huit.css` (`.h8-col.auj`) | Colonne Aujourd'hui **plus marquée** : fond bleu très pâle (#E9F2FF) et en-tête « Aujourd'hui » en bleu, au lieu du seul filet de 3 px | Things « Aujourd'hui » (étoile jaune, titre distinct), Notion Calendar (jour courant surligné) | FORME +0,5 (hiérarchie) |
| H7 | `public/huit.css` (`.h8-planche`) | Hauteur de la planche = hauteur de la plus longue colonne (le fond mauve ne descend plus jusqu'au menu quand les colonnes sont courtes) ; mauve légèrement plus doux pour rester dans le « style doux » | ECR29 (raffiné, jamais lourd) ; Trello (fond de tableau, mais colonnes qui portent l'œil) | FORME +0,5 (finition) |
| H8 | `public/huit-fiche.js`, `public/huit.css` (fiche) | Fiche : « Ouvrir le dossier » et « Sources » en cibles de 32 px minimum ; « Écrit par Claude… » (12,75 px) passe à 14 px ; boutons « + Ajouter / Dossier / Date / Déplacer / Archiver » à 36 px de haut | WCAG 2.5.8 ; HIG | FORME +0,5 (accessibilité) |
| R1 | voir Résumé | chiffres de la colonne = chiffres du Résumé | — | FOND +0,5 (justesse) |

Note visée : **FOND 9 · FORME 9** (FORME 8,5 si Franck refuse H1 et H3 ; dans ce cas, le dire dans le rapport final, ne pas
le cacher).

---

### 2.3 J'attends — FOND 7,5 / 10 · FORME 7 / 10

**Fond** : utilité 2,5/3 (la plus ancienne en haut, jours d'attente, dossier lié) ; clarté 2/3 (« Relance… » coupé alors que
c'est l'information à agir ; « 12 j » sans mot) ; actions 1/2 (« Reçu » et « Préparer la relance » demandent de déplier la
ligne) ; justesse 2/2.
**Forme** : lisibilité 2,5/3 ; hiérarchie 1,5/2 (aucune distinction entre « à relancer aujourd'hui » et « on attend
tranquillement » ; 58 % de vide) ; cohérence 1/2 (en-tête du téléphone, « ‹ » et « ··· » en plus de la barre du bas) ;
accessibilité 1,5/2 ; finition 0,5/1.

| # | Fichier | Ce qui change | Référence | Gain attendu |
|---|---|---|---|---|
| A1 | T1 + T2 (`public/attends.js` `pageAttends`, `public/huit.css`) | En-tête unique ; liste à gauche, **carte dépliée à droite** (le détail actuel de `carteAttenteHTML`, déjà bien fait : Reçu, Préparer la relance, Plus attendu) ouverte sur la 1re attente | Apple Mail / Rappels Mac (maître-détail) ; Things 3 Mac | FORME +1,5 (cohérence, hiérarchie, finition) |
| A2 | `public/attends.js` (`pageAttends`, `ligneAttenteHTML`), CSS | Deux groupes : **« À relancer aujourd'hui (N) »** en haut (relance due ou prête) puis « On attend (N) » ; la ligne due porte une étiquette « à relancer » (même style que l'étiquette retard des 8 jours) | GTD « En attente » de David Allen tel que fait dans Things/OmniFocus (liste « Waiting For » revue chaque semaine) ; Microsoft To Do « Suggestions : en retard » | FOND +1 (utilité, clarté) ; FORME +0,5 (hiérarchie) |
| A3 | `public/attends.js` (`ligneAttenteHTML`) | Bouton **« Reçu »** directement sur la ligne (à droite, 44 px), avec l'annulation 4 s déjà prévue (MES1) ; la ligne dépliée garde les autres actions | Todoist / Things : on coche depuis la liste ; Nielsen 7 | FOND +0,5 (actions) |
| A4 | `public/attends.js` (`sousLigneAttente`, `ligneAttenteHTML`) | « 12 j » devient « depuis 12 jours » ; la sous-ligne n'est plus coupée : contact et dossier sur une ligne, l'état de relance (« Relance aujourd'hui », « Relance le 17/12 ») sur sa propre ligne | Nielsen 2 (langage de l'utilisateur) | FOND +0,5 (clarté) |
| T4, T5 | — | cibles 44 px, gris | HIG | FORME +0,5 |

Note visée : **FOND 9,5 · FORME 9**.

---

### 2.4 Dossiers — FOND 7,5 / 10 · FORME 6,5 / 10

**Fond** : utilité 2,5/3 (anneau d'avancement et « Ensuite : … » : très proche de Things/Todoist) ; clarté 2/3 (« 4 en cours » et
« À toi 4 » en double ; le groupe « Pas encore lancé » replié sans aperçu) ; actions 1,5/2 ; justesse 1,5/2 (étape en retard non
visible dans la liste).
**Forme** : lisibilité 2,5/3 ; hiérarchie 1,5/2 ; cohérence 1/2 (en-tête du téléphone) ; accessibilité 1,5/2 ; finition 0/1
(**rond « + » sur l'onglet « Dossiers » de la barre**, « + Ajouter » sur le « ··· » du panneau).

| # | Fichier | Ce qui change | Référence | Gain attendu |
|---|---|---|---|---|
| D1 | T3 (`public/v4.css` l. 193, `public/huit.css`) | Rond « + » du téléphone caché sur ordinateur ; « + Ajouter » décalé quand le panneau du dossier est ouvert | correction de chevauchement | FORME +1 (finition) |
| D2 | T1 + T2 (`public/dossiers.js` `pageDossiers4`, `ouvrirDossier`, CSS) | En-tête unique ; liste à gauche, dossier ouvert à droite dans la même page (le panneau actuel `dossier-cote` devient le volet droit, sans « ‹ » ni « ··· ») | Things 3 Mac (Projets à gauche, contenu à droite) ; Todoist Projets | FORME +1 (cohérence, hiérarchie) |
| D3 | `public/dossiers.js` (`sousLigneDossier`), `api/_coeur/dossiersVue.js` (`prochaine`, affichage seulement) | La sous-ligne dit le **retard** et l'attente : « Ensuite : Envoyer l'attestation · en retard de 2 jours » en rouge doux ; « Attend Banque Test depuis 6 jours » quand l'étape est une attente | Todoist (date en rouge sur la tâche en retard dans le projet) ; Things (« Échéance » rouge) | FOND +1 (justesse, utilité) |
| D4 | `public/dossiers.js` (`pageDossiers4`) | Retirer le doublon « 4 en cours » à droite du titre (le nombre reste sur « À toi 4 ») ; « Pas encore lancé 1 » montre le titre du 1er dossier sous le groupe replié | Nielsen 8 (minimaliste) | FOND +0,5 (clarté) |
| D5 | `public/dossiers.js` (ligne de dossier), CSS | Sur la ligne, à droite, un bouton « Fait » pour l'étape suivante (coche l'étape « Ensuite » sans ouvrir le dossier) | Things : cocher la tâche du projet depuis la liste ; Sunsama | FOND +0,5 (actions) |
| T4, T5 | — | cibles 44 px, gris | HIG | FORME +0,5 |

Note visée : **FOND 9,5 · FORME 9**.

---

### 2.5 Idées — FOND 7 / 10 · FORME 7 / 10

**Fond** : utilité 2/3 (la liste ne sert qu'à lire ; tout passe par la revue du mois) ; clarté 2,5/3 (âge de chaque idée, bien) ;
actions 0,5/2 (pour faire une tâche d'une idée précise : lancer la revue et passer toutes les idées plus anciennes) ;
justesse 2/2.
**Forme** : lisibilité 2,5/3 ; hiérarchie 1,5/2 ; cohérence 1/2 (en-tête du téléphone ; la revue occupe 600 px au centre) ;
accessibilité 1,5/2 (lignes ni cliquables ni atteignables au clavier : correct puisqu'inertes, mais incohérent avec les autres
listes) ; finition 0,5/1 (vide à droite et sous la liste). La revue elle-même (`idees-revue-1440.png`) est bonne : une idée,
quatre gros boutons ; seul défaut, deux boutons pleins bleus de même poids.

| # | Fichier | Ce qui change | Référence | Gain attendu |
|---|---|---|---|---|
| I1 | `public/idees.js` (`ligneIdee`, `brancherIdees`) | Chaque idée **cliquable** : ouvre sa carte de revue (`carteRevue(i, …, seule = true)`, qui existe déjà pour C78) dans le volet droit : J'en fais une tâche / un dossier / Je la garde / Plus utile ; ligne focusable au clavier | Things « Un jour » (on ouvre une chose et on la planifie) ; Apple Rappels (chaque rappel s'ouvre) ; Nielsen 3 (contrôle et liberté) | FOND +1,5 (actions, utilité) ; FORME +0,5 (accessibilité) |
| I2 | T1 + T2 (`public/idees.js` `pageIdees`, CSS) | En-tête unique ; liste à gauche, idée choisie à droite ; « Revoir mes idées une par une » reste en haut de la liste | Things 3 Mac | FORME +1 (cohérence, finition) |
| I3 | `public/idees.js` (`pageIdees`), CSS | Champ « + Noter une idée » en bas de la liste (même saisie que « + Ajouter une action » des 8 jours, genre Idée imposé) | Trello / Todoist : ajout sur place en bas de liste ; ECR26 | FOND +0,5 (actions) |
| I4 | `public/idees.js` (`carteRevue`), `public/pages7.css` | Revue : « J'en fais une tâche » en bouton plein, « J'en fais un dossier » en bouton contour (une seule action principale) | Material 3 (filled / outlined) | FORME +0,5 (hiérarchie) |
| T4, T5 | — | cibles 44 px, gris | HIG | FORME +0,5 |

Note visée : **FOND 9,5 · FORME 9,5**.

---

### Récapitulatif

| Écran | FOND départ | FORME départ | Corrections propres | FOND visé | FORME visée |
|---|---|---|---|---|---|
| Résumé | 5,5 | 6,5 | 6 (R1–R6) | 9 | 9 |
| 8 jours | 7,5 | 6,5 | 8 (H1–H8) | 9 | 9 (8,5 sans accord sur H1/H3) |
| J'attends | 7,5 | 7 | 4 (A1–A4) | 9,5 | 9 |
| Dossiers | 7,5 | 6,5 | 5 (D1–D5) | 9,5 | 9 |
| Idées | 7 | 7 | 4 (I1–I4) | 9,5 | 9,5 |

**32 corrections** : 5 transverses (T1–T5) + 27 par écran. Ordre conseillé (un seul lot, une seule mise en ligne) :
T3 (bug visible) → R1 (chiffre faux) → T1/T2 (cohérence, le plus gros gain de forme sur 3 écrans) → H2, H5 → A2, D3, I1 → le
reste. Deux points demandent l'avis de Franck avant d'être codés : **H1** (taille 16 px contre « même grosseur que Trello »,
C102) et **H3** (rond toujours visible dans la colonne Aujourd'hui contre « le rond seulement au survol », C102). R1 touche un
calcul d'affichage côté serveur : il faut une ligne au cahier (mémoire « rien hors cahier ») et un test de garde.
Après les corrections : monter les `?v=` (index.html, imports, SHELL et VERSION de `sw.js`), `npm test`, `node tests/ecrans.mjs`,
`node tests/ecrans-8jours.mjs` (ce test vérifie aujourd'hui « 14 px » et « rond caché sans le curseur » : à mettre à jour si H1/H3
sont acceptés), puis refaire les captures « après » pour la note du relecteur indépendant.

---

## 3. Comparatif sourcé : ce que font les meilleures applis pour chaque écran

Recherches faites le 14/12/2026. Les classements généraux (Todoist le plus complet, Things 3 pour Apple, Sunsama / Akiflow /
Motion pour la planification sur l'agenda) concordent entre les sources ci-dessous ; certaines sont des blogs d'éditeurs
concurrents (ClickUp, Akiflow, Morgen) : leurs avis sont à prendre avec prudence, les faits de fonctionnement sont recoupés.

| Écran Mon QG | Ce que font les meilleures | Ce qu'on en retient |
|---|---|---|
| **Résumé** | **Microsoft To Do « Ma journée »** : liste du jour remise à zéro chaque nuit, avec des suggestions (tâches en retard, dues aujourd'hui ou demain, importantes) [MS1, MS2]. **Apple Rappels** : liste « Aujourd'hui » = dus aujourd'hui **et en retard**, « Programmés » groupés par date, chaque liste intelligente montre son nombre et s'ouvre [AP1]. **Sunsama** : rituel guidé de planification du jour puis du soir, résumé hebdomadaire [SU1, SU2]. **Motion** : place seul les tâches dans l'agenda, revue de la semaine [MO1, MO2]. | Un résumé doit mener à « commencer » (R2), compter les retards dans aujourd'hui (R1) et chaque nombre doit s'ouvrir (R3). |
| **8 jours** | **Sunsama** : « Daily Kanban », une colonne par jour, une barre d'avancement par colonne qui se remplit quand on coche [SU3, SU4]. **TickTick** : vue Kanban et vue semaine / 3 jours qui défile à l'horizontale ; « Aujourd'hui » mêle tâches et rendez-vous triés par heure [TT1, TT2]. **Things 3** : « À venir » = les 7 prochains jours séparés, avec rendez-vous, répétitions et échéances [TH1, TH2]. **Todoist** : vue « À venir » (calendrier) et vue tableau par sections [TD1, TD2]. **Trello** : colonnes #F1F2F4, cartes blanches, typographie de l'Atlassian Design System (12 px le plus petit jeton) [TR1, TR2]. **Akiflow** : on glisse les tâches dans l'agenda à la main [AK1]. | Garder l'aspect Trello voulu par Franck, mais : avancement lisible (H4), 5 à 7 jours tenus à l'écran et repère de position (H5), case toujours visible comme Things / Rappels / To Do (H3, à valider), cibles WCAG (H2). |
| **J'attends** | Aucune des applis grand public n'a de liste « En attente » toute faite : **Things 3** la fait faire à la main (zone « Waiting for » créée par l'utilisateur) [TH3] ; **Microsoft To Do** remonte seul les tâches en retard dans ses suggestions [MS2]. La méthode GTD (liste « En attente » revue chaque semaine) est la référence implicite. | Mon QG est en avance (attentes créées seules depuis les mails envoyés). Il faut surtout séparer « à relancer aujourd'hui » de « on attend » (A2) et pouvoir dire « Reçu » depuis la liste (A3). |
| **Dossiers** | **Todoist** : un projet en tableau = une colonne par section / étape [TD2]. **Things 3** : projets avec un anneau d'avancement, « Aujourd'hui » rassemble les tâches de tous les projets [TH1, TH2]. **Sunsama** : objectifs de la semaine liés aux tâches du jour [SU2]. | L'anneau et « Ensuite » de Mon QG sont au niveau de Things ; manquent le retard sur la ligne (D3) et le geste « Fait » direct (D5). |
| **Idées** | **Things 3** : liste « Un jour » (Someday), cases en pointillés pour montrer que ce n'est pas pressé, chaque élément s'ouvre et se planifie [TH1]. **Apple Rappels** : chaque rappel s'ouvre, se date, se déplace [AP1]. **Notion Calendar / Notion** : vue calendrier semaine d'une base, filtrage « cette semaine » [NO1]. | La revue mensuelle de Mon QG est un plus (personne ne la propose seule) ; il manque l'accès direct à une idée (I1) et l'ajout sur place (I3). |
| **Bonnes pratiques communes** | **WCAG 2.2** : 2.5.8 cibles ≥ 24 × 24 px (AA), 2.4.11 focus jamais caché (AA), 2.4.13 apparence du focus (AAA, contraste 3:1), 1.4.3 contraste 4,5:1 [W1, W2, W3]. **Basse vision (W3C)** : agrandissement du texte (1.4.4), reflow, contraste du texte courant recommandé à 7:1, police de 12 pt jugée gênante [W4, W5]. **Cibles** : Apple 44 × 44 pt, Google / Material 48 × 48 dp avec 8 dp d'écart, WCAG 2.5.5 AAA 44 px [G1, G2]. **Nielsen (NN/g)** : 10 heuristiques, dont 1 (état du système), 4 (cohérence), 6 (reconnaître), 8 (minimalisme) [N1]. | Grille de la partie 1. |

### Sources (consultées le 14/12/2026)

- [CMP1] Asian Efficiency, « Best AI task managers », mis à jour le 06/07/2026 — https://www.asianefficiency.com/task-management/best-ai-task-managers/
- [CMP2] TechRadar, « Best task management app of 2026 » — https://www.techradar.com/best/best-task-management-apps-of-year
- [CMP3] Dupple, « The 8 Best Task Management Apps in 2026 » — https://dupple.com/learn/best-task-management-apps
- [CMP4] DEV, « Todoist vs TickTick vs Things 3 » (2026) — https://dev.to/pickuma/todoist-vs-ticktick-vs-things-3-task-managers-developers-actually-stick-with-3gol
- [SU1] Sunsama, « Daily planning and shutdown » — https://sunsama.com/features/daily-planning-and-shutdown
- [SU2] Sunsama, « Compare » — https://sunsama.com/compare
- [SU3] Sunsama Help, « Daily Kanban » — https://help.sunsama.com/docs/kanban-task-view
- [SU4] Sunsama Roadmap, « Navigation 2.0 » — https://roadmap.sunsama.com/changelog/navigation-20
- [TT1] TidBITS, « TickTick provides a focused daily task list and more », 14/08/2025 — https://tidbits.com/2025/08/14/ticktick-provides-a-focused-daily-task-list-and-more/
- [TT2] TickTick, fonctionnalités — https://ticktick.com/features
- [TH1] Cultured Code, Things features — https://culturedcode.com/things/features/
- [TH2] MacStories, « Things 3: Beauty and Delight in a Task Manager » — https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/
- [TH3] App Store, Things 3 (avis cité : zone « waiting for » faite à la main) — https://apps.apple.com/gb/app/things-3/id904237743
- [TD1] Todoist, « Plan Ahead with Upcoming View » — https://www.todoist.com/inspiration/todoist-upcoming-view
- [TD2] Todoist Help, « Use the board layout in Todoist » — https://todoist.com/help/articles/use-board-view-in-todoist-AiAVsyEI
- [MS1] Microsoft Support, « My Day and suggestions » — https://support.microsoft.com/en-us/ToDo/my-day-and-suggestions
- [MS2] Microsoft Tech Community, « Focus on what matters with AI in To Do » — https://techcommunity.microsoft.com/blog/to-doblog/focus-on-what-matters-with-ai-in-to-do/2052607
- [AP1] Apple Support, « View reminder lists on Mac » (listes intelligentes Aujourd'hui, Programmés, Avec drapeau, Tout) — https://support.apple.com/guide/reminders/remnd854fc47/mac
- [MO1] Morgen, « Motion Review (2026) » — https://www.morgen.so/blog-posts/motion-review
- [MO2] Morgen, « Akiflow vs Motion: Unfiltered User Review in 2026 » — https://www.morgen.so/blog-posts/akiflow-vs-motion
- [AK1] Akiflow, « Best weekly planner apps 2026 » (éditeur) — https://akiflow.com/blog/best-weekly-planner-apps-2026
- [NO1] Notion Help, « Calendar view » — https://www.notion.com/help/calendars
- [TR1] Atlassian Design, « Typography » — https://atlassian.design/foundations/typography
- [TR2] Atlassian blog, « The typography behind Trello » — https://www.atlassian.com/blog/trello/the-typography-behind-trello
- [W1] W3C WAI, « What's New in WCAG 2.2 » — https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
- [W2] WebAIM, « WCAG 2.2 » — https://webaim.org/standards/wcag/wcag22
- [W3] Deque University, « WCAG 2.2 Updates » — https://dequeuniversity.com/resources/wcag-2.2
- [W4] W3C, « Accessibility Requirements for People with Low Vision » — https://www.w3.org/TR/low-vision-needs
- [W5] W3C WAI, « Understanding SC 1.4.4 Resize Text » — https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html
- [G1] Google, Accessibility (Android), « Touch target size » — https://support.google.com/accessibility/android/answer/7101858
- [G2] web.dev, « Accessible tap targets » — https://web.dev/articles/accessible-tap-targets
- [N1] Nielsen Norman Group, « 10 Usability Heuristics for User Interface Design » — https://www.nngroup.com/articles/ten-usability-heuristics/

Limites : les tailles exactes de Trello (14 px des cartes) ne sont pas publiées officiellement (seulement le jeton le plus petit
de l'Atlassian Design System, 12 px) ; les chiffres Apple 44 pt et Material 48 dp sont cités via Google et web.dev, pas lus
sur les pages Apple / Material elles-mêmes ; aucune source W3C ne fixe un minimum de 16 px (c'est la règle ECR15 du projet).
La barre de défilement horizontale de la planche n'apparaît pas sur les captures Chromium sans écran : à confirmer sur le PC
de Franck avant de compter H5 comme fait.
