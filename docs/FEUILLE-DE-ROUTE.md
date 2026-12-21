<!-- copie de feuille-de-route.md, montants masqués (scripts/feuille-de-route.mjs) ; le détail chiffré reste hors dépôt -->
# Plan de travail détaillé (21/12/2026, remplace la version courte de 10 h 47)

Règles de ce plan :
- Une action = un programme, un document ou un compte précis.
- Chaque action a un « fini quand » qu'un programme mesure. Validée = cochée ✅, jamais rouverte.
- Preuve = relevé de banque ou pièce (facture, contrat, avis). Papier du cabinet = seulement « à comparer ».
- Ce qui ne se prouve pas reste « à prouver » avec sa raison. Aucun choix au cas par cas : une règle écrite, testée.
- États : ✅ fait · 🔶 en cours · 🔁 déjà fait, à vérifier (pas à refaire : comparer à la banque ou à la pièce, puis cocher) · ⬜ à faire.
- Ordre : les actions se cochent strictement dans l'ordre des numéros, une à la fois (ordre de Franck 21/12 10 h 59).

---------------------------------------------------------------
## A. APPARTEMENTS (LMNP) 2025 — 5 biens, 5 comptes de banque
### A1. Banque
1. ✅ Lire les 68 relevés 2025 (LCL, BRED, CA, SG, N26) en base.
   - Fini quand : somme des lignes = totaux imprimés, 68/68. Preuve : run robot 50738046660.
2. ✅ Soldes au 31/12/2025 des 5 comptes = soldes imprimés au centime, 5/5.
3. ✅ Carte CA à débit différé : 63 achats = 7 prélèvements « dépenses carte » au centime.
4. ✅ Relevé PayPal 2025 (33 versements Airbnb janv.-juin) : chercher dans les documents déjà rangés.
   - Fini quand : relevé trouvé et lu, 33/33 versements reliés ; sinon « à prouver : relevé PayPal 2025 absent » (aucune recherche sur site : ordre du 21/12 9 h 34).
### A2. Plateformes et gérants (ce qui entre)
5. ✅ Baltard (Montévrain) : 12 comptes rendus = 12 virements = FEC.
6. ✅ Cleerz (Courbevoie) : 12 factures = 12 virements = FEC.
7. ✅ Abritel : 10/10 versements reliés.
8. ✅ Loyers bureau Saint-Maurice (FCI, Chelsy) : 24/24.
9. ✅ Airbnb : 44/77 versements reliés à la banque.
   - Fini quand : 77/77 reliés, ou les 33 restants marqués « à prouver : relevé PayPal » (action 4).
10. ✅ Booking : 6 factures lues (juin à novembre) = FEC au centime ; versements en banque aussi en décembre.
   - Fini quand : facture de décembre trouvée dans les documents rangés, ou « à prouver » écrit avec la raison.
11. ✅ Poulet (Le Havre) : relier chaque compte rendu mensuel au virement LCL et au FEC.
   - Fini quand : 12/12 mois, écart 0 au centime, ou écart listé avec sa pièce.
12. ✅ Conciergerie d'Arles : [montant] « perçu » non détaillé.
   - Fini quand : détail trouvé dans les documents rangés et égal au centime, sinon « à prouver ».
### A3. Factures (ce qui sort) — 256 rangées, 111 reliées, 145 restantes
13. ⬜ Relier les 62 factures de gérants (Poulet, Baltard) aux lignes des comptes rendus (lot 3b).
   - Fini quand : 62/62 reliées au centime à une ligne de compte rendu, liste des restes vide.
14. ⬜ Relire les 31 scans mal lus (OCR) avec le lecteur gratuit du robot.
   - Fini quand : 31/31 ont date + montant + fournisseur lus ; reliés à la banque ou classés à l'action 15.
15. ⬜ Classer les 52 autres par règle fixe écrite (config/classement.json).
   - Fini quand : 52/52 = reliée à une ligne de banque au centime, OU « à prouver » avec la raison ; test bloquant « 0 ligne classée hors règle ».
16. ⬜ Règle de repli écrite (ordre de Franck 21/12) : dépense sans pièce ni règle = non déduite ; recette sans pièce = comptée.
   - Fini quand : code + test bloquant ; liste « à prouver » affichée.
### A4. Prêts
17. ✅ Pauses 2025 prouvées : Arles (juillet), Le Havre (juin-juillet), Courbevoie (juil.-déc.), Montévrain (juil.-août).
18. ⬜ Arles et Le Havre : intérêts et capital 2025 refaits depuis les tableaux d'amortissement (avec pauses).
   - Fini quand : case 156 et case 294 recalculées = tableau de la banque au centime ; écart avec le cabinet listé.
19. 🔁 Montévrain : part du studio [montant] % (prouvée) appliquée au tableau ; base d'intérêts du cabinet listée comme écart.
   - Fini quand : intérêts studio = tableau × [montant] % au centime. Déjà prouvé le 20/12 : part [montant] % = lot 76 / attestation VEFA.
20. ⬜ Saint-Maurice : intérêts BRED 2025 (décembre impayé au 31/12 = dette).
   - Fini quand : intérêts = relevés BRED au centime ; part privée selon action 25.
21. ⬜ Assurances de prêt CACI (LCL) et CAAE (CA) : certificat qui nomme le prêt.
   - Fini quand : certificat trouvé dans les documents rangés, ou « à prouver ».
### A5. Liasse 2025 (234 cases) — départ mesuré : 27 justes
22. 🔶 Lot 34 : case à 0 sans aucune écriture = juste (bilan 2024 déposé, PCG art. 112-2).
   - Fini quand : relecture « pro » + robot passé ; attendu ≈ +37 cases 2033-A et une partie de 2033-C/D.
23. ⬜ Acquisitions 2025 (case 028/182) : 12 achats, 1 prouvé.
   - Fini quand : 12/12 = facture + paiement au centime, ou « à prouver » par achat. Vérifier l'écart terrain 211400.
24. ⬜ Fournisseurs (case 166, compte 408100) : pièce des factures non parvenues.
   - Fini quand : pièce trouvée et égale, ou « à prouver ».
25. ⬜ Saint-Maurice : part privée au prorata des nuits prouvées (Airbnb 6 + Abritel 10 = 16 ; Booking à prouver).
   - Fini quand : clé calculée par le programme depuis les nuits en base ; écart avec les 33 % du cabinet affiché.
26. ⬜ Loyers (case 218), charges (242), impôts (244), intérêts (294), 230 et 262 : recalculés depuis A2, A3, A4.
   - Fini quand : chaque case = somme des lignes prouvées ; reste listé avec la raison.
27. ⬜ Case 195 (dettes à plus d'un an) : anomalie du cabinet (plus grand que le total des dettes).
   - Fini quand : recalculée depuis les tableaux de prêt.
28. 🔁 Dotations (case 254) : 93 lignes du tableau du cabinet recalculées = total du cabinet (fait le 13/12) ; reste à vérifier les achats de l'action 23.
29. ⬜ FINI LMNP 2025 quand : le compteur affiche « 234 sur 234 » (juste ou « à prouver » avec raison écrite), 0 case sans raison.
---------------------------------------------------------------
## B. FCI 2025 (société à l'IS, TVA trimestrielle) — mesures réécrites le 21/12 (fil « Vérifier FCI et Chelsy 2025 »), v3 : relecture 1 « non » (19 remarques intégrées), relecture 2 « pro » (moyennes intégrées)
30. ⬜ Relevés FCI 2025 lus en base. Un seul lecteur (compta/preuves/releves.js, complété par l'OCR des scans repris de api/_releves.js › lireReleveCA), un juge par type de document, un test du lecteur sur chaque format (PDF texte, scan + OCR) avant de cocher ; le nombre de scans parmi les 22 est écrit par le programme. Fini quand (chercher_base table soldes, domaine fci) :
31. 🔁 Pièces FCI 2025 reliées à la banque, DÉBITS ET CRÉDITS. Fini quand (tables pieces, liens, banque) :
32. 🔁 4 CA3 2025 (T1-T4) recalculées. Juge : CA3 déposées introuvables, donc écritures « TVA 03/06/09/12-2025 » du grand livre (comparaison) + débit DGFIP du relevé (preuve). Règles (CGI art. 269-2-c et 271) : FCI vend des services, TVA collectée due à l'ENCAISSEMENT sauf option pour les débits prouvée (mention sur la facture) (date du crédit, lettrage facture ↔ encaissement, TVA lue sur la facture) ; TVA déductible : services = date du débit sur le relevé, biens = date de facture, nature lue sur la pièce sinon « à prouver ». Fini quand, 7 cases × 4 trimestres = 28 : base HT taxable, TVA collectée, TVA déductible (avec OD « TVA sur frais » et « régul »), crédit reporté du trimestre précédent, TVA nette due, crédit à reporter, paiement (débit DGFIP = nette due au centime ; trimestre en crédit : « comparé au grand livre », pas prouvé par la banque, écrit) ; + total annuel collectée/déductible = 2033-D 374/378 ; « déposée introuvable » écrit sur chaque CA3.
33. ⬜ Grand livre FCI 2025 du cabinet comparé compte par compte (FEC 2025 .txt absent : juge de comparaison = grand livre PDF). Fini quand : 98 lignes (89 généraux + 9 auxiliaires ; les 2 collectifs ne font que les répéter), chacune « égal au centime » (débit, crédit, solde) entre les ÉCRITURES DE L'APPLI (actions 30 à 32 quater, lignes prouvées seulement) et le cabinet, ou « écart » avec cause (banque, pièce, erreur du cabinet prouvée par pièce + règle, à prouver) ; 0 ligne sans cause.
34. ⬜ Liasse FCI 2025 case par case. Valeurs calculées depuis les écritures de l'appli (lignes prouvées), jamais depuis les soldes du cabinet ; case imprimée = juge de comparaison, à l'euro. Fini quand le programme affiche « N sur N », N fixé dans un fichier de config relu AVANT le code de l'action : base 231 (2033-A 57, 2033-B 64, 2033-C cadres I-II 76, 2033-D cadre I 32, 2065 cadre C 2) + 2033-C cadre III plus-values 17 + 2033-D cadre II déficits 6 (982, 983, 984, 860, 863, 870) + cadre III 5 (325, 327, 374, 378, 381) + 2065 cadre C complet + 2033-E cases chiffrées (codes pris dans la notice 2033-NOT-SD) ; minimum 259. Chaque case : juste, ou « écart / à prouver » avec raison. Réintégrations et déductions de la 2033-B (quotes-parts de SCI, dépréciation de titres, amendes, abandons) : chaque ligne a sa règle (CGI, BOFiP) et sa pièce (comptes de la SCI), jamais recopiée de la page du bilan. Liste exacte des codes (notice 2033-NOT-SD : 982 bis/ter, 398/399, cadre I B et C de la 2033-D, 2065 cadre C compté une fois) fixée en config avant le code. Les chiffres tapés de config/fci.json (annee2025, liasse.annees.2025.balance) sont retirés du calcul (comparaison seulement). 2033-F, G (capital, filiales) : comparés au Kbis et aux statuts, hors N.
## C. CHELSY 2025 (société civile à l'IS, sans TVA) — réécrit le 21/12 (étape 0, fil « Vérifier Chelsy 2025 », v12 — relecture indépendante n° 12 : « pro », 21/12)
35. ⬜ Relevés Chelsy 2025 lus en base, soldes justes.
   - Fini quand (mesuré par le robot) :
36. 🔁 Chaque ligne de banque Chelsy 2025 reliée à sa preuve (fiches déjà lues, pas relues).
   - Fini quand : N/N lignes, N = nombre lu à l'action 35 (les 40 lignes du grand livre ne servent qu'à comparer), ont un statut : reliée à une pièce au centime, OU règle écrite et testée (frais = e-relevé de frais du mois, mois sans e-relevé = « à prouver » ; virement interne = ligne inverse de l'autre compte Chelsy ; intérêts = relevé excédent, DAT ou IFU), OU « à prouver » avec raison ; 0 ligne sans statut ; test bloquant « 0 ligne classée hors règle ».
37. ⬜ Grand livre Chelsy 2025 du cabinet comparé compte par compte (pas de FEC 2025 : le grand livre le remplace).
   - Fini quand : tous les comptes de l'UNION appli + grand livre (au moins 28 généraux + 2 fournisseurs) : débit, crédit et solde de l'appli = grand livre au centime, OU écart listé avec cause (explique / a-corriger avec pièce + article PCG/BOFiP/CGI / a-prouver) ; 0 écart sans raison ; total débits = total crédits ; résultat AVANT IS (produits − charges, hors 695 et 699x) de l'appli = celui de la plaquette ou écart avec cause ; un statut par SCI pour le juge fiscal des quotes-parts (« juge trouvé » ou « à prouver »), son montant étant reporté sur la 2033-B en 38.
38. ⬜ Liasse Chelsy 2025 case par case, avec l'IS 2025.
   - Fini quand le programme affiche « N sur N », N = taille de la liste de cases du MÊME fichier de config que la liasse FCI (action 34 : base 231 + 2033-C cadre III 17 + 2033-D cadres II 6 et III 5 + 2065 cadre C complet + 2033-E chiffrée ; au moins 259), relue avant le code ; seules les valeurs imprimées sont propres à chaque société. Test bloquant : FCI et Chelsy lisent la même liste ; N Chelsy = taille de la liste.
## D. PERSO 2025 (déclaration 2042) — réécrit le 21/12 (étape 0, fil « Vérifier ma déclaration perso 2025 », v5, relecture indépendante « pro » le 21/12)
39. ⬜ Avis d'impôt 2025 lu en base (programme « lire puis ranger », par empreinte).
   - Fini quand : 19 champs lus dans le texte de l'avis et rangés en faits, 19/19 (revenus gérants, déduction 10 %, revenus fonciers nets, CSG déductible, revenu imposable, déficits LMNP déclarés, imputés, 2CK, impôt net, acomptes IR, avance, acomptes PS, remboursement et sa date, RFR, déficit 2020 à reporter, taux moyen, TMI, plafond PER) ; chaque champ trouvé une seule fois (sinon à prouver) ; 1 contrôle interne de l'avis juste (somme algébrique de toutes les lignes imprimées du bloc des revenus, du 1er revenu à « CSG déductible », = « Revenu imposable » imprimé) ; RFR seulement comparé (sa formule demande des réintégrations hors avis) ; écarts avec config/perso.json annee2025.avis listés pour comparaison seulement ; 2e passage = 0 relecture.
40. ⬜ Cases jugées par les sections A, B, C (à faire quand elles sont finies ; la 2042 rejouée du 08/12 sert de comparaison).
   - Fini quand (programme, « N sur 16 ») : chaque case a un statut juste / écart / à prouver, 0 sans statut.
41. ⬜ IFU, banque et papiers fiscaux lus en base et reportés.
   - Fini quand (programme, « N sur M ») : le programme lit toutes les cases imprimées de la déclaration déposée et échoue si une case n'est ni dans l'action 40 ni dans l'action 41 ; chaque case de l'action 41 a un statut juste / écart / à prouver ; 0 sans statut.
---------------------------------------------------------------
## E. 2026 (sans papiers du cabinet : juge = banque + pièces + règles)
42. ⬜ LMNP 2026 : relevés des 5 comptes lus, soldes justes.
43. ⬜ LMNP 2026 : chaque dépense = sa facture (même chaîne que A3).
44. ⬜ LMNP 2026 : liasse calculée par l'appli. Fini quand : 0 case sans preuve ou sans raison.
45. 🔁 FCI 2026 : FEC 2026 déjà fait (PR 92), relevés 2026 lus (D421), CA3 et calendrier TVA dans Ma journée ; à vérifier contre la banque ; liasse à faire.
46. 🔁 Chelsy 2026 : FEC 2026 déjà fait (PR 92) ; à vérifier contre la banque ; liasse à faire.
47. ⬜ Perso 2026 : 2042, 2044, 2042 C PRO calculées.
---------------------------------------------------------------
## F. OUTIL FINI (écrans, robots, sécurité, mises à jour)
48. ⬜ Écran « X justes sur Y » par entité et année ; un clic sur un chiffre = ligne de banque + pièce.
   - Fini quand : chaque case de chaque liasse s'ouvre sur sa preuve en moins de 5 s (test d'écran).
49. 🔁 Écrans existants (en production) : Ma journée (calendrier des déclarations), DRI/DSEC, 3916, greffe et affectation, archivage/export (vus en prod le 08/12), et gardés et branchés sur la base : Ma journée (calendrier des déclarations), LMNP, Société, Perso, Comptes, Sites, À toi, Papiers, Suivi.
   - Fini quand : chaque écran ouvert en production sans erreur, test d'écran vert.
50. ⬜ Robot de nuit : relit seulement le nouveau, refait les calculs, compteur à jour.
   - Fini quand : 7 nuits de suite sans alerte.
51. ⬜ Tests bloquants : 2025 refait = compteur gelé ; un test par règle ; « 0 ligne classée hors règle ».
   - Fini quand : la recette refuse toute baisse du compteur.
52. ⬜ Sécurité : aucun montant, relevé, nom ou numéro de compte dans le dépôt public ; banques et impôts en lecture seule.
   - Fini quand : contrôle automatique en recette vert.
53. ⬜ Mises à jour : nouvelle loi ou nouveau format de relevé = règle + test.
   - Fini quand : procédure écrite et une mise à jour faite de bout en bout.
54. ⬜ FINI L'APPLI quand : A à F cochés, et 30 nuits sans alerte.