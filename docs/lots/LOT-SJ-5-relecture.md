Verdict : pro

Lot SJ-5 (affichage). Relecteur : agent ae57767f5bd5db949, indépendant de l'auteur, lecture seule.
Base : e29be7809efbdf1597af13844c3ccf30349f9256
Relu : 5bbb883d1ad880294c4826534eae397bca9c93e2
0 GRAVE, 0 MOYEN, 4 FAIBLE.

## Constats
1. FAIBLE, public/sans-justificatif.js:67 : une dépense affichée devient refusée pendant qu'on ouvre une liste ; au retour elle a changé de groupe sans message. Ni perdue ni mal comptée (le lien et la phrase de fin la comptent) ; ce silence existait avant le lot. Reporté.
2. FAIBLE, tests/sans-justificatif-ecran.test.js:622 : la branche « La liste a changé … Elle est maintenant dans » après une réponse tardive n'a pas d'essai dans le dépôt ; jouée par le relecteur, elle marche.
3. FAIBLE, docs/essais/LOT-SJ-5.json : « Recherche pas encore faite » est essayée sur la règle pure, pas sur l'écran ; « Annuler » au bandeau est essayé dans « la première montrée est validable », non cité à cet endroit.
4. FAIBLE, public/ecarts-constates.html:14 charge encore les règles en ?v=1 : sans effet, les trois fonctions utilisées sont inchangées.

## Vérifié
- Diff : deux scripts et une page de public/, un fichier d'essais, une fiche. Ni la route ni compta/ ne changent ; refusValider, pret, corpsChoix, corpsAnnuler inchangés.
- Les deux groupes et « À vérifier d'abord » couvrent toute la liste, sans recouvrement ; les 12 cas et les 3 pannes comparés au code et aux essais.
- Aucune donnée réelle ; français correct.
- Rejoué dans Chromium (6 essais sur 6) : quatre parcours au hasard de 30 gestes sur 9 dépenses mêlées, nombres égaux à ceux du serveur, chaque « Ne pas compter » envoyé pour la dépense affichée ; réponse tardive ; liste ouverte pendant un changement de groupe.

## Non vérifié par le relecteur
Suite complète (constatée par l'auteur), vraies données (contrôle en ligne en lecture seule), « Valider » jusqu'à l'envoi (lu, essai existant).
