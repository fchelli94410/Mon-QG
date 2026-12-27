<!-- copie de REFERENCE.md, montants masqués (scripts/feuille-de-route.mjs) ; en cas de conflit avec docs/PLAN-RECONSTRUCTION.md, l’ordre écrit le plus récent gagne -->
# RÉFÉRENCE UNIQUE de l'appli compta Mon QG — version 1, 21/12/2026

Ce document REMPLACE, pour l'appli compta, tous les autres : cahier des charges compta, DECISIONS, LISTE-100, matrice, anciennes règles de CLAUDE.md, du skill et de la mémoire, et le plan de reconstruction (dont il reprend les règles utiles). En cas de doute : ce document gagne. Il ne change que sur un ordre écrit de Franck (« change », « arrête »), noté en bas avec sa date. Le détail technique est dans `specification.md` (même dossier), qui obéit à ce document.

## A. Le but
1. L'appli tient seule la compta de 4 entités : location meublée (LMNP, 5 biens), FCI, Chelsy Invest, foyer (perso) ; 2025, puis 2026, puis chaque année.
2. Elle part des relevés de banque et des factures. Elle produit les comptes, les déclarations, et UN tableau : « N cases justes sur M ».
3. Fini = « M sur M » pour l'année à déclarer, puis 30 nuits sans alerte bloquante, Franck n'ayant fait que : choisir quand il y a un vrai choix, taper un code SMS ou un selfie, payer, envoyer, supprimer.

## B. Comment on sait que c'est juste
4. Une case est « juste » si la valeur de l'appli = son juge (au centime ; à l'euro pour une case de déclaration) ET si chaque ligne qui la compose a sa preuve : ligne de relevé + pièce. Pièce = facture, attestation, contrat, tableau d'échéances, etc. (Franck 22/12).
5. Juges : relevés de banque (toujours) ; pièces ; pour 2025 seulement, papiers du cabinet (FEC, liasses, CA3) et déclarations déposées. Si le chiffre de l'expert-comptable est différent du document, le document gagne ; Franck est averti à chaque fois (Franck 22/12). Le cabinet n'est pas la vérité : une erreur prouvée par une pièce et une règle officielle (PCG, BOFiP, CGI) est dite « erreur du cabinet », jamais recopiée.
6. Sans preuve : « à prouver », avec la raison, compté dans aucun total. Jamais « probable », jamais deviné, jamais un chiffre tapé à la main.
7. Tout résultat dit contre quoi il est vérifié (banque, pièce, ou papiers du cabinet).
7 bis. (Franck, 24/12/2026, 11 h 40, exception aux règles 4 et 6) Soldes de départ de 2025 : repris des comptes 2024 signés, statut « repris de 2024 », affichés et comptés à part, jamais dits « prouvés ». Ils ne bloquent plus la validation de 2025. Un solde différent des comptes 2024 signés bloque toujours.

## C. Règles de compta (expert-comptable)
8. Une opération de banque = une ligne, une seule fois ; elle a une entité, ou des parts dont la somme = la ligne au centime. Ligne perso sur un compte qui porte du LMNP : compte de l'exploitant 108.
9. Rien par défaut : sans règle écrite, une ligne est « à classer ». Règles sur le libellé, le compte, l'IBAN ; jamais sur un montant ou une date. Exception d'une seule ligne : seulement avec sa pièce.
10. Lu, jamais recalculé : brut et commission des plateformes, travaux payés par un gérant, échéances de prêt (capital, intérêts, assurance), TVA d'une facture.
11. Année : date d'opération ; loyer = réparti par nuits entre les deux exercices, quelle que soit la date de paiement (CGI art. 38, 2 bis ; BOI-BIC-BASE-20-10 § 140 ; par nuits : choix de méthode) ; solde au 31/12 de chaque compte prouvé par ses relevés.
12. Quote-part d'un bien mixte : seulement prouvée par un acte ou un papier imprimé. Montévrain : [montant] % (acte de vente) pour le prêt ; pour un appel de fonds, la part imprimée sur l'appel. Saint-Maurice 2025 : « à prouver » (nuits Booking 2025 absentes des documents rangés) ; le 33 % du cabinet est affiché comme comparaison seulement, jamais comme preuve (Franck 21/12 : « le but est de vérifier le bilan ») ; 2026 : nuits prouvées.
13. Nuits louées d'un bien = Booking + Abritel + Airbnb + location directe s'il l'indique + baux de plus d'un mois (Franck 21/12).
14. Immobilisations = pièces ; terrain jamais amorti ; une seule fonction d'amortissement ; durées écrites avec leur source.
15. Sociétés : FCI à l'IS, TVA trimestrielle (CA3) ; Chelsy Invest société civile à l'IS, non assujettie à la TVA (« à confirmer au SIE »), pas de greffe. Écritures validées non modifiables, correction par écriture inverse.
16. SCI, Othenys, Boost Invest, Dormez Bien Chez Nous, Les 5 Fantastiques : compta non tenue ; seulement les avances de FCI/Chelsy et les parts des SCI lues sur leurs comptes.
17. À partir de 2026 : plus de cabinet ; juges = banque, pièces, règles officielles.

## D. Données
18. Lu une fois = gardé : chaque document lu est gardé par son empreinte ; jamais relu s'il n'a pas changé.
19. « Claude cherche d'abord dans OneDrive, les mails et Notion, avant d'aller sur un site. » (Franck 22/12). « Pour 2025, on ne demande rien à l'expert-comptable. Claude cherche les documents dans nos ressources à nous. » (Franck, 22/12/2026, validé « oui » ; remplace « 2025 : plus aucun document à aller chercher »).
20. « Claude se connecte seul aux sites, banques et impôts compris, chaque fois qu'il peut le faire sans demander à Franck et sans qu'il intervienne. » Rien payer, envoyer ni supprimer sans son accord (Franck 22/12 ; remplace « lecture seule » et la liste d'interdits).
21. Gratuit d'abord. Si un outil payant est plus efficace ou indispensable, il est proposé à Franck avec son prix ; rien de payant sans son accord (Franck 22/12).

## E. Comment on travaille
22. « Dès que Claude est bloqué, il sollicite Franck. » (Franck, 22/12/2026, validé « oui » ; l'ancienne règle « aucune question jusqu'à la fin » est enlevée). Messages à Franck : 60 mots au plus (Franck 22/12, remplace 25).
23. Une question de Franck ne change pas le travail ; seul « change » ou « arrête » le change.
24. Test de fin écrit avant le code. Relecture (Franck 22/12, remplace « 2 relectures maximum ») : « Petite modification d'affichage : les tests suffisent, plus une relecture rapide. Calcul comptable : on relit jusqu'à ce qu'il ne reste aucune erreur. Chaque erreur trouvée devient un nouveau test. Une grosse modification est découpée en petits morceaux. » Puis `npm test` 0 échec, une mise en ligne par la branche `recette` (sans demander à Franck).
25. Dépôt public : aucun montant, relevé, numéro de compte ni nom dans le dépôt ou les journaux.
26. Documentation d'un lot : ce document (s'il change) + le rapport du lot. Rien d'autre.
27. Durées dites seulement si mesurées. Compte rendu au coordinateur, pas à Franck.

## F. Contradictions trouvées et tranchées
| # | Contradiction | Tranché | Pourquoi |
|---|---|---|---|
| 1 | Chiffres LMNP lus dans le registre Excel (cahier L1, PRV2, TRE1) / banque d'abord (plan 18/12) | Banque d'abord ; registre jamais lu | Registre tapé à la main = cause des chiffres faux (rapport 18/12) |
| 2 | « Rien en ligne sans validé » (07/12) / en ligne seul si tests + relecture (07/12 23 h 46, 17/12) | En ligne seul | Dernier ordre écrit de Franck |
| 3 | Validation de Franck à chaque étape et maquette validée (skill, D72) / Franck ne valide rien avant la fin (18/12, 21/12) | Pas de validation ; le juge extérieur remplace ; la page finale reprend le style déjà en ligne | Dernier ordre |
| 4 | Mettre à jour cahier + DECISIONS + LISTE-100 + matrice à chaque lot (D35) / plan seul (18/12) | Ce document seul | Les 4 documents ont créé les contradictions |
| 5 | Accord de Franck avant toute nouvelle méthode (08/12 8 h 41) / tout faire seul (21/12) | Tout faire seul | Dernier ordre |
| 6 | Garder la clé API payante (08/12) / lecture 100 % gratuite (20/12) | Gratuite | Dernier ordre |
| 7 | impots.gouv interdit (07/12) / lecture seule permise (08/12, 15/12) | Lecture seule, FranceConnect interdit | Dernier ordre |
| 8 | Ligne perso par défaut (D28) / rien par défaut (plan) | Rien par défaut | Un défaut est une supposition |
| 9 | Loyers tolérés à 25 % près (D369) / au centime | Au centime | Règle de preuve |
| 10 | Saint-Maurice [montant] % (cahier L8) / 37 % (déduction de Claude) / 33 % cabinet (21/12) | 2025 : « à prouver », 33 % du cabinet en comparaison seulement ; 2026 : nuits prouvées | [montant] % et 37 % sans source ; le « lu-cabinet » a été annulé par Franck (le but est de vérifier le bilan) |
| 11 | Montévrain [montant] % sur tout (L8) / part imprimée sur les appels (lot 27) | [montant] % pour le prêt, part imprimée pour la copro | Février 2025 : part imprimée ≠ [montant] % |
| 12 | Comparer 2026 au comptable (08/12) / pas de comparaison (15/12) / plus de comptable (D01) | 2026 jugé par banque et pièces | Pas de papiers du cabinet en 2026 |
| 13 | Fideliance juge absolu (D72) / pas la vérité (18/12) | Pas la vérité ; erreur prouvée = dite | Erreurs prouvées sur pièces (prêts, Amazon) |
| 14 | Test D72 sur le registre bloquant / abandonné | Abandonné | Testait le registre |
| 15 | LISTE-100 figée à 17 points / plan seul pour la compta | LISTE-100 ne gouverne plus la compta | Ordre 18/12 |
| 16 | Messages 3 lignes, 5 lignes, 10 lignes / 25 mots (15/12) | 25 mots | Règle du projet n° 1 |
| 17 | Petit pas + robot à chaque pas / gros lot local, un robot (21/12) | Gros lot | Dernier ordre |
| 18 | Un seul fil à la fois (08/12) / tout en parallèle (15/12) | Parallèle si indépendant | Dernier ordre |
| 19 | Relecture seulement si un calcul change (09/12) / relecture de tout lot de code (lot 15a, 20/12) | Relecture de tout lot de code | Recette le bloque déjà |
| 20 | Chiffres en cache 5 minutes (L15) / pré-calculés (17/12) | Pré-calculés | Dernier ordre |
| 21 | Sites seulement à la fin (08/12) / fouiller d'abord, sites ensuite (16/12) / plus rien à chercher pour 2025 (21/12) | Fouille d'abord ; 2025 : rien de plus | Dernier ordre |
| 22 | Compter « X / 45 » (07/12) / ne plus le donner (08/12) / « N cases sur N justes » (21/12) | « N cases sur N justes » | Dernier ordre |
| 23 | Bolt/Uber = FCI par défaut (COL16) / rien par défaut | Gardé comme règle de libellé écrite (pas un défaut) | Règle écrite de Franck, sur le libellé |

## G. Ce qui est jeté
- Le registre Excel comme source (il devient une sortie).
- Les ~[montant] anciennes règles (334 décisions D, 252 exigences, motifs de config d'avant le 18/12) : leur contenu utile est repris ici, le reste est jeté.
- Les 31 lots de la reconstruction comme méthode (un robot et une relecture par petit pas) ; leurs lecteurs prouvés sont gardés et rejugés.
- Le compteur « X / 45 », LISTE-100 pour la compta, les tests du registre.

## H. Ordres de Franck reçus après ce document
Revue des règles avec le coordinateur, 22/12/2026 ; chaque règle reformulée et validée par Franck avant d'être notée (nouvelle consigne du projet : avant de noter, supprimer ou ajouter une consigne, la reformuler et la faire valider). Ancienne version gardée à côté : REFERENCE-v1-avant-22-12.md.
- 22/12, règle 19 : « Pour 2025, on ne demande rien à l'expert-comptable. Claude cherche les documents dans nos ressources à nous. » (« oui »)
- 22/12, règle 22 : « Dès que Claude est bloqué, il sollicite Franck. » L'ancienne règle « aucune question jusqu'à la fin » est enlevée. (« oui »)
- 22/12 : « La règle "LISTE-100 figée à 17 points" est supprimée. Rien ne la remplace. » (« oui »)
- 22/12 : « Claude met à jour le cahier des charges et les décisions seulement quand une règle de l'appli change. LISTE-100 n'est plus mise à jour. » (« oui »)
- 22/12 : règle du compteur d'avancement toutes les 5 minutes supprimée (« ok efface »).
- 22/12, règle 4 complétée : « Tout chiffre doit être prouvé par un document et par le paiement en banque. Le document peut être une facture, une attestation, un contrat, un tableau d'échéances, etc. Exemple : les assurances AXA. Sinon, il est marqué "à prouver". » (« ok »)
- 22/12, règle 5 complétée : « Si le chiffre de l'expert-comptable est différent du document, le document gagne. Claude avertit Franck à chaque fois. » (« oui »)
- 22/12 : « On refait la compta de zéro, 2025 d'abord, et on compare avec les chiffres de l'expert-comptable. Quand les calculs sont bons sur 2025, on fait 2026 pareil. » (gardée)
- 22/12, règle 19 : Notion ajouté aux recherches avant tout site.
- 22/12, règle 20 : connexion seule aux sites, banques et impôts compris, sans intervention de Franck ; rien payer, envoyer ni supprimer sans son accord.
- 22/12, règle 21 : gratuit d'abord ; payant proposé avec son prix si plus efficace ou indispensable.
- 22/12, règle 22 : messages à Franck 60 mots maximum (au lieu de 25).
- 22/12, règle 24 : relecture selon le risque (texte ci-dessus), remplace « 2 relectures maximum par lot ».
- 22/12 : règle de la colonne « Description » supprimée.
- 22/12 : ancien code compta allégé au fur et à mesure, sans accord à chaque suppression (code et tests du dépôt seulement).
- Fin de la revue des règles le 22/12. Règle 12 (Saint-Maurice 2025) non modifiée.
