Verdict : pro

Lot A22a (action 22) : une case de la liasse LMNP à 0 qui ne repose que sur le FEC du cabinet (aucune écriture ni à-nouveau sur ses comptes en 2033-A, C, D ; aucun compte au FEC en 2033-B, compte soldé à 0 compris) n'est plus « prouvee » mais « lu-cabinet », avec la cause « 0 lu au FEC du cabinet seulement ». Les totaux 2033-B prennent le pire statut, composante absente = « lu-cabinet ». Colonne début de la 2033-C : statut du contrôle d'ouverture (lot AOUV), jamais « prouvee ».

Base : abfd5b0e6cee6be6643dfbf5ddce0056fd964dca
Relu : c7438877af15c21ff1a3c7e689c14882d7391ee3

Avis avant code : a50a24bab144a7d75 (non, 0 GRAVE, 3 MOYEN réglés), puis ac3961d2e87b73238 (pro).
Relecture du code 6ff9e282 : a01d65f4808a054e3, « pro », 0 GRAVE ; 2 MOYEN (garde du lot 34 trop faible, compte 2033-B soldé à 0 non testé) corrigés dans c7438877, relus par a388640085b1cb2fb : « pro » (relecteur du lot pour relu).
Choix lmnp-zero-cabinet : pro (expert-comptable, agent a01d65f4808a054e3)
Règle : Une case de la liasse à 0 dont les comptes n'ont aucune écriture ni à-nouveau au FEC, ou aucun compte, n'est connue à 0 que par la comptabilité du cabinet : c'est un élément d'origine interne, qui ne prouve pas seul la clôture. Statut « lu-cabinet », jamais « prouvée », tant qu'une source indépendante (relevés, pièces, papiers du gérant) ne dit pas 0. Le bilan d'ouverture repris de l'an dernier prouve l'ouverture, pas la clôture.
Source : NEP 500 § 6 (arrêté du 19 juillet 2006) ; PCG art. 112-2
Passage : « les éléments collectés d'origine externe sont plus fiables que ceux d'origine interne »
Première année : 2025
Aucun autre chemin ne rend « prouvee » une case à 0 sur le seul FEC (2033-A/B/C/D, 39 C, 195 vérifiés). Choix comptable lmnp-zero-cabinet (NEP 500 § 6, arrêté du 19 juillet 2006 ; PCG art. 112-2) ; baisse de non-régression nommée case par case (126 cases, liasse-10). Montants des tests inventés, fichiers de code sous 700 lignes.
FAIBLE gardés : un total 2033-B dégradé n'a pas de cause propre ; la baisse vise exactement liasse-10 (si une liasse-11 passe avant le Classement, l'écrire aussi).
