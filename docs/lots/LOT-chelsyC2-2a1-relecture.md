Verdict : pro

Lot chelsyC2-2a1 (juge de la liasse IS : cases imprimées 2033-A, 2033-B, 2033-C cadres I-II, 2033-D cadre I-A, lues sur le texte de la plaquette ; feuille de route actions 38 et 79, lot C2).
Base : 2d38a8aa25561fcb4ec5b89f9d2ff732ba069723
Relu : d37cfd208cb2974d42965192915de3cfcf2841f6
Relecture 1 (agent a1bbcebf3851afb4c, Sonnet) : « non » (1 GRAVE : case « dont » de la 2033-B avec montant à mi-ligne lue 0 ; MOYEN tests B et C, montant réel dans un test, 342 sans contrôle ; FAIBLE montant d'actif hors ligne de code). Corrigés dans d37cfd20.
Relecture 2 (agent ad8b90bce58c25e0a, Sonnet, dernière) : « pro », 0 GRAVE. Vérifié : 12 tests, essai sur la plaquette réelle hors dépôt (0 contrôle faux, 18 illisibles = 342 et les 17 cases « dont » de la 2033-B), mutations détectées (tolérance, G1, orphelins, interdits, vides sur page fausse), lecteurs LMNP inchangés.

MOYEN reportés au sous-lot C2-2a2 (relu) :
- montant séparé d'un seul espace du champ suivant (« 1 234 ) 252 ») fusionné par champsDe et perdu : traiter « montant + arrêt » comme un montant présent, ou illisible ;
- montants réels dans trois commentaires de liasse-is-pages.js : à remplacer par des chiffres inventés.
FAIBLE : lireRenvois ignore un second montant ; montantsApres sans effet si le code est imprimé deux fois ; mutants survivants sur quelques contrôles (312 = bénéfice, net N, actif net = passif, ligne/colonne de controlesTableau).
