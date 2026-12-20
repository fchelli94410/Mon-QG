---
name: "fabrication-appli"
description: "Méthode de Franck pour tout travail de code sur Mon QG (nouvel écran, correction, robot, lot, mise en ligne) et pour créer ou refondre une application, sans trou ni erreur — cadrage, cahier des charges, comparatif des méthodes, maquettes validées, tests d'abord, « lu une fois = rangé en base », lots relus par un second agent, recette et mise en production. À charger avant tout travail de code dans ce dépôt, et dès que Franck dit « nouvelle appli », « refonte », « avec ma méthode » ou tape /fabrication-appli."
---

# Fabriquer ou refondre une application : la méthode de Franck

> **Compta (ordre de Franck du 18/12/2026)** : pour tout ce qui touche aux chiffres comptables, la seule référence est `docs/PLAN-RECONSTRUCTION.md` (le cahier des charges compta, DECISIONS et les anciennes règles sont abandonnés). La lire avant tout travail compta.

Cette méthode a été mise au point sur l'appli Mon QG (décembre 2026). Elle s'applique telle quelle, sans
raccourci. Rien ne se code tant que ce n'est pas écrit et validé.

## 0. Avant tout

- **Choisir la meilleure méthode, toujours (ajouté le 09/12/2026).** Pour chaque tâche, avant de coder ou de
  lancer quoi que ce soit : chercher et comparer toutes les méthodes (sources datées, mesurées sur de vrais
  fichiers), puis choisir la plus efficace et la plus rapide, au moindre coût. Par défaut et en priorité : la
  gratuite. On étudie TOUTES les solutions gratuites avant de proposer une option payante ; une option payante n'est
  proposée qu'avec son coût chiffré et la raison pour laquelle aucune gratuite ne suffit, puis on attend l'accord
  de Franck. Dire le choix en une ligne.

- Si un outil de mémoire existe (Mon QG : `lire_en_premier`, `memoire`), lis-le d'abord ; à la fin de chaque
  discussion, enregistre ce qui a été dit et décidé (`retenir`, `noter_journal`).
- Pour une refonte : **on ne recommence pas à zéro**. Fais l'état des lieux de l'existant ; ce qui est prouvé (test
  vert, résultat vérifié) est marqué « fait » avec sa preuve et n'est pas refait.

## 1. Les 10 étapes (chacune se ferme par un livrable que Franck valide)

| N° | Étape | Livrable | Validé quand |
|---|---|---|---|
| 1 | Cadrage | Note de cadrage (objectif, périmètre, rôles, ce que Franck fait encore à la main, définition de « terminé », contraintes, risques, planning) | Franck la signe |
| 2 | Cahier des charges | Exigences numérotées, priorisées, testables | Franck le signe |
| 3 | Spécifications fonctionnelles | Recensement des dernières pratiques de design, comparatif des meilleures références du moment, maquettes des écrans, règles de calcul, cas particuliers | Franck les signe (maquettes comprises) |
| 4 | Spécifications techniques | Architecture, données, robots, sécurité | Franck valide la synthèse |
| 5 | Plan de tests et de recette | Un test par exigence + scénario de recette | Franck valide la synthèse |
| 6 | Développement par lots | Code relié aux exigences | Franck valide chaque lot (ce qui change pour lui) |
| 7 | Tests automatiques | Tous verts | 0 échec, résultat montré à Franck qui valide |
| 8 | Recette | Contrôle sur les vraies données, procès-verbal | Franck signe |
| 9 | Mise en production | Version en ligne + note de version | Franck valide la note de version |
| 10 | Exploitation | Tableau de bord, alertes, évolutions | Franck valide que « terminé » est atteint |

**Validation de Franck à CHAQUE étape (obligatoire) :**
- Chaque livrable commence par une **synthèse d'une page en mots simples** : ce qui a été fait, ce qui change pour
  lui, les choix faits à sa place, ce qui reste ouvert. C'est elle que Franck lit.
- Franck répond « validé », ou bien il corrige et oriente. Ses remarques sont intégrées, puis la synthèse lui est
  représentée, jusqu'à « validé ».
- La date de validation est écrite dans le document (« validé par Franck le JJ/MM/AAAA ») et dans le journal des
  décisions. Sans elle, l'étape suivante ne commence pas.
- Les étapes techniques (4, 5, 7) sont aussi présentées en mots simples : Franck valide ce qu'elles veulent dire pour
  lui, pas le détail technique.

Références : ISO/IEC/IEEE 12207 (cycle de vie), ISO/IEC/IEEE 29148 (exigences), cycle en V.

**Changement :** toute idée nouvelle revient à l'étape 2 sous forme de « demande de changement » numérotée (date,
faille vue, changement, exigence créée), puis suit le cycle. Un document signé est figé (version, « remplace /
remplacé par »).

## 2. Écrire une exigence (étape 2)

Chaque exigence a : un numéro unique, une seule idée, une priorité MoSCoW (Must ≤ 60 % de l'effort), sa source
(loi / besoin de Franck / cadrage), un critère d'acceptation chiffré (jamais « rapide » ou « fiable » sans chiffre)
et son test.

**Règle de la donnée d'entrée (obligatoire, ajoutée le 07/12/2026 après l'oubli des nuits Booking) :** pour CHAQUE
chiffre, date ou fait dont l'exigence a besoin, écris :
1. d'où vient la donnée (mail, relevé, site, export, fichier, API, Franck) ;
2. **qui la récupère et comment** : robot, serveur (API, mail, OneDrive) ou Franck. Par défaut, c'est l'outil
   qui va la chercher tout seul (site + validation de Franck par code si besoin, API officielle, mail, export) ;
   « Franck la dépose à la main » seulement si c'est vraiment impossible autrement, avec la raison écrite.
   Préciser le rythme, la date à partir de laquelle elle existe, et le fichier de code qui la récupère : une
   donnée « attendue dans un dossier » sans code qui l'y dépose est un trou ;
3. que cette source existe vraiment : va la regarder (ouvre un vrai fichier, un vrai mail) avant de signer ;
4. ce que l'outil affiche si elle manque : « incomplet », « à fournir », « non vérifié » — jamais un faux 0 ni un
   faux vert.
Une exigence sans ces 4 réponses n'est pas signable.

**Règle de l'appli indépendante (obligatoire, ajoutée le 07/12/2026 après la découverte de valeurs de Franck écrites dans le code) :**
l'application doit marcher pour une autre année et pour une autre personne. Le cahier des charges contient
dès l'étape 2 une exigence « aucune donnée de l'utilisateur dans le code » :
- aucune année, société, bien, adresse, marchand, montant, compte, nom de personne ou décision de Franck écrit
  dans le code ; tout vient des données lues ou d'un fichier de réglages qu'une autre personne remplit avec les
  siennes ;
- l'année par défaut vient de la date du jour, jamais d'un chiffre fixe ; aucun texte d'écran ne cite une année fixe ;
- les vrais papiers de Franck servent seulement à tester, jamais à écrire le code ;
- deux tests automatiques le prouvent : un test qui échoue si une valeur de l'utilisateur apparaît dans le code,
  et un test qui fait tourner l'appli avec des réglages vides, une autre année et les relevés d'une autre personne.

**Règle des meilleures références (obligatoire et bloquante, ajoutée le 08/12/2026 après un accueil Mon QG
codé sans comparatif et jugé « moche » par Franck) :** avant de dessiner ou de coder un écran, on s'inspire de ce
qui se fait de mieux au moment présent.
1. **Chercher les meilleures références du moment** (toujours l'année en cours, jamais une année fixe) : au moins 3 applis ou sites leaders du même
   usage (les mieux notés, primés, cités par les tests récents), plus 1 ou 2 références de design reconnues hors du
   domaine si elles inspirent. Jamais de mémoire : on va voir leurs écrans actuels (pages officielles, captures de
   l'App Store, tests datés) et on note l'URL et la date de chaque source.
2. **Comparer de façon complète**, écran par écran (ouverture, liste, dossiers, attentes, ajout, fin d'une tâche, lisibilité, questions) : ce qu'elles mettent en haut de l'écran, comment elles montrent un nombre ou
   un avancement, la taille du texte, les gestes, ce qui les rend agréables. Retenir 3 à 5 idées à reprendre, chacune
   avec l'appli d'où elle vient. Chaque case est remplie avec sa source ; sinon « introuvable après recherche » avec
   les sources lues (jamais « non trouvé » sans avoir cherché). Le comparatif est fait AVANT la maquette, puis
   contrôlé par un 2e agent contre la demande de Franck avant de lui être montré.
3. **Maquette** de chaque écran, nourrie de ces idées et des règles de Franck (très grand, très simple, style doux),
   montrée côte à côte avec l'écran actuel s'il existe. Sous chaque choix : « comme <appli> : … ».
4. **Validation de Franck avant tout code** : aucun écran n'est codé, ni mis en ligne, tant que sa maquette n'est pas
   validée. Le cahier des charges contient cette exigence en priorité **Must**, jamais en « souhaitable ».
5. Une refonte d'écran refait les étapes 1 à 4. Le relecteur compte comme GRAVE tout écran mis en ligne sans
   maquette validée.

**Règle du design moderne (obligation absolue, ajoutée le 08/12/2026) :** l'application doit paraître résolument
moderne. La qualité du design et de l'expérience utilisateur est primordiale : une application qui marche bien mais
dont l'interface n'est pas jugée moderne, belle et claire par Franck n'est PAS réussie.
1. **Toujours l'année en cours.** La référence est l'état de l'art au moment où la méthode est lancée (cahier des
   charges ou refonte), jamais une année écrite à l'avance. Chaque lancement refait la recherche : dans dix ans, on
   prend les pratiques de ce moment-là.
2. **Recensement avant toute maquette (obligatoire et bloquant).** Faire l'inventaire complet de ce qui se fait de
   plus récent et de plus performant à ce moment-là : matières, transparence et brillance ; ouverture et fermeture des
   écrans ; animations et transitions ; gestes et retour au toucher ; typographie ; couleurs et mode sombre ; mise en
   page (cartes, barres, widgets, notifications) ; voix et IA dans l'interface ; accessibilité ; et ce qui est devenu
   dépassé. Sources officielles et datées : dernières versions des guides d'Apple et de Google, dernières nouveautés
   du web, prix de design et applis primées de l'année en cours. Chaque rubrique est remplie avec sa source, ou
   « introuvable après recherche » avec les sources lues.
3. **Rien de dépassé.** Aucune ancienne méthode, aucun ancien design, aucune ancienne interface. Chaque choix de la
   maquette cite la pratique récente qu'il applique et sa source.
4. **Adapté à l'utilisateur.** Une tendance qui gêne la lecture (transparence, faible contraste, petits textes,
   animations fortes) est adaptée (réduire la transparence, contraste élevé, texte très grand, réduire les
   animations), jamais appliquée telle quelle.
5. **Écrit dans le cahier des charges, en Must :** « recensement signé avant la maquette » et « design réussi, signé
   par Franck à la recette ». Le relecteur compte comme GRAVE un écran qui utilise une pratique dépassée ou qui n'a
   pas de pratique récente citée.
6. **Maquette d'après de vraies captures (ajouté le 08/12/2026, après le rejet de deux maquettes).** On rassemble de
   VRAIES captures d'écran des meilleures applis (App Store, pages officielles) et on dessine en les regardant, écran
   par écran ; une maquette tirée seulement de textes (comparatif, recensement) est refusée. Franck rejette aussi bien
   le « grossier / enfantin » (gros ronds, couleur sombre, texte gras et énorme) que le « juridique » (trop sobre, sans
   vie). Le bon niveau, validé le 08/12 sur Mon QG : finesse adulte + de la vie par des chiffres et des animations
   (compteurs en haut, anneau d'avancement, chiffres qui tournent, petite fête quand tout est fait), un code couleur
   fixe (une couleur d'action, rouge = retard, vert = fait), 5 tailles de texte au plus, ce qu'il y a à faire visible
   tout de suite.
7. **Niveau pro jugé par un directeur artistique indépendant.** Avant d'être montrée, chaque maquette est notée écran
   par écran sur 10 par un 2e agent qui ne l'a pas faite (mesures prises sur le rendu : tailles, couleurs, chevauchements),
   avec GRAVE / MOYEN / FAIBLE ; on reboucle jusqu'à 9/10 partout et 0 GRAVE. L'auteur ne se note jamais lui-même.

**Règle du budget (obligatoire, décision de Franck du 03/11/2026, redite le 08/12/2026) :** le maximum se fait
gratuitement, d'abord par l'abonnement Claude de Franck, puis par les offres gratuites. Une clé API payée à part
(console.anthropic.com) n'est PAS l'abonnement : elle est payante. Un service payant n'est proposé que si le gratuit
ne suffit pas, avec son coût mesuré par mois, ce qu'il apporte et ce que perd l'option gratuite ; rien de payant n'est
activé sans l'accord de Franck. Le cadrage contient le tableau du budget (service, compte qui paie, coût mesuré,
plafond mensuel, date de l'accord) ; budget par défaut des services payants en plus de l'abonnement : 0 €.

**Règle du service extérieur (obligatoire, ajoutée le 08/12/2026 après la panne de la clé API Claude et du quota gratuit Gemini) :**
le cahier des charges a UNE exigence numérotée par service extérieur (IA, clé API, hébergement, base, quota gratuit),
qui écrit :
1. qui paie, sur quel compte, et le coût mesuré par mois (lu sur une facture ou une console, sinon « à relever ») ;
2. une méthode de secours essayée pour de vrai, qui ne dépend pas du même portefeuille ni du même quota ;
3. une alerte à Franck AVANT que le crédit ou le quota soit vide, avec un seuil chiffré (par défaut : 80 % d'un quota
   consommé ou premier refus « quota dépassé » du jour ; moins de 20 % du dernier rechargement ou moins de 7 jours
   de crédit au rythme des 7 derniers jours) ;
4. ce que l'outil affiche pendant la panne (« en panne : crédit vide depuis le … », travail en attente compté),
   jamais un faux vert.

**Règle du choix de méthode (obligatoire, ajoutée le 08/12/2026) :** avant chaque chantier, écris au moins 3 façons
de faire, avec pour chacune la fiabilité, la vitesse, qui paie et combien par mois. Choisis dans l'ordre : la plus
fiable, puis la plus rapide, puis la moins chère. Note le choix, les options écartées et le coût dans le journal des
décisions et dis-le à Franck en une ligne. Dès qu'une méthode tombe en panne, refais cette comparaison avant de
réparer. Toute nouvelle méthode ou tout changement de méthode demande l'accord de Franck avant d'être lancé.

## 3. Vérité des informations

- Rien n'est deviné. Toute information affichée est un enregistrement : valeur + source (ligne de relevé, pièce avec
  empreinte, mail reçu, page datée) + date + méthode. Sans source, la case reste blanche avec la raison.
- Une information sûre à 100 % se voit (par exemple case verte) ; le reste non.
- En cas de doute : on demande à Franck, une question à la fois.
- Contrôles croisés obligatoires : chaque total recoupé avec une source externe (banque, récapitulatif des
  plateformes, déclaration de l'an dernier) ; mois manquant = alerte ; écart d'une année sur l'autre signalé.
- Montants en centimes entiers, jamais en nombres à virgule.
- **Lu une fois = rangé en base (obligatoire, Franck 20/12/2026)** : tout document lu est enregistré en base au moment
  de la lecture, en bloc (texte intégral, champs, empreinte), par un seul module « lire puis ranger » ; aucun autre
  code ne lit un document. On ne relit que le nouveau ou le modifié (empreinte différente). Jamais deux lectures du
  même fichier.

## 4. Développer (étapes 6 et 7)

- Une matrice exigence → code → test, tenue à jour dans le même changement que le code ; un test automatique
  vérifie qu'elle est complète. États : fait / partiel / manque ; « fait » = code + test ; « Réel » = vérifié sur
  les vraies données.
- Chaque chantier est fait par un agent sur sa propre branche, puis **relu par un autre agent, en lecture seule,
  qui essaie de le casser** (GRAVE / MOYEN / FAIBLE, avec fichier:ligne). Les corrections repartent à l'agent
  d'origine. On reboucle jusqu'à **zéro GRAVE**.
- **Relecture selon le risque (ajouté le 09/12/2026, pour gagner du temps).** La relecture par un 2e agent est
  obligatoire dès qu'un calcul, une donnée ou une règle change (c'est elle qui trouve les erreurs graves). Pour un pur
  changement d'affichage (texte, mise en page, couleurs), pas de relecture ; les tests et la recette restent toujours.
- Une remise au propre ne change aucun résultat : tous les tests restent verts.
- **Cahier tenu à jour à chaque changement (ajouté le 09/12/2026).** Dans le même lot que le code : cahier des
  charges, journal des décisions, liste des points et matrice, sans que Franck le rappelle ; contrôlés avant la mise en ligne.
- **Comparer la vitesse avant de coder (ajouté le 09/12/2026, après une lecture de papiers 10 fois trop lente).**
  Pour tout traitement en masse (lecture de PDF, OCR, appels à une IA), chercher d'abord comment les pros le font vite
  (sources datées), mesurer sur 10 vrais fichiers, et choisir la plus fiable puis la plus rapide puis la moins chère.
  Exemple : texte des PDF extrait d'abord en local (pdftotext, ocrmypdf en parallèle), l'IA ne lit que ce texte ;
  ne jamais lancer plus de lectures à la fois que le serveur n'en supporte (mesuré : 3 sur Vercel gratuit).
- **Voie sans Franck d'abord (ajouté le 09/12/2026).** Avant de lui demander un geste (réglage, connecteur,
  autorisation), chercher une voie qui marche sans lui (appel direct à l'appli). Un nouvel outil d'un connecteur
  n'apparaît pas dans les sessions déjà ouvertes : le prévoir dès le plan.
- **Zéro erreur qui revient (ajouté le 09/12/2026, après des écarts 2025 déjà validés revenus sur un nouvel écran).**
  1. **Un seul calcul par chiffre** : une seule fonction source, réutilisée par tous les écrans et documents ;
     interdit de recalculer ailleurs. Le relecteur compte un 2e calcul du même chiffre comme GRAVE.
  2. **Test bloquant sur les vraies données** dès le cadrage : une année déjà close et validée par un professionnel
     (ex. 2025 avec Fideliance : FEC, grand livre, liasse, déclaration) sert de référence ; la comparaison doit être
     100 % verte (égal ou écart expliqué et accepté), sinon la mise en ligne est bloquée. Les tests sur exemples
     inventés ne suffisent pas.
  3. **Chaque erreur corrigée devient un test** sur les vraies données, pour qu'elle ne puisse pas revenir.
  4. **Comparer comme le professionnel** : par case de la déclaration, soldes d'ouverture repris, arrondis à l'euro
     sur les déclarations (centimes dans les écritures).
  5. **Robots paramétrés par année** : jamais limités à l'année en cours ; un test vérifie une année close.
  6. **Test d'écran réellement lancé en recette** (navigateur installé), jamais « sauté » en silence.
  7. **Contrôle automatique du cahier** : un lot qui change le code sans mettre à jour cahier, décisions, liste et
     matrice est bloqué.
- **Année close = figée (ajouté le 09/12/2026).** Une année clôturée s'affiche en lecture seule, tout coché, chiffres
  définitifs lus des documents finaux, pièces à télécharger (celles du cabinet si l'appli ne les a pas faites), un
  seul bouton « Rectifier » tracé ; jamais « à faire », « à vérifier » ni jargon technique.
- **Incomplet discret (ajouté le 09/12/2026).** Un chiffre pas encore sûr est remplacé par un signe discret (« — »
  gris, pastille « à compléter ») ; la présentation garde toutes ses cases ; jamais de gros bloc « incomplet » ni de
  longue explication recopiée sous chaque ligne (raisons courtes, une fois, détail replié).
- **Remarques de Franck groupées (ajouté le 09/12/2026).** Pendant qu'il passe un écran en revue : noter ses
  remarques sans coder, puis tout faire en un seul lot à son « go », avec une seule mise en ligne (chaque mise en
  ligne coûte environ 5 minutes de tests du robot de recette).
- **Chaque chiffre expliqué (ajouté le 09/12/2026).** Tout chiffre affiché a sa fiche dans un dictionnaire des chiffres
  (écran, formule en mots simples, fonction source, données), lisible sans le code ; à l'écran, un clic sur le chiffre
  montre son calcul et ses lignes sources (comme Pennylane). Un test bloque la mise en ligne si un chiffre n'a pas sa fiche.
- Index des fichiers, index des documents et cartographie tenus à jour (un test échoue si un fichier n'est pas décrit).
- Jamais « fait » ou « tout passe » sans la commande lancée et son résultat.
- **« Fini » = vu marcher en vrai (ajouté le 07/12/2026).** Un point n'est fini que quand on l'a vu tourner de bout
  en bout en production sur les vraies données de Franck. Les tests à 0 échec, la lecture de ses fichiers depuis le
  serveur et le « validé » ne suffisent pas. Ce qui tourne sur son PC (robot, connexions à ses comptes) se lance AVEC
  lui, son téléphone en main pour les SMS. Peu de points à la fois : pas de nouveau point tant que les précédents
  n'ont pas été vus marcher.
- Le relecteur vérifie aussi la règle de l'appli indépendante : toute valeur de Franck trouvée dans le code compte
  comme GRAVE.
- **Rien hors du cahier (ajouté le 08/12/2026).** Aucune modification de l'appli qui ne soit pas écrite dans le
  cahier des charges : un changement passe d'abord par une demande de changement validée. S'il manque une
  information, on pose la question à Franck ; on ne lui redemande jamais ce qui est déjà écrit.

## 5. Mettre en ligne (étape 9)

- Commits sur une branche de travail seulement.
- **Une seule mise en ligne par lot**, quand tout est relu et les tests à 0 échec, par une branche « recette » qui
  relance les tests et ne pousse sur la branche principale que si tout passe. Jamais directement sur la branche
  principale.
- Aucun écran n'est mis en ligne sans sa maquette validée par Franck (règle des meilleures références).

## 6. Sécurité

- Les mots de passe ne sont jamais écrits par Claude, ni montrés, ni dans un fichier ; ils restent dans un
  gestionnaire ou le coffre du système.
- Banques en lecture seule ; Claude ne tape jamais un code SMS ; aucune connexion par Google, Apple, Facebook,
  Microsoft ou FranceConnect ; aucun accès automatique aux impôts.
- L'accord de Franck est nécessaire seulement pour envoyer, supprimer ou payer. Les mails partent en brouillon.
- Les interdits sont bloqués techniquement (tests, permissions), pas seulement écrits.

## 7. Parler avec Franck

- Une question = une réponse, tout de suite, avant toute autre action. Une demande = la faire jusqu'au bout, puis
  donner le résultat en une phrase.
- **Demande entière (ajouté le 08/12/2026).** Une demande de Franck n'est jamais réduite (ni « petit », ni « rapide »,
  ni pour tenir une date) : elle est recopiée mot pour mot dans la consigne des agents, et le résultat est relu point
  par point contre elle avant de lui être montré.
- 3 lignes au plus, mots simples (compréhensibles par un enfant de 10 ans), la réponse dès la 1re ligne.
- Jamais « tu as raison », « parfait », « je comprends », ni excuse. Être critique : une mauvaise idée est dite,
  avec la raison.
- Une seule question à la fois, jamais sur ce qu'il a déjà dit. Ce qu'on peut trouver seul, on le trouve seul.
- Quand on a besoin de lui : notification sur son téléphone à chaque fois, jamais d'attente silencieuse (09/12/2026).
- Jamais « en cours » ou « ça tourne » sans avoir vérifié les journaux ; une durée annoncée est mesurée, sinon dite « estimation ».
- « Pourquoi » = la vraie cause en une phrase.
- Jamais « je ne peux pas » ni « impossible » de mémoire (ajouté le 07/12/2026) : relire d'abord le cahier des
  charges et les décisions, puis citer la ligne qui le justifie. Sans citation, Franck refuse la réponse. Exemple
  Mon QG : la connexion à ses comptes passe par le robot de son PC (SEC4, DC20).
- Chaque montant donné vient avec sa source.

## 8. « Terminé »

À définir dès le cadrage, mesurable par l'outil (jamais « à l'œil »). Exemple Mon QG : objectif atteint à 100 %,
30 nuits de suite sans alerte des robots, et Franck n'intervient plus que pour choisir, taper un code, fournir un
papier introuvable, envoyer ou payer.

## 9. Chasser les angles morts (après la mise en ligne)

Ce qui est corrigé reste corrigé grâce aux tests. Les nouveaux trous viennent de ce qui change. Donc :
- **À chaque nouveauté** (nouveau site, nouveau bien, nouvelle loi, plateforme qui change ou supprime un export) :
  audit de cette nouveauté seulement, avec les 4 questions de la donnée d'entrée (d'où vient la donnée, qui la
  fournit, que se passe-t-il si elle manque, quel test le prouve). Chaque trou trouvé devient une demande de
  changement, puis une exigence.
- **Une fois par an**, avant l'échéance la plus importante (ex. les déclarations) : audit complet de toutes les
  exigences, par un agent qui n'a pas écrit le code.
- **Chercher d'abord dans l'index (ajouté le 07/12/2026).** Pour tout document ou fait passé : d'abord l'index de l'outil
  (Mon QG : `chercher_document`, `memoire`, fiches déjà enregistrées `etat_lmnp` / `etat_gestion`). Le stockage (OneDrive)
  ne se fouille à la main que si l'index ne trouve rien, en disant pourquoi. Jamais répondre de mémoire. Cette
  obligation est écrite dans le cahier des charges et dans le fichier d'instructions lu par chaque session (CLAUDE.md).
- Avant de dire à Franck « il manque X » : ouvrir soi-même la source et vérifier. Ne jamais répéter un écran
  sans l'avoir contrôlé.
- **À chaque refonte d'écran** : refaire le comparatif des meilleures références du moment (les applis changent).