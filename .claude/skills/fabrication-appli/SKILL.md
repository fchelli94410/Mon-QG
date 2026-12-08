---
name: fabrication-appli
description: Méthode de Franck pour créer une nouvelle application ou faire la refonte d'une application existante, sans trou ni erreur — cadrage, cahier des charges, spécifications, tests, développement par lots relus par un second agent, recette et mise en production. À utiliser dès que Franck dit « nouvelle appli », « refonte », « avec ma méthode » ou tape /fabrication-appli.
---

# Fabriquer ou refondre une application : la méthode de Franck

Cette méthode a été mise au point sur l'appli Mon QG (décembre 2026). Elle s'applique telle quelle, sans
raccourci. Rien ne se code tant que ce n'est pas écrit et validé.

## 0. Avant tout

- Si un outil de mémoire existe (Mon QG : `lire_en_premier`, `memoire`), lis-le d'abord ; à la fin de chaque
  discussion, enregistre ce qui a été dit et décidé (`retenir`, `noter_journal`).
- Pour une refonte : **on ne recommence pas à zéro**. Fais l'état des lieux de l'existant ; ce qui est prouvé (test
  vert, résultat vérifié) est marqué « fait » avec sa preuve et n'est pas refait.

## 1. Les 10 étapes (chacune se ferme par un livrable que Franck valide)

| N° | Étape | Livrable | Validé quand |
|---|---|---|---|
| 1 | Cadrage | Note de cadrage (objectif, périmètre, rôles, ce que Franck fait encore à la main, définition de « terminé », contraintes, risques, planning) | Franck la signe |
| 2 | Cahier des charges | Exigences numérotées, priorisées, testables | Franck le signe |
| 3 | Spécifications fonctionnelles | Écrans, règles de calcul, cas particuliers | Franck les signe |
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

## 3. Vérité des informations

- Rien n'est deviné. Toute information affichée est un enregistrement : valeur + source (ligne de relevé, pièce avec
  empreinte, mail reçu, page datée) + date + méthode. Sans source, la case reste blanche avec la raison.
- Deviner, c'est aussi déduire : comparer plusieurs fichiers pour en tirer une valeur, conclure d'après des mots
  (« ce doit être un parking »), d'après un nom de fichier ou d'après ce qui manque. C'est interdit. Une valeur
  est « vérifiée » seulement si elle est lue telle quelle dans une source, ou si deux sources indépendantes
  donnent la même. Sinon : « incomplet » ou « à vérifier », avec ce qu'il faut fournir.
- Chaque consigne donnée à un agent recopie cette règle. Chaque relecture classe GRAVE toute valeur devinée ou
  déduite au lieu d'être lue. Si les relectures trouvent sans cesse de nouveaux cas rares, c'est le signe qu'on
  devine : on change de méthode (source lue ou « à vérifier »), on n'ajoute pas de nouvelles exceptions.
- Une information sûre à 100 % se voit (par exemple case verte) ; le reste non.
- En cas de doute : on demande à Franck, une question à la fois.
- Contrôles croisés obligatoires : chaque total recoupé avec une source externe (banque, récapitulatif des
  plateformes, déclaration de l'an dernier) ; mois manquant = alerte ; écart d'une année sur l'autre signalé.
- Montants en centimes entiers, jamais en nombres à virgule.

## 4. Développer (étapes 6 et 7)

- Une matrice exigence → code → test, tenue à jour dans le même changement que le code ; un test automatique
  vérifie qu'elle est complète. États : fait / partiel / manque ; « fait » = code + test ; « Réel » = vérifié sur
  les vraies données.
- Chaque chantier est fait par un agent sur sa propre branche, puis **relu par un autre agent, en lecture seule,
  qui essaie de le casser** (GRAVE / MOYEN / FAIBLE, avec fichier:ligne). Les corrections repartent à l'agent
  d'origine. On reboucle jusqu'à **zéro GRAVE**.
- Une remise au propre ne change aucun résultat : tous les tests restent verts.
- Index des fichiers, index des documents et cartographie tenus à jour (un test échoue si un fichier n'est pas décrit).
- Jamais « fait » ou « tout passe » sans la commande lancée et son résultat.
- Chaque écran marche sur ordinateur ET sur téléphone (responsive design, ou une version adaptée à chaque appareil) : avant toute mise en ligne, capture
  automatique de chaque écran touché en largeur téléphone (390 px) et ordinateur (1440 px) ; rien ne dépasse, rien
  n'est coupé, tout se touche du doigt. Un écran qui ne passe pas sur les deux n'est pas « fait ».

## 5. Mettre en ligne (étape 9)

- Commits sur une branche de travail seulement.
- **Une seule mise en ligne par lot**, quand tout est relu et les tests à 0 échec, par une branche « recette » qui
  relance les tests et ne pousse sur la branche principale que si tout passe. Jamais directement sur la branche
  principale.

## 6. Sécurité

- Les mots de passe ne sont jamais écrits par Claude, ni montrés, ni dans un fichier ; ils restent dans un
  gestionnaire ou le coffre du système.
- Banques en lecture seule ; Claude ne tape jamais un code SMS ; aucune connexion par Google, Apple, Facebook,
  Microsoft ou FranceConnect ; aucun accès automatique aux impôts.
- L'accord de Franck est nécessaire seulement pour envoyer, supprimer ou payer. Les mails partent en brouillon.
- Les interdits sont bloqués techniquement (tests, permissions), pas seulement écrits.
- Coûts : on choisit toujours d'abord une solution gratuite, sinon la moins chère. Si un outil payant est
  nécessaire pour que la solution marche bien, reste à jour ou ait du sens, Claude le présente à Franck : ce
  que c'est, le prix par mois, pourquoi, et l'option gratuite avec ce qu'elle perd. C'est Franck qui tranche ;
  rien de payant n'est activé sans son accord.

## 7. Parler avec Franck

- Une question = une réponse, tout de suite, avant toute autre action. Une demande = la faire jusqu'au bout, puis
  donner le résultat en une phrase.
- 3 lignes au plus, mots simples (compréhensibles par un enfant de 10 ans), la réponse dès la 1re ligne.
- Jamais « tu as raison », « parfait », « je comprends », ni excuse. Être critique : une mauvaise idée est dite,
  avec la raison.
- Une seule question à la fois, jamais sur ce qu'il a déjà dit. Ce qu'on peut trouver seul, on le trouve seul.
- « Pourquoi » = la vraie cause en une phrase.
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
- Avant de dire à Franck « il manque X » : ouvrir soi-même la source et vérifier. Ne jamais répéter un écran
  sans l'avoir contrôlé.
