Verdict : pro

Choix liasse-ecart-document-gagne : pro (expert-comptable, expert-comptable indépendant expert écarts 28/12)

Avis d'expert-comptable sur la règle proposée par la fiche refaire-zero/chelsy/fiche-liasse-ecarts-expliques-1.json, rendu avant le code, le 28/12/2026, par un agent qui n'est ni l'auteur ni le relecteur du code. Lecture seule du dépôt.

- Choix : Liasse 2033 d'une société : une case au statut « ecart » avec la liasse déposée par le cabinet devient « juste », au montant de l'appli, seulement si (1) chaque ligne de comparaison de la case est au statut « prouve » (pièce lue et paiement en banque au centime) et (2) la somme des écarts expliqués compte par compte égale l'écart de la case au centime (cause « ecarts-des-comptes »). La case porte alors un avertissement « écart avec la liasse du cabinet » (chiffre de l'appli, chiffre imprimé, raison), montré à Franck à chaque calcul ; jamais de case juste par le document sans avertissement. Une ligne « repris-n-1 », « a-prouver », d'un autre statut, absente ou illisible, ou une cause absente ou partielle : la case reste « ecart », bloquante. Hors champ : totaux, corrections fiscales, résultat fiscal, déficits, et toute case qu'une autre règle ne chiffre que si les deux sources concordent (is-cadre-b-montants, is-cadre-c, is-deficits-report). « Juste » donne le montant d'après les documents ; cela ne modifie ni les comptes approuvés ni la liasse déposée : l'écart reste une erreur présumée du cabinet, corrigée hors de cette règle (correction comptable PCG art. 122-6, correction fiscale selon correction-erreur-fiscale).
- Source : PCG (règlement ANC n° 2014-03, version au 1er janvier 2025, texte lu dans /tmp/pcg2025.txt) art. 1032-2, 121-1, 121-3 et 121-4 ; C. com. art. L123-14 (non vérifié : texte non lu sur Légifrance) ; règle 2 de Franck (CLAUDE.md, 28/12/2026)
- Passage : « Chaque écriture s'appuie sur une pièce justificative datée, établie sur papier ou sur un support assurant la fiabilité, la conservation et la restitution en clair de son contenu pendant les délais requis. »
- Version du texte lue : 2025-01-01
- Première année : 2025

Autres passages lus (PCG, version au 1er janvier 2025) :
- art. 121-1 : « présenter des états reflétant une image fidèle du patrimoine, de la situation financière et du résultat de l'entité à la date de clôture » ;
- art. 121-3 : « La comptabilité est conforme aux règles et procédures en vigueur qui sont appliquées avec sincérité » ;
- art. 121-4 : « La comptabilité est établie sur la base d'appréciations prudentes ».
Les articles 1021-x (livres) ne servent pas ici ; le bon article sur la pièce est 1032-2 (section « Pièces justificatives »). Les numéros 121-1 à 121-5 de la fiche sont exacts ; 121-2 (comparabilité) et 121-5 (permanence des méthodes) ne sont pas en cause.

Pourquoi « pro » : une case dont chaque ligne est appuyée sur une pièce et un paiement, et dont tout l'écart est expliqué au centime compte par compte, est mieux justifiée que l'imprimé du cabinet (art. 1032-2) ; la garder « ecart » empêcherait l'image fidèle (121-1). La prudence (121-4) est tenue : rien n'est « juste » sur une donnée partielle, reprise ou à prouver, et l'avertissement ne cache jamais l'écart.

Contrôle du journal config/decisions-compta.json (78 règles lues) : aucune contradiction.
- a-nouveau-repris-bilan-approuve : « une case qui en dépend n'est jamais juste et prouvée » ; respectée, toute ligne « repris-n-1 » garde la case en écart (2033-B 280). Son point F (« le document gagne et le client est averti ») va dans le même sens.
- chelsy-notaire-frais (v5) : ses écritures (678, 6226/6227, 6354/6358) ne sont acceptées que si elles sont prouvées ; la règle ne les relâche pas.
- lmnp-zero-cabinet : vise un 0 connu par le seul cabinet ; ici, le 0 imprimé du cabinet (2033-B 300) n'est pas pris comme preuve, c'est le montant prouvé de l'appli qui est retenu. Pas de conflit.
- is-cadre-b-montants, is-cadre-c, is-deficits-report : exigent la concordance des deux sources ou une reprise ; ces cases sont exclues du champ (écrit dans le choix).
- correction-erreur-comptable : vise l'exploitant individuel, « sociétés » à prouver ; la règle ne passe aucune écriture de correction, donc pas de conflit, mais la correction dans les comptes de la société reste à décider.
- config/decisions-ecarts.json : « decisions » vide, rien à comparer.

À signaler seulement, rien à décider ici : si la case « juste » diffère de la liasse déposée, la liasse 2025 et les comptes approuvés sont présumés erronés. Côté comptable, les comptes approuvés ne sont pas rouverts : correction dans l'exercice où l'erreur est constatée (PCG art. 122-6). Côté fiscal, si le résultat ou l'IS change, c'est la règle correction-erreur-fiscale (CGI art. 38-4 bis ; LPF L169, L190, R*196-1) : réclamation si l'erreur est en défaveur de la société, déclaration rectificative spontanée si elle est en sa faveur. BOI-BIC-BASE-40-10 (version du 13/05/2013, lu par résumé) : seule une erreur de bonne foi se rectifie ; l'entreprise corrige une erreur commise à son détriment par une réclamation dans le délai légal, jamais en réduisant le résultat de l'exercice suivant. Les textes BOI-CF sur la régularisation spontanée (LPF L62) ne sont pas lus : non vérifié. Qui dépose et quand : décision de Franck, à lui présenter quand les écarts 2025 seront tous connus.

Limites : C. com. L123-14 et L123-20 non lus (Légifrance ne répond pas) ; ils sont cités seulement comme miroir des art. 121-1 et 121-4 du PCG, qui ont été lus. BOI-BIC-BASE-40-10 n'a été lu que par un résumé. Le code n'a pas été lu au-delà de la fiche (causeEcartCase : non vérifié par moi).
