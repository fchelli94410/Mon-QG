Verdict : pro

Lot A-57 (action 57, à-nouveaux LMNP au 01/01/2025), relecture indépendante (agent a9f0cd44b0aece74d, modèle Sonnet), plage relue :
base 80e97ce90f70478684be6c696edc32d61b041ee2
relu 8e2339f50df84c665581e5833ed2b2a369e1a2ab

Résultat attendu écrit avant le code sur les vraies données (hors dépôt) : 36 comptes sur 36 égaux au centime entre la clôture du FEC N-1 et les à-nouveaux, 6 cases sur 6 égales à l'euro avec la 2033-A N-1 déposée ; statut « lu-cabinet » (jamais « prouvé » sur le seul FEC du cabinet, règle 5 de la référence) ; trésorerie classe 5 « à prouver » sans banque.

Contrôles du relecteur : aucun chemin où le FEC du cabinet seul redevient une preuve (60 000 entrées inventées comparées ancien/nouveau code : aucune ouverture acceptée en plus par les acquisitions) ; aucune valeur déduite ; test ajouté après le code vérifié par mutation ; un seul moteur ; aucune vraie donnée. Tests : 128 sur 128 (lots A57, A5a1, A5a4, A5a6) ; tous les tests compta 1306, 0 échec. npm test complet côté auteur : 0 échec.

GRAVE : aucun.
MOYEN (reporté) : la raison « lu-cabinet » dit « affiché à prouver » mais compteurs.a_prouver vaut 0 : un futur écran ou le « N sur M » ne doit compter ni lu-cabinet ni egal-euro comme juste.
FAIBLE (reportés) : case 2033-A contenant un compte de classe 5 comptée égale ; commentaires et titres de tests périmés ; texte « Constat 2025 » périmé ; champ journal_ouverture.prouve garde le mot « prouve ».
