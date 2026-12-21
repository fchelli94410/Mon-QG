Verdict : pro

Lot chelsyC2-2a4a1 : plaquette IS du cabinet rangée en faits (sorte « liasse » de compta/faits/pieces-entite.js, fonctions pures, pas encore branchée : lot 2a4b).
Base : bac9b9f497e7e935672077af70c367b896178b61
Relu : 9e810f33939a2f59e259e240ea759b087fd6f07c

Relecture 1 (agent a1b9e90533ca1644f, sur ac70d68c1018b7014701ad04bc5604bc0b7664e6) : « non », 0 GRAVE, 3 MOYEN :
1. fait résumé (position 9999) absent : le jeu sortait 0 contrôle faux, 0 erreur et aucun a_prouver ;
2. valeurs du résumé et texte_sha non testés ;
3. test « 264 et 312 imprimés, 310 illisible = aucun a_prouver » manquant (mutant some→every survivant ; le motif /total/ des tests ne trouvait pas « totaux »).
Corrigés dans 9e810f33 : résumé absent = « faits de la plaquette incomplets », contrôles faux et erreurs à null ; tests C2-2a4a1-9 et -10 ; motif « non lus? sur ». FAIBLE repris : champ champs.date (comme le plan). npm test avait trouvé une erreur tsc (annotation de type dans compta/preuves/liasse-is-pages.js, aucun changement de lecture) : version du juge passée à juge-is-a3b, empreinte ajoutée.

Relecture 2 (agent afe5b81bfd0f9c1bd, base..relu entier) : « pro », 0 GRAVE, 0 MOYEN. 9 mutants tués ; 85/85 tests chelsy-c2 et chelsy37 ; tsc propre ; plaquette réelle hors dépôt : 361 faits, mêmes états que le juge, aucune valeur sur case illisible, a_prouver vide ; gl, dat, fac, not inchangés ; rien branché en production.
FAIBLE restants : assertion de version du test 2a3a assouplie (a3[ab]) ; mise en forme de faitsLiasse hors empreinte (règle écrite, conforme au plan).
