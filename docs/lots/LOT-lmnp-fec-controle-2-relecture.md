Verdict : pro

Lot lmnp-fec-controle-2 (étape 77, f1 et f2 : FEC de contrôle LMNP, forme seulement, jamais transmissible).
Base : a231bb76820750cd0d196ab90a270038f3675b1c
Relu : d4ae011b4f9919fbb64316fa86113f9e175fc60d

Trois relectures indépendantes, en lecture seule, par des agents qui n'ont pas écrit le code :

1. Code du lot (a55559d6..f762ad1b00603cb03e2a112dfebdd7bcb5a218b8), agent a122199274dce4eac : « pro ». 0 GRAVE, 0 MOYEN.
   Les 26 cas réels ont chacun un test ; chemin société identique ligne pour ligne après la mise en commun de ecrire() ;
   les 8 fichiers qui devaient rester intacts ont un diff vide ; seules les assertions permises des anciens tests ont changé ;
   aucune valeur privée ; robot : ÉCART compté une fois, liste à permettre fermée, ordre journal puis forme puis ouverture.
   FAIBLE : F1 compta/preuves/journal-message.js reçoit journalRange (ajout seul, testé, hors « fichiers libres » de la fiche) ;
   F2 cas 13 sans les nombres de libellés ; F3 cas 3 sans code d'arrêt ; F4 cas 16 sur des faits fec-v1 sans libellé ;
   F5 une écriture à « lignes » vide est comptée ecriture-sans-lignes, pas journal-illisible (même conduite que les sociétés) ;
   F6 montants des écritures inventées non marqués ligne par ligne (en-tête du fichier : tout inventé) ; F7 sans SIREN, seules les autres erreurs ne sont pas recomparées.
2. Fusion de recette 94b76123b72be7d60a0085e3d3078daa1d78a0cd (un seul conflit, tests/compta-garde.test.js), agent a1ca4a3272fe8a42c : « pro », 0 remarque.
   Arbre égal à la fusion automatique hors ce fichier ; recalculbase de recette gardé, formefec dans la table Journal + Classement.
3. Essais d4ae011b (docs/essais/LOT-lmnp-fec-controle-2.json seul), agent aabb3dc66f3a56297 : « pro », 0 GRAVE, 0 MOYEN.
   26 cas recopiés mot pour mot ; FAIBLE : cas 9 « ok true » non vérifié par l'essai ; cas 11, trois assertions des sociétés changées (permises) ;
   cas 3 sans code d'arrêt ; cas 10 « aucune date recopiée » prouvé indirectement ; cas 5 champ erreur vérifié au cas 23 seulement.
   Les essais ont été écrits après la première relecture du code (limite dite par le programme de recette) : code inchangé depuis.
