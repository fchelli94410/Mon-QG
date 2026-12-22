Verdict : pro

Lot A-5a-3 (branchement de la preuve des acquisitions LMNP dans la fin d'année, contrôle bloquant jusqu'au robot Classement), 2e et dernière relecture indépendante en lecture seule, agent a2387f44faf80647b (Sonnet).
Base : e8cc69817db768752085e70716a4a0ff9fb20463
Relu : 8269fd5e9ccb7d63c9a99c25f2790e7f5e54cbd5

1re relecture (agent abb45bd8f275d5e43) : « non ». G1 deux calculs des acquisitions (finAnnee, plus permissif, rangé dans base-fin) ; G2 panne de l'étape liasse ou bb.ok faux laissait le robot vert ; M1 liste de quote-part vide par défaut. Corrigés par les commits de tests 5cd91636, 395945c7 (vus en échec) puis le code 8269fd5e.

GRAVE : 0. G1 fermé : finAnnee (fin-2) ne range plus aucune acquisition ; chercher_base « fin » prend les acquisitions de base-liasse › fin_lmnp.acquisitions seulement, ancien base-fin fin-1 refusé, liasse absente, périmée ou en erreur = erreur dite. G2 fermé : FEC absent, exception dans la liasse, liasse non relue, bb.ok non vrai = ÉCART bloquant, testé de bout en bout. M1 fermé : définition unique compta/preuves/config-lmnp.js.

MOYEN (reportés au lot suivant) : panne d'écriture de base-fin (dotations) non comptée en ÉCART (déjà ainsi à la base) ; somme_non_verifiee de la table « fin » additionne une ligne banque 20/21 et son débit FEC.

FAIBLE : erreur_liasse non comptée seule ; relecture de base-liasse ne compare que le nombre de cases ; liasse périmée masque les dotations ; message d'exception (mots) dans le journal public ; quotePartAProuver || [] subsiste dans pieces-classement.mjs:284 ; PLAN:206 dit que seul _compta_base.js lit base-fin ; fenêtre de 60 jours après le 31/12 non fournie aux acquisitions (à traiter avant la complétude).

Contrôles : aucune vraie donnée dans le diff ; api/_compta_base.js 698 lignes, acquisitions.js 637 ; durée 0,3 s pour 1 500 lignes de banque ; aucun cas de robot rouge permanent trouvé. Mesure réelle hors dépôt (auteur) : 14 acquisitions 2025, 0 prouvée.

Tests : relecteur 395/395 (lots A5a3, 25-28, 30, 22, A5a1, A5a2, base, faits-classement) ; auteur TZ=Europe/Paris npm test : 6138 tests, 5999 réussis, 0 échec, 139 sautés ; controle-lot --montants : 0 erreur.
