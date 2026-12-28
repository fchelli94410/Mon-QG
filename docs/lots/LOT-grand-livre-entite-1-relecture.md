Verdict : pro

Lot grand-livre-entite-1, relecture indépendante (lead développeur + expert-comptable), lecture seule dans un worktree.
base = 860bda34600ba3d2a3866ea5177deae7aeabbd00
relu = 410638ad82a2f0b5cd3bff6feb401c2563d050c9

GRAVE : 0.

Points regardés et preuves :
- Contrôle « Σ débits = Σ crédits » LMNP : avant, il portait déjà sur les sommes recalculées depuis les lignes (total des comptes recalculés), pas sur la balance. Le nouveau `lu('debit') !== lu('credit')` porte sur les mêmes lignes : contrôle identique, pas affaibli. La comparaison compte par compte à la balance (débit, crédit, solde, a_prouver) est gardée, et un contrôle « entier » est ajouté.
- Deux pannes lmnp-grand-livre de tests/regles-choix.json : seul le texte « de » suit le nouveau nom (c.solde → c.cumul.solde, c.credit → c.cumul.credit) ; même panne, même règle contraire. Rejouées avec tests/aide-pannes.js › voitLaPanne : les 8 pannes de compta-lotA77gm et la panne entite-grand-livre sont vues (test vert sans, rouge avec).
- LMNP inchangé : tests/compta-lotA77gm.test.js non modifié ; le code de 860bda346 lancé sur le journal inventé redonne exactement lmnp_json, lmnp_csv, journal_lmnp, journal_societe et jeu_societe de tests/donnees-inventees/grand-livre-avant.json (fichier figé par le vieux code, commit de tests avant le code).
- Une seule fonction de solde (journal.js › cumuler) pour balance, auxiliaires et grand livre ; montants rendus lus dans la balance ; sommes en contrôles seulement : aucun second calcul.
- MOYEN 1 de l'avis gardé : a_prouver de chaque compte comparé avec le prédicat partagé douteuse (exporté de journal-entite.js, réutilisé par recompter), repris-n-1 non compté.
- od-fin.js : seule la raison de la ligne de compte courant et de l'OD change, statut « a-prouver » gardé ; la ligne 761000 garde p.raison ; corrections-fiscales lit la raison de la ligne de produit prouvée : case 350 intacte.
- OPS_INTERDITES_LECTURE : 'grand-livre-entite' ajouté, comme 'grand-livre-lmnp' : la session lecture seule ne peut pas l'appeler (plus restrictif, aucun risque).
- lot2-plafonds et lot4-agenda : commit de départ a391be89 = commit qui ajoute la ligne op=grand-livre-entite à home.js ; tests verts.
- Aucun nouvel écran, aucune valeur réelle (données inventées ; la fiche ne donne que des nombres de lignes et une clé de jeu, pas de montant). Règle entite-grand-livre conforme au code.
- bash tests/syntaxe.sh OK ; 86 fichiers de test qui touchent journal, journal-entite, od-fin, grand-livre, _compta_grand_livre, _lib : 1211 tests, 0 échec, 2 sautés. npm test complet non relancé ici (trop long pour la limite de 10 min).

MOYEN :
1. Le contrôle « nombre de lignes = nombre de jambes » compte deux fois les mêmes lignes : il est toujours vrai. Une ligne absente est vue par la comparaison à la balance, pas par lui. Ne pas le présenter comme une preuve.
2. Contrôle en ligne : l'op est interdite à la session lecture seule ; le contrôle après mise en ligne demande une session connectée.
3. Le départ a391be89 de lot2/lot4 est un commit de la branche : il doit arriver dans main par une fusion, jamais par un rebase.
